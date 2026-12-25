import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SHOP_ASSISTANT_GUIDE_CATEGORIES,
  SHOP_ASSISTANT_POWER_TIPS,
  SHOP_ASSISTANT_QUICK_STEPS,
  buildAssistantMenuUploadPath,
  computeBulkPriceValue,
  computeShopInsights,
  convertBurmeseDigitsToAscii,
  formatShopChangeFieldLabel,
  isFirebaseJwtFormat,
  isTrustedSupabaseAssetUrl,
  matchShopMenuItemByNameOrId,
  normalizeAssistantChatHistory,
  normalizeAvailableDays,
  normalizeCategoryInput,
  normalizeMenuTypeInput,
  normalizeSupabaseOriginUrl,
  parseAssistantPrice,
  sanitizeAssistantUploadFilename,
  sanitizeBulkUpdateArgs,
  sanitizeMenuItemAddArgs,
  sanitizeMenuItemUpdateArgs,
  sanitizeShopUpdateArgs,
  selectAssistantBearerToken,
  shouldExecuteDelete,
  validateShopAssistantImageUrl,
} from './shopAssistantHelpers';
import { parseAssistantBase64Image } from '../server/assistantUploadHelpers';
import {
  looksLikeJwt,
  verifyFirebaseIdToken,
  verifyFirebaseIdTokenDetailed,
} from '../server/firebaseAuthVerify';

test('validateShopAssistantImageUrl accepts public https/Supabase URLs and blocks unsafe schemes', () => {
  assert.equal(
    validateShopAssistantImageUrl('https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/a.jpg'),
    'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/a.jpg'
  );
  assert.equal(validateShopAssistantImageUrl('javascript:alert(1)'), undefined);
  assert.equal(validateShopAssistantImageUrl('data:image/png;base64,abc'), undefined);
  assert.equal(validateShopAssistantImageUrl(''), undefined);
});

test('sanitizeShopUpdateArgs allowlists safe editable fields and ignores privileged fields', () => {
  const sanitized = sanitizeShopUpdateArgs({
    name: '  Golden Lotus Kitchen  ',
    operatingHours: '9 AM - 9 PM',
    isOpen: false,
    ownerId: 'attacker_uid',
    id: 'other_shop_id',
    status: 'REJECTED',
    isPremium: true,
    facebookUrl: 'javascript:alert(1)',
    website: 'burmeal.astronerd.me',
  });

  assert.equal(sanitized.name, 'Golden Lotus Kitchen');
  assert.equal(sanitized.operatingHours, '9 AM - 9 PM');
  assert.equal(sanitized.isOpen, false);
  assert.equal(sanitized.website, 'https://burmeal.astronerd.me');
  assert.equal('ownerId' in sanitized, false);
  assert.equal('id' in sanitized, false);
  assert.equal('status' in sanitized, false);
  assert.equal('isPremium' in sanitized, false);
  assert.equal('facebookUrl' in sanitized, false);
});

test('sanitizeMenuItemAddArgs validates required fields, normalizes Burmese days, and prefers uploaded Supabase URL', () => {
  const invalid = sanitizeMenuItemAddArgs({ title: '', price: 100 });
  assert.equal(invalid.valid, false);

  const badPrice = sanitizeMenuItemAddArgs({ title: 'Mohinga', price: -5 });
  assert.equal(badPrice.valid, false);

  const ok = sanitizeMenuItemAddArgs(
    {
      title: 'မုန့်ဟင်းခါး (Mohinga)',
      price: '150 THB',
      category: 'noodles',
      menuType: 'weekly',
      availableDays: ['စနေ', 'Sunday', 'Fri'],
      isHalal: true,
      isVegetarian: false,
      description: 'Authentic Burmese fish noodle soup',
      image: 'https://example.com/other.jpg',
    },
    'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/menu/mohinga.jpg'
  );

  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.data.title, 'မုန့်ဟင်းခါး (Mohinga)');
    assert.equal(ok.data.price, 150);
    assert.equal(ok.data.menuType, 'WEEKLY');
    assert.equal(ok.data.category, 'Noodles & Broth');
    assert.deepEqual(ok.data.availableDays, ['Sat', 'Sun', 'Fri']);
    assert.equal(ok.data.isHalal, true);
    assert.equal(ok.data.isVegetarian, false);
    assert.equal(
      ok.data.image,
      'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/menu/mohinga.jpg'
    );
  }
});

