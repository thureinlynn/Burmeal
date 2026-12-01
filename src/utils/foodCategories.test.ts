import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FOOD_CATEGORY,
  DEFAULT_GROCERY_CATEGORY,
  FILTER_CATEGORIES,
  FOOD_CATEGORIES,
  GROCERY_CATEGORIES,
  getMenuItemCategoryOptions,
  isGroceryCategory,
} from './foodCategories';
import { getCategoryLabel } from './i18n';

test('FOOD_CATEGORIES preserves core categories and adds specific Burmese/Asian culinary + grocery options', () => {
  assert.ok(FOOD_CATEGORIES.length >= 20);
  assert.equal(DEFAULT_FOOD_CATEGORY, 'Noodles & Broth');
  assert.equal(DEFAULT_GROCERY_CATEGORY, 'Dry Pantry & Spices');

  // Backward compatibility with existing fixtures/categories
  assert.ok(FOOD_CATEGORIES.includes('Noodles & Broth'));
  assert.ok(FOOD_CATEGORIES.includes('Salads & Snacks'));
  assert.ok(FOOD_CATEGORIES.includes('Breakfast Specials'));
  assert.ok(FOOD_CATEGORIES.includes('Rice & Main Dishes'));

  // Specific culinary options
  assert.ok(FOOD_CATEGORIES.includes('Shan & Regional Noodles'));
  assert.ok(FOOD_CATEGORIES.includes('Burmese Curries & Stews'));
  assert.ok(FOOD_CATEGORIES.includes('Rice & Biryani'));
  assert.ok(FOOD_CATEGORIES.includes('Salads & Let-Thoke'));
  assert.ok(FOOD_CATEGORIES.includes('Street Food & Fritters'));
  assert.ok(FOOD_CATEGORIES.includes('Grilled, BBQ & Roasted'));
  assert.ok(FOOD_CATEGORIES.includes('Desserts & Traditional Sweets'));
  assert.ok(FOOD_CATEGORIES.includes('Tea, Coffee & Beverages'));

  // Grocery marketplace categories
  for (const cat of GROCERY_CATEGORIES) {
    assert.ok(FOOD_CATEGORIES.includes(cat));
    assert.equal(isGroceryCategory(cat), true);
  }
  assert.equal(isGroceryCategory('Noodles & Broth'), false);

  assert.equal(FILTER_CATEGORIES[0], 'ALL');
  assert.equal(FILTER_CATEGORIES.length, FOOD_CATEGORIES.length + 1);
});

test('getMenuItemCategoryOptions preserves legacy custom categories and puts grocery categories first for GROCERY items', () => {
  assert.deepEqual(getMenuItemCategoryOptions('Noodles & Broth'), [...FOOD_CATEGORIES]);
  const withLegacy = getMenuItemCategoryOptions('Desserts & Drinks');
  assert.equal(withLegacy[0], 'Desserts & Drinks');
  assert.equal(withLegacy.length, FOOD_CATEGORIES.length + 1);

  const groceryOptions = getMenuItemCategoryOptions(undefined, 'GROCERY');
  assert.equal(groceryOptions[0], GROCERY_CATEGORIES[0]);
  assert.deepEqual(groceryOptions.slice(0, GROCERY_CATEGORIES.length), [...GROCERY_CATEGORIES]);
});

test('getCategoryLabel translates every category tag in FILTER_CATEGORIES into Burmese when lang is my', () => {
  assert.equal(getCategoryLabel('ALL', 'en'), 'All Categories');
  assert.equal(getCategoryLabel('ALL', 'my'), 'အမျိုးအစားအားလုံး');

  for (const cat of FOOD_CATEGORIES) {
    assert.equal(getCategoryLabel(cat, 'en'), cat);
    const burmeseLabel = getCategoryLabel(cat, 'my');
    assert.notEqual(burmeseLabel, cat, `Expected Burmese translation for category: ${cat}`);
    assert.match(burmeseLabel, /[\u1000-\u109F]/, `Expected Myanmar script for category: ${cat}`);
  }
});
