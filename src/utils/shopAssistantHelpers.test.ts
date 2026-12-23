import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAssistantMenuUploadPath,
  formatShopChangeFieldLabel,
  matchShopMenuItemByNameOrId,
  normalizeAssistantChatHistory,
  normalizeAvailableDays,
  normalizeCategoryInput,
  normalizeMenuTypeInput,
  sanitizeAssistantUploadFilename,
  sanitizeMenuItemAddArgs,
  sanitizeMenuItemUpdateArgs,
  sanitizeShopUpdateArgs,
  shouldExecuteDelete,
  validateShopAssistantImageUrl,
} from './shopAssistantHelpers';
import { parseAssistantBase64Image } from '../server/assistantUploadHelpers';
import { looksLikeJwt, verifyFirebaseIdToken } from '../server/firebaseAuthVerify';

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
  assert.equal(sanitizeAssistantUploadFilename('../../evil/Mohinga Photo!.PNG', 'image/png'), 'mohinga-photo-.png');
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

