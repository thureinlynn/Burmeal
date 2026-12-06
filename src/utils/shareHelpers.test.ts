import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailySpecialSharePayload,
  buildItemSharePayload,
  buildShareUrl,
  buildShopSharePayload,
  buildShopSlug,
  executeShare,
  findShopBySlug,
  parseShareTargetFromLocation,
  parseShareTargetFromSearch,
  parseShopSlugFromPathname,
  slugifyShopName,
} from './shareHelpers.ts';

test('slugifyShopName and buildShopSlug format clean URLs and resolve collisions safely', () => {
  assert.equal(slugifyShopName('Siam Burmese Kitchen'), 'siam-burmese-kitchen');
  assert.equal(slugifyShopName("Daw Mya's Kitchen & Tea"), 'daw-myas-kitchen-tea');
  assert.equal(slugifyShopName('ရွှေရည်ဝင်း Kitchen'), 'ရွှေရည်ဝင်း-kitchen');
  assert.equal(slugifyShopName('!!!'), '');

  const uniqueShops = [
    { id: 'shp_1', name: 'Shwe Yee Win' },
    { id: 'shp_2', name: 'Siam Burmese Kitchen' },
  ];
  assert.equal(buildShopSlug(uniqueShops[0], uniqueShops), 'shwe-yee-win');

  const duplicateShops = [
    { id: 'shop_aaa111', name: 'Golden Kitchen' },
    { id: 'shop_bbb222', name: 'Golden Kitchen' },
  ];
  assert.equal(buildShopSlug(duplicateShops[0], duplicateShops), 'golden-kitchen-aaa111');
  assert.equal(buildShopSlug(duplicateShops[1], duplicateShops), 'golden-kitchen-bbb222');

  // Reserved system routes get suffixed so they do not collide with static/tab names
  assert.equal(buildShopSlug({ id: 'shop_abc123', name: 'Shops' }), 'shops-abc123');
});

test('buildShareUrl constructs clean shop-scoped item links and /{shopSlug} shop links', () => {
  assert.equal(
    buildShareUrl('https://burmeal.astronerd.me/some-shop?shop=old_shop&foo=1', {
      type: 'item',
      id: 'item_42',
    }),
    'https://burmeal.astronerd.me/some-shop?foo=1&item=item_42'
  );
  assert.equal(
    buildShareUrl('https://burmeal.astronerd.me/?foo=1', {
      type: 'item',
      id: 'item_42',
      shopId: 'shop_7',
      shopName: 'Shwe Yee Win',
    }),
    'https://burmeal.astronerd.me/shwe-yee-win?foo=1&item=item_42'
  );
  assert.equal(
    buildShareUrl('https://burmeal.astronerd.me/?item=item_42', {
      type: 'shop',
      id: 'shop_7',
    }),
    'https://burmeal.astronerd.me/?shop=shop_7'
  );
  assert.equal(
    buildShareUrl('https://burmeal.astronerd.me/?item=item_42', {
      type: 'shop',
      id: 'shop_7',
      name: 'Shwe Yee Win',
    }),
    'https://burmeal.astronerd.me/shwe-yee-win'
  );
});

test('parseShareTargetFromSearch, parseShopSlugFromPathname, and parseShareTargetFromLocation extract targets accurately', () => {
  assert.deepEqual(parseShareTargetFromSearch('?item=item_99'), {
    itemId: 'item_99',
    shopId: undefined,
  });
  assert.deepEqual(parseShareTargetFromSearch('shop=shop_12'), {
    itemId: undefined,
    shopId: 'shop_12',
  });
  assert.deepEqual(parseShareTargetFromSearch(''), {});

  assert.equal(parseShopSlugFromPathname('/'), undefined);
  assert.equal(parseShopSlugFromPathname('/shwe-yee-win'), 'shwe-yee-win');
  assert.equal(parseShopSlugFromPathname('/shwe-yee-win/'), 'shwe-yee-win');
  assert.equal(
    parseShopSlugFromPathname('/%E1%80%9B%E1%80%BD%E1%80%BE%E1%80%B1%E1%80%9B%E1%80%8A%E1%80%BA%E1%80%9D%E1%80%84%E1%80%BA%E1%80%B8'),
    'ရွှေရည်ဝင်း'
  );
  assert.equal(parseShopSlugFromPathname('/api/shops'), undefined);
  assert.equal(parseShopSlugFromPathname('/robots.txt'), undefined);
  assert.equal(parseShopSlugFromPathname('/shops'), undefined);
  assert.equal(parseShopSlugFromPathname('/pwa-192x192.png'), undefined);

  assert.deepEqual(parseShareTargetFromLocation('', '/siam-burmese-kitchen'), {
    shopSlug: 'siam-burmese-kitchen',
  });
  assert.deepEqual(parseShareTargetFromLocation('?item=item_5', '/siam-burmese-kitchen'), {
    itemId: 'item_5',
    shopId: undefined,
    shopSlug: 'siam-burmese-kitchen',
  });
});

