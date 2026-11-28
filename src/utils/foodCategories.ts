import { MenuType } from '../types';

export const DEFAULT_FOOD_CATEGORY = 'Noodles & Broth';
export const DEFAULT_GROCERY_CATEGORY = 'Dry Pantry & Spices';

export const CULINARY_CATEGORIES: readonly string[] = [
  'Noodles & Broth',
  'Shan & Regional Noodles',
  'Burmese Curries & Stews',
  'Rice & Biryani',
  'Rice & Main Dishes',
  'Salads & Let-Thoke',
  'Salads & Snacks',
  'Street Food & Fritters',
  'Grilled, BBQ & Roasted',
  'Stir-Fry & Wok Dishes',
  'Breakfast Specials',
  'Soups & Hot Pot',
  'Pickles, Pastes & Sides',
  'Desserts & Traditional Sweets',
  'Tea, Coffee & Beverages',
];

export const GROCERY_CATEGORIES: readonly string[] = [
  'Dry Pantry & Spices',
  'Rice, Grains & Pulses',
  'Sauces, Pastes & Oils',
  'Fresh Produce & Herbs',
  'Snacks & Dried Goods',
  'Tea, Coffee & Mixes',
  'Frozen & Meal Kits',
  'Asian Mart & Essentials',
];

export const FOOD_CATEGORIES: readonly string[] = [
  ...CULINARY_CATEGORIES,
  ...GROCERY_CATEGORIES,
];

export const FILTER_CATEGORIES: readonly string[] = ['ALL', ...FOOD_CATEGORIES];

export function isGroceryCategory(category?: string | null): boolean {
  if (!category) return false;
  return GROCERY_CATEGORIES.includes(category.trim());
}

export function getMenuItemCategoryOptions(
  currentCategory?: string | null,
  menuType?: MenuType
): string[] {
  const baseList =
    menuType === 'GROCERY'
      ? [...GROCERY_CATEGORIES, ...CULINARY_CATEGORIES]
      : [...FOOD_CATEGORIES];

  const trimmed = typeof currentCategory === 'string' ? currentCategory.trim() : '';
  if (!trimmed || baseList.includes(trimmed)) {
    return baseList;
  }
  return [trimmed, ...baseList];
}
