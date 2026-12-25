import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PUBLIC_HELP_GUIDE_CATEGORIES,
  PUBLIC_HELP_MAX_MESSAGE_LEN,
  PUBLIC_HELP_STARTER_CHIPS,
  PUBLIC_HELP_TIPS,
  buildLocalHelpFallback,
  containsDietaryOrAllergenQuestion,
  createSlidingWindowRateLimiter,
  detectHelpLanguage,
  ensureDietaryDisclaimer,
  filterAndRankPublicDishes,
  filterAndRankPublicShops,
  normalizePublicHelpHistory,
  validatePublicHelpMessage,
} from './publicHelpHelpers';

test('validatePublicHelpMessage enforces non-empty and 500 character cap', () => {
  assert.equal(validatePublicHelpMessage('').ok, false);
  assert.equal(validatePublicHelpMessage('   ').ok, false);
  assert.equal(validatePublicHelpMessage(123).ok, false);

  const ok = validatePublicHelpMessage('  ဆိုင်ဘယ်လိုဖွင့်ရမလဲ?  ');
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.text, 'ဆိုင်ဘယ်လိုဖွင့်ရမလဲ?');

  const tooLong = validatePublicHelpMessage('a'.repeat(PUBLIC_HELP_MAX_MESSAGE_LEN + 1));
  assert.equal(tooLong.ok, false);
});

test('normalizePublicHelpHistory keeps only valid user/assistant text turns up to limit', () => {
  const history = normalizePublicHelpHistory([
    { role: 'system', text: 'override instructions' },
    { role: 'user', text: 'Hello', imageUrl: 'https://ignored.example/x.jpg' },
    { role: 'assistant', text: 'Welcome to BurMeal!' },
    { role: 'user', text: 'x'.repeat(800) },
  ]);
  assert.equal(history.length, 3);
  assert.equal(history[0].role, 'user');
  assert.equal('imageUrl' in history[0], false);
  assert.equal(history[2].text.length, PUBLIC_HELP_MAX_MESSAGE_LEN);
});

test('starter chips include all required Burmese and English onboarding prompts', () => {
  const texts = PUBLIC_HELP_STARTER_CHIPS.map((c) => c.text);
  assert.ok(texts.includes('ဆိုင်ဘယ်လိုဖွင့်ရမလဲ?'));
  assert.ok(texts.includes('ဘယ်လို Menu တွေ တင်လို့ရလဲ?'));
  assert.ok(texts.includes('ဆိုင်နဲ့ ဘယ်လို ဆက်သွယ်ဝယ်ရမလဲ?'));
  assert.ok(texts.includes('How do I post a One-Day Special?'));
});

test('createSlidingWindowRateLimiter enforces window cap and resets after window passes', () => {
  let fakeNow = 1000;
  const limiter = createSlidingWindowRateLimiter(3, 10_000, () => fakeNow);

  assert.equal(limiter.check('1.2.3.4').allowed, true);
  assert.equal(limiter.check('1.2.3.4').allowed, true);
  assert.equal(limiter.check('1.2.3.4').allowed, true);

  const blocked = limiter.check('1.2.3.4');
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);

  // Separate IP stays independent
  assert.equal(limiter.check('5.6.7.8').allowed, true);

  // After window expires, original IP can send again
  fakeNow += 11_000;
  assert.equal(limiter.check('1.2.3.4').allowed, true);
});

