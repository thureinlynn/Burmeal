import test from 'node:test';
import assert from 'node:assert/strict';
import { Shop } from '../types';
import {
  extractShopProfileDraft,
  mergeShopDraftFromPropUpdate,
} from './shopProfileDraftHelpers.ts';

const baseShop: Shop = {
  id: 'shop_1',
  ownerId: 'owner_1',
  name: 'Golden Yangon Kitchen',
  bio: 'Default bio tagline',
  coverImage: 'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/regional-covers/country_cover_mm_1794569770146.jpg',
  avatarImage: '',
  profileImageUrl: '',
  status: 'APPROVED',
  cuisineType: 'Burmese',
  locationArea: 'Default Neighborhood',
  operatingHours: '7:00 AM - 8:30 PM',
  address: '123 Main St',
  city: 'Yangon',
  region: 'Yangon Region',
  country: 'Myanmar',
  createdAt: '2026-01-01T00:00:00.000Z',
  isOpen: true,
  serviceBadges: ['ONLINE_ORDER'],
};

test('mergeShopDraftFromPropUpdate preserves unsaved locationArea, bio, and other fields when profile or cover image is attached', () => {
  const initialDraft = extractShopProfileDraft(baseShop);
  assert.equal(initialDraft.locationArea, 'Default Neighborhood');
  assert.equal(initialDraft.bio, 'Default bio tagline');
  assert.equal(initialDraft.coverImage, '');

  // User edits Location Area, Shop Story / Bio, Shop Name, and Address before attaching images
  const dirtyDraft = {
    ...initialDraft,
    shopName: 'Golden Yangon Express',
    locationArea: 'Downtown Heritage District',
    bio: 'Authentic family Mohinga & Laphet Thoke since 1998.',
    address: '456 Heritage Ave',
    whatsappPhone: '959123456789',
  };

  // 1. User attaches Profile Image -> parent updates shop.profileImageUrl & shop.avatarImage
  const profileUrl = 'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/public/owner_1-123.png';
  const shopAfterProfileUpload: Shop = {
    ...baseShop,
    profileImageUrl: profileUrl,
    avatarImage: profileUrl,
  };

  const afterProfile = mergeShopDraftFromPropUpdate(
    { ...dirtyDraft, profileImageUrl: profileUrl, avatarImage: profileUrl },
    baseShop,
    shopAfterProfileUpload
  );

  assert.equal(afterProfile.nextDraft.locationArea, 'Downtown Heritage District');
  assert.equal(afterProfile.nextDraft.bio, 'Authentic family Mohinga & Laphet Thoke since 1998.');
  assert.equal(afterProfile.nextDraft.shopName, 'Golden Yangon Express');
  assert.equal(afterProfile.nextDraft.address, '456 Heritage Ave');
  assert.equal(afterProfile.nextDraft.whatsappPhone, '959123456789');
  assert.equal(afterProfile.nextDraft.profileImageUrl, profileUrl);
  assert.equal(afterProfile.resetProfilePreviewError, true);
  assert.equal(afterProfile.resetCoverPreviewError, false);

  // 2. User attaches Cover Image -> parent updates shop.coverImage
  const coverUrl = 'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/public/cover-shop_1-456.jpg';
  const shopAfterCoverUpload: Shop = {
    ...shopAfterProfileUpload,
    coverImage: coverUrl,
  };

  const afterCover = mergeShopDraftFromPropUpdate(
    { ...afterProfile.nextDraft, coverImage: coverUrl },
    shopAfterProfileUpload,
    shopAfterCoverUpload
  );

  assert.equal(afterCover.nextDraft.locationArea, 'Downtown Heritage District');
  assert.equal(afterCover.nextDraft.bio, 'Authentic family Mohinga & Laphet Thoke since 1998.');
  assert.equal(afterCover.nextDraft.profileImageUrl, profileUrl);
  assert.equal(afterCover.nextDraft.coverImage, coverUrl);
  assert.equal(afterCover.resetCoverPreviewError, true);
  assert.equal(afterCover.resetProfilePreviewError, false);

  // 3. Background reload updates followerCount/itemCount on shop -> still preserves unsaved edits
  const shopAfterReload: Shop = {
    ...shopAfterCoverUpload,
    followerCount: 12,
    itemCount: 8,
  };
  const afterReload = mergeShopDraftFromPropUpdate(
    afterCover.nextDraft,
    shopAfterCoverUpload,
    shopAfterReload
  );
  assert.equal(afterReload.nextDraft.locationArea, 'Downtown Heritage District');
  assert.equal(afterReload.nextDraft.bio, 'Authentic family Mohinga & Laphet Thoke since 1998.');
});

test('mergeShopDraftFromPropUpdate applies clean prop updates and resets all fields when switching to another shop ID', () => {
  const initialDraft = extractShopProfileDraft(baseShop);
  const userEditedBioOnly = {
    ...initialDraft,
    bio: 'User custom story in progress',
  };

  // Remote update changes operatingHours (clean) and bio (dirty)
  const remoteUpdated: Shop = {
    ...baseShop,
    operatingHours: '8:00 AM - 9:00 PM',
    bio: 'Remote bio from another tab',
  };

  const merged = mergeShopDraftFromPropUpdate(userEditedBioOnly, baseShop, remoteUpdated);
  assert.equal(merged.nextDraft.operatingHours, '8:00 AM - 9:00 PM');
  assert.equal(merged.nextDraft.bio, 'User custom story in progress');

  // Switching to a completely different shop ID resets all fields cleanly
  const otherShop: Shop = {
    ...baseShop,
    id: 'shop_2',
    name: 'Second Kitchen',
    locationArea: 'Mandalay Downtown',
    bio: 'Second shop bio',
  };
  const switched = mergeShopDraftFromPropUpdate(merged.nextDraft, remoteUpdated, otherShop);
  assert.equal(switched.nextDraft.shopName, 'Second Kitchen');
  assert.equal(switched.nextDraft.locationArea, 'Mandalay Downtown');
  assert.equal(switched.nextDraft.bio, 'Second shop bio');
  assert.equal(switched.resetCoverPreviewError, true);
  assert.equal(switched.resetProfilePreviewError, true);
});
