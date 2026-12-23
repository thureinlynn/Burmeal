import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAnalyticsConsentState,
  buildGtagEventParams,
  buildItemViewAnalyticsParams,
  buildPageViewAnalyticsParams,
  createPageViewFingerprint,
  getGaDisableKey,
  shouldEnableFirebaseAnalytics,
} from './analyticsHelpers';

test('shouldEnableFirebaseAnalytics defaults to enabled before explicit opt-out and respects analytics: false', () => {
  assert.equal(shouldEnableFirebaseAnalytics(null), true);
  assert.equal(shouldEnableFirebaseAnalytics(undefined), true);
  assert.equal(
    shouldEnableFirebaseAnalytics({
      status: 'accepted',
      essential: true,
      preferences: true,
      analytics: true,
      updatedAt: '2026-11-30T00:00:00.000Z',
      version: 1,
    }),
    true
  );
  assert.equal(
    shouldEnableFirebaseAnalytics({
      status: 'essential_only',
      essential: true,
      preferences: false,
      analytics: false,
      updatedAt: '2026-11-30T00:00:00.000Z',
      version: 1,
    }),
    false
  );
});

test('getGaDisableKey and buildAnalyticsConsentState match GA4 consent mode expectations', () => {
  assert.equal(getGaDisableKey(' G-K4824DNVJV '), 'ga-disable-G-K4824DNVJV');
  assert.deepEqual(buildAnalyticsConsentState(true), {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  assert.deepEqual(buildAnalyticsConsentState(false), {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
});

test('buildGtagEventParams forces beacon transport and explicit measurement ID target', () => {
  assert.deepEqual(buildGtagEventParams('G-K4824DNVJV', { screen_name: 'feed' }), {
    screen_name: 'feed',
    send_to: 'G-K4824DNVJV',
    transport_type: 'beacon',
  });
  assert.deepEqual(buildGtagEventParams('G-K4824DNVJV'), {
    send_to: 'G-K4824DNVJV',
    transport_type: 'beacon',
  });
});

test('createPageViewFingerprint deduplicates identical route/region views', () => {
  const first = createPageViewFingerprint(
    buildPageViewAnalyticsParams({
      tab: 'feed',
      country: 'Myanmar',
      region: 'Yangon Region',
      pagePath: '/',
      pageLocation: 'https://burmeal.astronerd.me/',
    })
  );
  const same = createPageViewFingerprint(
    buildPageViewAnalyticsParams({
      tab: 'feed',
      country: 'Myanmar',
      region: 'Yangon Region',
      pagePath: '/',
      pageLocation: 'https://burmeal.astronerd.me/?t=123',
    })
  );
  const different = createPageViewFingerprint(
    buildPageViewAnalyticsParams({
      tab: 'shops',
      country: 'Myanmar',
      region: 'Yangon Region',
      pagePath: '/',
      pageLocation: 'https://burmeal.astronerd.me/',
    })
  );

  assert.equal(first, same);
  assert.notEqual(first, different);
});

test('buildPageViewAnalyticsParams formats normalized tab and region metadata', () => {
  const params = buildPageViewAnalyticsParams({
    tab: 'shops',
    country: 'Thailand',
    region: 'Bangkok',
    pagePath: '/',
    pageLocation: 'https://burmeal.app/',
  });

  assert.equal(params.page_title, 'BurMeal - shops');
  assert.equal(params.screen_name, 'shops');
  assert.equal(params.region_country, 'Thailand');
  assert.equal(params.region_name, 'Bangkok');
  assert.equal(params.page_path, '/');
});

test('buildItemViewAnalyticsParams builds standard GA4 view_item payload safely', () => {
  const payload = buildItemViewAnalyticsParams({
    id: 'dish-123',
    title: 'Mohinga',
    category: 'Noodles & Broth',
    price: 120,
    shopName: 'Yangon Kitchen',
  });

  assert.equal(payload.value, 120);
  assert.ok(Array.isArray(payload.items));
  const items = payload.items as Array<Record<string, unknown>>;
  assert.equal(items.length, 1);
  assert.equal(items[0].item_id, 'dish-123');
  assert.equal(items[0].item_name, 'Mohinga');
  assert.equal(items[0].item_category, 'Noodles & Broth');
  assert.equal(items[0].item_brand, 'Yangon Kitchen');
});

