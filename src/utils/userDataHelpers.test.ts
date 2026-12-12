import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeUniqueIds,
  mergeUniqueShops,
  mergeUniqueMenuItems,
  applyFollowStateToShops,
  applySaveStateToMenuItems,
  isShopOpenForPublic,
  buildDisplayedShops,
  buildDisplayedMenuItems,
  filterFollowedShops,
  filterFollowedMenuItems,
  filterSavedMenuItems,
  normalizeNonNegativeCount,
  applyCountDelta,
  applyFollowDeltaToShops,
  applySaveDeltaToMenuItems,
  selectFollowedShopPreviewDishes,
} from './userDataHelpers.ts';
import { MenuItem, Shop } from '../types';

const shops: Shop[] = [
  {
    id: 'shop_mm_1',
    ownerId: 'o1',
    name: 'Yangon Kitchen',
    bio: 'Curries',
    coverImage: '/c1.jpg',
    avatarImage: '/a1.jpg',
    status: 'APPROVED',
    cuisineType: 'Burmese',
    locationArea: 'Yangon',
    country: 'Myanmar',
    createdAt: '2026-01-01T00:00:00.000Z',
    isFollowed: true,
  },
  {
    id: 'shop_jp_1',
    ownerId: 'o2',
    name: 'Tokyo Yangon Diner',
    bio: 'Mohinga',
    coverImage: '/c2.jpg',
    avatarImage: '/a2.jpg',
    status: 'APPROVED',
    cuisineType: 'Burmese',
    locationArea: 'Tokyo',
    country: 'Japan',
    createdAt: '2026-01-01T00:00:00.000Z',
    isFollowed: false,
  },
];

const items: MenuItem[] = [
  {
    id: 'item_1',
    shopId: 'shop_mm_1',
    shopName: 'Yangon Kitchen',
    title: 'Catfish Mohinga',
    description: 'Traditional noodle soup',
    image: '/m1.jpg',
    price: 5000,
    category: 'Noodles & Broth',
    menuType: 'SPECIAL',
    isVegetarian: false,
    isHalal: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    isSaved: true,
  },
  {
    id: 'item_2',
    shopId: 'shop_jp_1',
    shopName: 'Tokyo Yangon Diner',
    title: 'Tea Leaf Salad',
    description: 'Fresh laphet',
    image: '/m2.jpg',
    price: 1100,
    category: 'Salads & Snacks',
    menuType: 'PERMANENT',
    isVegetarian: true,
    isHalal: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    isSaved: false,
  },
];

test('mergeUniqueIds combines and deduplicates IDs cleanly', () => {
  assert.deepEqual(mergeUniqueIds(['a', 'b'], ['b', 'c'], undefined, ['']), ['a', 'b', 'c']);
});

test('mergeUniqueShops and mergeUniqueMenuItems deduplicate across backend and Firestore caches', () => {
  const mergedShops = mergeUniqueShops(shops, [{ ...shops[1], name: 'Tokyo Updated' }]);
  assert.equal(mergedShops.length, 2);
  assert.equal(mergedShops[1].name, 'Tokyo Updated');

  const mergedItems = mergeUniqueMenuItems(items, [{ ...items[0], price: 5500 }]);
  assert.equal(mergedItems.length, 2);
  assert.equal(mergedItems[0].price, 5500);
});

test('applyFollowStateToShops and filterFollowedShops reflect authoritative follow state including unfollows', () => {
  const followedSet = new Set(['shop_jp_1']);
  const updated = applyFollowStateToShops(shops, followedSet);
  assert.equal(updated[0].isFollowed, false);
  assert.equal(updated[1].isFollowed, true);

  const followedOnly = filterFollowedShops(shops, followedSet);
  assert.equal(followedOnly.length, 1);
  assert.equal(followedOnly[0].id, 'shop_jp_1');
  assert.equal(followedOnly[0].isFollowed, true);
});

