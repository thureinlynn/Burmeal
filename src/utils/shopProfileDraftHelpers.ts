import { Shop } from '../types';
import { isDefaultCoverImage } from './coverDesigns';
import { normalizeShopServiceBadges, ShopServiceBadgeId } from './shopServiceBadges';

export interface ShopProfileDraft {
  shopName: string;
  bio: string;
  cuisineType: string;
  locationArea: string;
  operatingHours: string;
  address: string;
  city: string;
  region: string;
  country: string;
  coverImage: string;
  avatarImage: string;
  profileImageUrl: string;
  latitude: number | undefined;
  longitude: number | undefined;
  facebookUrl: string;
  website: string;
  whatsappPhone: string;
  viberPhone: string;
  lineId: string;
  phoneNumber: string;
  serviceBadges: ShopServiceBadgeId[];
  isOpen: boolean;
}

export function extractShopProfileDraft(shop: Shop): ShopProfileDraft {
  return {
    shopName: shop.name ?? '',
    bio: shop.bio ?? '',
    cuisineType: shop.cuisineType ?? '',
    locationArea: shop.locationArea ?? '',
    operatingHours: shop.operatingHours || '7:00 AM - 8:30 PM',
    address: shop.address || '',
    city: shop.city || '',
    region: shop.region || '',
    country: shop.country || 'Myanmar',
    coverImage: isDefaultCoverImage(shop.coverImage) ? '' : shop.coverImage || '',
    avatarImage: shop.avatarImage ?? '',
    profileImageUrl: shop.profileImageUrl || '',
    latitude: shop.latitude,
    longitude: shop.longitude,
    facebookUrl: shop.facebookUrl || '',
    website: shop.website || '',
    whatsappPhone: shop.whatsappPhone || '',
    viberPhone: shop.viberPhone || '',
    lineId: shop.lineId || '',
    phoneNumber: shop.phoneNumber || '',
    serviceBadges: normalizeShopServiceBadges(
      shop.serviceBadges ?? (shop as any).service_badges
    ),
    isOpen: shop.isOpen !== false,
  };
}

function areBadgesEqual(a: ShopServiceBadgeId[], b: ShopServiceBadgeId[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function areFieldValuesEqual<K extends keyof ShopProfileDraft>(
  key: K,
  a: ShopProfileDraft[K],
  b: ShopProfileDraft[K]
): boolean {
  if (key === 'serviceBadges') {
    return areBadgesEqual(a as ShopServiceBadgeId[], b as ShopServiceBadgeId[]);
  }
  return a === b;
}

export interface MergeShopDraftResult {
  nextDraft: ShopProfileDraft;
  resetCoverPreviewError: boolean;
  resetProfilePreviewError: boolean;
}

/**
 * Synchronizes ShopDashboard's editable Shop Info draft when the parent `shop` prop updates
 * (for example after attaching/removing a profile or cover photo, toggling open/closed, or
 * receiving a background server/Firestore refresh).
 *
 * Unsaved edits made by the shop owner (such as Location Area / Neighborhood or Shop Story / Bio)
 * are preserved unless the shop ID itself changed.
 */
export function mergeShopDraftFromPropUpdate(
  currentDraft: ShopProfileDraft,
  prevShop: Shop | null | undefined,
  nextShop: Shop
): MergeShopDraftResult {
  const nextBaseline = extractShopProfileDraft(nextShop);

  if (!prevShop || prevShop.id !== nextShop.id) {
    return {
      nextDraft: nextBaseline,
      resetCoverPreviewError: true,
      resetProfilePreviewError: true,
    };
  }

  const prevBaseline = extractShopProfileDraft(prevShop);
  const nextDraft: ShopProfileDraft = { ...currentDraft };

  (Object.keys(nextBaseline) as Array<keyof ShopProfileDraft>).forEach((key) => {
    const prevVal = prevBaseline[key];
    const nextVal = nextBaseline[key];
    const currVal = currentDraft[key];

    const propChanged = !areFieldValuesEqual(key, prevVal, nextVal);
    if (!propChanged) {
      // The parent shop prop did not change this field (e.g. only coverImage or profileImageUrl changed).
      // Keep whatever the user currently has in the form input.
      return;
    }

    const userHadUnsavedEdit = !areFieldValuesEqual(key, currVal, prevVal);
    if (!userHadUnsavedEdit || areFieldValuesEqual(key, currVal, nextVal)) {
      (nextDraft as Record<keyof ShopProfileDraft, unknown>)[key] = nextVal;
    }
  });

  return {
    nextDraft,
    resetCoverPreviewError: prevBaseline.coverImage !== nextBaseline.coverImage,
    resetProfilePreviewError:
      prevBaseline.profileImageUrl !== nextBaseline.profileImageUrl ||
      prevBaseline.avatarImage !== nextBaseline.avatarImage,
  };
}