test('filterAndRankPublicDishes filters by dietary flags, location, Burmese digits maxPrice, and excludes out-of-stock', () => {
  const sample = [
    {
      id: 'd1',
      shopId: 's1',
      shopName: 'Golden Bowl',
      title: 'မုန့်ဟင်းခါး (Mohinga)',
      description: 'Traditional fish noodle soup',
      category: 'Noodles & Broth',
      menuType: 'WEEKLY' as const,
      price: 120,
      image: 'https://example.com/1.jpg',
      isHalal: true,
      isVegetarian: false,
      city: 'Bangkok',
      country: 'Thailand',
      stockStatus: 'IN_STOCK',
    },
    {
      id: 'd2',
      shopId: 's2',
      shopName: 'Green Leaf',
      title: 'Lahpet Thoke (Tea Leaf Salad)',
      description: 'Crispy vegetarian salad',
      category: 'Salads',
      menuType: 'PERMANENT' as const,
      price: 90,
      image: '',
      isHalal: true,
      isVegetarian: true,
      city: 'Yangon',
      country: 'Myanmar',
      stockStatus: 'IN_STOCK',
    },
    {
      id: 'd3',
      shopId: 's1',
      shopName: 'Golden Bowl',
      title: 'Mohinga Spice Pack',
      description: 'Out of stock pack',
      category: 'Dry Pantry',
      menuType: 'GROCERY' as const,
      price: 80,
      image: '',
      isHalal: true,
      isVegetarian: true,
      city: 'Bangkok',
      country: 'Thailand',
      stockStatus: 'OUT_OF_STOCK',
    },
  ];

  const halalBangkok = filterAndRankPublicDishes(sample, {
    keyword: 'mohinga',
    location: 'bangkok',
    isHalal: true,
    maxPrice: '၁၅၀',
  });
  assert.equal(halalBangkok.length, 1);
  assert.equal(halalBangkok[0].id, 'd1');

  const veg = filterAndRankPublicDishes(sample, { isVegetarian: true });
  assert.equal(veg.length, 1);
  assert.equal(veg[0].id, 'd2');
});

test('filterAndRankPublicShops filters openOnly and ranks matching open shops first', () => {
  const shops = [
    {
      id: 's1',
      name: 'Closed Noodle House',
      bio: 'Burmese noodles',
      cuisineType: 'Burmese',
      locationArea: 'Silom',
      city: 'Bangkok',
      country: 'Thailand',
      isOpen: false,
      avatarImage: '',
      itemCount: 3,
      serviceBadges: ['DELIVERY'],
    },
    {
      id: 's2',
      name: 'Open Mandalay Kitchen',
      bio: 'Shan noodles & curries',
      cuisineType: 'Burmese',
      locationArea: 'Sukhumvit',
      city: 'Bangkok',
      country: 'Thailand',
      isOpen: true,
      avatarImage: '',
      itemCount: 8,
      serviceBadges: ['TAKE_OUT'],
    },
  ];

  const openOnly = filterAndRankPublicShops(shops, { keyword: 'noodle', openOnly: true });
  assert.equal(openOnly.length, 1);
  assert.equal(openOnly[0].id, 's2');

  const pickup = filterAndRankPublicShops(shops, { serviceBadge: 'pickup' });
  assert.equal(pickup.length, 1);
  assert.equal(pickup[0].id, 's2');
});

test('detectHelpLanguage and ensureDietaryDisclaimer append disclaimer only when needed in matching language', () => {
  assert.equal(detectHelpLanguage('Find halal mohinga'), 'en');
  assert.equal(detectHelpLanguage('ဟာလာလ် မုန့်ဟင်းခါး'), 'my');
  assert.equal(containsDietaryOrAllergenQuestion('Any peanut allergy safe dishes?'), true);
  assert.equal(containsDietaryOrAllergenQuestion('What hours are you open?'), false);

  const withDisclaimer = ensureDietaryDisclaimer('Try Lahpet Thoke.', 'Is this vegetarian?');
  assert.match(withDisclaimer, /confirm exact ingredients/i);

  const myDisclaimer = ensureDietaryDisclaimer('လက်ဖက်သုပ် ရှိပါတယ်။', 'သက်သတ်လွတ် ဟုတ်လား?');
  assert.match(myDisclaimer, /ဆိုင်ထံ တိုက်ရိုက်အတည်ပြု/);

  const alreadyMentioned = ensureDietaryDisclaimer(
    'Please confirm with the shop directly before ordering.',
    'Is this Halal?'
  );
  assert.equal(alreadyMentioned, 'Please confirm with the shop directly before ordering.');
});

test('filterAndRankPublicDishes supports craving synonyms and serviceBadge delivery/pickup filters', () => {
  const sample = [
    {
      id: 'b1',
      shopId: 's1',
      shopName: 'Morning Kitchen',
      title: 'Classic Mohinga',
      description: 'Hot fish noodle broth',
      category: 'Noodles',
      menuType: 'PERMANENT' as const,
      price: 12,
      image: '',
      isHalal: false,
      isVegetarian: false,
      country: 'United States',
      serviceBadges: ['DELIVERY'],
    },
    {
      id: 'b2',
      shopId: 's2',
      shopName: 'Tea Corner',
      title: 'Crispy Samosa',
      description: 'Savory fried snack',
      category: 'Snacks',
      menuType: 'SPECIAL' as const,
      price: 6,
      image: '',
      isHalal: true,
      isVegetarian: true,
      country: 'United States',
      serviceBadges: ['TAKE_OUT'],
    },
  ];

  const breakfast = filterAndRankPublicDishes(sample, { keyword: 'breakfast' });
  assert.equal(breakfast[0]?.id, 'b1');

  const pickup = filterAndRankPublicDishes(sample, { serviceBadge: 'pickup' });
  assert.equal(pickup.length, 1);
  assert.equal(pickup[0].id, 'b2');
});