test('buildDisplayedShops and buildDisplayedMenuItems include Firestore-only shops and dishes matching active region', () => {
  const fsShops: Shop[] = [
    {
      id: 'shop_us_fs',
      ownerId: 'uid_us',
      name: 'Little Myanmar',
      bio: 'Authentic food',
      coverImage: '/c3.jpg',
      avatarImage: '/a3.jpg',
      status: 'APPROVED',
      cuisineType: 'Burmese',
      locationArea: 'Indianapolis, IN',
      city: 'Indianapolis',
      region: 'Indiana ',
      country: 'United States',
      createdAt: '2026-02-01T00:00:00.000Z',
    },
  ];
  const fsItems: MenuItem[] = [
    {
      id: 'item_us_fs_1',
      shopId: 'shop_us_fs',
      shopName: 'Little Myanmar',
      shopCountry: 'United States',
      shopRegion: 'Indiana ',
      shopCity: 'Indianapolis',
      title: 'Nan Gyi Thoke',
      description: 'Thick noodle salad',
      image: '/n1.jpg',
      price: 10,
      category: 'Noodles & Broth',
      menuType: 'WEEKLY',
      isVegetarian: false,
      isHalal: false,
      createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    },
  ];

  const displayedUsShops = buildDisplayedShops([], fsShops, new Set(['shop_us_fs']), {
    country: 'United States',
    regionId: 'US-ALL',
  });
  assert.equal(displayedUsShops.length, 1);
  assert.equal(displayedUsShops[0].id, 'shop_us_fs');
  assert.equal(displayedUsShops[0].isFollowed, true);

  const displayedMmShops = buildDisplayedShops([shops[0]], fsShops, new Set(), {
    country: 'Myanmar',
    regionId: 'MM-ALL',
  });
  assert.equal(displayedMmShops.length, 1);
  assert.equal(displayedMmShops[0].id, 'shop_mm_1');

  const displayedUsItems = buildDisplayedMenuItems([], fsItems, fsShops, new Set(['item_us_fs_1']), {
    country: 'United States',
    regionId: 'US-ALL',
  });
  assert.equal(displayedUsItems.length, 1);
  assert.equal(displayedUsItems[0].id, 'item_us_fs_1');
  assert.equal(displayedUsItems[0].isSaved, true);
});

test('filterFollowedMenuItems strictly includes followed shops and respects dietary/search/GROCERY filters', () => {
  const followedSet = new Set(['shop_jp_1']);
  const savedSet = new Set(['item_2']);
  const groceryFollowedItem: MenuItem = {
    id: 'item_grocery_1',
    shopId: 'shop_jp_1',
    shopName: 'Tokyo Yangon Diner',
    title: 'Fried Garlic Oil Bottle',
    description: 'Fragrant Burmese Pantry staple',
    image: '/g1.jpg',
    price: 850,
    category: 'Sauces, Pastes & Oils',
    menuType: 'GROCERY',
    unitLabel: '250ml bottle',
    stockStatus: 'IN_STOCK',
    isVegetarian: true,
    isHalal: true,
    createdAt: '2026-01-02T00:00:00.000Z',
  };
  const allItemsWithGrocery = [...items, groceryFollowedItem];

  const feedAll = filterFollowedMenuItems(allItemsWithGrocery, followedSet, savedSet, { menuType: 'ALL' });
  assert.deepEqual(
    feedAll.map((i) => i.id),
    ['item_2', 'item_grocery_1']
  );

  const feedGrocery = filterFollowedMenuItems(allItemsWithGrocery, followedSet, savedSet, { menuType: 'GROCERY' });
  assert.deepEqual(
    feedGrocery.map((i) => i.id),
    ['item_grocery_1']
  );

  const feedByUnit = filterFollowedMenuItems(allItemsWithGrocery, followedSet, savedSet, { query: '250ml bottle' });
  assert.deepEqual(
    feedByUnit.map((i) => i.id),
    ['item_grocery_1']
  );

  const emptyFeed = filterFollowedMenuItems(allItemsWithGrocery, followedSet, savedSet, { isVegetarian: true, query: 'mohinga' });
  assert.equal(emptyFeed.length, 0);
});

test('applySaveStateToMenuItems and filterSavedMenuItems preserve saved items and support unsaving cleanly', () => {
  const savedSet = new Set(['item_2']);
  const updated = applySaveStateToMenuItems(items, savedSet);
  assert.equal(updated[0].isSaved, false);
  assert.equal(updated[1].isSaved, true);

  const savedList = filterSavedMenuItems(items, savedSet, shops);
  assert.equal(savedList.length, 1);
  assert.equal(savedList[0].id, 'item_2');
  assert.equal(savedList[0].shopCountry, 'Japan');
  assert.equal(savedList[0].isSaved, true);
});

