import { MenuItem, MenuType, Shop } from '../types';
import { filterMenuItems, matchesRegionFilter } from './filter';
import { filterOutSeededMockMenuItems, filterOutSeededMockShops } from './mockCleanup';
import { sortHomeFeedMenuItems } from './feedSortHelpers';
import { isWeeklyMenuItemExpired } from './weeklyMenuHelpers';
import { searchShops } from './smartSearch';

export function mergeUniqueIds(...lists: Array<Iterable<string> | undefined | null>): string[] {
  const seen = new Set<string>();
  for (const list of lists) {
    if (!list) continue;
    for (const id of list) {
      if (id && typeof id === 'string') {
        seen.add(id);
      }
    }
  }
  return Array.from(seen);
}

export function normalizeNonNegativeCount(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.floor(value));
  }
  return Math.max(0, Math.floor(fallback));
}

export function applyCountDelta(currentCount: unknown, delta: number): number {
  const base = normalizeNonNegativeCount(currentCount, 0);
  return Math.max(0, base + Math.trunc(delta));
}

export function mergeUniqueShops(...shopLists: Array<Shop[] | undefined | null>): Shop[] {
  const map = new Map<string, Shop>();
  for (const list of shopLists) {
    if (!list) continue;
    for (const shop of list) {
      if (!shop?.id) continue;
      const prev = map.get(shop.id);
      const normalizedCount =
        typeof shop.followerCount === 'number' && Number.isFinite(shop.followerCount)
          ? Math.max(0, Math.floor(shop.followerCount))
          : undefined;
      map.set(
        shop.id,
        prev
          ? {
              ...prev,
              ...shop,
              followerCount: normalizedCount !== undefined ? normalizedCount : prev.followerCount,
              isPremium: Boolean(prev.isPremium || shop.isPremium),
            }
          : normalizedCount !== undefined
          ? { ...shop, followerCount: normalizedCount }
          : shop
      );
    }
  }
  return Array.from(map.values());
}

export function mergeUniqueMenuItems(...itemLists: Array<MenuItem[] | undefined | null>): MenuItem[] {
  const map = new Map<string, MenuItem>();
  for (const list of itemLists) {
    if (!list) continue;
    for (const item of list) {
      if (!item?.id) continue;
      const prev = map.get(item.id);
      const normalizedCount =
        typeof item.saveCount === 'number' && Number.isFinite(item.saveCount)
          ? Math.max(0, Math.floor(item.saveCount))
          : undefined;
      map.set(
        item.id,
        prev
          ? {
              ...prev,
              ...item,
              saveCount: normalizedCount !== undefined ? normalizedCount : prev.saveCount,
            }
          : normalizedCount !== undefined
          ? { ...item, saveCount: normalizedCount }
          : item
      );
    }
  }
  return Array.from(map.values());
}

export function applyFollowDeltaToShops(
  shops: Shop[],
  shopId: string,
  nextFollowed: boolean,
  authoritativeCount?: number
): Shop[] {
  return shops.map((s) =>
    s.id === shopId
      ? {
          ...s,
          isFollowed: nextFollowed,
          followerCount:
            typeof authoritativeCount === 'number' && Number.isFinite(authoritativeCount)
              ? normalizeNonNegativeCount(authoritativeCount, 0)
              : applyCountDelta(s.followerCount, nextFollowed ? 1 : -1),
        }
      : s
  );
}

export function applySaveDeltaToMenuItems(
  items: MenuItem[],
  itemId: string,
  nextSaved: boolean,
  authoritativeCount?: number
): MenuItem[] {
  return items.map((item) =>
    item.id === itemId
      ? {
          ...item,
          isSaved: nextSaved,
          saveCount:
            typeof authoritativeCount === 'number' && Number.isFinite(authoritativeCount)
              ? normalizeNonNegativeCount(authoritativeCount, 0)
              : applyCountDelta(item.saveCount, nextSaved ? 1 : -1),
        }
      : item
  );
}

export function applyFollowStateToShops(shops: Shop[], followedIds: Set<string>): Shop[] {
  return shops.map((s) => ({
    ...s,
    isFollowed: followedIds.has(s.id),
  }));
}

export function applySaveStateToMenuItems(items: MenuItem[], savedIds: Set<string>): MenuItem[] {
  return items.map((item) => ({
    ...item,
    isSaved: savedIds.has(item.id),
  }));
}

