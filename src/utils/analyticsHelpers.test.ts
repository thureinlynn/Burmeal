import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildItemViewAnalyticsParams,
  buildPageViewAnalyticsParams,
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
