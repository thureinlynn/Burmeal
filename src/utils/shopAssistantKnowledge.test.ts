import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSISTANT_UPLOAD_MAX_MB_LABEL,
  BURMEAL_ASSISTANT_NAME,
  evaluateAddMenuItemCompleteness,
  evaluateShopUpdateCompleteness,
  matchCulinaryTaxonomy,
  retrieveBurMealShopRagContext,
} from './shopAssistantKnowledge';
import { sanitizeMenuItemAddArgs, sanitizeShopUpdateArgs } from './shopAssistantHelpers';
import type { AssistantMenuItemSnapshot, AssistantShopSnapshot } from '../server/shopAssistant';

const sampleShop: AssistantShopSnapshot = {
  id: 'shop_test_1',
  ownerId: 'owner_1',
  name: 'Little Myanmar Kitchen',
  bio: '',
  cuisineType: 'Burmese Cuisine',
  locationArea: '',
  city: 'Indianapolis',
  region: 'Indiana',
  country: 'United States',
  operatingHours: '9:00 AM - 8:00 PM',
  isOpen: true,
};

const sampleMenu: AssistantMenuItemSnapshot[] = [
  {
    id: 'item_1',
    shopId: 'shop_test_1',
    title: 'Traditional Mohinga',
    category: 'Noodles & Broth',
    description: 'Catfish broth with rice noodles and crispy fritters',
    price: 12.5,
    menuType: 'WEEKLY',
    availableDays: ['Sat', 'Sun'],
    isHalal: false,
    isVegetarian: false,
    image: 'https://cdn.example.com/mohinga.jpg',
  },
  {
    id: 'item_2',
    shopId: 'shop_test_1',
    title: 'Tea Leaf Salad',
    category: 'Tea Leaf & Salads',
    description: 'Fermented tea leaves with crunchy nuts and sesame',
    price: 10,
    menuType: 'PERMANENT',
    availableDays: null,
    isHalal: true,
    isVegetarian: true,
    image: '',
  },
];

test('matchCulinaryTaxonomy matches Burmese and English dish keywords', () => {
  const en = matchCulinaryTaxonomy('Add Mohinga to my menu');
  assert.equal(en[0]?.canonicalEn, 'Mohinga');
  assert.equal(en[0]?.recommendedCategory, 'Noodles & Broth');

  const my = matchCulinaryTaxonomy('လက်ဖက်သုပ် အသစ်ထည့်ချင်တယ်');
  assert.equal(my[0]?.recommendedCategory, 'Salads & Let-Thoke');
});

test('retrieveBurMealShopRagContext surfaces BurMeal Help name, 5 MB policy, missing shop fields & similar items', () => {
  const ctx = retrieveBurMealShopRagContext({
    shop: sampleShop,
    menuItems: sampleMenu,
    userMessage: 'Add Mohinga with no photo yet',
    attachedImageUrl: undefined,
  });

  assert.ok(ctx.includes(BURMEAL_ASSISTANT_NAME));
  assert.ok(ctx.includes(ASSISTANT_UPLOAD_MAX_MB_LABEL));
  assert.ok(ctx.includes('Missing Shop Profile Fields:'));
  assert.ok(ctx.includes('Traditional Mohinga'));
  assert.ok(ctx.includes('Shop bio / story'));
});

test('evaluateAddMenuItemCompleteness blocks incomplete dish additions and mentions 5 MB photo spec', () => {
  const rawArgs = {
    title: 'Shan Noodles',
    price: 14,
    // missing menuType, category, description, dietaryConfirmed, image
  };
  const parsed = sanitizeMenuItemAddArgs(rawArgs);
  assert.equal(parsed.valid, true);
  if (!parsed.valid) return;

  const check = evaluateAddMenuItemCompleteness({
    rawArgs,
    parsed: parsed.data,
    existingMenuItems: sampleMenu,
    shopCountry: 'United States',
  });

  assert.equal(check.complete, false);
  assert.ok(check.missingFields.includes('menuType'));
  assert.ok(check.missingFields.includes('category'));
  assert.ok(check.missingFields.includes('description'));
  assert.ok(check.missingFields.includes('dietaryStatus'));
  assert.ok(check.missingFields.includes('image'));
  assert.ok(check.guidanceEn.includes('5 MB'));
  assert.ok(check.guidanceMy.includes('5 MB'));
});