export function sortShopsAlphabetically<T extends Pick<Shop, 'id' | 'name'>>(shops: readonly T[]): T[] {
  return [...shops].sort((a, b) => {
    const nameCompare = (a.name || '').trim().localeCompare((b.name || '').trim(), undefined, {
      sensitivity: 'base',
      numeric: true,
    });
    if (nameCompare !== 0) return nameCompare;
    return (a.id || '').localeCompare(b.id || '');
  });
}

export function isShopOpenForPublic(shop?: Pick<Shop, 'isOpen'> | null): boolean {
  return shop?.isOpen !== false;
}

export function buildDisplayedShops(
  backendShops: Shop[],
  firestoreShops: Shop[],
  followedIds: Set<string>,
  regionFilter?: { country?: string; regionId?: string },
  allItems: MenuItem[] = [],
  nowMs: number = Date.now(),
  query?: string
): Shop[] {
  // Firestore overrides matching SQLite shop records so online edits (including closing a shop) always take precedence
  const merged = filterOutSeededMockShops(mergeUniqueShops(backendShops, firestoreShops)).filter((s) => {
    if (s.status && s.status !== 'APPROVED') return false;
    if (!isShopOpenForPublic(s)) return false;
    if (!regionFilter?.country && !regionFilter?.regionId) return true;
    return matchesRegionFilter(s, regionFilter?.regionId, regionFilter?.country);
  });
  const itemCounts = new Map<string, number>();
  const activeItems: MenuItem[] = [];
  for (const item of allItems) {
    if (item?.shopId && !isWeeklyMenuItemExpired(item, nowMs)) {
      itemCounts.set(item.shopId, (itemCounts.get(item.shopId) || 0) + 1);
      activeItems.push(item);
    }
  }
  const withCounts = merged.map((s) => {
    const dynamicCount = itemCounts.get(s.id);
    return dynamicCount !== undefined ? { ...s, itemCount: dynamicCount } : s;
  });
  const withFollow = applyFollowStateToShops(withCounts, followedIds);
  const sorted = sortShopsAlphabetically(withFollow);
  if (query && query.trim()) {
    return searchShops(sorted, query, activeItems).map((m) => m.item);
  }
  return sorted;
}

export function buildDisplayedMenuItems(
  backendItems: MenuItem[],
  firestoreItems: MenuItem[],
  allShops: Shop[],
  savedIds: Set<string>,
  filters: {
    shopId?: string | null;
    country?: string;
    regionId?: string;
    menuType?: MenuType | 'ALL';
    category?: string;
    isVegetarian?: boolean;
    isHalal?: boolean;
    query?: string;
    includeClosed?: boolean;
    followedIds?: Set<string>;
    sortSeed?: string;
    nowMs?: number;
  }
): MenuItem[] {
  const shopMap = new Map(allShops.map((s) => [s.id, s]));
  const nowMs = filters.nowMs ?? Date.now();

  // Merge backend and Firestore items first (Firestore overrides matching IDs) and enrich shop metadata
  const mergedRaw = mergeUniqueMenuItems(backendItems, firestoreItems).map((item) => {
    const shop = shopMap.get(item.shopId);
    const shopCountry = item.shopCountry || item.country || shop?.country;
    const shopRegion = item.shopRegion || shop?.region;
    const shopCity = item.shopCity || shop?.city;
    const shopName = item.shopName || shop?.name || 'Local Kitchen';
    return {
      ...item,
      shopName,
      shopCountry,
      shopRegion,
      shopCity,
      country: shopCountry,
      contactLinks:
        item.contactLinks ||
        (shop
          ? {
              whatsappPhone: shop.whatsappPhone,
              viberPhone: shop.viberPhone,
              lineId: shop.lineId,
              facebookUrl: shop.facebookUrl,
              phoneNumber: shop.phoneNumber,
            }
          : undefined),
    };
  });

  const shopFiltered = mergedRaw.filter((item) => {
    if (isWeeklyMenuItemExpired(item, nowMs)) {
      return false;
    }
    const shop = shopMap.get(item.shopId);
    if (shop && !filters.includeClosed && !isShopOpenForPublic(shop)) {
      return false;
    }
    if (shop && shop.status && shop.status !== 'APPROVED' && !filters.shopId) {
      return false;
    }
    if (!filters.shopId && (filters.country || filters.regionId)) {
      const regionCandidate = {
        name: item.shopName || shop?.name || '',
        country: item.shopCountry || item.country || shop?.country,
        region: item.shopRegion || shop?.region,
        city: item.shopCity || shop?.city,
        locationArea: shop?.locationArea || '',
        address: shop?.address || '',
      };
      if (!matchesRegionFilter(regionCandidate, filters.regionId, filters.country)) {
        return false;
      }
    }
    return true;
  });

  const cleanCandidates = filterOutSeededMockMenuItems(shopFiltered);
  const filtered = filterMenuItems(
    cleanCandidates,
    {
      shopId: filters.shopId || undefined,
      menuType: filters.menuType,
      category: filters.category,
      isVegetarian: filters.isVegetarian,
      isHalal: filters.isHalal,
      query: filters.query,
    },
    allShops
  );

  const savedApplied = applySaveStateToMenuItems(filtered, savedIds);
  // Only apply discovery seed shuffle when no active search query is ranking relevance
  if (!filters.shopId && filters.sortSeed && (!filters.query || !filters.query.trim())) {
    return sortHomeFeedMenuItems(savedApplied, {
      followedIds: filters.followedIds ?? new Set<string>(),
      shopsLookup: allShops,
      seed: filters.sortSeed,
    });
  }
  return savedApplied;
}

