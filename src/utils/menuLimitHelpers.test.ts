import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MENU_ITEM_MAX_PER_TYPE,
  canSaveMenuItemForType,
  countMenuItemsByType,
  getMenuSlotSummary,
  getRemainingSlotsForMenuType,
  validateMenuItemLimit,
} from './menuLimitHelpers';
import { MenuItem } from '../types';

function makeDish(id: string, menuType: 'WEEKLY' | 'PERMANENT' | 'GROCERY'): Pick<MenuItem, 'id' | 'menuType'> {
  return { id, menuType };
}

test('allows creating up to 20 Grocery items independently, and 21st is blocked while Weekly/Regular are 6', () => {
  const items: Array<Pick<MenuItem, 'id' | 'menuType'>> = [];

  for (let i = 1; i <= 20; i++) {
    const check = validateMenuItemLimit(items, 'GROCERY');
    assert.equal(check.allowed, true);
    assert.equal(check.maxLimit, 20);
    items.push(makeDish(`g_${i}`, 'GROCERY'));
  }

  assert.equal(countMenuItemsByType(items, 'GROCERY'), 20);
  assert.equal(getRemainingSlotsForMenuType(items, 'GROCERY'), 0);

  const check21st = validateMenuItemLimit(items, 'GROCERY');
  assert.equal(check21st.allowed, false);
  assert.match(check21st.error || '', /Grocery is limited to 20 items per shop/i);
});

test('allows unlimited items for Premium subscription members across Weekly, Regular, and Grocery', () => {
  const items: Array<Pick<MenuItem, 'id' | 'menuType'>> = [];
  for (let i = 1; i <= 10; i++) {
    items.push(makeDish(`w_${i}`, 'WEEKLY'));
  }
  for (let i = 1; i <= 25; i++) {
    items.push(makeDish(`g_${i}`, 'GROCERY'));
  }

  const premiumWeeklyCheck = validateMenuItemLimit(items, 'WEEKLY', null, true);
  assert.equal(premiumWeeklyCheck.allowed, true);
  assert.equal(premiumWeeklyCheck.maxLimit, Infinity);

  const premiumGroceryCheck = validateMenuItemLimit(items, 'GROCERY', null, true);
  assert.equal(premiumGroceryCheck.allowed, true);
  assert.equal(premiumGroceryCheck.maxLimit, Infinity);

  const premiumSummary = getMenuSlotSummary(items, true);
  assert.equal(premiumSummary.isWeeklyFull, false);
  assert.equal(premiumSummary.isGroceryFull, false);
  assert.equal(premiumSummary.areAllFull, false);
});

test('allows creating Grocery items even when Weekly and Regular Menu are both full', () => {
  const items: Array<Pick<MenuItem, 'id' | 'menuType'>> = [
    makeDish('w1', 'WEEKLY'),
    makeDish('w2', 'WEEKLY'),
    makeDish('w3', 'WEEKLY'),
    makeDish('w4', 'WEEKLY'),
    makeDish('w5', 'WEEKLY'),
    makeDish('w6', 'WEEKLY'),
  ];
  for (let i = 1; i <= 10; i++) {
    items.push(makeDish(`r${i}`, 'PERMANENT'));
  }
  for (let i = 1; i <= 6; i++) {
    items.push(makeDish(`g${i}`, 'GROCERY'));
  }

  const summary = getMenuSlotSummary(items);
  assert.equal(summary.areBothFull, true);
  assert.equal(summary.isGroceryFull, false);
  assert.equal(summary.areAllFull, false);

  const groceryAllowed = validateMenuItemLimit(items, 'GROCERY');
  assert.equal(groceryAllowed.allowed, true);
  assert.equal(groceryAllowed.remaining, 14);
});

test('blocks 7th Weekly, 11th Regular, and 21st Grocery item with descriptive error', () => {
  const items: Array<Pick<MenuItem, 'id' | 'menuType'>> = [
    makeDish('w1', 'WEEKLY'),
    makeDish('w2', 'WEEKLY'),
    makeDish('w3', 'WEEKLY'),
    makeDish('w4', 'WEEKLY'),
    makeDish('w5', 'WEEKLY'),
    makeDish('w6', 'WEEKLY'),
  ];
  for (let i = 1; i <= 10; i++) {
    items.push(makeDish(`r${i}`, 'PERMANENT'));
  }
  for (let i = 1; i <= 20; i++) {
    items.push(makeDish(`g${i}`, 'GROCERY'));
  }

  const seventhWeekly = validateMenuItemLimit(items, 'WEEKLY');
  assert.equal(seventhWeekly.allowed, false);
  assert.equal(seventhWeekly.currentCount, 6);
  assert.equal(seventhWeekly.remaining, 0);
  assert.match(seventhWeekly.error || '', /Weekly is limited to 6 items per shop/i);

  const eleventhRegular = validateMenuItemLimit(items, 'PERMANENT');
  assert.equal(eleventhRegular.allowed, false);
  assert.equal(eleventhRegular.currentCount, 10);
  assert.equal(eleventhRegular.remaining, 0);
  assert.match(eleventhRegular.error || '', /Regular Menu is limited to 10 items per shop/i);

  const grocery21st = validateMenuItemLimit(items, 'GROCERY');
  assert.equal(grocery21st.allowed, false);
  assert.equal(grocery21st.currentCount, 20);
  assert.equal(grocery21st.remaining, 0);
  assert.match(grocery21st.error || '', /Grocery is limited to 20 items per shop/i);
});