test('sanitizeMenuItemUpdateArgs updates only provided valid fields', () => {
  const updates = sanitizeMenuItemUpdateArgs({
    price: 220,
    stockStatus: 'LOW_STOCK',
    menuType: 'regular',
    isHalal: true,
    category: 'Burmese Curries & Stews',
  });
  assert.deepEqual(updates, {
    price: 220,
    stockStatus: 'LOW_STOCK',
    menuType: 'PERMANENT',
    isHalal: true,
    category: 'Burmese Curries & Stews',
  });
});

test('matchShopMenuItemByNameOrId matches exact ID, English name, and Burmese Unicode title', () => {
  const items = [
    { id: 'item_1', title: 'မုန့်ဟင်းခါး (Mohinga)' },
    { id: 'item_2', title: 'Tea Leaf Salad' },
    { id: 'item_3', title: 'ရှမ်းခေါက်ဆွဲ' },
  ];
  assert.equal(matchShopMenuItemByNameOrId(items, 'anything', 'item_2')?.id, 'item_2');
  assert.equal(matchShopMenuItemByNameOrId(items, 'mohinga')?.id, 'item_1');
  assert.equal(matchShopMenuItemByNameOrId(items, 'ရှမ်းခေါက်ဆွဲ')?.id, 'item_3');
  assert.equal(matchShopMenuItemByNameOrId(items, 'nonexistent dish'), null);
});

test('shouldExecuteDelete strictly requires explicit boolean confirmation', () => {
  assert.equal(shouldExecuteDelete(true), true);
  assert.equal(shouldExecuteDelete(false), false);
  assert.equal(shouldExecuteDelete(undefined), false);
  assert.equal(shouldExecuteDelete('true'), false);
});

test('helpers handle history limits, menu normalization, and bilingual field labels', () => {
  assert.equal(normalizeMenuTypeInput('regular'), 'PERMANENT');
  assert.equal(normalizeMenuTypeInput('grocery'), 'GROCERY');
  assert.equal(normalizeCategoryInput('', 'GROCERY'), 'Dry Pantry & Spices');
  assert.deepEqual(normalizeAvailableDays(['mon', 'တနင်္လာ', 'wed']), ['Mon', 'Wed']);

  const history = normalizeAssistantChatHistory([
    { role: 'system', text: 'injected' },
    { role: 'user', text: 'Hello' },
    { role: 'assistant', text: 'Hi there', imageUrl: 'javascript:bad()' },
  ]);
  assert.equal(history.length, 2);
  assert.equal(history[1].imageUrl, undefined);

  assert.equal(formatShopChangeFieldLabel('operatingHours', 'en'), 'Opening Hours');
  assert.equal(formatShopChangeFieldLabel('operatingHours', 'my'), 'ဖွင့်ချိန်');
});

test('normalizeMenuTypeInput supports DAILY and Burmese menu type labels', () => {
  assert.equal(normalizeMenuTypeInput('DAILY'), 'SPECIAL');
  assert.equal(normalizeMenuTypeInput('အပတ်စဉ်မီနူး'), 'WEEKLY');
  assert.equal(normalizeMenuTypeInput('ပုံမှန်မီနူး'), 'PERMANENT');
  assert.equal(normalizeMenuTypeInput('အထူးဟင်းလျာ'), 'SPECIAL');
});