test('findShopBySlug resolves shops by canonical slug, base slug, duplicate suffix, and ID', () => {
  const catalog = [
    { id: 'shp_1', name: 'Shwe Yee Win' },
    { id: 'shp_aaa111', name: 'Golden Kitchen' },
    { id: 'shp_bbb222', name: 'Golden Kitchen' },
    { id: 'shp_mm', name: 'မေမေ့လက်ရာ' },
  ];
  assert.equal(findShopBySlug('shwe-yee-win', catalog)?.id, 'shp_1');
  assert.equal(findShopBySlug('SHWE-YEE-WIN', catalog)?.id, 'shp_1');
  assert.equal(findShopBySlug('golden-kitchen-bbb222', catalog)?.id, 'shp_bbb222');
  assert.equal(findShopBySlug('မေမေ့လက်ရာ', catalog)?.id, 'shp_mm');
  assert.equal(findShopBySlug('shp_1', catalog)?.id, 'shp_1');
  assert.equal(findShopBySlug('unknown-shop', catalog), undefined);
});

test('buildItemSharePayload, buildShopSharePayload, and buildDailySpecialSharePayload format descriptive share metadata', () => {
  const itemPayload = buildItemSharePayload(
    { id: 'itm_1', title: 'Royal Fish Mohinga', shopName: 'Golden Rangoon' },
    'https://burmeal.astronerd.me/'
  );
  assert.equal(itemPayload.url, 'https://burmeal.astronerd.me/golden-rangoon?item=itm_1');
  assert.ok(itemPayload.title.includes('Royal Fish Mohinga'));
  assert.ok(itemPayload.text.includes('Golden Rangoon'));

  const duplicateCatalog = [
    { id: 'shp_aaa111', name: 'May Thu Artisan Kitchen' },
    { id: 'shp_bbb222', name: 'May Thu Artisan Kitchen' },
  ];
  const collidingItemPayload = buildItemSharePayload(
    { id: 'itm_2', title: 'Ohn No Khao Swe', shopId: 'shp_bbb222', shopName: 'May Thu Artisan Kitchen' },
    'https://burmeal.astronerd.me/',
    duplicateCatalog
  );
  assert.equal(
    collidingItemPayload.url,
    'https://burmeal.astronerd.me/may-thu-artisan-kitchen-bbb222?item=itm_2'
  );

  const shopPayload = buildShopSharePayload(
    { id: 'shp_1', name: 'Siam Burmese Kitchen', city: 'Bangkok', country: 'Thailand' },
    'https://burmeal.astronerd.me/'
  );
  assert.equal(shopPayload.url, 'https://burmeal.astronerd.me/siam-burmese-kitchen');
  assert.ok(shopPayload.title.includes('Siam Burmese Kitchen'));
  assert.ok(shopPayload.text.includes('Bangkok, Thailand'));

  const specialPayload = buildDailySpecialSharePayload(
    { shopId: 'shp_1', shopName: 'Siam Burmese Kitchen', title: 'Weekend Mohinga' },
    'https://burmeal.astronerd.me/'
  );
  assert.equal(specialPayload.url, 'https://burmeal.astronerd.me/siam-burmese-kitchen');
});

test('executeShare handles native share, AbortError cancellation, and clipboard fallback', async () => {
  const sample = { title: 'Test', text: 'Test dish', url: 'https://burmeal.app/?item=1' };

  let sharedUrl = '';
  const nativeOutcome = await executeShare(sample, {
    share: async (d) => {
      sharedUrl = d.url;
    },
  });
  assert.equal(nativeOutcome, 'shared');
  assert.equal(sharedUrl, sample.url);

  const cancelledOutcome = await executeShare(sample, {
    share: async () => {
      const err = new Error('User cancelled');
      err.name = 'AbortError';
      throw err;
    },
    writeText: async () => {
      throw new Error('Should not copy on user cancellation');
    },
  });
  assert.equal(cancelledOutcome, 'cancelled');

  let copiedText = '';
  const fallbackOutcome = await executeShare(sample, {
    share: async () => {
      throw new Error('NotAllowedError');
    },
    writeText: async (text) => {
      copiedText = text;
    },
  });
  assert.equal(fallbackOutcome, 'copied');
  assert.equal(copiedText, sample.url);
});