export function filterFollowedShops(allShops: Shop[], followedIds: Set<string>): Shop[] {
  const map = new Map<string, Shop>();
  for (const shop of allShops) {
    if (followedIds.has(shop.id) && isShopOpenForPublic(shop)) {
      map.set(shop.id, { ...shop, isFollowed: true });
    }
  }
  return Array.from(map.values());
}

export function filterFollowedMenuItems(
  allItems: MenuItem[],
  followedIds: Set<string>,
  savedIds: Set<string>,
  filters?: {
    menuType?: string;
    category?: string;
    isVegetarian?: boolean;
    isHalal?: boolean;
    query?: string;
    nowMs?: number;
  },
  shopsLookup: Shop[] = []
): MenuItem[] {
  const nowMs = filters?.nowMs ?? Date.now();
  const shopMap = new Map(shopsLookup.map((s) => [s.id, s]));
  const followedPool = allItems.filter((item) => {
    if (isWeeklyMenuItemExpired(item, nowMs)) return false;
    if (!followedIds.has(item.shopId)) return false;
    const shop = shopMap.get(item.shopId);
    if (shop && !isShopOpenForPublic(shop)) return false;
    return true;
  });

  const filtered = filterMenuItems(
    followedPool,
    {
      menuType: filters?.menuType as MenuType | 'ALL' | undefined,
      category: filters?.category,
      isVegetarian: filters?.isVegetarian,
      isHalal: filters?.isHalal,
      query: filters?.query,
    },
    shopsLookup
  );

  return filtered.map((item) => ({
    ...item,
    isSaved: savedIds.has(item.id),
  }));
}

export function filterSavedMenuItems(
  allItems: MenuItem[],
  savedIds: Set<string>,
  shopsLookup: Shop[] = [],
  nowMs: number = Date.now()
): MenuItem[] {
  const shopMap = new Map(shopsLookup.map((s) => [s.id, s]));
  const result = new Map<string, MenuItem>();

  for (const item of allItems) {
    if (savedIds.has(item.id)) {
      if (isWeeklyMenuItemExpired(item, nowMs)) {
        continue;
      }
      const shop = shopMap.get(item.shopId);
      if (shop && !isShopOpenForPublic(shop)) {
        continue;
      }
      result.set(item.id, {
        ...item,
        shopCountry: item.shopCountry || item.country || shop?.country,
        shopName: item.shopName || shop?.name,
        isSaved: true,
      });
    }
  }
  return Array.from(result.values());
}

const FOLLOWED_PREVIEW_MENU_PRIORITY: Record<string, number> = {
  WEEKLY: 0,
  PERMANENT: 1,
  SPECIAL: 2,
  GROCERY: 3,
};

export function selectFollowedShopPreviewDishes(
  dishes: MenuItem[],
  shopId: string,
  limit = 3
): { previewDishes: MenuItem[]; totalCount: number } {
  const shopAll = dishes.filter((d) => d.shopId === shopId);
  if (shopAll.length === 0) {
    return { previewDishes: [], totalCount: 0 };
  }

  const prioritized = shopAll
    .map((item, idx) => ({
      item,
      idx,
      priority: FOLLOWED_PREVIEW_MENU_PRIORITY[item.menuType] ?? 4,
      createdMs: item.createdAt ? Date.parse(item.createdAt) || 0 : 0,
    }))
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (b.createdMs !== a.createdMs) return b.createdMs - a.createdMs;
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);

  return {
    previewDishes: prioritized.slice(0, Math.max(0, limit)),
    totalCount: shopAll.length,
  };
}