test('buildDisplayedShops and buildDisplayedMenuItems exclude legacy seeded mock shops and dishes', () => {
  const mixedShops: Shop[] = [
    {
      ...shops[0],
      id: 'shop_04',
      name: 'Siam Burmese Street Food & Sweets',
      country: 'Thailand',
    },
    {
      ...shops[0],
      id: 'shop_1794666546622_3j0y',
      name: 'Little Myanmar',
      country: 'United States',
    },
  ];
  const usShops = buildDisplayedShops([], mixedShops, new Set(), {
    country: 'United States',
    regionId: 'US-ALL',
  });
  assert.equal(usShops.length, 1);
  assert.equal(usShops[0].id, 'shop_1794666546622_3j0y');

  const thBackendShops = buildDisplayedShops([mixedShops[0]], [], new Set(), {
    country: 'Thailand',
    regionId: 'TH-ALL',
  });
  assert.equal(thBackendShops.length, 0);

  const thFsShops = buildDisplayedShops([], mixedShops, new Set(), {
    country: 'Thailand',
    regionId: 'TH-ALL',
  });
  assert.equal(thFsShops.length, 0);

  const mixedItems: MenuItem[] = [
    { ...items[0], id: 'item_shop_04_1', shopId: 'shop_04', shopCountry: 'Thailand' },
    {
      ...items[0],
      id: 'item_1794668262639',
      shopId: 'shop_1794666546622_3j0y',
      shopCountry: 'United States',
    },
  ];
  const visibleItems = buildDisplayedMenuItems(mixedItems, [], mixedShops, new Set(), {});
  assert.equal(visibleItems.length, 1);
  assert.equal(visibleItems[0].id, 'item_1794668262639');
});

test('isShopOpenForPublic treats undefined/true as open and false as hidden', () => {
  assert.equal(isShopOpenForPublic(undefined), true);
  assert.equal(isShopOpenForPublic(null), true);
  assert.equal(isShopOpenForPublic({ isOpen: undefined }), true);
  assert.equal(isShopOpenForPublic({ isOpen: true }), true);
  assert.equal(isShopOpenForPublic({ isOpen: false }), false);
});

test('hides closed shops and all of their items from public, followed, and saved feeds until reopened', () => {
  const closedMmShop: Shop = { ...shops[0], isOpen: false };
  const openJpShop: Shop = { ...shops[1], isOpen: true };

  // Even if SQLite returns stale open copy while Firestore has isOpen: false, Firestore wins and hides the shop
  const publicShops = buildDisplayedShops([shops[0], shops[1]], [closedMmShop, openJpShop], new Set(['shop_mm_1']), {
    country: 'Myanmar',
    regionId: 'MM-ALL',
  });
  assert.equal(publicShops.length, 0);

  const allShopsWithClosed = [closedMmShop, openJpShop];

  // Items belonging to closed shops are hidden from both Discover feed and shop detail queries
  const publicItems = buildDisplayedMenuItems(items, [], allShopsWithClosed, new Set(['item_1']), {});
  assert.deepEqual(publicItems.map((i) => i.id), ['item_2']);

  const closedShopDetailItems = buildDisplayedMenuItems(items, [], allShopsWithClosed, new Set(['item_1']), {
    shopId: 'shop_mm_1',
  });
  assert.equal(closedShopDetailItems.length, 0);

  // Followed Shops & Followed Dishes Feed exclude closed shops and their dishes
  const followedIds = new Set(['shop_mm_1', 'shop_jp_1']);
  const savedIds = new Set(['item_1', 'item_2']);

  const followedShops = filterFollowedShops(allShopsWithClosed, followedIds);
  assert.deepEqual(followedShops.map((s) => s.id), ['shop_jp_1']);

  const followedDishes = filterFollowedMenuItems(items, followedIds, savedIds, {}, allShopsWithClosed);
  assert.deepEqual(followedDishes.map((i) => i.id), ['item_2']);

  // Saved Items also exclude items belonging to closed shops without losing the bookmark
  const savedDishes = filterSavedMenuItems(items, savedIds, allShopsWithClosed);
  assert.deepEqual(savedDishes.map((i) => i.id), ['item_2']);

  // Once the shop owner toggles isOpen back to true, both shop and its items/saves/follows reappear
  const reopenedShops = [{ ...shops[0], isOpen: true }, openJpShop];
  assert.deepEqual(
    buildDisplayedShops([shops[0]], reopenedShops, followedIds, { country: 'Myanmar', regionId: 'MM-ALL' }).map((s) => s.id),
    ['shop_mm_1']
  );
  assert.deepEqual(
    buildDisplayedMenuItems(items, [], reopenedShops, savedIds, {}).map((i) => i.id),
    ['item_1', 'item_2']
  );
  assert.deepEqual(filterFollowedShops(reopenedShops, followedIds).map((s) => s.id), ['shop_mm_1', 'shop_jp_1']);
  assert.deepEqual(filterSavedMenuItems(items, savedIds, reopenedShops).map((i) => i.id), ['item_1', 'item_2']);
});