test('evaluateAddMenuItemCompleteness requires availableDays for WEEKLY and specialDate for SPECIAL and unitLabel for GROCERY', () => {
  const weeklyArgs = {
    title: 'Ohn No Khao Swe',
    price: 15,
    menuType: 'WEEKLY',
    category: 'Noodles & Broth',
    description: 'Creamy coconut chicken noodle soup',
    dietaryConfirmed: true,
    isHalal: true,
    image: 'https://example.supabase.co/storage/v1/object/public/shop-profiles/dish.jpg',
  };
  const weeklyParsed = sanitizeMenuItemAddArgs(weeklyArgs);
  assert.equal(weeklyParsed.valid, true);
  if (weeklyParsed.valid) {
    const res = evaluateAddMenuItemCompleteness({
      rawArgs: weeklyArgs,
      parsed: weeklyParsed.data,
      attachedImageUrl: weeklyArgs.image,
      existingMenuItems: [],
    });
    assert.equal(res.complete, false);
    assert.deepEqual(res.missingFields, ['availableDays']);
  }

  const specialArgs = {
    ...weeklyArgs,
    menuType: 'SPECIAL',
  };
  const specialParsed = sanitizeMenuItemAddArgs(specialArgs);
  assert.equal(specialParsed.valid, true);
  if (specialParsed.valid) {
    const res = evaluateAddMenuItemCompleteness({
      rawArgs: specialArgs,
      parsed: specialParsed.data,
      attachedImageUrl: specialArgs.image,
      existingMenuItems: [],
    });
    assert.equal(res.complete, false);
    assert.deepEqual(res.missingFields, ['specialDate']);
  }

  const groceryArgs = {
    ...weeklyArgs,
    menuType: 'GROCERY',
    category: 'Dry Pantry & Spices',
  };
  const groceryParsed = sanitizeMenuItemAddArgs(groceryArgs);
  assert.equal(groceryParsed.valid, true);
  if (groceryParsed.valid) {
    const res = evaluateAddMenuItemCompleteness({
      rawArgs: groceryArgs,
      parsed: groceryParsed.data,
      attachedImageUrl: groceryArgs.image,
      existingMenuItems: [],
    });
    assert.equal(res.complete, false);
    assert.deepEqual(res.missingFields, ['unitLabel']);
  }
});

test('evaluateAddMenuItemCompleteness passes with complete item info + photo or explicit allowNoImage=true', () => {
  const fullWithPhoto = {
    title: 'Traditional Mohinga',
    price: 13,
    menuType: 'WEEKLY',
    availableDays: ['Sat', 'Sun'],
    category: 'Noodles & Broth',
    description: 'Rich lemongrass catfish broth served hot',
    dietaryConfirmed: true,
    isHalal: false,
    isVegetarian: false,
  };
  const photoUrl = 'https://proj.supabase.co/storage/v1/object/public/shop-profiles/menu-items/s1/m.jpg';
  const parsedPhoto = sanitizeMenuItemAddArgs(fullWithPhoto, photoUrl);
  assert.equal(parsedPhoto.valid, true);
  if (parsedPhoto.valid) {
    const okPhoto = evaluateAddMenuItemCompleteness({
      rawArgs: fullWithPhoto,
      parsed: parsedPhoto.data,
      attachedImageUrl: photoUrl,
      existingMenuItems: sampleMenu,
    });
    assert.equal(okPhoto.complete, true);
    assert.equal(okPhoto.duplicateTitleMatch, 'Traditional Mohinga');
  }

  const explicitNoPhoto = {
    ...fullWithPhoto,
    title: 'Shan Tofu Nway',
    allowNoImage: true,
  };
  const parsedNoPhoto = sanitizeMenuItemAddArgs(explicitNoPhoto);
  assert.equal(parsedNoPhoto.valid, true);
  if (parsedNoPhoto.valid) {
    const okSkip = evaluateAddMenuItemCompleteness({
      rawArgs: explicitNoPhoto,
      parsed: parsedNoPhoto.data,
      existingMenuItems: sampleMenu,
    });
    assert.equal(okSkip.complete, true);
  }
});

test('evaluateShopUpdateCompleteness blocks partial hours/bio/phone and surfaces remaining missing shop fields', () => {
  const incompleteHours = sanitizeShopUpdateArgs({ operatingHours: '9am' });
  const badHoursCheck = evaluateShopUpdateCompleteness({
    cleanUpdates: incompleteHours,
    currentShop: sampleShop,
  });
  assert.equal(badHoursCheck.complete, false);
  assert.equal(badHoursCheck.issues[0]?.field, 'operatingHours');

  const shortPhone = sanitizeShopUpdateArgs({ whatsappPhone: '12345' });
  const badPhoneCheck = evaluateShopUpdateCompleteness({
    cleanUpdates: shortPhone,
    currentShop: sampleShop,
  });
  assert.equal(badPhoneCheck.complete, false);
  assert.equal(badPhoneCheck.issues[0]?.field, 'whatsappPhone');

  const validUpdate = sanitizeShopUpdateArgs({
    operatingHours: 'Mon–Sun 9:00 AM – 8:30 PM',
  });
  const okCheck = evaluateShopUpdateCompleteness({
    cleanUpdates: validUpdate,
    currentShop: sampleShop,
  });
  assert.equal(okCheck.complete, true);
  assert.ok(okCheck.remainingMissingProfileFields.includes('Shop bio / story'));
  assert.ok(okCheck.remainingMissingProfileFields.includes('Address or neighborhood'));
});
