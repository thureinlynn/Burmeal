import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailySpecialSharePayload,
  buildItemSharePayload,
  buildShareTargets,
  buildShareUrl,
  buildShopSharePayload,
  buildShopSlug,
  copyTextToClipboard,
  executePopupShare,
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
  assert.equal(parseShopSlugFromPathname('/singapore'), undefined);
  assert.equal(parseShopSlugFromPathname('/myanmar'), undefined);
  assert.equal(parseShopSlugFromPathname('/thailand/bangkok'), undefined);

  assert.deepEqual(parseShareTargetFromLocation('', '/siam-burmese-kitchen'), {
    shopSlug: 'siam-burmese-kitchen',
  });
  assert.deepEqual(parseShareTargetFromLocation('?item=item_5', '/siam-burmese-kitchen'), {
    itemId: 'item_5',
    shopSlug: 'siam-burmese-kitchen',
  });
  assert.deepEqual(parseShareTargetFromLocation('', '/', '#/siam-burmese-kitchen?item=item_8'), {
    itemId: 'item_8',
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

test('executeShare handles native share, AbortError cancellation, iframe synchronous copy, and clipboard fallback', async () => {
  const sample = { title: 'Test', text: 'Test dish', url: 'https://burmeal.astronerd.me/shwe-yee-win' };

  let sharedUrl = '';
  const nativeOutcome = await executeShare(sample, {
    share: async (d) => {
      sharedUrl = d.url;
    },
    isInIframe: false,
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
    isInIframe: false,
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
    isInIframe: false,
  });
  assert.equal(fallbackOutcome, 'copied');
  assert.equal(copiedText, sample.url);

  // Inside restricted iframe: execCopyFallback runs synchronously BEFORE awaiting writeText
  // so NotAllowedError from writeText or share does not drop user activation or fail copy.
  const events: string[] = [];
  const iframeOutcome = await executeShare(sample, {
    isInIframe: true,
    execCopyFallback: (text) => {
      events.push(`exec:${text}`);
      return true;
    },
    writeText: async () => {
      events.push('writeText:reject');
      throw new Error('NotAllowedError');
    },
  });
  assert.equal(iframeOutcome, 'copied');
  assert.deepEqual(events, [`exec:${sample.url}`, 'writeText:reject']);

  const failedOutcome = await executeShare(sample, {
    isInIframe: true,
    execCopyFallback: () => false,
    writeText: async () => {
      throw new Error('NotAllowedError');
    },
  });
  assert.equal(failedOutcome, 'failed');
});

test('buildShareTargets generates encoded WhatsApp, Viber, LINE, Telegram, Facebook, Messages, and Email share links', () => {
  const targets = buildShareTargets({
    title: 'Shwe Yee Win | BurMeal',
    text: 'Discover Shwe Yee Win on BurMeal!',
    url: 'https://burmeal.astronerd.me/shwe-yee-win',
  });
  const byId = Object.fromEntries(targets.map((t) => [t.id, t]));
  assert.equal(targets.length, 7);
  assert.ok(byId.whatsapp.href.startsWith('https://wa.me/?text='));
  assert.ok(byId.whatsapp.href.includes(encodeURIComponent('https://burmeal.astronerd.me/shwe-yee-win')));
  assert.ok(byId.viber.href.startsWith('viber://forward?text='));
  assert.ok(byId.line.href.startsWith('https://social-plugins.line.me/lineit/share?url='));
  assert.ok(byId.telegram.href.startsWith('https://t.me/share/url?url='));
  assert.ok(byId.facebook.href.startsWith('https://www.facebook.com/sharer/sharer.php?u='));
  assert.ok(byId.sms.href.startsWith('sms:?&body='));
  assert.ok(byId.email.href.startsWith('mailto:?subject='));
});

test('copyTextToClipboard runs synchronous fallback before async writeText', async () => {
  const order: string[] = [];
  const ok = await copyTextToClipboard('https://burmeal.astronerd.me/test-shop', {
    execCopyFallback: () => {
      order.push('sync');
      return true;
    },
    writeText: async () => {
      order.push('async-fail');
      throw new Error('NotAllowedError');
    },
  });
  assert.equal(ok, true);
  assert.deepEqual(order, ['sync', 'async-fail']);
});

test('executePopupShare uses native share when available outside iframe and falls back to copy + popup cleanly', async () => {
  const sample = {
    title: 'Mohinga — Shwe Yee Win | BurMeal',
    text: 'Check out "Mohinga" from Shwe Yee Win on BurMeal!',
    url: 'https://burmeal.astronerd.me/shwe-yee-win?item=itm_1',
  };

  let sharedUrl = '';
  const nativeRes = await executePopupShare(sample, {
    isInIframe: false,
    share: async (d) => {
      sharedUrl = d.url;
    },
  });
  assert.deepEqual(nativeRes, { mode: 'native', copied: false });
  assert.equal(sharedUrl, sample.url);

  const cancelledRes = await executePopupShare(sample, {
    isInIframe: false,
    share: async () => {
      const err = new Error('Cancelled');
      err.name = 'AbortError';
      throw err;
    },
  });
  assert.deepEqual(cancelledRes, { mode: 'cancelled', copied: false });

  const iframeRes = await executePopupShare(sample, {
    isInIframe: true,
    share: async () => {
      throw new Error('Should not run native share inside iframe');
    },
    execCopyFallback: () => true,
  });
  assert.deepEqual(iframeRes, { mode: 'popup', copied: true });

  const blockedNativeRes = await executePopupShare(sample, {
    isInIframe: false,
    share: async () => {
      throw new Error('NotAllowedError');
    },
    execCopyFallback: () => false,
    writeText: async () => {
      throw new Error('NotAllowedError');
    },
  });
  assert.deepEqual(blockedNativeRes, { mode: 'popup', copied: false });
});
