import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHighlightedTextParts,
  getDidYouMeanSuggestion,
  getSmartSearchSuggestions,
  searchMenuItems,
  searchShops,
} from './smartSearch';
import { MenuItem, Shop } from '../types';

const shops: Shop[] = [
  {
    id: 's1',
    ownerId: 'o1',
    name: 'Mandalay Morning Teahouse',
    bio: 'Authentic handmade breakfast noodles, slow-simmered broths, and traditional snacks.',
    coverImage: '/c1.jpg',
    avatarImage: '/a1.jpg',
    status: 'APPROVED',
    cuisineType: 'Burmese Breakfast',
    locationArea: 'Yangon',
    city: 'Yangon',
    country: 'Myanmar',
    serviceBadges: ['DELIVERY', 'CATERING'],
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 's2',
    ownerId: 'o2',
    name: 'Golden Rangoon Kitchen',
    bio: 'Heritage Burmese curries and Shan pantry imports in the Bay Area.',
    coverImage: '/c2.jpg',
    avatarImage: '/a2.jpg',
    status: 'APPROVED',
    cuisineType: 'Burmese & Shan',
    locationArea: 'San Francisco Bay Area',
    city: 'San Francisco',
    country: 'United States',
    serviceBadges: ['TAKE_OUT', 'PHYSICAL_SHOP'],
    createdAt: '2026-01-02T00:00:00.000Z',
  },
];

const items: MenuItem[] = [
  {
    id: 'm1',
    shopId: 's1',
    shopName: 'Mandalay Morning Teahouse',
    title: 'Traditional Mohinga',
    description: 'Slow-simmered aromatic lemongrass catfish noodle soup topped with crispy chickpea fritters and chili flakes.',
    image: '/test1.jpg',
    price: 8.5,
    category: 'Noodles & Broth',
    menuType: 'SPECIAL',
    isVegetarian: false,
    isHalal: true,
    createdAt: '2026-11-05T08:00:00Z',
  },
  {
    id: 'm2',
    shopId: 's1',
    shopName: 'Mandalay Morning Teahouse',
    title: 'Crispy Samosa Thoke',
    description: 'Crushed vegetarian samosa salad tossed in tangy tamarind dressing with fresh mint and cabbage.',
    image: '/test2.jpg',
    price: 6.0,
    category: 'Salads & Let-Thoke',
    menuType: 'PERMANENT',
    isVegetarian: true,
    isHalal: true,
    createdAt: '2026-11-01T08:00:00Z',
  },
  {
    id: 'm3',
    shopId: 's2',
    shopName: 'Golden Rangoon Kitchen',
    title: 'Coconut Chicken Noodle (Ohn No Khao Swè)',
    description: 'Creamy coconut curried broth with tender chicken, soft-boiled egg, and crunchy wonton strips.',
    image: '/test3.jpg',
    price: 11.0,
    category: 'Noodles & Broth',
    menuType: 'WEEKLY',
    isVegetarian: false,
    isHalal: false,
    availableDays: ['Tue', 'Thu', 'Sat'],
    createdAt: '2026-11-03T08:00:00Z',
  },
  {
    id: 'm4',
    shopId: 's2',
    shopName: 'Golden Rangoon Kitchen',
    title: 'Pickled Tea Leaf Jar',
    description: 'Authentic fermented laphet leaves from Shan State packed with roasted peanuts and sesame seeds.',
    image: '/test4.jpg',
    price: 7.5,
    category: 'Dry Pantry & Spices',
    menuType: 'GROCERY',
    unitLabel: '500g jar',
    stockStatus: 'IN_STOCK',
    isVegetarian: true,
    isHalal: true,
    createdAt: '2026-11-04T08:00:00Z',
  },
];

test('matches non-contiguous words across dish descriptions and returns snippet', () => {
  const res = searchMenuItems(items, 'lemongrass soup crispy', shops);
  assert.equal(res.length, 1);
  assert.equal(res[0].item.id, 'm1');
  assert.ok(res[0].matchedFields.includes('description'));
  assert.ok(res[0].descriptionSnippet?.toLowerCase().includes('lemongrass'));
});

test('handles diacritics, word-order independence, and stemming cleanly', () => {
  // Diacritic folding: "khao swe" matches "Ohn No Khao Swè"
  const byNoAccent = searchMenuItems(items, 'khao swe coconut', shops);
  assert.equal(byNoAccent.length, 1);
  assert.equal(byNoAccent[0].item.id, 'm3');

  // Stemming: "curries" matches "curried", "noodles" matches "noodle"
  const byStem = searchMenuItems(items, 'curries noodles', shops);
  assert.equal(byStem.length, 1);
  assert.equal(byStem[0].item.id, 'm3');
});

