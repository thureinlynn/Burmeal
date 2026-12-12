import test from 'node:test';
import assert from 'node:assert/strict';
import { filterMenuItems, buildContactLinks, matchesRegionFilter, formatPrice } from './filter';
import { MenuItem } from '../types';

const mockItems: MenuItem[] = [
  {
    id: 'm1',
    shopId: 's1',
    shopName: 'Mandalay Morning Teahouse',
    title: 'Traditional Mohinga',
    description: 'Aromatic lemongrass fish noodle soup',
    image: '/test.jpg',
    price: 8.5,
    category: 'Noodles',
    menuType: 'SPECIAL',
    isVegetarian: false,
    isHalal: true,
    specialDate: '2026-11-05',
    createdAt: '2026-11-05T08:00:00Z',
  },
  {
    id: 'm2',
    shopId: 's1',
    shopName: 'Mandalay Morning Teahouse',
    title: 'Crispy Samosa Thoke',
    description: 'Crushed vegetarian samosa salad',
    image: '/test2.jpg',
    price: 6.0,
    category: 'Salads',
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
    description: 'Creamy coconut curried broth with egg',
    image: '/test3.jpg',
    price: 11.0,
    category: 'Noodles',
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
    description: 'Authentic fermented laphet leaves from Shan State',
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

test('filterMenuItems filters by search query matching title, shop, and unitLabel', () => {
  const result1 = filterMenuItems(mockItems, { query: 'mohinga' });
  assert.equal(result1.length, 1);
  assert.equal(result1[0].id, 'm1');

  const result2 = filterMenuItems(mockItems, { query: 'Rangoon' });
  assert.equal(result2.length, 2);
  assert.deepEqual(
    result2.map((r) => r.id),
    ['m3', 'm4']
  );

  const resultByUnit = filterMenuItems(mockItems, { query: '500g jar' });
  assert.equal(resultByUnit.length, 1);
  assert.equal(resultByUnit[0].id, 'm4');
});

test('filterMenuItems filters by menu type and includes GROCERY in ALL', () => {
  const specials = filterMenuItems(mockItems, { menuType: 'SPECIAL' });
  assert.equal(specials.length, 1);
  assert.equal(specials[0].title, 'Traditional Mohinga');

  const permanent = filterMenuItems(mockItems, { menuType: 'PERMANENT' });
  assert.equal(permanent.length, 1);
  assert.equal(permanent[0].title, 'Crispy Samosa Thoke');

  const grocery = filterMenuItems(mockItems, { menuType: 'GROCERY' });
  assert.equal(grocery.length, 1);
  assert.equal(grocery[0].title, 'Pickled Tea Leaf Jar');

  const allMenu = filterMenuItems(mockItems, { menuType: 'ALL' });
  assert.deepEqual(
    allMenu.map((i) => i.menuType),
    ['PERMANENT', 'WEEKLY', 'GROCERY']
  );
});

test('filterMenuItems filters by dietary requirements', () => {
  const vegItems = filterMenuItems(mockItems, { isVegetarian: true });
  assert.equal(vegItems.length, 2);
  assert.equal(vegItems.every((i) => i.isVegetarian), true);

  const halalItems = filterMenuItems(mockItems, { isHalal: true });
  assert.equal(halalItems.length, 3);
});

test('buildContactLinks formats whatsapp and tel links properly', () => {
  const links = buildContactLinks({
    whatsappPhone: '+95 912-345-678',
    itemTitle: 'Traditional Mohinga',
    phoneNumber: '+95912345678',
  });

  assert.ok(links.whatsappUrl?.includes('https://wa.me/95912345678'));
  assert.ok(links.whatsappUrl?.includes('Traditional%20Mohinga'));
  assert.equal(links.telUrl, 'tel:+95912345678');
});

test('matchesRegionFilter and formatPrice support UAE and Vietnam cities, aliases, and currencies', () => {
  const dubaiShop = {
    name: 'Deira Burmese Kitchen',
    country: 'United Arab Emirates',
    region: 'Dubai (Deira, Al Rigga & Satwa)',
    city: 'Dubai',
    locationArea: 'Al Rigga',
    address: 'Al Rigga St',
  };
  assert.equal(matchesRegionFilter(dubaiShop, 'AE-ALL', 'UAE'), true);
  assert.equal(matchesRegionFilter(dubaiShop, 'AE-DXB', 'UAE'), true);
  assert.equal(matchesRegionFilter(dubaiShop, 'AE-AUH', 'UAE'), false);

  const saigonShop = {
    name: 'Saigon Tea Leaf',
    country: 'Vietnam',
    region: 'Ho Chi Minh City (District 1, District 7 & Thao Dien)',
    city: 'Ho Chi Minh City',
    locationArea: 'Thao Dien',
    address: 'District 2',
  };
  assert.equal(matchesRegionFilter(saigonShop, 'VN-ALL', 'Vietnam'), true);
  assert.equal(matchesRegionFilter(saigonShop, 'VN-SGN', 'Vietnam'), true);
  assert.equal(matchesRegionFilter(saigonShop, 'VN-HAN', 'Vietnam'), false);

  assert.equal(formatPrice(35, 'UAE'), 'AED 35.00');
  assert.equal(formatPrice(85000, 'Vietnam'), '85,000 ₫');
});