test('allows editing an existing item in place even when its menuType is at limit', () => {
  const items: Array<Pick<MenuItem, 'id' | 'menuType'>> = [
    makeDish('w1', 'WEEKLY'),
    makeDish('w2', 'WEEKLY'),
    makeDish('w3', 'WEEKLY'),
    makeDish('w4', 'WEEKLY'),
    makeDish('w5', 'WEEKLY'),
    makeDish('w6', 'WEEKLY'),
  ];
  for (let i = 1; i <= 20; i++) {
    items.push(makeDish(`g${i}`, 'GROCERY'));
  }

  assert.equal(canSaveMenuItemForType(items, 'WEEKLY', 'w3'), true);
  assert.equal(canSaveMenuItemForType(items, 'WEEKLY'), false);
  assert.equal(canSaveMenuItemForType(items, 'GROCERY', 'g2'), true);
  assert.equal(canSaveMenuItemForType(items, 'GROCERY'), false);
});

test('blocks switching an existing Regular item to Weekly when Weekly already has 6 items, and unlocks after removal', () => {
  const items = [
    makeDish('w1', 'WEEKLY'),
    makeDish('w2', 'WEEKLY'),
    makeDish('w3', 'WEEKLY'),
    makeDish('w4', 'WEEKLY'),
    makeDish('w5', 'WEEKLY'),
    makeDish('w6', 'WEEKLY'),
    makeDish('r1', 'PERMANENT'),
  ];

  // Switching r1 -> WEEKLY should fail while Weekly has 6
  const switchCheck = validateMenuItemLimit(items, 'WEEKLY', 'r1');
  assert.equal(switchCheck.allowed, false);

  // Keeping r1 as PERMANENT succeeds (1/6)
  assert.equal(canSaveMenuItemForType(items, 'PERMANENT', 'r1'), true);

  // Delete one Weekly dish -> now switching r1 -> WEEKLY succeeds
  const afterDelete = items.filter((i) => i.id !== 'w6');
  const retrySwitch = validateMenuItemLimit(afterDelete, 'WEEKLY', 'r1');
  assert.equal(retrySwitch.allowed, true);
  assert.equal(retrySwitch.currentCount, 5);
  assert.equal(retrySwitch.remaining, 1);
});

test('allows editing existing items in-place when shop already has >6 legacy items in that menuType', () => {
  const legacyItems = [
    makeDish('w1', 'WEEKLY'),
    makeDish('w2', 'WEEKLY'),
    makeDish('w3', 'WEEKLY'),
    makeDish('w4', 'WEEKLY'),
    makeDish('w5', 'WEEKLY'),
    makeDish('w6', 'WEEKLY'),
    makeDish('w7', 'WEEKLY'),
    makeDish('w8', 'WEEKLY'),
    makeDish('r1', 'PERMANENT'),
  ];

  // Updating an existing WEEKLY item when there are 8 WEEKLY items must succeed
  const editWeekly = validateMenuItemLimit(legacyItems, 'WEEKLY', 'w4');
  assert.equal(editWeekly.allowed, true);
  assert.equal(editWeekly.remaining, 0);

  // Creating a brand-new WEEKLY item is still blocked
  const createWeekly = validateMenuItemLimit(legacyItems, 'WEEKLY');
  assert.equal(createWeekly.allowed, false);

  // Switching an item from PERMANENT -> WEEKLY when WEEKLY has 8 items is still blocked
  const switchToWeekly = validateMenuItemLimit(legacyItems, 'WEEKLY', 'r1');
  assert.equal(switchToWeekly.allowed, false);

  // Switching an item OUT of an over-limit WEEKLY (8) into PERMANENT (1) is allowed
  const switchOutOfWeekly = validateMenuItemLimit(legacyItems, 'PERMANENT', 'w8');
  assert.equal(switchOutOfWeekly.allowed, true);
});

test('ignores expired WEEKLY (>48h) items when counting slots so owners get freed slots automatically', () => {
  const nowMs = Date.parse('2026-12-05T12:00:00.000Z');
  const activeTime = '2026-12-04T12:00:00.000Z';
  const expiredTime = '2026-12-01T00:00:00.000Z';

  const items = [
    { id: 'w1', menuType: 'WEEKLY' as const, createdAt: activeTime },
    { id: 'w2', menuType: 'WEEKLY' as const, createdAt: activeTime },
    { id: 'w3', menuType: 'WEEKLY' as const, createdAt: activeTime },
    { id: 'w4', menuType: 'WEEKLY' as const, createdAt: activeTime },
    { id: 'w5', menuType: 'WEEKLY' as const, createdAt: activeTime },
    { id: 'w6_expired', menuType: 'WEEKLY' as const, createdAt: expiredTime },
  ];

  // With one expired weekly item, active weekly count is 5 (not 6)
  const summary = getMenuSlotSummary(items, false, nowMs);
  assert.equal(summary.weeklyCount, 5);
  assert.equal(summary.isWeeklyFull, false);

  const countActive = countMenuItemsByType(items, 'WEEKLY', null, nowMs);
  assert.equal(countActive, 5);
});