test('upload path and base64 image parser sanitize filenames and block unsafe types', () => {
  assert.equal(sanitizeAssistantUploadFilename('../../evil/Mohinga Photo!.PNG', 'image/png'), 'mohinga-photo.png');
  assert.equal(
    buildAssistantMenuUploadPath('shop/123', '../dish.jpg', 1700000000000, 'image/jpeg'),
    'menu-items/shop_123/1700000000000-dish.jpg'
  );

  const validPngB64 =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const ok = parseAssistantBase64Image({ dataBase64: validPngB64, filename: 'dot.png' });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.mimeType, 'image/png');
    assert.equal(ok.filename, 'dot.png');
    assert.ok(ok.buffer.length > 0);
  }

  const badSvg = parseAssistantBase64Image({
    dataBase64: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    filename: 'xss.svg',
  });
  assert.equal(badSvg.ok, false);
});

test('looksLikeJwt and verifyFirebaseIdToken reject malformed or forged tokens', async () => {
  assert.equal(looksLikeJwt('tok_abc123'), false);
  assert.equal(looksLikeJwt('aaa.bbb.ccc'), true);
  assert.equal(await verifyFirebaseIdToken('tok_abc123'), null);
  assert.equal(await verifyFirebaseIdToken('aaa.bbb.ccc'), null);
});

test('Burmese numeral conversion and parseAssistantPrice parse Myanmar digits accurately', () => {
  assert.equal(convertBurmeseDigitsToAscii('၁၅၀'), '150');
  assert.equal(parseAssistantPrice('၁,၅၀၀ ကျပ်'), 1500);
  assert.equal(parseAssistantPrice('၁၂.၅'), 12.5);
  assert.equal(Number.isNaN(parseAssistantPrice('abc')), true);
});

test('sanitizeMenuItemUpdateArgs allows clearing availableDays with empty array', () => {
  const cleared = sanitizeMenuItemUpdateArgs({ availableDays: [] });
  assert.deepEqual(cleared, { availableDays: null });
});

test('isTrustedSupabaseAssetUrl restricts inline vision fetches strictly to configured Supabase public bucket', () => {
  const base = 'https://oiyejybkorjvxsispjkg.supabase.co';
  assert.equal(
    isTrustedSupabaseAssetUrl(
      'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/menu-items/s1/dish.jpg',
      base,
      'shop-profiles'
    ),
    true
  );
  assert.equal(
    isTrustedSupabaseAssetUrl('http://127.0.0.1:8080/internal-secret.png', base, 'shop-profiles'),
    false
  );
  assert.equal(
    isTrustedSupabaseAssetUrl(
      'https://evil.example.com/storage/v1/object/public/shop-profiles/dish.jpg',
      base,
      'shop-profiles'
    ),
    false
  );
});

test('computeShopInsights computes profile completeness score, menu breakdown, and alerts', () => {
  const res = computeShopInsights(
    {
      name: 'Shwe Kitchen',
      bio: 'Authentic Burmese home cooking made fresh daily.',
      operatingHours: '9 AM - 8 PM',
      phoneNumber: '09123456',
      locationArea: 'Sukhumvit',
      latitude: 13.75,
      longitude: 100.5,
      profileImageUrl: 'https://example.com/p.jpg',
      coverImage: '',
    },
    [
      { id: '1', menuType: 'WEEKLY', description: 'Tasty Mohinga', isHalal: true },
      { id: '2', menuType: 'GROCERY', description: '', stockStatus: 'LOW_STOCK' },
    ],
    12,
    1
  );
  assert.equal(res.completenessScore, 88);
  assert.deepEqual(res.missingProfileFields, ['Shop cover banner']);
  assert.equal(res.totalItems, 2);
  assert.equal(res.byMenuType.WEEKLY, 1);
  assert.equal(res.byMenuType.GROCERY, 1);
  assert.equal(res.missingDescriptionCount, 1);
  assert.equal(res.lowOrOutOfStockCount, 1);
  assert.equal(res.halalCount, 1);
  assert.equal(res.followerCount, 12);
  assert.equal(res.activeDailySpecialCount, 1);
});