test('excludes expired (>48h) WEEKLY items from discover, shop count, following, and saved feeds while preserving PERMANENT/GROCERY', () => {
  const nowMs = Date.parse('2026-12-05T12:00:00.000Z');
  const activeWeekly: MenuItem = {
    ...items[1],
    id: 'w_active',
    shopId: 'shop_jp_1',
    menuType: 'WEEKLY',
    createdAt: '2026-12-04T12:00:00.000Z',
    expiresAt: '2026-12-06T12:00:00.000Z',
  };
  const expiredWeekly: MenuItem = {
    ...items[1],
    id: 'w_expired',
    shopId: 'shop_jp_1',
    menuType: 'WEEKLY',
    createdAt: '2026-12-02T00:00:00.000Z',
    expiresAt: '2026-12-04T00:00:00.000Z',
  };
  const oldRegular: MenuItem = {
    ...items[1],
    id: 'reg_old',
    shopId: 'shop_jp_1',
    menuType: 'PERMANENT',
    createdAt: '2025-01-01T00:00:00.000Z',
  };

  const pool = [activeWeekly, expiredWeekly, oldRegular];
  const openShops = [shops[0], { ...shops[1], isOpen: true }];
  const savedSet = new Set(['w_active', 'w_expired', 'reg_old']);
  const followedSet = new Set(['shop_jp_1']);

  const displayed = buildDisplayedMenuItems(pool, [], openShops, savedSet, { nowMs });
  assert.deepEqual(displayed.map((i) => i.id), ['w_active', 'reg_old']);

  const shopList = buildDisplayedShops(
    [openShops[1]],
    [],
    followedSet,
    { country: 'Japan', regionId: 'JP-ALL' },
    pool,
    nowMs
  );
  assert.equal(shopList[0].itemCount, 2);

  const followedFeed = filterFollowedMenuItems(pool, followedSet, savedSet, { menuType: 'ALL', nowMs }, openShops);
  assert.deepEqual(followedFeed.map((i) => i.id), ['w_active', 'reg_old']);

  const savedFeed = filterSavedMenuItems(pool, savedSet, openShops, nowMs);
  assert.deepEqual(savedFeed.map((i) => i.id), ['w_active', 'reg_old']);
});

test('buildDisplayedShops sorts shops alphabetically by name regardless of input order', () => {
  const unorderedNames = [
    'Zay Yar Kitchen',
    'bago Kitchen',
    '  Ava Burmese Cafe',
    'Mandalay House',
    'Shop 10',
    'Shop 2',
    'Golden Land',
    'Chindwin Kitchen',
    'Irrawaddy Bites',
    'Kayin Home Food',
    'Delta Flavors',
    'Yangon Tea House',
  ];
  const unorderedShops: Shop[] = unorderedNames.map((name, idx) => ({
    ...shops[0],
    id: `shop_custom_${idx}`,
    name,
    country: 'United States',
    region: 'California',
    isOpen: true,
    status: 'APPROVED',
  }));

  const displayed = buildDisplayedShops(unorderedShops, [], new Set(), {
    country: 'United States',
    regionId: 'US-ALL',
  });

  assert.deepEqual(
    displayed.map((s) => s.name.trim()),
    [
      'Ava Burmese Cafe',
      'bago Kitchen',
      'Chindwin Kitchen',
      'Delta Flavors',
      'Golden Land',
      'Irrawaddy Bites',
      'Kayin Home Food',
      'Mandalay House',
      'Shop 2',
      'Shop 10',
      'Yangon Tea House',
      'Zay Yar Kitchen',
    ]
  );
  // First 10 shops shown initially; remaining 2 loaded on scroll
  assert.equal(displayed.slice(0, 10).length, 10);
  assert.equal(displayed.slice(0, 10)[0].name.trim(), 'Ava Burmese Cafe');
  assert.equal(displayed.slice(0, 10)[9].name.trim(), 'Shop 10');
});

