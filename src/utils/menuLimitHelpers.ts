import { MenuItem, MenuType } from '../types';

export const MENU_ITEM_MAX_PER_TYPE = 6;
export const REGULAR_MENU_MAX_PER_TYPE = 10;
export const GROCERY_MAX_PER_TYPE = 20;

export const LIMITED_MENU_TYPES = ['WEEKLY', 'PERMANENT', 'GROCERY'] as const;
export type LimitedMenuType = (typeof LIMITED_MENU_TYPES)[number];

export interface MenuItemLimitValidationResult {
  allowed: boolean;
  currentCount: number;
  maxLimit: number;
  remaining: number;
  error?: string;
}

export interface MenuSlotSummary {
  weeklyCount: number;
  regularCount: number;
  groceryCount: number;
  weeklyMax: number;
  regularMax: number;
  groceryMax: number;
  maxPerType: number;
  isWeeklyFull: boolean;
  isRegularFull: boolean;
  isGroceryFull: boolean;
  areBothFull: boolean;
  areAllFull: boolean;
}

export function isLimitedMenuType(menuType: unknown): menuType is LimitedMenuType {
  return menuType === 'WEEKLY' || menuType === 'PERMANENT' || menuType === 'GROCERY';
}

export function getMenuTypeDisplayLabel(menuType: MenuType): string {
  if (menuType === 'WEEKLY') return 'Weekly';
  if (menuType === 'PERMANENT') return 'Regular Menu';
  if (menuType === 'GROCERY') return 'Grocery';
  if (menuType === 'SPECIAL') return 'Daily Special';
  return 'All Menu';
}

export function getMaxLimitForMenuType(menuType: MenuType, isPremium: boolean = false): number {
  if (isPremium) return Infinity;
  if (menuType === 'GROCERY') return GROCERY_MAX_PER_TYPE;
  if (menuType === 'PERMANENT') return REGULAR_MENU_MAX_PER_TYPE;
  return MENU_ITEM_MAX_PER_TYPE;
}

export function countMenuItemsByType(
  items: Array<Pick<MenuItem, 'id' | 'menuType'>>,
  targetMenuType: MenuType,
  excludeItemId?: string | null
): number {
  return items.reduce((count, item) => {
    if (!item) return count;
    if (excludeItemId && item.id === excludeItemId) return count;
    return item.menuType === targetMenuType ? count + 1 : count;
  }, 0);
}

export function validateMenuItemLimit(
  items: Array<Pick<MenuItem, 'id' | 'menuType'>>,
  targetMenuType: MenuType,
  excludeItemId?: string | null,
  isPremium: boolean = false
): MenuItemLimitValidationResult {
  const maxLimit = getMaxLimitForMenuType(targetMenuType, isPremium);

  if (!isLimitedMenuType(targetMenuType)) {
    return {
      allowed: true,
      currentCount: 0,
      maxLimit,
      remaining: maxLimit,
    };
  }

  const currentCount = countMenuItemsByType(items, targetMenuType, excludeItemId);
  const existingTargetItem = excludeItemId
    ? items.find((item) => item && item.id === excludeItemId)
    : undefined;
  const isEditingSameTypeInPlace = Boolean(
    existingTargetItem && existingTargetItem.menuType === targetMenuType
  );
  const allowed = isPremium || isEditingSameTypeInPlace || currentCount < maxLimit;
  const remaining = isPremium ? 999 : Math.max(0, maxLimit - currentCount);

  if (!allowed) {
    const label = getMenuTypeDisplayLabel(targetMenuType);
    return {
      allowed: false,
      currentCount,
      maxLimit,
      remaining: 0,
      error: `${label} is limited to ${maxLimit} items per shop (${currentCount}/${maxLimit}). Delete or move an existing ${label} item first, or subscribe to Premium Shop for unlimited items.`,
    };
  }

  return {
    allowed: true,
    currentCount,
    maxLimit,
    remaining,
  };
}

export function canSaveMenuItemForType(
  items: Array<Pick<MenuItem, 'id' | 'menuType'>>,
  targetMenuType: MenuType,
  excludeItemId?: string | null,
  isPremium: boolean = false
): boolean {
  return validateMenuItemLimit(items, targetMenuType, excludeItemId, isPremium).allowed;
}

export function getRemainingSlotsForMenuType(
  items: Array<Pick<MenuItem, 'id' | 'menuType'>>,
  targetMenuType: MenuType,
  isPremium: boolean = false
): number {
  return validateMenuItemLimit(items, targetMenuType, null, isPremium).remaining;
}

export function getMenuSlotSummary(
  items: Array<Pick<MenuItem, 'id' | 'menuType'>>,
  isPremium: boolean = false
): MenuSlotSummary {
  const weeklyCount = countMenuItemsByType(items, 'WEEKLY');
  const regularCount = countMenuItemsByType(items, 'PERMANENT');
  const groceryCount = countMenuItemsByType(items, 'GROCERY');

  const weeklyMax = getMaxLimitForMenuType('WEEKLY', isPremium);
  const regularMax = getMaxLimitForMenuType('PERMANENT', isPremium);
  const groceryMax = getMaxLimitForMenuType('GROCERY', isPremium);

  const isWeeklyFull = !isPremium && weeklyCount >= weeklyMax;
  const isRegularFull = !isPremium && regularCount >= regularMax;
  const isGroceryFull = !isPremium && groceryCount >= groceryMax;

  return {
    weeklyCount,
    regularCount,
    groceryCount,
    weeklyMax,
    regularMax,
    groceryMax,
    maxPerType: MENU_ITEM_MAX_PER_TYPE,
    isWeeklyFull,
    isRegularFull,
    isGroceryFull,
    areBothFull: isWeeklyFull && isRegularFull,
    areAllFull: isWeeklyFull && isRegularFull && isGroceryFull,
  };
}
