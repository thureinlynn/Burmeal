import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_PROFILE_PREVIEW_ITEMS,
  validateDisplayName,
  capProfilePreviewList,
  hasMoreProfilePreviewItems,
  filterProfileFollowedShops,
  filterProfileSavedItems,
  loadProfileActivities,
  recordProfileActivity,
  buildCompactActivityFeed,
  formatCompactActivityTime,
  StorageLike,
} from './profileHelpers';
import type { MenuItem, Shop } from '../types';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

function makeShop(id: string, name: string, area = 'Yangon', cuisine = 'Burmese'): Shop {
  return {
    id,
    ownerId: `owner_${id}`,
    name,
    bio: '',
    coverImage: '',
    avatarImage: '',
    status: 'APPROVED',
    cuisineType: cuisine,
    locationArea: area,
    createdAt: '2026-12-01T00:00:00.000Z',
  };
}

function makeItem(id: string, title: string, shopName = 'Kitchen'): MenuItem {
  return {
    id,
    shopId: `shop_${id}`,
    shopName,
    title,
    description: `${title} description`,
    price: 5000,
    menuType: 'PERMANENT',
    category: 'Rice & Main Dishes',
    image: '',
    availableDays: ['Everyday'],
    isVegetarian: false,
    isHalal: false,
    createdAt: '2026-12-01T00:00:00.000Z',
  };
}

test('validateDisplayName rejects blank, single-char, and oversized names cleanly', () => {
  assert.equal(validateDisplayName('   ').valid, false);
  assert.match(validateDisplayName('').error || '', /empty/i);
  assert.equal(validateDisplayName('A').valid, false);
  assert.match(validateDisplayName('A').error || '', /at least 2/i);
  assert.equal(validateDisplayName('X'.repeat(61)).valid, false);
  assert.match(validateDisplayName('X'.repeat(61)).error || '', /60/);

  const ok = validateDisplayName('  Su   Hlaing  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.trimmed, 'Su Hlaing');
});

test('capProfilePreviewList caps preview lists to max 5 items and reports overflow', () => {
  const sevenShops = Array.from({ length: 7 }, (_, i) => makeShop(`s${i}`, `Shop ${i}`));
  const capped = capProfilePreviewList(sevenShops);
  assert.equal(MAX_PROFILE_PREVIEW_ITEMS, 5);
  assert.equal(capped.length, 5);
  assert.equal(capped[4].id, 's4');
  assert.equal(hasMoreProfilePreviewItems(sevenShops.length), true);
  assert.equal(hasMoreProfilePreviewItems(5), false);
});

test('filterProfileFollowedShops and filterProfileSavedItems match across relevant fields', () => {
  const shops = [
    makeShop('s1', 'Golden Mandalay Kitchen', 'Pratunam, Bangkok', 'Shan Noodles'),
    makeShop('s2', 'Inle Tea House', 'Yangon', 'Tea & Snacks'),
  ];
  assert.equal(filterProfileFollowedShops(shops, 'shan').length, 1);
  assert.equal(filterProfileFollowedShops(shops, 'bangkok')[0].id, 's1');
  assert.equal(filterProfileFollowedShops(shops, '').length, 2);

  const items = [
    makeItem('i1', 'Mohinga', 'Yangon Kitchen'),
    makeItem('i2', 'Laphet Thoke', 'Inle Cafe'),
  ];
  assert.equal(filterProfileSavedItems(items, 'laphet').length, 1);
  assert.equal(filterProfileSavedItems(items, 'yangon')[0].id, 'i1');
});

test('recordProfileActivity persists newest-first and caps storage list cleanly', () => {
  const storage = createMemoryStorage();
  for (let i = 0; i < 15; i += 1) {
    recordProfileActivity(storage, 'u1', {
      type: 'saved_item',
      label: `Saved Dish ${i}`,
      targetId: `item_${i}`,
      createdAt: new Date(1700000000000 + i * 5000).toISOString(),
    });
  }
  const loaded = loadProfileActivities(storage, 'u1');
  assert.equal(loaded.length, 12);
  assert.equal(loaded[0].label, 'Saved Dish 14');
});

test('buildCompactActivityFeed stays empty when zero activity and zero saved/followed items', () => {
  const emptyFeed = buildCompactActivityFeed({
    storedActivities: [],
    followedShops: [],
    savedItems: [],
  });
  assert.deepEqual(emptyFeed, []);

  const derivedFeed = buildCompactActivityFeed({
    storedActivities: [],
    followedShops: [makeShop('s1', 'Shwe Kitchen')],
    savedItems: [makeItem('i1', 'Ohn No Khao Swe', 'Shwe Kitchen')],
  });
  assert.equal(derivedFeed.length, 2);
  assert.equal(derivedFeed[0].type, 'saved_item');
  assert.equal(derivedFeed[1].type, 'followed_shop');
});

test('formatCompactActivityTime formats relative minutes, hours, and days cleanly', () => {
  const now = new Date('2026-12-10T10:00:00.000Z').getTime();
  assert.equal(formatCompactActivityTime('2026-12-10T09:59:45.000Z', now), 'Just now');
  assert.equal(formatCompactActivityTime('2026-12-10T09:45:00.000Z', now), '15m ago');
  assert.equal(formatCompactActivityTime('2026-12-10T07:00:00.000Z', now), '3h ago');
  assert.equal(formatCompactActivityTime('2026-12-08T10:00:00.000Z', now), '2d ago');
});