test('mergeUniqueShops preserves backend followerCount when Firestore shop record omits followerCount', () => {
  const backendShop: Shop = { ...shops[0], followerCount: 14 };
  const firestoreShopWithoutCount: Shop = { ...shops[0], name: 'Updated Kitchen' };
  delete (firestoreShopWithoutCount as any).followerCount;

  const merged = mergeUniqueShops([backendShop], [firestoreShopWithoutCount]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].name, 'Updated Kitchen');
  assert.equal(merged[0].followerCount, 14);

  const firestoreShopWithCount: Shop = { ...shops[0], followerCount: 19 };
  const mergedWithCount = mergeUniqueShops([backendShop], [firestoreShopWithCount]);
  assert.equal(mergedWithCount[0].followerCount, 19);
});

test('mergeUniqueMenuItems preserves backend saveCount when Firestore item omits saveCount', () => {
  const backendItem: MenuItem = { ...items[0], saveCount: 7 };
  const firestoreItemWithoutCount: MenuItem = { ...items[0], title: 'Updated Mohinga' };
  delete (firestoreItemWithoutCount as any).saveCount;

  const merged = mergeUniqueMenuItems([backendItem], [firestoreItemWithoutCount]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].title, 'Updated Mohinga');
  assert.equal(merged[0].saveCount, 7);

  const firestoreItemWithCount: MenuItem = { ...items[0], saveCount: 11 };
  const mergedWithCount = mergeUniqueMenuItems([backendItem], [firestoreItemWithCount]);
  assert.equal(mergedWithCount[0].saveCount, 11);
});

test('normalizeNonNegativeCount, applyCountDelta, applyFollowDeltaToShops, and applySaveDeltaToMenuItems handle optimistic counts safely', () => {
  assert.equal(normalizeNonNegativeCount(undefined, 0), 0);
  assert.equal(normalizeNonNegativeCount(-5, 0), 0);
  assert.equal(normalizeNonNegativeCount(4.9, 0), 4);
  assert.equal(applyCountDelta(0, -1), 0);
  assert.equal(applyCountDelta(3, 1), 4);
  assert.equal(applyCountDelta(undefined, 1), 1);

  const followed = applyFollowDeltaToShops(
    [{ ...shops[0], followerCount: 2, isFollowed: false }, { ...shops[1], followerCount: 5 }],
    'shop_mm_1',
    true
  );
  assert.equal(followed[0].isFollowed, true);
  assert.equal(followed[0].followerCount, 3);
  assert.equal(followed[1].followerCount, 5);

  const unfollowedAuthoritative = applyFollowDeltaToShops(followed, 'shop_mm_1', false, 1);
  assert.equal(unfollowedAuthoritative[0].isFollowed, false);
  assert.equal(unfollowedAuthoritative[0].followerCount, 1);

  const saved = applySaveDeltaToMenuItems(
    [{ ...items[0], saveCount: 0, isSaved: false }, { ...items[1], saveCount: 9 }],
    'item_1',
    true
  );
  assert.equal(saved[0].isSaved, true);
  assert.equal(saved[0].saveCount, 1);
  assert.equal(saved[1].saveCount, 9);

  const unsavedAtZero = applySaveDeltaToMenuItems([{ ...items[0], saveCount: 0, isSaved: true }], 'item_1', false);
  assert.equal(unsavedAtZero[0].isSaved, false);
  assert.equal(unsavedAtZero[0].saveCount, 0);
});

test('mergeUniqueShops and mergeUniqueMenuItems clamp negative followerCount and saveCount on first insertion', () => {
  const negativeShop: Shop = { ...shops[0], followerCount: -3 };
  const mergedShops = mergeUniqueShops([negativeShop], []);
  assert.equal(mergedShops[0].followerCount, 0);

  const negativeItem: MenuItem = { ...items[0], saveCount: -2 };
  const mergedItems = mergeUniqueMenuItems([negativeItem], []);
  assert.equal(mergedItems[0].saveCount, 0);
});

