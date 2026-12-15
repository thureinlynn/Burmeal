import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SHOP_DELETE_PHRASE,
  buildShopDeletionSummary,
  classifyShopDeleteApiResponse,
  collectDeletableShopMediaPaths,
  filterOutDeletedShopEntities,
  filterOutDeletedShopScopedItems,
  getShopDeletionConfirmationPhrase,
  matchesShopDeletionConfirmation,
} from './shopAccountDeletionHelpers';
import type { DailySpecialPost, MenuItem, Shop } from '../types';

const SAMPLE_SHOP: Shop = {
  id: 'shop_abc',
  ownerId: 'usr_owner_abc',
  ownerEmail: 'owner@example.com',
  name: 'Golden Lotus Kitchen',
  bio: 'Authentic Burmese dishes',
  coverImage:
    'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/public/cover-shop_abc-170000.jpg',
  avatarImage:
    'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/public/usr_owner_abc-170001.png',
  profileImageUrl:
    'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/public/usr_owner_abc-170001.png',
  status: 'APPROVED',
  cuisineType: 'Traditional Burmese Cuisine',
  locationArea: 'Sanchaung',
  createdAt: '2026-01-01T00:00:00.000Z',
};

const SAMPLE_ITEMS: MenuItem[] = [
  {
    id: 'item_1',
    shopId: 'shop_abc',
    title: 'Mohinga',
    description: 'Fish broth noodles',
    image:
      'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/public/menu-item-shop_abc-170002.jpg',
    imageStoragePath: 'public/menu-item-shop_abc-170002.jpg',
    price: 5,
    category: 'Noodles & Broth',
    menuType: 'WEEKLY',
    isVegetarian: false,
    isHalal: false,
    createdAt: '2026-01-02T00:00:00.000Z',
  },
  {
    id: 'item_other_shop',
    shopId: 'shop_xyz',
    title: 'Shan Noodles',
    description: 'Other shop dish',
    image:
      'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/public/menu-item-shop_xyz-170099.jpg',
    price: 6,
    category: 'Noodles & Broth',
    menuType: 'PERMANENT',
    isVegetarian: false,
    isHalal: false,
    createdAt: '2026-01-02T00:00:00.000Z',
  },
];

const SAMPLE_SPECIALS: DailySpecialPost[] = [
  {
    id: 'dsp_1',
    shopId: 'shop_abc',
    shopName: 'Golden Lotus Kitchen',
    title: 'Fresh Tea Leaf Salad',
    post: 'Available until 6 PM',
    image:
      'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/public/daily-special-shop_abc-170003.webp',
    imageStoragePath: 'public/daily-special-shop_abc-170003.webp',
    createdAt: '2026-01-03T00:00:00.000Z',
    expiresAt: '2026-01-05T00:00:00.000Z',
  },
];

test('getShopDeletionConfirmationPhrase returns normalized shop name or DELETE fallback', () => {
  assert.equal(getShopDeletionConfirmationPhrase('  Golden   Lotus Kitchen '), 'Golden Lotus Kitchen');
  assert.equal(getShopDeletionConfirmationPhrase('   '), DEFAULT_SHOP_DELETE_PHRASE);
  assert.equal(getShopDeletionConfirmationPhrase(null), DEFAULT_SHOP_DELETE_PHRASE);
});

test('matchesShopDeletionConfirmation matches trimmed, collapsed, case-insensitive shop name', () => {
  assert.equal(matchesShopDeletionConfirmation('Golden Lotus Kitchen', 'Golden Lotus Kitchen'), true);
  assert.equal(matchesShopDeletionConfirmation('  golden   lotus kitchen ', 'Golden Lotus Kitchen'), true);
  assert.equal(matchesShopDeletionConfirmation('Golden Lotus', 'Golden Lotus Kitchen'), false);
  assert.equal(matchesShopDeletionConfirmation('', 'Golden Lotus Kitchen'), false);
  assert.equal(matchesShopDeletionConfirmation('delete', ''), true);
});

