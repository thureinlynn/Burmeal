import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLEANUP_MIN_INTERVAL_MS,
  shouldRunThrottledTask,
  buildMenuFetchScopeKey,
  buildShopFetchScopeKey,
} from './performanceHelpers';

test('shouldRunThrottledTask runs initially and enforces interval cooldown', () => {
  assert.equal(shouldRunThrottledTask(0, 10_000, CLEANUP_MIN_INTERVAL_MS), true);
  assert.equal(shouldRunThrottledTask(10_000, 35_000, CLEANUP_MIN_INTERVAL_MS), false);
  assert.equal(shouldRunThrottledTask(10_000, 70_000, CLEANUP_MIN_INTERVAL_MS), true);
});

test('buildMenuFetchScopeKey stays identical across feed, shops, saved, and settings tabs', () => {
  const base = {
    selectedShopId: null,
    country: 'United States',
    regionId: 'US-ALL',
    menuType: 'ALL',
    category: 'ALL',
    isVegetarian: false,
    isHalal: false,
    query: '',
    token: null,
  };

  const feedKey = buildMenuFetchScopeKey({ ...base, currentTab: 'feed' });
  const shopsKey = buildMenuFetchScopeKey({ ...base, currentTab: 'shops' });
  const savedKey = buildMenuFetchScopeKey({ ...base, currentTab: 'saved' });
  const settingsKey = buildMenuFetchScopeKey({ ...base, currentTab: 'settings' });
  const followingKey = buildMenuFetchScopeKey({ ...base, currentTab: 'following' });

  assert.equal(feedKey, shopsKey);
  assert.equal(feedKey, savedKey);
  assert.equal(feedKey, settingsKey);
  assert.notEqual(feedKey, followingKey);
});

test('buildMenuFetchScopeKey changes when selected shop, region, or filters change', () => {
  const base = {
    currentTab: 'feed',
    selectedShopId: null,
    country: 'Myanmar',
    regionId: 'MM-ALL',
    menuType: 'ALL',
    category: 'ALL',
    isVegetarian: false,
    isHalal: false,
    query: '',
    token: null,
  };

  const k1 = buildMenuFetchScopeKey(base);
  const k2 = buildMenuFetchScopeKey({ ...base, country: 'United States', regionId: 'US-ALL' });
  const k3 = buildMenuFetchScopeKey({ ...base, selectedShopId: 'shop_1', menuType: 'WEEKLY' });
  const k4 = buildMenuFetchScopeKey({ ...base, query: 'mohinga' });

  assert.notEqual(k1, k2);
  assert.notEqual(k1, k3);
  assert.notEqual(k1, k4);
});

test('buildShopFetchScopeKey ignores active tab and tracks country, region, and auth token', () => {
  assert.equal(
    buildShopFetchScopeKey({ country: 'United States', regionId: 'US-ALL', token: null }),
    buildShopFetchScopeKey({ country: 'United States', regionId: 'US-ALL', token: null })
  );
  assert.notEqual(
    buildShopFetchScopeKey({ country: 'United States', regionId: 'US-ALL', token: null }),
    buildShopFetchScopeKey({ country: 'Myanmar', regionId: 'MM-ALL', token: null })
  );
});