test('selectFollowedShopPreviewDishes prioritizes Weekly Menu first and falls back to Regular Menu', () => {
  const shopPool: MenuItem[] = [
    {
      ...items[1],
      id: 'g_old',
      shopId: 'shop_x',
      title: 'Grocery Oil',
      menuType: 'GROCERY',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      ...items[1],
      id: 'reg_1',
      shopId: 'shop_x',
      title: 'Regular Mohinga',
      menuType: 'PERMANENT',
      createdAt: '2026-01-02T00:00:00.000Z',
    },
    {
      ...items[1],
      id: 'reg_2',
      shopId: 'shop_x',
      title: 'Regular Coconut Noodles',
      menuType: 'PERMANENT',
      createdAt: '2026-01-03T00:00:00.000Z',
    },
    {
      ...items[1],
      id: 'reg_3',
      shopId: 'shop_x',
      title: 'Regular Biryani',
      menuType: 'PERMANENT',
      createdAt: '2026-01-04T00:00:00.000Z',
    },
    {
      ...items[1],
      id: 'wk_1',
      shopId: 'shop_x',
      title: 'Weekly Shan Noodles',
      menuType: 'WEEKLY',
      createdAt: '2026-01-05T00:00:00.000Z',
    },
    {
      ...items[1],
      id: 'other_shop',
      shopId: 'shop_other',
      title: 'Other Shop Weekly',
      menuType: 'WEEKLY',
      createdAt: '2026-01-06T00:00:00.000Z',
    },
  ];

  // 1 Weekly + 3 Regular + 1 Grocery -> Weekly first, then newest 2 Regular
  const partialWeekly = selectFollowedShopPreviewDishes(shopPool, 'shop_x', 3);
  assert.equal(partialWeekly.totalCount, 5);
  assert.deepEqual(
    partialWeekly.previewDishes.map((d) => d.id),
    ['wk_1', 'reg_3', 'reg_2']
  );

  // 3+ Weekly items -> all 3 preview slots are Weekly (newest first)
  const manyWeeklyPool: MenuItem[] = [
    ...shopPool,
    { ...items[1], id: 'wk_2', shopId: 'shop_x', menuType: 'WEEKLY', createdAt: '2026-01-07T00:00:00.000Z' },
    { ...items[1], id: 'wk_3', shopId: 'shop_x', menuType: 'WEEKLY', createdAt: '2026-01-08T00:00:00.000Z' },
    { ...items[1], id: 'wk_4', shopId: 'shop_x', menuType: 'WEEKLY', createdAt: '2026-01-09T00:00:00.000Z' },
  ];
  const fullWeekly = selectFollowedShopPreviewDishes(manyWeeklyPool, 'shop_x', 3);
  assert.deepEqual(
    fullWeekly.previewDishes.map((d) => d.id),
    ['wk_4', 'wk_3', 'wk_2']
  );

  // 0 Weekly items -> shows Regular Menu (never pushed behind Grocery)
  const noWeeklyPool = shopPool.filter((d) => d.menuType !== 'WEEKLY');
  const regularFallback = selectFollowedShopPreviewDishes(noWeeklyPool, 'shop_x', 3);
  assert.equal(regularFallback.totalCount, 4);
  assert.deepEqual(
    regularFallback.previewDishes.map((d) => d.id),
    ['reg_3', 'reg_2', 'reg_1']
  );

  // 0 Weekly and 0 Regular -> falls back to remaining active items (e.g. Grocery)
  const groceryOnlyPool = shopPool.filter((d) => d.menuType === 'GROCERY');
  const groceryFallback = selectFollowedShopPreviewDishes(groceryOnlyPool, 'shop_x', 3);
  assert.deepEqual(
    groceryFallback.previewDishes.map((d) => d.id),
    ['g_old']
  );

  // Empty shop
  const emptyResult = selectFollowedShopPreviewDishes(shopPool, 'missing_shop', 3);
  assert.equal(emptyResult.totalCount, 0);
  assert.deepEqual(emptyResult.previewDishes, []);
});




