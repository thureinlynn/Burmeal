import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SHOP_SERVICE_BADGES,
  getShopServiceBadgeLabel,
  normalizeShopServiceBadges,
  serializeShopServiceBadges,
  toggleShopServiceBadge,
} from './shopServiceBadges';

test('SHOP_SERVICE_BADGES defines all 8 requested shop services in display order', () => {
  assert.deepEqual(
    SHOP_SERVICE_BADGES.map((b) => b.id),
    [
      'ONLINE_ORDER',
      'DELIVERY',
      'RESERVATION',
      'PHYSICAL_SHOP',
      'TAKE_OUT',
      'CATERING',
      'WOMEN_OPERATE',
      'GROCERY',
    ]
  );
});

test('normalizeShopServiceBadges parses arrays and JSON strings in canonical order', () => {
  assert.deepEqual(
    normalizeShopServiceBadges(['GROCERY', 'ONLINE_ORDER', 'ONLINE_ORDER', 'UNKNOWN']),
    ['ONLINE_ORDER', 'GROCERY']
  );
  assert.deepEqual(
    normalizeShopServiceBadges('["WOMEN_OPERATE","DELIVERY","CATERING"]'),
    ['DELIVERY', 'CATERING', 'WOMEN_OPERATE']
  );
  assert.deepEqual(normalizeShopServiceBadges('online order, deliery, take-out'), [
    'ONLINE_ORDER',
    'DELIVERY',
    'TAKE_OUT',
  ]);
  assert.deepEqual(normalizeShopServiceBadges(null), []);
  assert.deepEqual(normalizeShopServiceBadges('invalid-json'), []);
});

test('serializeShopServiceBadges produces normalized JSON string', () => {
  assert.equal(
    serializeShopServiceBadges(['RESERVATION', 'ONLINE_ORDER']),
    '["ONLINE_ORDER","RESERVATION"]'
  );
  assert.equal(serializeShopServiceBadges(undefined), '[]');
});

test('toggleShopServiceBadge adds and removes badges cleanly in canonical order', () => {
  const added = toggleShopServiceBadge(['GROCERY'], 'DELIVERY');
  assert.deepEqual(added, ['DELIVERY', 'GROCERY']);

  const removed = toggleShopServiceBadge(added, 'DELIVERY');
  assert.deepEqual(removed, ['GROCERY']);
});

test('getShopServiceBadgeLabel returns English and Burmese translations', () => {
  assert.equal(getShopServiceBadgeLabel('ONLINE_ORDER', 'en'), 'Online Order');
  assert.equal(getShopServiceBadgeLabel('WOMEN_OPERATE', 'en'), 'Women Operate');
  assert.equal(getShopServiceBadgeLabel('WOMEN_OPERATE', 'my'), 'အမျိုးသမီး ဦးစီးလုပ်ကိုင်သည်');
});