test('sanitizeBulkUpdateArgs and computeBulkPriceValue enforce safe bounds and accurate math', () => {
  assert.equal(sanitizeBulkUpdateArgs({}).valid, false);
  assert.equal(sanitizeBulkUpdateArgs({ percentDelta: -95 }).valid, false);
  assert.equal(sanitizeBulkUpdateArgs({ percentDelta: 300 }).valid, false);

  const ok = sanitizeBulkUpdateArgs({
    targetMenuType: 'regular',
    percentDelta: '၁၀',
    fixedDelta: 5,
    availableDays: ['Sat', 'Sun'],
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.data.targetMenuType, 'PERMANENT');
    assert.equal(ok.data.percentDelta, 10);
    assert.equal(ok.data.fixedDelta, 5);
    assert.deepEqual(ok.data.availableDays, ['Sat', 'Sun']);
  }

  assert.equal(computeBulkPriceValue(100, 10, 5), 115);
  assert.equal(computeBulkPriceValue(50, -50, -100), 0);
});

test('isFirebaseJwtFormat and selectAssistantBearerToken prefer live Firebase JWTs over tok_ tokens', () => {
  const sampleJwt = 'eyJhbGciOiJSUzI1NiIsImtpZCI6ImFiYyJ9.eyJzdWIiOiJ1MSJ9.c2ln';
  assert.equal(isFirebaseJwtFormat(sampleJwt), true);
  assert.equal(isFirebaseJwtFormat('tok_legacy_123'), false);
  assert.equal(isFirebaseJwtFormat('tok.with.dots'), false);
  assert.equal(isFirebaseJwtFormat('not-a-jwt'), false);

  assert.deepEqual(
    selectAssistantBearerToken({
      firebaseIdToken: sampleJwt,
      contextToken: 'tok_old',
      storedToken: 'tok_older',
    }),
    { token: sampleJwt, source: 'firebase' }
  );

  assert.deepEqual(
    selectAssistantBearerToken({
      firebaseIdToken: null,
      contextToken: 'tok_old',
      storedToken: sampleJwt,
    }),
    { token: sampleJwt, source: 'cached_jwt' }
  );

  assert.deepEqual(
    selectAssistantBearerToken({
      firebaseIdToken: null,
      contextToken: 'tok_old',
      storedToken: null,
    }),
    { token: 'tok_old', source: 'legacy_session' }
  );

  assert.deepEqual(
    selectAssistantBearerToken({
      firebaseIdToken: null,
      contextToken: null,
      storedToken: null,
    }),
    { token: null, source: 'none' }
  );
});

test('verifyFirebaseIdTokenDetailed reports accurate non-sensitive reason codes', async () => {
  assert.equal((await verifyFirebaseIdTokenDetailed('')).reason, 'missing');
  assert.equal((await verifyFirebaseIdTokenDetailed('tok_abc123')).reason, 'not_jwt');

  const toB64Url = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj), 'utf8')
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');

  const badAlgToken = `${toB64Url({ alg: 'HS256', kid: 'k1' })}.${toB64Url({ sub: 'u1' })}.sig`;
  assert.equal((await verifyFirebaseIdTokenDetailed(badAlgToken, 'burmeal-48966')).reason, 'bad_alg');

  const wrongProjToken = `${toB64Url({ alg: 'RS256', kid: 'k1' })}.${toB64Url({
    aud: 'other-proj',
    iss: 'https://securetoken.google.com/other-proj',
    sub: 'u1',
    exp: Math.floor(Date.now() / 1000) + 3600,
    iat: Math.floor(Date.now() / 1000),
  })}.sig`;
  assert.equal((await verifyFirebaseIdTokenDetailed(wrongProjToken, 'burmeal-48966')).reason, 'invalid_project');

  const expiredToken = `${toB64Url({ alg: 'RS256', kid: 'k1' })}.${toB64Url({
    aud: 'burmeal-48966',
    iss: 'https://securetoken.google.com/burmeal-48966',
    sub: 'u1',
    exp: Math.floor(Date.now() / 1000) - 120,
    iat: Math.floor(Date.now() / 1000) - 3720,
  })}.sig`;
  assert.equal((await verifyFirebaseIdTokenDetailed(expiredToken, 'burmeal-48966')).reason, 'expired');
});