test('collectDeletableShopMediaPaths collects unique shop/menu/special Supabase paths while protecting regional covers', () => {
  const paths = collectDeletableShopMediaPaths({
    shop: SAMPLE_SHOP,
    menuItems: SAMPLE_ITEMS,
    dailySpecialPosts: SAMPLE_SPECIALS,
  });

  assert.deepEqual(paths, [
    'public/cover-shop_abc-170000.jpg',
    'public/usr_owner_abc-170001.png',
    'public/menu-item-shop_abc-170002.jpg',
    'public/daily-special-shop_abc-170003.webp',
  ]);

  const regionalProtected = collectDeletableShopMediaPaths({
    shop: {
      id: 'shop_regional',
      coverImage:
        'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/regional-covers/country_cover_vn_1797177198489.jpg',
      avatarImage: 'https://api.dicebear.com/7.x/identicon/svg?seed=shop_regional',
    },
    menuItems: [],
    dailySpecialPosts: [],
  });
  assert.deepEqual(regionalProtected, []);
});

test('buildShopDeletionSummary counts scoped items, specials, and uploaded media', () => {
  const summary = buildShopDeletionSummary({
    shop: SAMPLE_SHOP,
    menuItems: SAMPLE_ITEMS,
    dailySpecialPosts: SAMPLE_SPECIALS,
  });

  assert.deepEqual(summary, {
    menuItemCount: 1,
    dailySpecialCount: 1,
    uploadedMediaCount: 4,
  });
});

test('filterOutDeletedShopEntities and filterOutDeletedShopScopedItems strip only deleted shop records', () => {
  const remainingShops = filterOutDeletedShopEntities(
    [SAMPLE_SHOP, { ...SAMPLE_SHOP, id: 'shop_xyz', name: 'Other Kitchen' }],
    'shop_abc'
  );
  assert.deepEqual(
    remainingShops.map((s) => s.id),
    ['shop_xyz']
  );

  const remainingItems = filterOutDeletedShopScopedItems(SAMPLE_ITEMS, 'shop_abc');
  assert.deepEqual(
    remainingItems.map((i) => i.id),
    ['item_other_shop']
  );
});

test('classifyShopDeleteApiResponse handles server success, auth retry, 405 POST retry, static HTML fallback, and real 403 errors', () => {
  assert.deepEqual(
    classifyShopDeleteApiResponse({
      status: 200,
      contentType: 'application/json; charset=utf-8',
      body: { success: true, deletedMenuItemIds: ['i1'], deletedDailySpecialIds: ['d1'] },
    }),
    {
      outcome: 'server_deleted',
      deletedMenuItemIds: ['i1'],
      deletedDailySpecialIds: ['d1'],
    }
  );

  assert.deepEqual(
    classifyShopDeleteApiResponse({
      status: 401,
      contentType: 'application/json',
      body: { error: 'Unauthorized' },
    }),
    { outcome: 'retry_auth' }
  );

  assert.deepEqual(
    classifyShopDeleteApiResponse({
      status: 403,
      contentType: 'application/json',
      body: { error: 'Not authorized to delete this shop account.' },
    }),
    { outcome: 'error', error: 'Not authorized to delete this shop account.' }
  );

  assert.deepEqual(
    classifyShopDeleteApiResponse({
      status: 405,
      contentType: 'text/html',
      body: null,
      method: 'DELETE',
    }),
    { outcome: 'retry_post' }
  );

  assert.deepEqual(
    classifyShopDeleteApiResponse({
      status: 405,
      contentType: 'text/html',
      body: null,
      method: 'POST',
    }),
    { outcome: 'static_fallback' }
  );

  assert.deepEqual(
    classifyShopDeleteApiResponse({
      status: 405,
      contentType: 'application/json',
      body: { error: 'Method not allowed on API' },
      method: 'POST',
    }),
    { outcome: 'error', error: 'Method not allowed on API' }
  );

  assert.deepEqual(
    classifyShopDeleteApiResponse({
      status: 404,
      contentType: 'text/html',
      body: null,
    }),
    { outcome: 'static_fallback' }
  );

  assert.deepEqual(
    classifyShopDeleteApiResponse({
      status: 200,
      contentType: 'text/html',
      body: null,
    }),
    { outcome: 'static_fallback' }
  );

  assert.deepEqual(
    classifyShopDeleteApiResponse({
      status: 502,
      contentType: 'text/html',
      body: null,
    }),
    { outcome: 'error', error: 'Failed to delete shop account (502).' }
  );
});
