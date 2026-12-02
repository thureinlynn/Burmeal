import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WEEKLY_MENU_TTL_MS,
  computeWeeklyMenuExpiry,
  getWeeklyMenuExpiryMs,
  isWeeklyMenuItemExpired,
  partitionWeeklyMenuItems,
  formatWeeklyRemainingTime,
  resolveMenuItemExpiryOnUpdate,
  collectMenuItemMediaTargets,
} from './weeklyMenuHelpers';

test('computeWeeklyMenuExpiry adds exactly 48 hours to createdAt', () => {
  const created = '2026-12-01T10:00:00.000Z';
  const expected = '2026-12-03T10:00:00.000Z';
  assert.equal(computeWeeklyMenuExpiry(created), expected);
});

test('isWeeklyMenuItemExpired enforces 48h boundary for WEEKLY items only', () => {
  const created = '2026-12-01T00:00:00.000Z';
  const createdMs = Date.parse(created);

  const weeklyItem = {
    id: 'w1',
    menuType: 'WEEKLY',
    createdAt: created,
  };

  // Before 48h -> active
  assert.equal(isWeeklyMenuItemExpired(weeklyItem, createdMs + WEEKLY_MENU_TTL_MS - 1000), false);
  // At exact 48h -> expired
  assert.equal(isWeeklyMenuItemExpired(weeklyItem, createdMs + WEEKLY_MENU_TTL_MS), true);
  // After 48h -> expired
  assert.equal(isWeeklyMenuItemExpired(weeklyItem, createdMs + WEEKLY_MENU_TTL_MS + 60_000), true);

  // Explicit expiresAt overrides createdAt
  const customExpiryItem = {
    id: 'w2',
    menuType: 'WEEKLY',
    createdAt: created,
    expiresAt: '2026-12-04T00:00:00.000Z',
  };
  assert.equal(isWeeklyMenuItemExpired(customExpiryItem, Date.parse('2026-12-03T12:00:00.000Z')), false);
  assert.equal(isWeeklyMenuItemExpired(customExpiryItem, Date.parse('2026-12-04T00:00:00.000Z')), true);

  // Non-WEEKLY items never expire via weekly TTL
  for (const menuType of ['PERMANENT', 'GROCERY', 'SPECIAL']) {
    const nonWeekly = {
      id: `item_${menuType}`,
      menuType,
      createdAt: '2025-01-01T00:00:00.000Z',
    };
    assert.equal(getWeeklyMenuExpiryMs(nonWeekly), null);
    assert.equal(isWeeklyMenuItemExpired(nonWeekly, createdMs + WEEKLY_MENU_TTL_MS * 100), false);
  }
});

test('partitionWeeklyMenuItems separates active and expired weekly dishes cleanly', () => {
  const nowMs = Date.parse('2026-12-05T12:00:00.000Z');
  const freshWeekly = {
    id: 'w_fresh',
    menuType: 'WEEKLY',
    createdAt: '2026-12-04T12:00:00.000Z',
    expiresAt: '2026-12-06T12:00:00.000Z',
  };
  const expiredWeekly = {
    id: 'w_old',
    menuType: 'WEEKLY',
    createdAt: '2026-12-03T11:59:00.000Z',
  };
  const oldRegular = {
    id: 'reg_old',
    menuType: 'PERMANENT',
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  const { active, expired } = partitionWeeklyMenuItems([freshWeekly, expiredWeekly, oldRegular], nowMs);
  assert.deepEqual(active.map((i) => i.id), ['w_fresh', 'reg_old']);
  assert.deepEqual(expired.map((i) => i.id), ['w_old']);
});

test('formatWeeklyRemainingTime formats hours/minutes and Expired accurately', () => {
  const nowMs = Date.parse('2026-12-02T12:00:00.000Z');
  const item = {
    menuType: 'WEEKLY',
    createdAt: '2026-12-02T00:00:00.000Z',
    expiresAt: '2026-12-04T00:00:00.000Z',
  };
  assert.equal(formatWeeklyRemainingTime(item, nowMs), '36h 0m left');
  assert.equal(
    formatWeeklyRemainingTime(item, Date.parse('2026-12-03T23:45:00.000Z')),
    '15m left'
  );
  assert.equal(
    formatWeeklyRemainingTime(item, Date.parse('2026-12-04T00:00:00.000Z')),
    'Expired'
  );
  assert.equal(formatWeeklyRemainingTime({ menuType: 'PERMANENT', createdAt: '2026-12-02T00:00:00.000Z' }, nowMs), '');
});

test('resolveMenuItemExpiryOnUpdate handles menuType transitions cleanly', () => {
  const nowIso = '2026-12-02T10:00:00.000Z';

  // Switching from PERMANENT to WEEKLY assigns a fresh 48h window from now
  assert.equal(
    resolveMenuItemExpiryOnUpdate({
      existingMenuType: 'PERMANENT',
      existingCreatedAt: '2026-01-01T00:00:00.000Z',
      nextMenuType: 'WEEKLY',
      nowIso,
    }),
    '2026-12-04T10:00:00.000Z'
  );

  // Staying WEEKLY preserves original expiry
  assert.equal(
    resolveMenuItemExpiryOnUpdate({
      existingMenuType: 'WEEKLY',
      existingCreatedAt: '2026-12-01T08:00:00.000Z',
      existingExpiresAt: '2026-12-03T08:00:00.000Z',
      nextMenuType: 'WEEKLY',
      nowIso,
    }),
    '2026-12-03T08:00:00.000Z'
  );

  // Moving from WEEKLY to PERMANENT clears expiresAt
  assert.equal(
    resolveMenuItemExpiryOnUpdate({
      existingMenuType: 'WEEKLY',
      existingCreatedAt: '2026-12-01T08:00:00.000Z',
      existingExpiresAt: '2026-12-03T08:00:00.000Z',
      nextMenuType: 'PERMANENT',
      nowIso,
    }),
    null
  );
});

test('collectMenuItemMediaTargets deduplicates storage path and public image URL', () => {
  assert.deepEqual(
    collectMenuItemMediaTargets({
      imageStoragePath: 'public/menu-item-shop_1-123.jpg',
      image: 'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/public/menu-item-shop_1-123.jpg',
    }),
    [
      'public/menu-item-shop_1-123.jpg',
      'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/public/menu-item-shop_1-123.jpg',
    ]
  );

  assert.deepEqual(
    collectMenuItemMediaTargets({
      image_storage_path: 'public/a.jpg',
      image: 'public/a.jpg',
    }),
    ['public/a.jpg']
  );

  assert.deepEqual(collectMenuItemMediaTargets(null), []);
});