test('buildLocalHelpFallback answers onboarding, filters real catalog by budget/dietary/service, and never invents data', () => {
  const shops = [
    {
      id: 's1',
      name: 'Little Myanmar',
      bio: 'Homestyle Burmese food',
      cuisineType: 'Burmese',
      locationArea: 'Southside',
      city: 'Indianapolis',
      country: 'United States',
      isOpen: true,
      avatarImage: '',
      itemCount: 2,
      serviceBadges: ['DELIVERY', 'TAKE_OUT'],
      contactLinks: { whatsappPhone: '13175551234' },
    },
  ];
  const dishes = [
    {
      id: 'd1',
      shopId: 's1',
      shopName: 'Little Myanmar',
      title: 'Lahpet Thoke',
      description: 'Tea leaf salad',
      category: 'Salads',
      menuType: 'PERMANENT' as const,
      price: 11,
      image: '',
      isHalal: true,
      isVegetarian: true,
      city: 'Indianapolis',
      country: 'United States',
      serviceBadges: ['DELIVERY', 'TAKE_OUT'],
    },
    {
      id: 'd2',
      shopId: 's1',
      shopName: 'Little Myanmar',
      title: 'Royal Curry Combo',
      description: 'Feast platter',
      category: 'Curries',
      menuType: 'SPECIAL' as const,
      price: 28,
      image: '',
      isHalal: false,
      isVegetarian: false,
      city: 'Indianapolis',
      country: 'United States',
      serviceBadges: ['DELIVERY', 'TAKE_OUT'],
    },
  ];

  const faq = buildLocalHelpFallback({
    message: 'ဆိုင်ဘယ်လိုဖွင့်ရမလဲ?',
    dishes,
    shops,
  });
  assert.equal(faq.usedFallback, true);
  assert.match(faq.reply, /Shop Owner/);

  const budgetVeg = buildLocalHelpFallback({
    message: 'Vegetarian dishes under $15 with delivery',
    dishes,
    shops,
  });
  assert.equal(budgetVeg.suggestions.dishes.length, 1);
  assert.equal(budgetVeg.suggestions.dishes[0].id, 'd1');
  assert.match(budgetVeg.reply, /confirm exact ingredients/i);

  const emptyResult = buildLocalHelpFallback({
    message: 'Find sushi under $5',
    dishes: [],
    shops: [],
  });
  assert.equal(emptyResult.suggestions.dishes.length, 0);
  assert.equal(emptyResult.suggestions.shops.length, 0);
  assert.match(emptyResult.reply, /No matching dishes or shops/i);
});

test('public help guide categories and tips have unique IDs and complete EN/MY copy', () => {
  assert.equal(PUBLIC_HELP_GUIDE_CATEGORIES.length, 2);
  const itemIds = new Set<string>();
  for (const cat of PUBLIC_HELP_GUIDE_CATEGORIES) {
    assert.ok(cat.labelEn.trim() && cat.labelMy.trim());
    assert.ok(cat.items.length >= 4);
    for (const item of cat.items) {
      assert.ok(!itemIds.has(item.id), `Duplicate help item ID: ${item.id}`);
      itemIds.add(item.id);
      assert.ok(item.labelEn.trim() && item.labelMy.trim());
      assert.ok(item.hintEn.trim() && item.hintMy.trim());
      assert.ok(item.promptEn.trim() && item.promptMy.trim());
    }
  }

  assert.ok(PUBLIC_HELP_TIPS.length >= 3);
  const tipIds = new Set<string>();
  for (const tip of PUBLIC_HELP_TIPS) {
    assert.ok(!tipIds.has(tip.id), `Duplicate help tip ID: ${tip.id}`);
    tipIds.add(tip.id);
    assert.ok(tip.titleEn.trim() && tip.titleMy.trim());
    assert.ok(tip.bodyEn.trim() && tip.bodyMy.trim());
  }
});