test('normalizeSupabaseOriginUrl strips /rest/v1, /storage/v1, quotes, and trailing slashes', () => {
  assert.equal(
    normalizeSupabaseOriginUrl('https://oiyejybkorjvxsispjkg.supabase.co/rest/v1'),
    'https://oiyejybkorjvxsispjkg.supabase.co'
  );
  assert.equal(
    normalizeSupabaseOriginUrl(' "https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/" '),
    'https://oiyejybkorjvxsispjkg.supabase.co'
  );
  assert.equal(
    normalizeSupabaseOriginUrl('https://oiyejybkorjvxsispjkg.supabase.co/'),
    'https://oiyejybkorjvxsispjkg.supabase.co'
  );
  assert.equal(normalizeSupabaseOriginUrl('javascript:alert(1)'), null);
  assert.equal(normalizeSupabaseOriginUrl('not-a-url'), null);
  assert.equal(normalizeSupabaseOriginUrl(''), null);
});

test('sanitizeAssistantUploadFilename falls back to dish stem for Burmese-only filenames', () => {
  assert.equal(sanitizeAssistantUploadFilename('မုန့်ဟင်းခါး.jpg', 'image/jpeg'), 'dish.jpg');
  assert.equal(sanitizeAssistantUploadFilename('မုန့်ဟင်းခါး.PNG', 'image/png'), 'dish.png');
  assert.equal(sanitizeAssistantUploadFilename('Shan Noodle (2).jpeg', 'image/jpeg'), 'shan-noodle-2.jpg');
  assert.equal(sanitizeAssistantUploadFilename('.jpg', 'image/jpeg'), 'dish.jpg');
});

test('shop assistant guide steps, categories, and power tips have unique IDs and complete EN/MY copy', () => {
  assert.equal(SHOP_ASSISTANT_QUICK_STEPS.length, 3);
  const stepNums = new Set<string>();
  for (const step of SHOP_ASSISTANT_QUICK_STEPS) {
    assert.ok(!stepNums.has(step.num), `Duplicate step num: ${step.num}`);
    stepNums.add(step.num);
    assert.ok(step.titleEn.trim() && step.titleMy.trim());
    assert.ok(step.descEn.trim() && step.descMy.trim());
  }

  assert.equal(SHOP_ASSISTANT_GUIDE_CATEGORIES.length, 3);
  const itemIds = new Set<string>();
  for (const cat of SHOP_ASSISTANT_GUIDE_CATEGORIES) {
    assert.ok(cat.labelEn.trim() && cat.labelMy.trim());
    assert.ok(cat.items.length >= 3);
    for (const item of cat.items) {
      assert.ok(!itemIds.has(item.id), `Duplicate guide item ID: ${item.id}`);
      itemIds.add(item.id);
      assert.ok(item.labelEn.trim() && item.labelMy.trim());
      assert.ok(item.hintEn.trim() && item.hintMy.trim());
      assert.ok(item.promptEn.trim() && item.promptMy.trim());
    }
  }

  assert.ok(SHOP_ASSISTANT_POWER_TIPS.length >= 4);
  const tipIds = new Set<string>();
  for (const tip of SHOP_ASSISTANT_POWER_TIPS) {
    assert.ok(!tipIds.has(tip.id), `Duplicate tip ID: ${tip.id}`);
    tipIds.add(tip.id);
    assert.ok(tip.titleEn.trim() && tip.titleMy.trim());
    assert.ok(tip.bodyEn.trim() && tip.bodyMy.trim());
  }
});