test('ranks exact title matches ahead of description-only matches', () => {
  const extraItems: MenuItem[] = [
    {
      ...items[1],
      id: 'm_desc_only',
      title: 'Morning Bowl',
      description: 'Served alongside warm mohinga gravy.',
    },
    items[0], // title: "Traditional Mohinga"
  ];
  const res = searchMenuItems(extraItems, 'mohinga', shops);
  assert.equal(res[0].item.id, 'm1');
  assert.equal(res[1].item.id, 'm_desc_only');
});

test('supports culinary and Burmese-English synonyms + dietary + location queries', () => {
  // "fermented tea" -> matches "fermented laphet leaves"
  const teaRes = searchMenuItems(items, 'tea leaf shan', shops);
  assert.equal(teaRes.length, 1);
  assert.equal(teaRes[0].item.id, 'm4');

  // "veg tamarind" -> matches vegetarian flag + tamarind in description
  const vegRes = searchMenuItems(items, 'veg tamarind', shops);
  assert.equal(vegRes.length, 1);
  assert.equal(vegRes[0].item.id, 'm2');

  // Location metadata matching: "san francisco" matches items from shop s2
  const locRes = searchMenuItems(items, 'san francisco', shops);
  assert.deepEqual(
    locRes.map((r) => r.item.id).sort(),
    ['m3', 'm4']
  );

  // Burmese Unicode search: "မုန့်ဟင်းခါး" matches Mohinga
  const myRes = searchMenuItems(items, 'မုန့်ဟင်းခါး', shops);
  assert.equal(myRes.length, 1);
  assert.equal(myRes[0].item.id, 'm1');
});

test('tolerates minor typos while rejecting unrelated noise', () => {
  const typoRes = searchMenuItems(items, 'mohnga', shops);
  assert.equal(typoRes.length, 1);
  assert.equal(typoRes[0].item.id, 'm1');

  const descTypoRes = searchMenuItems(items, 'tamarnd', shops);
  assert.equal(descTypoRes.length, 1);
  assert.equal(descTypoRes[0].item.id, 'm2');

  const noMatch = searchMenuItems(items, 'zzzzquantumxyz', shops);
  assert.equal(noMatch.length, 0);
});

test('supports exact quoted phrases and negative -term exclusions', () => {
  const quoted = searchMenuItems(items, '"tea leaf"', shops);
  assert.equal(quoted.length, 1);
  assert.equal(quoted[0].item.id, 'm4');

  // Exclude coconut from noodle search
  const excluded = searchMenuItems(items, 'noodle -coconut', shops);
  assert.equal(excluded.length, 1);
  assert.equal(excluded[0].item.id, 'm1');
});

test('searchShops matches shop name, bio, city, badges, and dishes sold by the shop', () => {
  const byDishInShop = searchShops(shops, 'tamarind', items);
  assert.equal(byDishInShop.length, 1);
  assert.equal(byDishInShop[0].item.id, 's1');

  const byBioAndCity = searchShops(shops, 'heritage bay area', items);
  assert.equal(byBioAndCity.length, 1);
  assert.equal(byBioAndCity[0].item.id, 's2');

  const byBadgeAlias = searchShops(shops, 'takeout', items);
  assert.equal(byBadgeAlias.length, 1);
  assert.equal(byBadgeAlias[0].item.id, 's2');
});

test('getSmartSearchSuggestions and getDidYouMeanSuggestion return accurate assistance', () => {
  const suggestions = getSmartSearchSuggestions('lem', items, shops);
  assert.ok(suggestions.some((s) => s.text.toLowerCase().includes('lemongrass') || s.text.toLowerCase().includes('mohinga')));

  const correction = getDidYouMeanSuggestion('mohniga', items, shops);
  assert.equal(correction, 'mohinga');

  const shortCorrection = getDidYouMeanSuggestion('sop', items, shops);
  assert.equal(shortCorrection, 'soup');

  const twoTypoCorrection = getDidYouMeanSuggestion('crspyz', items, shops);
  assert.equal(twoTypoCorrection, 'crispy');
});

test('buildHighlightedTextParts highlights matching query terms and stems safely', () => {
  const parts = buildHighlightedTextParts('Aromatic lemongrass catfish soup', 'lemongrass soup');
  const highlighted = parts.filter((p) => p.highlighted).map((p) => p.text.toLowerCase());
  assert.deepEqual(highlighted, ['lemongrass', 'soup']);

  const stemParts = buildHighlightedTextParts('Fish Cake Curry', 'fishes');
  const stemHighlighted = stemParts.filter((p) => p.highlighted).map((p) => p.text.toLowerCase());
  assert.deepEqual(stemHighlighted, ['fish']);
});
