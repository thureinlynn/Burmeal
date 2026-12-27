import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SHOP_OWNER_TUTORIAL_STEPS,
  clampTutorialStepIndex,
  computeShopOwnerSetupChecklist,
  getShopTutorialStorageKey,
  shouldAutoOpenShopTutorial,
} from './shopOwnerTutorialHelpers';
import { MenuItem, Shop } from '../types';

const baseShop: Partial<Shop> = {
  id: 'shop_123',
  ownerId: 'owner_abc',
  name: 'Mingalaba Kitchen',
  bio: '',
  operatingHours: '',
  locationArea: '',
  address: '',
};

test('SHOP_OWNER_TUTORIAL_STEPS has 5 distinct steps with complete EN/MY copy', () => {
  assert.equal(SHOP_OWNER_TUTORIAL_STEPS.length, 5);
  const ids = new Set<string>();
  for (const step of SHOP_OWNER_TUTORIAL_STEPS) {
    assert.ok(!ids.has(step.id), `Duplicate step id: ${step.id}`);
    ids.add(step.id);
    assert.ok(step.titleEn.trim().length > 5);
    assert.ok(step.titleMy.trim().length > 3);
    assert.ok(step.highlightsEn.length >= 3);
    assert.ok(step.highlightsMy.length >= 3);
    assert.ok(step.actionLabelEn.trim().length > 2);
    assert.ok(step.actionLabelMy.trim().length > 2);
  }
});

test('shouldAutoOpenShopTutorial opens for new login, respects skip/complete, and respects ?autostart=1', () => {
  assert.equal(shouldAutoOpenShopTutorial(null, ''), true);
  assert.equal(
    shouldAutoOpenShopTutorial({ dismissed: false, completed: false, lastStep: 1, updatedAt: '' }, ''),
    true
  );
  assert.equal(
    shouldAutoOpenShopTutorial({ dismissed: true, completed: false, lastStep: 0, updatedAt: '' }, ''),
    false
  );
  assert.equal(
    shouldAutoOpenShopTutorial({ dismissed: false, completed: true, lastStep: 4, updatedAt: '' }, ''),
    false
  );
  assert.equal(shouldAutoOpenShopTutorial(null, '?autostart=1'), false);
  assert.equal(shouldAutoOpenShopTutorial(null, '?foo=bar&autostart=1'), false);
});

test('clampTutorialStepIndex and storage key sanitize and bound values cleanly', () => {
  assert.equal(clampTutorialStepIndex(-5), 0);
  assert.equal(clampTutorialStepIndex(2), 2);
  assert.equal(clampTutorialStepIndex(99), SHOP_OWNER_TUTORIAL_STEPS.length - 1);
  assert.equal(
    getShopTutorialStorageKey('owner:1', 'shop/2'),
    'burmeal_shop_tutorial_v1:owner_1:shop_2'
  );
});

test('computeShopOwnerSetupChecklist accurately reports missing vs completed storefront items', () => {
  const emptyChecklist = computeShopOwnerSetupChecklist(baseShop, [], []);
  assert.equal(emptyChecklist.length, 5);
  assert.equal(emptyChecklist.filter((c) => c.done).length, 0);

  const completeShop: Partial<Shop> = {
    ...baseShop,
    bio: 'Authentic Burmese dishes cooked fresh daily in Yangon.',
    operatingHours: '9:00 AM - 8:00 PM',
    whatsappPhone: '95912345678',
    address: '123 Kabar Aye Pagoda Rd',
    latitude: 16.84,
    longitude: 96.17,
    profileImageUrl: 'https://cdn.example.com/profile.jpg',
  };
  const oneDish: MenuItem[] = [
    {
      id: 'm1',
      shopId: 'shop_123',
      title: 'Mohinga',
      description: 'Fish soup',
      image: '',
      price: 10,
      category: 'Noodles & Broth',
      menuType: 'WEEKLY',
      isVegetarian: false,
      isHalal: false,
      createdAt: new Date().toISOString(),
    },
  ];
  const readyChecklist = computeShopOwnerSetupChecklist(completeShop, oneDish, []);
  assert.equal(readyChecklist.every((c) => c.done), true);
});
