import React, { Suspense, useState, useEffect, useRef, useCallback } from 'react';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { useAuth } from './context/AuthContext';
import { useLanguage } from './context/LanguageContext';
import { useLocation } from './context/LocationContext';
import { MenuItem, Shop, MenuType, DailySpecialPost } from './types';
import { apiClient } from './services/apiClient';
import { firestoreService } from './services/firestoreService';
import {
  auth,
  setFirebaseAnalyticsConsent,
  setFirebaseAnalyticsUser,
  trackFirebaseAnalyticsEvent,
} from './firebase';
import {
  buildItemViewAnalyticsParams,
  buildPageViewAnalyticsParams,
  createPageViewFingerprint,
  shouldEnableFirebaseAnalytics,
} from './utils/analyticsHelpers';
import { buildMenuFetchScopeKey, buildShopFetchScopeKey } from './utils/performanceHelpers';

const deleteSupabaseStorageObjectsLazy = (urlsOrPaths: Array<string | null | undefined>) =>
  import('./services/supabaseClient').then((m) => m.deleteSupabaseStorageObjects(urlsOrPaths));
const removeShopCoverImageLazy = (url?: string | null) =>
  import('./services/supabaseClient').then((m) => m.removeShopCoverImage(url));
const removeShopProfilePictureLazy = (url?: string | null) =>
  import('./services/supabaseClient').then((m) => m.removeShopProfilePicture(url));
import {
  mergeUniqueIds,
  mergeUniqueShops,
  mergeUniqueMenuItems,
  applyCountDelta,
  applyFollowDeltaToShops,
  applySaveDeltaToMenuItems,
  normalizeNonNegativeCount,
  isShopOpenForPublic,
  buildDisplayedShops,
  buildDisplayedMenuItems,
  filterFollowedShops,
  filterFollowedMenuItems,
  filterSavedMenuItems,
} from './utils/userDataHelpers';
import { createFeedSortSeed } from './utils/feedSortHelpers';
import { filterOutSeededMockShops } from './utils/mockCleanup';
import {
  applyDailySpecialPostUpdate,
  canCreateDailySpecialPost,
  computeDailySpecialExpiry,
  mergeUniqueDailySpecialPosts,
  partitionDailySpecialPosts,
} from './utils/dailySpecialHelpers';
import {
  collectMenuItemMediaTargets,
  computeWeeklyMenuExpiry,
  partitionWeeklyMenuItems,
  resolveMenuItemExpiryOnUpdate,
} from './utils/weeklyMenuHelpers';
import {
  buildShopSlug,
  findShopBySlug,
  parseShareTargetFromLocation,
  parseShopSlugFromPathname,
} from './utils/shareHelpers';
import { buildNewShopForOwner } from './utils/authHelpers';
import { validateMenuItemLimit } from './utils/menuLimitHelpers';
import { COUNTRIES, getDefaultRegionNameForCountry } from './utils/countries';
import { Navbar } from './components/Navbar';
import { BottomNav } from './components/BottomNav';
import { FilterBar } from './components/FilterBar';
import { MenuCard } from './components/MenuCard';
import { ScrollLoadMoreSentinel } from './components/ScrollLoadMoreSentinel';
import { PAGE_LIMITS } from './utils/paginationHelpers';
import { formatShopRegionSummary } from './utils/shopRegionSummary';
import { useInfiniteScrollLimit } from './hooks/useInfiniteScrollLimit';
import { ShopCard } from './components/ShopCard';
import { PWAInstallBanner, OfflineIndicator } from './components/PWAInstallBanner';
import { CookieConsentPopup } from './components/CookieConsentPopup';
import { PublicHelpDrawer } from './components/PublicHelpDrawer';
import { SeoRegionalFooter } from './components/SeoRegionalFooter';
import {
  buildDynamicSeoMetadata,
  parseRegionalLandingPath,
  SeoRegionRoute,
} from './utils/seoRoutingHelpers';
import { LightboxImageData } from './utils/imageLightboxHelpers';
import type { ProfileSubView } from './components/CustomerProfile';
import {
  ProfileActivityEntry,
  loadProfileActivities,
  recordProfileActivity,
} from './utils/profileHelpers';
import {
  applyLocalSocialToggle,
  applyPendingSocialMutations,
  computeIdsNeedingSync,
  loadLocalSocialState,
  markLocalSocialSynced,
  reconcileRemoteSocialIds,
} from './utils/socialPersistenceHelpers';

const FollowedShopRow = lazyWithRetry(() =>
  import('./components/FollowedShopRow').then((m) => ({ default: m.FollowedShopRow }))
);
const ItemDetailModal = lazyWithRetry(() =>
  import('./components/ItemDetailModal').then((m) => ({ default: m.ItemDetailModal }))
);
const ShopProfileView = lazyWithRetry(() =>
  import('./components/ShopProfileView').then((m) => ({ default: m.ShopProfileView }))
);
const ShopDashboard = lazyWithRetry(() =>
  import('./components/ShopDashboard').then((m) => ({ default: m.ShopDashboard }))
);
const CustomerProfile = lazyWithRetry(() =>
  import('./components/CustomerProfile').then((m) => ({ default: m.CustomerProfile }))
);
const AdminPanel = lazyWithRetry(() =>
  import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const AuthModal = lazyWithRetry(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const SettingsView = lazyWithRetry(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const LocationModal = lazyWithRetry(() =>
  import('./components/LocationModal').then((m) => ({ default: m.LocationModal }))
);
const ImageLightboxModal = lazyWithRetry(() =>
  import('./components/ImageLightboxModal').then((m) => ({ default: m.ImageLightboxModal }))
);
import {
  CookieConsentChoice,
  CookieConsentPreferences,
  getStoredCookieConsent,
  saveCookieConsent,
  shouldShowCookiePopup,
} from './utils/cookieConsentHelpers';
import {
  getDidYouMeanSuggestion,
} from './utils/smartSearch';
import {
  filterOutDeletedShopEntities,
  filterOutDeletedShopScopedItems,
} from './utils/shopAccountDeletionHelpers';
import {
  Sparkles,
  Heart,
  Bookmark,
  Store,
  MapPin,
  Search,
  X,
} from 'lucide-react';

export default function App() {
  const { user, token, shopId, firebaseUid, isLoading: isAuthLoading, syncBackendSession, deleteShopAccount } = useAuth();
  const { t } = useLanguage();
  const {
    selectedCountry,
    selectedRegionId,
    selectedRegionName,
    selectedFlag,
    hasChosenLocation,
    isLocationModalOpen,
    openLocationModal,
    closeLocationModal,
    setLocation,
  } = useLocation();

  // Navigation State: 'feed' | 'following' | 'shops' | 'shop_detail' | 'saved' | 'profile' | 'shop_overview' | 'shop_menus' | 'shop_profile' | 'admin' | 'settings'
  const [currentTab, setCurrentTab] = useState<string>('feed');
  const [profileSubView, setProfileSubView] = useState<ProfileSubView>('overview');
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [selectedItemForDetail, setSelectedItemForDetail] = useState<MenuItem | null>(null);
  const [lightboxImage, setLightboxImage] = useState<LightboxImageData | null>(null);

  // Auth modal state
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authDefaultRole, setAuthDefaultRole] = useState<'CUSTOMER' | 'SHOP_OWNER'>('CUSTOMER');

  // Data states
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [dailySpecialPosts, setDailySpecialPosts] = useState<DailySpecialPost[]>([]);
  const [allBackendSpecialsCache, setAllBackendSpecialsCache] = useState<DailySpecialPost[]>([]);
  const [firestoreSpecialPosts, setFirestoreSpecialPosts] = useState<DailySpecialPost[]>([]);
  const [expiryClockMs, setExpiryClockMs] = useState<number>(() => Date.now());
  const [shops, setShops] = useState<Shop[]>([]);
  const [allBackendShopsCache, setAllBackendShopsCache] = useState<Shop[]>([]);
  const [allBackendItemsCache, setAllBackendItemsCache] = useState<MenuItem[]>([]);
  const [firestoreShopsCache, setFirestoreShopsCache] = useState<Shop[]>([]);
  const [firestoreItemsCache, setFirestoreItemsCache] = useState<MenuItem[]>([]);
  const [firestoreFollowedIds, setFirestoreFollowedIds] = useState<string[]>([]);
  const [firestoreSavedIds, setFirestoreSavedIds] = useState<string[]>([]);
  const [backendFollowedIds, setBackendFollowedIds] = useState<string[]>([]);
  const [backendSavedIds, setBackendSavedIds] = useState<string[]>([]);
  const [followingViewMode, setFollowingViewMode] = useState<'SHOPS' | 'DISHES'>('SHOPS');
  const [savedItems, setSavedItems] = useState<MenuItem[]>([]);
  const [profileActivities, setProfileActivities] = useState<ProfileActivityEntry[]>([]);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  // Dedicated Owner Shop & Menu state (never filtered out by consumer region)
  const [ownerShop, setOwnerShop] = useState<Shop | null>(null);
  const [ownerMenuItems, setOwnerMenuItems] = useState<MenuItem[]>([]);
  const [ownerDailySpecialPosts, setOwnerDailySpecialPosts] = useState<DailySpecialPost[]>([]);
  const [isOwnerLoading, setIsOwnerLoading] = useState(false);

  // Search & Filters ('ALL' = Weekly Highlights + Regular Menu is the default view)
  const [searchQuery, setSearchQuery] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('q') || '';
  });
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(() => {
    if (typeof window === 'undefined') return '';
    return (new URLSearchParams(window.location.search).get('q') || '').trim();
  });
  const [shopSearchQuery, setShopSearchQuery] = useState('');
  const [debouncedShopSearchQuery, setDebouncedShopSearchQuery] = useState('');
  const [selectedMenuType, setSelectedMenuType] = useState<MenuType>('ALL');
  const [isVegetarian, setIsVegetarian] = useState(false);
  const [isHalal, setIsHalal] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [feedSortSeed, setFeedSortSeed] = useState<string>(() => createFeedSortSeed());
  const [cookieConsent, setCookieConsent] = useState<CookieConsentPreferences | null>(() => {
    if (typeof window === 'undefined') return null;
    return getStoredCookieConsent(window.localStorage);
  });

  const showCookiePopup = shouldShowCookiePopup({
    consent: cookieConsent,
    isOnboardingBlocking: isLocationModalOpen,
  });

  const handleSelectCookieConsent = (choice: CookieConsentChoice) => {
    const saved = saveCookieConsent(
      typeof window !== 'undefined' ? window.localStorage : null,
      choice,
      typeof document !== 'undefined'
        ? (cookieStr) => {
            document.cookie = cookieStr;
          }
        : undefined
    );
    setCookieConsent(saved);
  };

  useEffect(() => {
    void setFirebaseAnalyticsConsent(shouldEnableFirebaseAnalytics(cookieConsent));
  }, [cookieConsent]);

  useEffect(() => {
    void setFirebaseAnalyticsUser(user?.id || null);
  }, [user?.id]);

  const lastPageViewFingerprintRef = useRef<string>('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = buildPageViewAnalyticsParams({
      tab: currentTab,
      country: selectedCountry,
      region: selectedRegionName,
      pagePath: window.location.pathname,
      pageLocation: window.location.href,
    });
    const fingerprint = createPageViewFingerprint(params);
    if (lastPageViewFingerprintRef.current === fingerprint) return;
    lastPageViewFingerprintRef.current = fingerprint;
    void trackFirebaseAnalyticsEvent('page_view', params);
  }, [currentTab, selectedCountry, selectedRegionName]);

  useEffect(() => {
    if (!selectedItemForDetail) return;
    void trackFirebaseAnalyticsEvent('view_item', buildItemViewAnalyticsParams(selectedItemForDetail));
  }, [selectedItemForDetail?.id]);

  useEffect(() => {
    if (!debouncedSearchQuery) return;
    void trackFirebaseAnalyticsEvent('search', {
      search_term: debouncedSearchQuery.slice(0, 100),
    });
  }, [debouncedSearchQuery]);

  const isSignedIn = Boolean(user || token);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setDebouncedSearchQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(trimmed);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const trimmed = shopSearchQuery.trim();
    if (!trimmed) {
      setDebouncedShopSearchQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedShopSearchQuery(trimmed);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [shopSearchQuery]);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setExpiryClockMs(Date.now());
    }, 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Resolve shared deep links (/{shopSlug}, ?shop=<id>, or ?item=<id> / /{shopSlug}?item=<id>) across all regions
  const pendingShareRef = React.useRef<{
    itemId?: string;
    shopId?: string;
    shopSlug?: string;
  }>(
    typeof window !== 'undefined'
      ? parseShareTargetFromLocation(
          window.location.search,
          window.location.pathname,
          window.location.hash
        )
      : {}
  );
  const fetchedShareCatalogRef = React.useRef(false);
  const hasHydratedFirestoreShopsRef = React.useRef(false);
  const hasHydratedFirestoreItemsRef = React.useRef(false);
  const lastReturnTabRef = React.useRef<string>('feed');
  const [shareResolutionTick, setShareResolutionTick] = useState(0);

  useEffect(() => {
    const target = pendingShareRef.current;
    if (!target.shopId && !target.shopSlug && !target.itemId) return;

    const canAccessShop = (shop: Shop) =>
      isShopOpenForPublic(shop) || user?.role === 'ADMIN' || shop.ownerId === user?.id;

    const syncResolvedDeepLinkUrl = (matchedShop: Shop, pool: Shop[], resolvedItemId?: string) => {
      if (typeof window === 'undefined') return;
      try {
        const currentPathSlug = parseShopSlugFromPathname(window.location.pathname);
        const computedSlug = buildShopSlug(matchedShop, pool);
        const slug =
          !hasHydratedFirestoreShopsRef.current &&
          currentPathSlug &&
          findShopBySlug(currentPathSlug, [matchedShop])?.id === matchedShop.id
            ? currentPathSlug
            : computedSlug;
        const url = new URL(window.location.href);
        if (url.hash.startsWith('#/')) {
          url.hash = '';
        }
        url.pathname = `/${encodeURIComponent(slug)}`;
        url.searchParams.delete('shop');
        if (resolvedItemId) {
          url.searchParams.set('item', resolvedItemId);
        } else {
          url.searchParams.delete('item');
        }
        const nextUrl = `${url.pathname}${url.search}${url.hash}`;
        if (window.location.pathname + window.location.search + window.location.hash !== nextUrl) {
          window.history.replaceState(
            { shopId: matchedShop.id, shopSlug: slug, itemId: resolvedItemId },
            '',
            nextUrl
          );
        }
      } catch {
        // ignore
      }
    };

    const allShopsPool = mergeUniqueShops(
      shops,
      allBackendShopsCache,
      firestoreShopsCache,
      ownerShop ? [ownerShop] : []
    );
    const allItemsPool = mergeUniqueMenuItems(
      menuItems,
      allBackendItemsCache,
      firestoreItemsCache,
      savedItems,
      ownerMenuItems
    );

    const matchedShop = target.shopId
      ? allShopsPool.find((s) => s.id === target.shopId)
      : target.shopSlug
      ? findShopBySlug(target.shopSlug, allShopsPool)
      : undefined;

    if (matchedShop) {
      if (!canAccessShop(matchedShop)) {
        if (isAuthLoading) return;
        pendingShareRef.current = {};
        setShareResolutionTick((n) => n + 1);
        return;
      }
      setSelectedShopId(matchedShop.id);
      setCurrentTab('shop_detail');

      if (!target.itemId) {
        pendingShareRef.current = {};
        setShareResolutionTick((n) => n + 1);
        syncResolvedDeepLinkUrl(matchedShop, allShopsPool);
        return;
      }

      const matchedItem = allItemsPool.find((i) => i.id === target.itemId);
      if (matchedItem) {
        setSelectedItemForDetail(matchedItem);
        pendingShareRef.current = {};
        setShareResolutionTick((n) => n + 1);
        syncResolvedDeepLinkUrl(matchedShop, allShopsPool, matchedItem.id);
        return;
      }

      // Shop matched, still waiting for item catalog to load
      pendingShareRef.current = { shopId: matchedShop.id, itemId: target.itemId };
      syncResolvedDeepLinkUrl(matchedShop, allShopsPool, target.itemId);
    } else if (target.itemId) {
      const matchedItem = allItemsPool.find((i) => i.id === target.itemId);
      if (matchedItem) {
        const parentShop = allShopsPool.find((s) => s.id === matchedItem.shopId);
        if (parentShop) {
          if (!canAccessShop(parentShop)) {
            if (isAuthLoading) return;
            pendingShareRef.current = {};
            setShareResolutionTick((n) => n + 1);
            return;
          }
          setSelectedShopId(parentShop.id);
          setCurrentTab('shop_detail');
          setSelectedItemForDetail(matchedItem);
          syncResolvedDeepLinkUrl(parentShop, allShopsPool, matchedItem.id);
          pendingShareRef.current = {};
          setShareResolutionTick((n) => n + 1);
          return;
        }
        // Item resolved before parent shop catalog finished loading
        setSelectedItemForDetail(matchedItem);
        pendingShareRef.current = { shopId: matchedItem.shopId, itemId: matchedItem.id };
      }
    }

    if (!fetchedShareCatalogRef.current) {
      fetchedShareCatalogRef.current = true;
      (async () => {
        try {
          const shopIdToFetch = pendingShareRef.current.shopId || target.shopId;
          const itemIdToFetch = pendingShareRef.current.itemId || target.itemId;

          const [backendShopsRes, fsShopsRes, singleBackendShopRes, singleFsShopRes, backendItemsRes, fsItemsRes] =
            await Promise.allSettled([
              apiClient.getShops(null, token),
              firestoreService.getAllShops(),
              shopIdToFetch ? apiClient.getShop(shopIdToFetch, token) : Promise.resolve(null),
              shopIdToFetch ? firestoreService.getShopById(shopIdToFetch) : Promise.resolve(null),
              itemIdToFetch ? apiClient.getMenuItems({}, token) : Promise.resolve(null),
              itemIdToFetch ? firestoreService.getAllMenuItems() : Promise.resolve([]),
            ]);

          const fetchedBackendShops: Shop[] = [
            ...(backendShopsRes.status === 'fulfilled' && Array.isArray(backendShopsRes.value)
              ? backendShopsRes.value
              : []),
            ...(singleBackendShopRes.status === 'fulfilled' && singleBackendShopRes.value
              ? [singleBackendShopRes.value]
              : []),
          ];
          const fetchedFsShops: Shop[] = [
            ...(fsShopsRes.status === 'fulfilled' && Array.isArray(fsShopsRes.value)
              ? fsShopsRes.value
              : []),
            ...(singleFsShopRes.status === 'fulfilled' && singleFsShopRes.value
              ? [singleFsShopRes.value]
              : []),
          ];

          if (fetchedFsShops.length > 0) {
            hasHydratedFirestoreShopsRef.current = true;
          }

          if (fetchedBackendShops.length > 0) {
            setAllBackendShopsCache((prev) => mergeUniqueShops(prev, fetchedBackendShops));
          }
          if (fetchedFsShops.length > 0) {
            setFirestoreShopsCache((prev) => mergeUniqueShops(prev, fetchedFsShops));
          }

          const fetchedBackendItems =
            backendItemsRes.status === 'fulfilled' && backendItemsRes.value?.items?.length
              ? backendItemsRes.value.items
              : [];
          const fetchedFsItems =
            fsItemsRes.status === 'fulfilled' && Array.isArray(fsItemsRes.value)
              ? fsItemsRes.value
              : [];

          if (fetchedBackendItems.length > 0) {
            setAllBackendItemsCache((prev) => mergeUniqueMenuItems(prev, fetchedBackendItems));
          }
          if (fetchedFsItems.length > 0) {
            hasHydratedFirestoreItemsRef.current = true;
            setFirestoreItemsCache((prev) => mergeUniqueMenuItems(prev, fetchedFsItems));
          }

          // Check whether anything actually matched; only release pending lock once Firestore hydrated
          const combinedShops = mergeUniqueShops(
            allShopsPool,
            fetchedBackendShops,
            fetchedFsShops
          );
          const combinedItems = mergeUniqueMenuItems(
            allItemsPool,
            fetchedBackendItems,
            fetchedFsItems
          );
          const finalTarget = pendingShareRef.current;
          const foundItem = finalTarget.itemId
            ? combinedItems.find((i) => i.id === finalTarget.itemId)
            : undefined;
          const resolvedShopId = finalTarget.shopId || foundItem?.shopId;
          const foundShop = resolvedShopId
            ? combinedShops.find((s) => s.id === resolvedShopId)
            : finalTarget.shopSlug
            ? findShopBySlug(finalTarget.shopSlug, combinedShops)
            : undefined;

          if (foundShop && canAccessShop(foundShop)) {
            setSelectedShopId(foundShop.id);
            setCurrentTab('shop_detail');
          }

          const shopsSettled = hasHydratedFirestoreShopsRef.current || fetchedFsShops.length > 0;
          const itemsSettled = hasHydratedFirestoreItemsRef.current || fetchedFsItems.length > 0;

          if ((shopsSettled && !foundShop) || (foundShop && finalTarget.itemId && itemsSettled && !foundItem)) {
            pendingShareRef.current = {};
            setShareResolutionTick((n) => n + 1);
          }
        } catch {
          if (hasHydratedFirestoreShopsRef.current) {
            pendingShareRef.current = {};
            setShareResolutionTick((n) => n + 1);
          }
        }
      })();
    }
  }, [
    shops,
    allBackendShopsCache,
    firestoreShopsCache,
    menuItems,
    allBackendItemsCache,
    firestoreItemsCache,
    savedItems,
    ownerShop,
    ownerMenuItems,
    token,
    user?.role,
    user?.id,
    isAuthLoading,
  ]);

  // Effective cross-device IDs (Firestore real-time UID/email source of truth + backend session fallback)
  const effectiveFollowedIds = React.useMemo(
    () => new Set(mergeUniqueIds(firestoreFollowedIds, backendFollowedIds)),
    [firestoreFollowedIds, backendFollowedIds]
  );

  const effectiveSavedIds = React.useMemo(
    () => new Set(mergeUniqueIds(firestoreSavedIds, backendSavedIds)),
    [firestoreSavedIds, backendSavedIds]
  );

  const effectiveFollowedIdsRef = useRef(effectiveFollowedIds);
  effectiveFollowedIdsRef.current = effectiveFollowedIds;
  const effectiveSavedIdsRef = useRef(effectiveSavedIds);
  effectiveSavedIdsRef.current = effectiveSavedIds;
  const firestoreFollowedIdsRef = useRef(firestoreFollowedIds);
  firestoreFollowedIdsRef.current = firestoreFollowedIds;
  const firestoreSavedIdsRef = useRef(firestoreSavedIds);
  firestoreSavedIdsRef.current = firestoreSavedIds;
  const backendFollowedIdsRef = useRef(backendFollowedIds);
  backendFollowedIdsRef.current = backendFollowedIds;
  const backendSavedIdsRef = useRef(backendSavedIds);
  backendSavedIdsRef.current = backendSavedIds;
  const currentTabRef = useRef(currentTab);
  currentTabRef.current = currentTab;

  const hasAuthoritativeFirestoreFollowsRef = useRef(false);
  const hasAuthoritativeFirestoreSavedRef = useRef(false);
  const prevAuthoritativeFirestoreFollowsRef = useRef<Set<string>>(new Set());
  const prevAuthoritativeFirestoreSavedRef = useRef<Set<string>>(new Set());
  const hasBackendSocialLoadedRef = useRef(false);
  const syncedRemoteDiffKeyRef = useRef<string>('');
  const getBrowserStorage = () =>
    typeof window !== 'undefined' ? window.localStorage : null;

  // Hydrate per-user cached social IDs synchronously on sign-in / reload so Followed Shops & Saved Items never flash empty
  useEffect(() => {
    const storage = getBrowserStorage();
    if (!isSignedIn || !user?.id) {
      hasAuthoritativeFirestoreFollowsRef.current = false;
      hasAuthoritativeFirestoreSavedRef.current = false;
      prevAuthoritativeFirestoreFollowsRef.current = new Set();
      prevAuthoritativeFirestoreSavedRef.current = new Set();
      hasBackendSocialLoadedRef.current = false;
      syncedRemoteDiffKeyRef.current = '';
      if (!isSignedIn) {
        setFirestoreFollowedIds([]);
        setFirestoreSavedIds([]);
        setBackendFollowedIds([]);
        setBackendSavedIds([]);
      }
      return;
    }

    const cached = loadLocalSocialState(storage, user.id);
    const initialFollowed = applyPendingSocialMutations(cached.followedShopIds, cached.pendingFollows);
    const initialSaved = applyPendingSocialMutations(cached.savedItemIds, cached.pendingSaves);
    const deletedFollows = new Set(
      Object.entries(cached.pendingFollows)
        .filter(([, desired]) => desired === false)
        .map(([id]) => id)
    );
    const deletedSaves = new Set(
      Object.entries(cached.pendingSaves)
        .filter(([, desired]) => desired === false)
        .map(([id]) => id)
    );
    if (initialFollowed.length > 0 || deletedFollows.size > 0) {
      setBackendFollowedIds((prev) =>
        mergeUniqueIds(prev, initialFollowed).filter((id) => !deletedFollows.has(id))
      );
    }
    if (initialSaved.length > 0 || deletedSaves.size > 0) {
      setBackendSavedIds((prev) =>
        mergeUniqueIds(prev, initialSaved).filter((id) => !deletedSaves.has(id))
      );
    }
  }, [isSignedIn, user?.id]);

  // Subscribe to global Firestore shops, menu_items, & daily_special_posts caches
  useEffect(() => {
    const unsubShops = firestoreService.subscribeShops((fsShops) => {
      hasHydratedFirestoreShopsRef.current = true;
      setFirestoreShopsCache(fsShops);
    });
    const unsubItems = firestoreService.subscribeMenuItems((fsItems) => {
      hasHydratedFirestoreItemsRef.current = true;
      setFirestoreItemsCache(fsItems);
    });
    const unsubSpecials = firestoreService.subscribeDailySpecialPosts((fsPosts) => {
      setFirestoreSpecialPosts(fsPosts);
    });
    return () => {
      unsubShops();
      unsubItems();
      unsubSpecials();
    };
  }, []);

  // Subscribe to Firestore follows & saved_items once Firebase Auth is ready
  useEffect(() => {
    if (!firebaseUid || (!user?.id && !user?.email)) {
      hasAuthoritativeFirestoreFollowsRef.current = false;
      hasAuthoritativeFirestoreSavedRef.current = false;
      prevAuthoritativeFirestoreFollowsRef.current = new Set();
      prevAuthoritativeFirestoreSavedRef.current = new Set();
      setFirestoreFollowedIds([]);
      setFirestoreSavedIds([]);
      return;
    }

    const storage = getBrowserStorage();
    const activeUserId = user.id || firebaseUid;

    const unsubFollows = firestoreService.subscribeFollows(
      user.id || '',
      (ids, isAuthoritative) => {
        const reconciled = reconcileRemoteSocialIds(storage, activeUserId, 'follow', ids, {
          authoritative: Boolean(isAuthoritative),
          currentIds: firestoreFollowedIdsRef.current,
          clearMatchedPending: false,
        });
        setFirestoreFollowedIds(reconciled.resolvedIds);

        if (isAuthoritative) {
          const prevSet = prevAuthoritativeFirestoreFollowsRef.current;
          const nextSet = new Set(ids);
          const removedRemotely = Array.from(prevSet).filter(
            (id) => !nextSet.has(id) && reconciled.state.pendingFollows[id] !== true
          );
          if (removedRemotely.length > 0) {
            const removedSet = new Set(removedRemotely);
            setBackendFollowedIds((prev) => prev.filter((id) => !removedSet.has(id)));
            if (token) {
              void apiClient.syncUserSocialIds(
                { unfollowedShopIds: removedRemotely },
                token,
                {
                  user,
                  shop: ownerShop,
                  onSessionSynced: () => {
                    void syncBackendSession(user, ownerShop);
                  },
                }
              );
            }
          }
          prevAuthoritativeFirestoreFollowsRef.current = nextSet;
          hasAuthoritativeFirestoreFollowsRef.current = true;

          for (const shopToPush of reconciled.pendingToPush) {
            void firestoreService.toggleFollow(activeUserId, shopToPush, user.email, true).catch(() => {});
          }
          for (const shopToDelete of reconciled.pendingToDelete) {
            void firestoreService.toggleFollow(activeUserId, shopToDelete, user.email, false).catch(() => {});
          }
        }
      },
      user.email
    );

    const unsubSaved = firestoreService.subscribeSavedItems(
      user.id || '',
      (ids, isAuthoritative) => {
        const reconciled = reconcileRemoteSocialIds(storage, activeUserId, 'save', ids, {
          authoritative: Boolean(isAuthoritative),
          currentIds: firestoreSavedIdsRef.current,
          clearMatchedPending: false,
        });
        setFirestoreSavedIds(reconciled.resolvedIds);

        if (isAuthoritative) {
          const prevSet = prevAuthoritativeFirestoreSavedRef.current;
          const nextSet = new Set(ids);
          const removedRemotely = Array.from(prevSet).filter(
            (id) => !nextSet.has(id) && reconciled.state.pendingSaves[id] !== true
          );
          if (removedRemotely.length > 0) {
            const removedSet = new Set(removedRemotely);
            setBackendSavedIds((prev) => prev.filter((id) => !removedSet.has(id)));
            if (token) {
              void apiClient.syncUserSocialIds(
                { unsavedItemIds: removedRemotely },
                token,
                {
                  user,
                  shop: ownerShop,
                  onSessionSynced: () => {
                    void syncBackendSession(user, ownerShop);
                  },
                }
              );
            }
          }
          prevAuthoritativeFirestoreSavedRef.current = nextSet;
          hasAuthoritativeFirestoreSavedRef.current = true;

          for (const itemToPush of reconciled.pendingToPush) {
            void firestoreService.toggleSaveItem(activeUserId, itemToPush, user.email, true).catch(() => {});
          }
          for (const itemToDelete of reconciled.pendingToDelete) {
            void firestoreService.toggleSaveItem(activeUserId, itemToDelete, user.email, false).catch(() => {});
          }
        }
      },
      user.email
    );

    return () => {
      unsubFollows();
      unsubSaved();
    };
  }, [firebaseUid, user?.id, user?.email, token]);

  // Bidirectional catch-up once Firestore & Backend social states are loaded
  useEffect(() => {
    if (!isSignedIn || !user?.id || !hasAuthoritativeFirestoreFollowsRef.current || !hasAuthoritativeFirestoreSavedRef.current) {
      return;
    }
    if (!hasBackendSocialLoadedRef.current) return;

    const storage = getBrowserStorage();
    const localState = loadLocalSocialState(storage, user.id);

    const rawFsFollowSet = prevAuthoritativeFirestoreFollowsRef.current;
    const rawFsSavedSet = prevAuthoritativeFirestoreSavedRef.current;
    const backendFollowSet = new Set(backendFollowedIds);
    const backendSavedSet = new Set(backendSavedIds);

    const pendingFollowsToPushFs: string[] = [];
    const pendingFollowsToDeleteFs: string[] = [];
    const pendingFollowsToPushBe: string[] = [];
    const pendingFollowsToDeleteBe: string[] = [];

    for (const [id, desired] of Object.entries(localState.pendingFollows)) {
      const inFs = rawFsFollowSet.has(id);
      const inBe = backendFollowSet.has(id);
      if (inFs === desired && inBe === desired) {
        markLocalSocialSynced(storage, user.id, 'follow', id, desired);
        continue;
      }
      if (desired) {
        if (!inFs && firebaseUid) pendingFollowsToPushFs.push(id);
        if (!inBe && token) pendingFollowsToPushBe.push(id);
      } else {
        if (inFs && firebaseUid) pendingFollowsToDeleteFs.push(id);
        if (inBe && token) pendingFollowsToDeleteBe.push(id);
      }
    }

    const pendingSavesToPushFs: string[] = [];
    const pendingSavesToDeleteFs: string[] = [];
    const pendingSavesToPushBe: string[] = [];
    const pendingSavesToDeleteBe: string[] = [];

    for (const [id, desired] of Object.entries(localState.pendingSaves)) {
      const inFs = rawFsSavedSet.has(id);
      const inBe = backendSavedSet.has(id);
      if (inFs === desired && inBe === desired) {
        markLocalSocialSynced(storage, user.id, 'save', id, desired);
        continue;
      }
      if (desired) {
        if (!inFs && firebaseUid) pendingSavesToPushFs.push(id);
        if (!inBe && token) pendingSavesToPushBe.push(id);
      } else {
        if (inFs && firebaseUid) pendingSavesToDeleteFs.push(id);
        if (inBe && token) pendingSavesToDeleteBe.push(id);
      }
    }

    const fsFollowArr = Array.from(rawFsFollowSet);
    const fsSavedArr = Array.from(rawFsSavedSet);

    const followsMissingInFirestore = firebaseUid
      ? mergeUniqueIds(
          computeIdsNeedingSync(backendFollowedIds, fsFollowArr, localState.pendingFollows),
          pendingFollowsToPushFs
        )
      : [];
    const savesMissingInFirestore = firebaseUid
      ? mergeUniqueIds(
          computeIdsNeedingSync(backendSavedIds, fsSavedArr, localState.pendingSaves),
          pendingSavesToPushFs
        )
      : [];
    const followsMissingInBackend = token
      ? mergeUniqueIds(
          computeIdsNeedingSync(fsFollowArr, backendFollowedIds, localState.pendingFollows),
          pendingFollowsToPushBe
        )
      : [];
    const savesMissingInBackend = token
      ? mergeUniqueIds(
          computeIdsNeedingSync(fsSavedArr, backendSavedIds, localState.pendingSaves),
          pendingSavesToPushBe
        )
      : [];

    const syncSignature = JSON.stringify([
      user.id,
      followsMissingInFirestore,
      pendingFollowsToDeleteFs,
      savesMissingInFirestore,
      pendingSavesToDeleteFs,
      followsMissingInBackend,
      pendingFollowsToDeleteBe,
      savesMissingInBackend,
      pendingSavesToDeleteBe,
    ]);
    if (
      followsMissingInFirestore.length === 0 &&
      pendingFollowsToDeleteFs.length === 0 &&
      savesMissingInFirestore.length === 0 &&
      pendingSavesToDeleteFs.length === 0 &&
      followsMissingInBackend.length === 0 &&
      pendingFollowsToDeleteBe.length === 0 &&
      savesMissingInBackend.length === 0 &&
      pendingSavesToDeleteBe.length === 0
    ) {
      return;
    }
    if (syncedRemoteDiffKeyRef.current === syncSignature) return;
    syncedRemoteDiffKeyRef.current = syncSignature;

    for (const sId of followsMissingInFirestore) {
      void firestoreService.toggleFollow(user.id, sId, user.email, true).catch(() => {});
    }
    for (const sId of pendingFollowsToDeleteFs) {
      void firestoreService.toggleFollow(user.id, sId, user.email, false).catch(() => {});
    }
    for (const iId of savesMissingInFirestore) {
      void firestoreService.toggleSaveItem(user.id, iId, user.email, true).catch(() => {});
    }
    for (const iId of pendingSavesToDeleteFs) {
      void firestoreService.toggleSaveItem(user.id, iId, user.email, false).catch(() => {});
    }
    if (
      (followsMissingInBackend.length > 0 ||
        pendingFollowsToDeleteBe.length > 0 ||
        savesMissingInBackend.length > 0 ||
        pendingSavesToDeleteBe.length > 0) &&
      token
    ) {
      void apiClient.syncUserSocialIds(
        {
          followedShopIds: followsMissingInBackend,
          unfollowedShopIds: pendingFollowsToDeleteBe,
          savedItemIds: savesMissingInBackend,
          unsavedItemIds: pendingSavesToDeleteBe,
        },
        token,
        {
          user,
          shop: ownerShop,
          onSessionSynced: () => {
            void syncBackendSession(user, ownerShop);
          },
        }
      );
    }
  }, [
    isSignedIn,
    firebaseUid,
    user?.id,
    user?.email,
    token,
    firestoreFollowedIds,
    firestoreSavedIds,
    backendFollowedIds,
    backendSavedIds,
  ]);

  // Load Shops scoped to user's selected Country & Region
  const loadShops = async () => {
    try {
      const data = await apiClient.getShops(
        {
          country: selectedCountry,
          regionId: selectedRegionId,
        },
        token
      );
      setShops(data);
    } catch (err) {
      console.error('Failed to load shops', err);
    }
  };

  // Load Menu Items scoped to user's selected Country & Region (or selected shop)
  const loadMenuItems = async () => {
    try {
      const isFollowFeed = currentTab === 'following';
      const data = await apiClient.getMenuItems(
        {
          shopId: selectedShopId,
          menuType: selectedShopId ? 'ALL' : selectedMenuType,
          category: selectedCategory,
          isVegetarian,
          isHalal,
          query: debouncedSearchQuery,
          country: isFollowFeed || selectedShopId ? undefined : selectedCountry,
          regionId: isFollowFeed || selectedShopId ? undefined : selectedRegionId,
        },
        token
      );
      setMenuItems(data.items || []);
    } catch (err) {
      console.error('Failed to load menu items', err);
    }
  };

  // Load active (<48h) Daily Special Facebook-style posts
  const loadDailySpecialPosts = async () => {
    try {
      const isFollowFeed = currentTab === 'following';
      const posts = await apiClient.getDailySpecialPosts(
        {
          shopId: selectedShopId,
          query: debouncedSearchQuery,
          country: isFollowFeed || selectedShopId ? undefined : selectedCountry,
          regionId: isFollowFeed || selectedShopId ? undefined : selectedRegionId,
        },
        token
      );
      setDailySpecialPosts(posts);
    } catch (err) {
      console.error('Failed to load daily special posts', err);
    }
  };

  // Load Saved Items (non-destructive when backend/401/offline; preserves Firestore & local pending state)
  const loadSavedItems = async (includeGlobalCatalog: boolean = currentTabRef.current === 'saved') => {
    if (!isSignedIn) {
      setSavedItems([]);
      setBackendSavedIds([]);
      return;
    }
    const storage = getBrowserStorage();
    const syncCtx = user
      ? {
          user,
          shop: ownerShop,
          onSessionSynced: () => {
            void syncBackendSession(user, ownerShop);
          },
        }
      : undefined;
    try {
      const [backendSaved, socialIds] =
        token || user
          ? await Promise.all([
              apiClient.getSavedItems(token, syncCtx),
              apiClient.getUserSocialIds(token, syncCtx),
            ])
          : [[], { followedShopIds: [], savedItemIds: [], ok: false }];

      if (backendSaved.length > 0) {
        setSavedItems(backendSaved);
        setAllBackendItemsCache((prev) => mergeUniqueMenuItems(prev, backendSaved));
      }

      if (socialIds.ok) {
        hasBackendSocialLoadedRef.current = true;
      }

      const rawRemoteSavedIds = mergeUniqueIds(
        socialIds.savedItemIds,
        backendSaved.map((i) => i.id)
      );
      const isLegacySqliteOnlyUser = !firebaseUid && Boolean(user?.id?.startsWith('usr_'));
      const reconciled = reconcileRemoteSocialIds(storage, user?.id, 'save', rawRemoteSavedIds, {
        authoritative: Boolean(socialIds.ok),
        currentIds: backendSavedIdsRef.current,
        clearMatchedPending: isLegacySqliteOnlyUser,
      });
      setBackendSavedIds(reconciled.resolvedIds);

      if (socialIds.ok && (reconciled.pendingToPush.length > 0 || reconciled.pendingToDelete.length > 0)) {
        void apiClient
          .syncUserSocialIds(
            {
              savedItemIds: reconciled.pendingToPush,
              unsavedItemIds: reconciled.pendingToDelete,
            },
            token,
            syncCtx
          )
          .then((syncResult) => {
            if (syncResult.ok && isLegacySqliteOnlyUser && user?.id) {
              for (const id of reconciled.pendingToPush) {
                markLocalSocialSynced(storage, user.id, 'save', id, true);
              }
              for (const id of reconciled.pendingToDelete) {
                markLocalSocialSynced(storage, user.id, 'save', id, false);
              }
            }
          });
      }

      if (includeGlobalCatalog) {
        const allItemsRes = await apiClient.getMenuItems({}, token);
        if (allItemsRes?.items) {
          setAllBackendItemsCache(allItemsRes.items);
        }
      }
    } catch (err) {
      console.error('Failed to load saved items', err);
    }
  };

  const loadFollowedShops = async (includeGlobalCatalog: boolean = currentTabRef.current === 'following') => {
    if (!isSignedIn) {
      setBackendFollowedIds([]);
      return;
    }
    const storage = getBrowserStorage();
    const syncCtx = user
      ? {
          user,
          shop: ownerShop,
          onSessionSynced: () => {
            void syncBackendSession(user, ownerShop);
          },
        }
      : undefined;
    try {
      const [backendFollowed, socialIds] =
        token || user
          ? await Promise.all([
              apiClient.getShops({ followedOnly: true }, token, syncCtx),
              apiClient.getUserSocialIds(token, syncCtx),
            ])
          : [[], { followedShopIds: [], savedItemIds: [], ok: false }];

      if (backendFollowed.length > 0) {
        setAllBackendShopsCache((prev) => mergeUniqueShops(prev, backendFollowed));
      }

      if (socialIds.ok) {
        hasBackendSocialLoadedRef.current = true;
      }

      const rawRemoteFollowIds = mergeUniqueIds(
        socialIds.followedShopIds,
        backendFollowed.map((s) => s.id)
      );
      const isLegacySqliteOnlyUser = !firebaseUid && Boolean(user?.id?.startsWith('usr_'));
      const reconciled = reconcileRemoteSocialIds(storage, user?.id, 'follow', rawRemoteFollowIds, {
        authoritative: Boolean(socialIds.ok),
        currentIds: backendFollowedIdsRef.current,
        clearMatchedPending: isLegacySqliteOnlyUser,
      });
      setBackendFollowedIds(reconciled.resolvedIds);

      if (socialIds.ok && (reconciled.pendingToPush.length > 0 || reconciled.pendingToDelete.length > 0)) {
        void apiClient
          .syncUserSocialIds(
            {
              followedShopIds: reconciled.pendingToPush,
              unfollowedShopIds: reconciled.pendingToDelete,
            },
            token,
            syncCtx
          )
          .then((syncResult) => {
            if (syncResult.ok && isLegacySqliteOnlyUser && user?.id) {
              for (const id of reconciled.pendingToPush) {
                markLocalSocialSynced(storage, user.id, 'follow', id, true);
              }
              for (const id of reconciled.pendingToDelete) {
                markLocalSocialSynced(storage, user.id, 'follow', id, false);
              }
            }
          });
      }

      if (includeGlobalCatalog) {
        const [allShops, allSpecials] = await Promise.all([
          apiClient.getShops(null, token),
          apiClient.getDailySpecialPosts({}, token).catch(() => []),
        ]);
        setAllBackendShopsCache(allShops);
        setAllBackendSpecialsCache(allSpecials);
      }
    } catch (err) {
      console.error('Failed to load followed shops', err);
    }
  };

  const lastShopScopeKeyRef = useRef<string>('');
  const lastMenuScopeKeyRef = useRef<string>('');
  const hasRegionOrDeepLink =
    hasChosenLocation ||
    Boolean(selectedShopId) ||
    user?.role === 'SHOP_OWNER' ||
    Boolean(
      pendingShareRef.current.shopId ||
        pendingShareRef.current.shopSlug ||
        pendingShareRef.current.itemId
    );

  // Auto-reload data only when country/region, auth, or actual query scope changes (never refetch redundantly on tab switches)
  useEffect(() => {
    if (!hasRegionOrDeepLink) return;
    const nextScope = buildShopFetchScopeKey({
      country: selectedCountry,
      regionId: selectedRegionId,
      token,
    });
    if (lastShopScopeKeyRef.current === nextScope) return;
    lastShopScopeKeyRef.current = nextScope;
    void loadShops();
  }, [hasRegionOrDeepLink, token, selectedCountry, selectedRegionId]);

  useEffect(() => {
    if (!hasRegionOrDeepLink) return;
    const nextScope = buildMenuFetchScopeKey({
      currentTab,
      selectedShopId,
      country: selectedCountry,
      regionId: selectedRegionId,
      menuType: selectedMenuType,
      category: selectedCategory,
      isVegetarian,
      isHalal,
      query: debouncedSearchQuery,
      token,
    });
    if (lastMenuScopeKeyRef.current === nextScope) return;
    lastMenuScopeKeyRef.current = nextScope;
    void loadMenuItems();
    void loadDailySpecialPosts();
  }, [
    hasRegionOrDeepLink,
    token,
    currentTab,
    selectedShopId,
    selectedMenuType,
    selectedCategory,
    isVegetarian,
    isHalal,
    debouncedSearchQuery,
    selectedCountry,
    selectedRegionId,
  ]);

  useEffect(() => {
    if (isSignedIn) {
      void loadFollowedShops();
      void loadSavedItems();
      setProfileActivities(
        loadProfileActivities(typeof window !== 'undefined' ? window.localStorage : null, user?.id)
      );
    } else {
      setBackendFollowedIds([]);
      setBackendSavedIds([]);
      setAllBackendShopsCache([]);
      setAllBackendItemsCache([]);
      setAllBackendSpecialsCache([]);
      setSavedItems([]);
      setProfileActivities([]);
      setProfileSubView('overview');
    }
  }, [token, user?.id]);

  useEffect(() => {
    if (!isSignedIn) return;
    if (currentTab === 'following' && allBackendShopsCache.length === 0) {
      void loadFollowedShops(true);
    } else if (currentTab === 'saved' && allBackendItemsCache.length === 0) {
      void loadSavedItems(true);
    } else if (currentTab === 'profile') {
      if (allBackendShopsCache.length === 0) {
        void loadFollowedShops(true);
      }
      if (allBackendItemsCache.length === 0) {
        void loadSavedItems(true);
      }
    }
  }, [isSignedIn, currentTab, token]);

  // Handle follow toggle (optimistic UI + persistent cache + race-free sync to Firestore & backend SQLite)
  const handleToggleFollow = useCallback(
    async (targetShopId: string) => {
      if (!isSignedIn) {
        setAuthDefaultRole('CUSTOMER');
        setIsAuthModalOpen(true);
        return;
      }
      const nextFollowed = !effectiveFollowedIdsRef.current.has(targetShopId);
      const updateIds = (prev: string[]) =>
        nextFollowed ? mergeUniqueIds(prev, [targetShopId]) : prev.filter((id) => id !== targetShopId);

      const storage = getBrowserStorage();
      if (user?.id) {
        applyLocalSocialToggle(storage, user.id, 'follow', targetShopId, nextFollowed);
      }

      const targetShop = allKnownShopsRef.current.find((s) => s.id === targetShopId);
      const optimisticFollowerCount = applyCountDelta(targetShop?.followerCount, nextFollowed ? 1 : -1);

      setFirestoreFollowedIds(updateIds);
      setBackendFollowedIds(updateIds);
      setShops((prev) =>
        applyFollowDeltaToShops(prev, targetShopId, nextFollowed, optimisticFollowerCount)
      );
      setFirestoreShopsCache((prev) =>
        applyFollowDeltaToShops(prev, targetShopId, nextFollowed, optimisticFollowerCount)
      );
      setAllBackendShopsCache((prev) =>
        applyFollowDeltaToShops(prev, targetShopId, nextFollowed, optimisticFollowerCount)
      );
      setOwnerShop((prev) =>
        prev && prev.id === targetShopId
          ? { ...prev, isFollowed: nextFollowed, followerCount: optimisticFollowerCount }
          : prev
      );

      if (user?.id) {
        setProfileActivities(
          recordProfileActivity(storage, user.id, {
            type: nextFollowed ? 'followed_shop' : 'unfollowed_shop',
            label: nextFollowed
              ? `Followed ${targetShop?.name || 'a kitchen'}`
              : `Unfollowed ${targetShop?.name || 'a kitchen'}`,
            sublabel: targetShop?.locationArea || targetShop?.city || undefined,
            targetId: targetShopId,
          })
        );
      }

      try {
        let firestoreChanged = false;
        let firestoreSynced = false;
        let resolvedFollowerCount: number | undefined;

        if (user?.id && auth.currentUser) {
          const fsRes = await firestoreService
            .toggleFollow(user.id, targetShopId, user.email, nextFollowed)
            .catch((fbErr) => {
              console.warn('Firestore follow sync notice:', fbErr);
              return null;
            });
          if (fsRes) {
            firestoreSynced = true;
            firestoreChanged = fsRes.changed;
            if (typeof fsRes.followerCount === 'number') {
              resolvedFollowerCount = fsRes.followerCount;
            }
          }
        }

        const apiRes =
          token || user
            ? await apiClient
                .toggleFollow(
                  targetShopId,
                  token,
                  nextFollowed,
                  { skipFirestoreCounterSync: firestoreChanged },
                  user
                    ? {
                        user,
                        shop: ownerShop,
                        onSessionSynced: () => {
                          void syncBackendSession(user, ownerShop);
                        },
                      }
                    : undefined
                )
                .catch(() => null)
            : null;

        if (resolvedFollowerCount === undefined && typeof apiRes?.followerCount === 'number') {
          resolvedFollowerCount = Math.max(apiRes.followerCount, optimisticFollowerCount);
        }

        if (user?.id) {
          const expectsFirestore = Boolean(auth.currentUser || firebaseUid || !user.id.startsWith('usr_'));
          const allTargetsSynced =
            (!expectsFirestore || firestoreSynced) && Boolean(apiRes?.serverSynced);
          if (allTargetsSynced) {
            markLocalSocialSynced(storage, user.id, 'follow', targetShopId, nextFollowed);
          }
        }

        if (typeof resolvedFollowerCount === 'number') {
          const authoritativeCount = normalizeNonNegativeCount(resolvedFollowerCount, optimisticFollowerCount);
          setShops((prev) =>
            applyFollowDeltaToShops(prev, targetShopId, nextFollowed, authoritativeCount)
          );
          setFirestoreShopsCache((prev) =>
            applyFollowDeltaToShops(prev, targetShopId, nextFollowed, authoritativeCount)
          );
          setAllBackendShopsCache((prev) =>
            applyFollowDeltaToShops(prev, targetShopId, nextFollowed, authoritativeCount)
          );
          setOwnerShop((prev) =>
            prev && prev.id === targetShopId
              ? { ...prev, isFollowed: nextFollowed, followerCount: authoritativeCount }
              : prev
          );
        }
      } catch (err) {
        console.error('Follow error:', err);
      }
    },
    [isSignedIn, user, token, ownerShop, syncBackendSession]
  );

  // Handle save bookmark toggle (optimistic UI + persistent cache + race-free sync to Firestore & backend SQLite)
  const handleToggleSave = useCallback(
    async (item: MenuItem) => {
      if (!isSignedIn) {
        setAuthDefaultRole('CUSTOMER');
        setIsAuthModalOpen(true);
        return;
      }
      const nextSaved = !effectiveSavedIdsRef.current.has(item.id);
      const updateIds = (prev: string[]) =>
        nextSaved ? mergeUniqueIds(prev, [item.id]) : prev.filter((id) => id !== item.id);

      const storage = getBrowserStorage();
      if (user?.id) {
        applyLocalSocialToggle(storage, user.id, 'save', item.id, nextSaved);
      }

      const knownItem = allKnownItemsRef.current.find((i) => i.id === item.id) || item;
      const optimisticSaveCount = applyCountDelta(knownItem.saveCount, nextSaved ? 1 : -1);

      setFirestoreSavedIds(updateIds);
      setBackendSavedIds(updateIds);
      setMenuItems((prev) =>
        applySaveDeltaToMenuItems(prev, item.id, nextSaved, optimisticSaveCount)
      );
      setFirestoreItemsCache((prev) =>
        applySaveDeltaToMenuItems(prev, item.id, nextSaved, optimisticSaveCount)
      );
      setAllBackendItemsCache((prev) =>
        applySaveDeltaToMenuItems(prev, item.id, nextSaved, optimisticSaveCount)
      );
      setSavedItems((prev) =>
        applySaveDeltaToMenuItems(prev, item.id, nextSaved, optimisticSaveCount)
      );
      setOwnerMenuItems((prev) =>
        applySaveDeltaToMenuItems(prev, item.id, nextSaved, optimisticSaveCount)
      );
      setSelectedItemForDetail((prev) =>
        prev && prev.id === item.id
          ? {
              ...prev,
              isSaved: nextSaved,
              saveCount: optimisticSaveCount,
            }
          : prev
      );
      if (user?.id) {
        setProfileActivities(
          recordProfileActivity(storage, user.id, {
            type: nextSaved ? 'saved_item' : 'unsaved_item',
            label: nextSaved ? `Saved ${item.title}` : `Removed ${item.title}`,
            sublabel: item.shopName || undefined,
            targetId: item.id,
          })
        );
      }

      try {
        let firestoreChanged = false;
        let firestoreSynced = false;
        let resolvedSaveCount: number | undefined;

        if (user?.id && auth.currentUser) {
          const fsRes = await firestoreService
            .toggleSaveItem(user.id, item.id, user.email, nextSaved)
            .catch((fbErr) => {
              console.warn('Firestore save sync notice:', fbErr);
              return null;
            });
          if (fsRes) {
            firestoreSynced = true;
            firestoreChanged = fsRes.changed;
            if (typeof fsRes.saveCount === 'number') {
              resolvedSaveCount = fsRes.saveCount;
            }
          }
        }

        const apiRes =
          token || user
            ? await apiClient
                .toggleSave(
                  item.id,
                  token,
                  nextSaved,
                  { skipFirestoreCounterSync: firestoreChanged },
                  user
                    ? {
                        user,
                        shop: ownerShop,
                        onSessionSynced: () => {
                          void syncBackendSession(user, ownerShop);
                        },
                      }
                    : undefined
                )
                .catch(() => null)
            : null;

        if (resolvedSaveCount === undefined && typeof apiRes?.saveCount === 'number') {
          resolvedSaveCount = Math.max(apiRes.saveCount, optimisticSaveCount);
        }

        if (user?.id) {
          const expectsFirestore = Boolean(auth.currentUser || firebaseUid || !user.id.startsWith('usr_'));
          const allTargetsSynced =
            (!expectsFirestore || firestoreSynced) && Boolean(apiRes?.serverSynced);
          if (allTargetsSynced) {
            markLocalSocialSynced(storage, user.id, 'save', item.id, nextSaved);
          }
        }

        if (typeof resolvedSaveCount === 'number') {
          const authoritativeSaveCount = normalizeNonNegativeCount(resolvedSaveCount, optimisticSaveCount);
          setMenuItems((prev) =>
            applySaveDeltaToMenuItems(prev, item.id, nextSaved, authoritativeSaveCount)
          );
          setFirestoreItemsCache((prev) =>
            applySaveDeltaToMenuItems(prev, item.id, nextSaved, authoritativeSaveCount)
          );
          setAllBackendItemsCache((prev) =>
            applySaveDeltaToMenuItems(prev, item.id, nextSaved, authoritativeSaveCount)
          );
          setSavedItems((prev) =>
            applySaveDeltaToMenuItems(prev, item.id, nextSaved, authoritativeSaveCount)
          );
          setOwnerMenuItems((prev) =>
            applySaveDeltaToMenuItems(prev, item.id, nextSaved, authoritativeSaveCount)
          );
          setSelectedItemForDetail((prev) =>
            prev && prev.id === item.id
              ? { ...prev, isSaved: nextSaved, saveCount: authoritativeSaveCount }
              : prev
          );
        }
      } catch (err) {
        console.error('Save error:', err);
      }
    },
    [isSignedIn, user, token, ownerShop, syncBackendSession]
  );

  const handleSelectItem = useCallback((it: MenuItem) => {
    setSelectedItemForDetail(it);
  }, []);

  const handleSelectShop = useCallback((sId: string) => {
    pendingShareRef.current = {};
    if (currentTabRef.current !== 'shop_detail') {
      lastReturnTabRef.current = currentTabRef.current;
    }
    setSelectedShopId(sId);
    setCurrentTab('shop_detail');
  }, []);

  const handleSelectTab = useCallback((tab: string) => {
    pendingShareRef.current = {};
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    if (tab === 'feed') {
      setFeedSortSeed(createFeedSortSeed());
    }
    if (tab === 'profile' || tab !== 'shop_detail') {
      setProfileSubView('overview');
    }
    setSelectedShopId(null);
    setCurrentTab(tab);
  }, []);

  const handleCloseItemModal = useCallback(() => {
    setSelectedItemForDetail(null);
  }, []);

  const handleCloseLightbox = useCallback(() => {
    setLightboxImage(null);
  }, []);

  const handleCloseAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
  }, []);

  const loadOwnerData = async () => {
    if (user?.role !== 'SHOP_OWNER') {
      setOwnerShop(null);
      setOwnerMenuItems([]);
      setOwnerDailySpecialPosts([]);
      setIsOwnerLoading(false);
      return;
    }
    setIsOwnerLoading(true);
    try {
      let resolvedShop: Shop | null = null;
      if (shopId) {
        const [fsShop, apiShop] = await Promise.all([
          firestoreService.getShopById(shopId).catch(() => null),
          apiClient.getShop(shopId, token).catch(() => null),
        ]);
        if (fsShop && apiShop) {
          resolvedShop = mergeUniqueShops([apiShop], [fsShop])[0] || fsShop;
        } else {
          resolvedShop = fsShop || apiShop;
        }
      }
      if (!resolvedShop && user.id) {
        resolvedShop = await firestoreService.getShopByOwnerId(user.id);
      }
      if (!resolvedShop && user.email) {
        resolvedShop = await firestoreService.getShopByOwnerEmail(user.email);
      }
      if (!resolvedShop) {
        resolvedShop = await apiClient.getOwnerShop(token).catch(() => null);
      }
      if (!resolvedShop) {
        const allShops = await apiClient.getShops(null, token);
        resolvedShop =
          allShops.find(
            (s) =>
              s.ownerId === user.id ||
              (user.email && s.ownerEmail?.toLowerCase() === user.email.toLowerCase())
          ) || null;
      }

      if (resolvedShop) {
        let finalShop = resolvedShop;
        if (user.id && finalShop.ownerId !== user.id) {
          finalShop = {
            ...finalShop,
            ownerId: user.id,
            ownerEmail: finalShop.ownerEmail || user.email,
          };
          await firestoreService
            .updateShop(finalShop.id, {
              ownerId: user.id,
              ownerEmail: finalShop.ownerEmail,
            })
            .catch(() => {});
        }
        const needsSessionSync = !token?.startsWith('tok_') || shopId !== finalShop.id;
        if (needsSessionSync) {
          await syncBackendSession(user, finalShop).catch(() => {});
        }

        setOwnerShop(finalShop);
        const [fsItems, apiRes, fsSpecials, apiSpecials] = await Promise.all([
          firestoreService.getMenuItemsByShopId(finalShop.id),
          apiClient.getMenuItems({ shopId: finalShop.id }, token),
          firestoreService.getDailySpecialPostsByShopId(finalShop.id).catch(() => []),
          apiClient.getDailySpecialPosts({ shopId: finalShop.id }, token).catch(() => []),
        ]);
        const { active: activeOwnerItems, expired: expiredOwnerItems } = partitionWeeklyMenuItems(
          mergeUniqueMenuItems(apiRes?.items || [], fsItems)
        );
        if (expiredOwnerItems.length > 0) {
          const expiredTargets = expiredOwnerItems.flatMap((m) => collectMenuItemMediaTargets(m));
          if (expiredTargets.length > 0) {
            void deleteSupabaseStorageObjectsLazy(expiredTargets).catch(() => {});
          }
          void Promise.all(
            expiredOwnerItems.map((m) => firestoreService.deleteMenuItem(m.id).catch(() => {}))
          );
          if (typeof fetch === 'function') {
            void fetch('/api/menu-items/purge-expired', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ids: expiredOwnerItems.map((m) => m.id) }),
            }).catch(() => {});
          }
        }
        setOwnerMenuItems(activeOwnerItems);

        const { active: activeOwnerSpecials } = partitionDailySpecialPosts(
          mergeUniqueDailySpecialPosts(apiSpecials, fsSpecials)
        );
        setOwnerDailySpecialPosts(activeOwnerSpecials);
      } else {
        setOwnerShop(null);
        setOwnerMenuItems([]);
        setOwnerDailySpecialPosts([]);
      }
    } catch (err) {
      console.error('Failed to load owner data:', err);
    } finally {
      setIsOwnerLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'SHOP_OWNER') {
      loadOwnerData();
    } else {
      setOwnerShop(null);
      setOwnerMenuItems([]);
      setOwnerDailySpecialPosts([]);
      setIsOwnerLoading(false);
    }
  }, [user, user?.role, shopId, token]);

  // Shop Owner handlers
  const [newOwnerShopName, setNewOwnerShopName] = useState('');
  const [newOwnerCuisine, setNewOwnerCuisine] = useState('Traditional Burmese Cuisine');
  const [newOwnerCountry, setNewOwnerCountry] = useState(selectedCountry || 'Myanmar');
  const [newOwnerRegion, setNewOwnerRegion] = useState(
    selectedRegionName && !selectedRegionName.startsWith('All ')
      ? selectedRegionName
      : getDefaultRegionNameForCountry(selectedCountry || 'Myanmar') || 'Yangon Region'
  );
  const [newOwnerCity, setNewOwnerCity] = useState('');
  const [newOwnerAddress, setNewOwnerAddress] = useState('');
  const [isCreatingOwnerShop, setIsCreatingOwnerShop] = useState(false);

  const handleCreateOwnerShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !newOwnerShopName.trim()) return;
    setIsCreatingOwnerShop(true);
    try {
      const createdShop = buildNewShopForOwner(user.id, user.email || '', {
        name: user.name,
        shopName: newOwnerShopName.trim(),
        cuisineType: newOwnerCuisine.trim() || 'Traditional Burmese Cuisine',
        city: newOwnerCity.trim() || newOwnerRegion,
        region: newOwnerRegion.trim() || 'Yangon Region',
        country: newOwnerCountry || 'Myanmar',
        address: newOwnerAddress.trim(),
      });
      await firestoreService.createShop(createdShop);
      await syncBackendSession(user, createdShop).catch(() => {});
      setOwnerShop(createdShop);
      setFirestoreShopsCache((prev) => mergeUniqueShops([createdShop], prev));
      await Promise.all([loadOwnerData(), loadShops()]);
    } catch (err) {
      console.error('Create owner shop error:', err);
    } finally {
      setIsCreatingOwnerShop(false);
    }
  };

  const handleUpdateShopProfile = async (data: Partial<Shop>) => {
    const targetId = ownerShop?.id || shopId;
    if (!targetId || !ownerShop) return;
    const updatedOnlineShop: Shop = {
      ...ownerShop,
      ...data,
      id: targetId,
      ownerId: user?.id || ownerShop.ownerId,
      ownerEmail: (user?.email || ownerShop.ownerEmail || '').trim().toLowerCase(),
    };
    try {
      setOwnerShop(updatedOnlineShop);
      setShops((prev) => prev.map((s) => (s.id === targetId ? { ...s, ...data } : s)));
      setFirestoreShopsCache((prev) => {
        const exists = prev.some((s) => s.id === targetId);
        return exists
          ? prev.map((s) => (s.id === targetId ? { ...s, ...updatedOnlineShop } : s))
          : [updatedOnlineShop, ...prev];
      });

      const oldProfileImagesToClean: string[] = [];
      if (
        data.profileImageUrl !== undefined &&
        ownerShop.profileImageUrl &&
        ownerShop.profileImageUrl !== data.profileImageUrl &&
        ownerShop.profileImageUrl !== data.avatarImage
      ) {
        oldProfileImagesToClean.push(ownerShop.profileImageUrl);
      }
      if (
        data.avatarImage !== undefined &&
        ownerShop.avatarImage &&
        ownerShop.avatarImage !== data.avatarImage &&
        ownerShop.avatarImage !== data.profileImageUrl
      ) {
        oldProfileImagesToClean.push(ownerShop.avatarImage);
      }
      const oldCoverToClean =
        data.coverImage !== undefined &&
        ownerShop.coverImage &&
        ownerShop.coverImage !== data.coverImage
          ? ownerShop.coverImage
          : null;

      await Promise.all([
        apiClient
          .updateShop(targetId, data, token, {
            user,
            shop: updatedOnlineShop,
            onSessionSynced: () => {
              void syncBackendSession(user, updatedOnlineShop);
            },
          })
          .catch(() => null),
        firestoreService.updateShop(targetId, updatedOnlineShop).catch((fbErr) => {
          console.warn('Direct Firestore shop update notice:', fbErr);
        }),
      ]);

      await Promise.all([
        ...oldProfileImagesToClean.map((url) => removeShopProfilePictureLazy(url).catch(() => {})),
        ...(oldCoverToClean ? [removeShopCoverImageLazy(oldCoverToClean).catch(() => {})] : []),
      ]);

      await Promise.all([loadOwnerData(), loadShops(), loadMenuItems(), loadDailySpecialPosts()]);
    } catch (err) {
      console.error('Profile update error:', err);
    }
  };

  const handleCreateMenuItem = async (data: any) => {
    const targetShopId = ownerShop?.id || shopId;
    if (!targetShopId) {
      throw new Error('Your shop profile is not ready yet. Please finish creating your shop profile first.');
    }

    const shopExistingItems = partitionWeeklyMenuItems(
      ownerMenuItems.filter((m) => m.shopId === targetShopId),
      expiryClockMs
    ).active;
    const limitCheck = validateMenuItemLimit(
      shopExistingItems,
      data.menuType,
      undefined,
      Boolean(ownerShop?.isPremium)
    );
    if (!limitCheck.allowed) {
      throw new Error(limitCheck.error);
    }

    try {
      const canonicalId =
        data.id || `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const createdAt = data.createdAt || new Date().toISOString();
      const expiresAt =
        data.menuType === 'WEEKLY'
          ? data.expiresAt || computeWeeklyMenuExpiry(createdAt)
          : undefined;
      const fullPayload: MenuItem = {
        ...data,
        id: canonicalId,
        shopId: data.shopId || targetShopId,
        shopName: ownerShop?.name || data.shopName || '',
        shopCountry: ownerShop?.country || data.shopCountry || '',
        shopRegion: ownerShop?.region || data.shopRegion || '',
        shopCity: ownerShop?.city || data.shopCity || '',
        country: ownerShop?.country || data.country || '',
        createdAt,
        ...(expiresAt ? { expiresAt } : {}),
      };

      const targetShop = ownerShop || allKnownShops.find((s) => s.id === targetShopId) || null;
      const apiCreated = await apiClient.createMenuItem(fullPayload, token, {
        user,
        shop: targetShop,
        onSessionSynced: () => {
          void syncBackendSession(user, targetShop);
        },
      });
      const finalItem = apiCreated || fullPayload;
      await firestoreService.createMenuItem(finalItem).catch((fbErr) => {
        console.warn('Direct Firestore item write notice:', fbErr);
        return finalItem;
      });

      setOwnerMenuItems((prev) => mergeUniqueMenuItems([finalItem], prev));
      setFirestoreItemsCache((prev) => mergeUniqueMenuItems([finalItem], prev));

      await Promise.all([loadOwnerData(), loadMenuItems()]);
    } catch (err) {
      console.error('Create menu item error:', err);
      throw err;
    }
  };

  const handleUpdateMenuItem = async (id: string, data: any) => {
    const existing = ownerMenuItems.find((m) => m.id === id);
    const targetShopId = existing?.shopId || data.shopId || ownerShop?.id || shopId;
    const targetMenuType = data.menuType || existing?.menuType;

    if (targetShopId && targetMenuType) {
      const shopExistingItems = partitionWeeklyMenuItems(
        ownerMenuItems.filter((m) => m.shopId === targetShopId),
        expiryClockMs
      ).active;
      const limitCheck = validateMenuItemLimit(
        shopExistingItems,
        targetMenuType,
        id,
        Boolean(ownerShop?.isPremium)
      );
      if (!limitCheck.allowed) {
        throw new Error(limitCheck.error);
      }
    }

    try {
      const targetShop = ownerShop || allKnownShops.find((s) => s.id === targetShopId) || null;
      const existingItem = existing || menuItems.find((m) => m.id === id) || allKnownItems.find((m) => m.id === id);
      const nextExpiresAt = resolveMenuItemExpiryOnUpdate({
        existingMenuType: existingItem?.menuType,
        existingCreatedAt: existingItem?.createdAt,
        existingExpiresAt: existingItem?.expiresAt,
        nextMenuType: targetMenuType,
        requestedExpiresAt: data.expiresAt,
      });
      const payload = {
        ...data,
        ...(targetShopId ? { shopId: targetShopId } : {}),
        ...(targetShop?.name ? { shopName: targetShop.name } : {}),
        expiresAt: nextExpiresAt || undefined,
      };
      await apiClient.updateMenuItem(id, payload, token, {
        user,
        shop: targetShop,
        onSessionSynced: () => {
          void syncBackendSession(user, targetShop);
        },
      });
      setOwnerMenuItems((prev) => prev.map((m) => (m.id === id ? { ...m, ...payload } : m)));
      setMenuItems((prev) => prev.map((m) => (m.id === id ? { ...m, ...payload } : m)));
      setFirestoreItemsCache((prev) => prev.map((m) => (m.id === id ? { ...m, ...payload } : m)));

      await firestoreService.updateMenuItem(id, payload).catch((fbErr) => {
        console.warn('Direct Firestore item update notice:', fbErr);
      });
      if (data.image !== undefined && existingItem?.image && existingItem.image !== data.image) {
        const oldTargets = collectMenuItemMediaTargets(existingItem);
        if (oldTargets.length > 0) {
          deleteSupabaseStorageObjectsLazy(oldTargets).catch(() => {});
        }
      }
      await Promise.all([loadOwnerData(), loadMenuItems()]);
    } catch (err) {
      console.error('Update menu item error:', err);
      throw err;
    }
  };

  const handleDeleteMenuItem = async (id: string) => {
    try {
      const existingItem =
        ownerMenuItems.find((m) => m.id === id) ||
        menuItems.find((m) => m.id === id) ||
        allKnownItems.find((m) => m.id === id);

      setOwnerMenuItems((prev) => prev.filter((m) => m.id !== id));
      setMenuItems((prev) => prev.filter((m) => m.id !== id));
      setFirestoreItemsCache((prev) => prev.filter((m) => m.id !== id));
      setAllBackendItemsCache((prev) => prev.filter((m) => m.id !== id));

      const mediaTargets = collectMenuItemMediaTargets(existingItem);

      await Promise.all([
        apiClient.deleteMenuItem(id, token).catch(() => false),
        firestoreService.deleteMenuItem(id).catch((fbErr) => {
          console.warn('Direct Firestore item delete notice:', fbErr);
        }),
        ...(mediaTargets.length > 0
          ? [deleteSupabaseStorageObjectsLazy(mediaTargets).catch(() => {})]
          : []),
      ]);
      await Promise.all([loadOwnerData(), loadMenuItems()]);
    } catch (err) {
      console.error('Delete menu item error:', err);
    }
  };

  const handleCreateDailySpecialPost = async (data: {
    title: string;
    post: string;
    image?: string;
    imageStoragePath?: string;
  }) => {
    const targetShopId = ownerShop?.id || shopId;
    if (!targetShopId) {
      throw new Error('Your shop profile is not ready yet. Please finish creating your shop profile first.');
    }

    const existingPool = mergeUniqueDailySpecialPosts(
      ownerDailySpecialPosts,
      dailySpecialPosts,
      firestoreSpecialPosts,
      allBackendSpecialsCache
    );
    if (!canCreateDailySpecialPost(existingPool, targetShopId, Date.now())) {
      throw new Error(t.dailySpecialLimitReached);
    }

    try {
      const targetShop = ownerShop || allKnownShops.find((s) => s.id === targetShopId) || null;
      const createdAt = new Date().toISOString();
      const canonicalId = `dsp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const fullPost: DailySpecialPost = {
        id: canonicalId,
        shopId: targetShopId,
        shopName: targetShop?.name || 'Local Kitchen',
        shopAvatarImage: targetShop?.profileImageUrl || targetShop?.avatarImage || '',
        shopCountry: targetShop?.country || '',
        shopRegion: targetShop?.region || '',
        shopCity: targetShop?.city || '',
        title: data.title.trim(),
        post: data.post.trim(),
        image: data.image || '',
        imageStoragePath: data.imageStoragePath || '',
        createdAt,
        expiresAt: computeDailySpecialExpiry(createdAt),
      };

      const apiCreated = await apiClient.createDailySpecialPost(fullPost, token, {
        user,
        shop: targetShop,
        onSessionSynced: () => {
          void syncBackendSession(user, targetShop);
        },
      });
      const finalPost = apiCreated || fullPost;
      await firestoreService.createDailySpecialPost(finalPost).catch((fbErr) => {
        console.warn('Direct Firestore daily special write notice:', fbErr);
        return finalPost;
      });

      setOwnerDailySpecialPosts((prev) =>
        partitionDailySpecialPosts(mergeUniqueDailySpecialPosts([finalPost], prev)).active
      );
      setDailySpecialPosts((prev) =>
        partitionDailySpecialPosts(mergeUniqueDailySpecialPosts([finalPost], prev)).active
      );
      setFirestoreSpecialPosts((prev) =>
        partitionDailySpecialPosts(mergeUniqueDailySpecialPosts([finalPost], prev)).active
      );

      await Promise.all([loadOwnerData(), loadDailySpecialPosts()]);
    } catch (err) {
      console.error('Create daily special post error:', err);
      throw err;
    }
  };

  const handleUpdateDailySpecialPost = async (
    id: string,
    data: {
      title: string;
      post: string;
      image?: string;
      imageStoragePath?: string;
    }
  ) => {
    try {
      const existingPool = mergeUniqueDailySpecialPosts(
        ownerDailySpecialPosts,
        dailySpecialPosts,
        firestoreSpecialPosts,
        allBackendSpecialsCache
      );
      const existing = existingPool.find((p) => p.id === id);
      if (!existing) return;

      const updatedPost = applyDailySpecialPostUpdate(existing, data);
      const nextImg = updatedPost.image || '';
      const nextPath = updatedPost.imageStoragePath || '';
      const oldRef = existing.imageStoragePath || existing.image || '';
      const oldImageToRemove =
        oldRef && oldRef !== nextPath && oldRef !== nextImg ? oldRef : null;

      setOwnerDailySpecialPosts((prev) =>
        prev.map((p) => (p.id === id ? applyDailySpecialPostUpdate(p, data) : p))
      );
      setDailySpecialPosts((prev) =>
        prev.map((p) => (p.id === id ? applyDailySpecialPostUpdate(p, data) : p))
      );
      setFirestoreSpecialPosts((prev) =>
        prev.map((p) => (p.id === id ? applyDailySpecialPostUpdate(p, data) : p))
      );
      setAllBackendSpecialsCache((prev) =>
        prev.map((p) => (p.id === id ? applyDailySpecialPostUpdate(p, data) : p))
      );

      const targetShop = ownerShop || allKnownShops.find((s) => s.id === existing.shopId) || null;
      const [apiUpdated] = await Promise.all([
        apiClient
          .updateDailySpecialPost(id, data, token, {
            user,
            shop: targetShop,
            onSessionSynced: () => {
              void syncBackendSession(user, targetShop);
            },
          })
          .catch(() => null),
        firestoreService
          .updateDailySpecialPost(id, updatedPost, oldImageToRemove)
          .catch((fbErr) => {
            console.warn('Direct Firestore daily special update notice:', fbErr);
            return updatedPost;
          }),
      ]);

      if (apiUpdated) {
        setOwnerDailySpecialPosts((prev) =>
          prev.map((p) => (p.id === id ? apiUpdated : p))
        );
        setDailySpecialPosts((prev) =>
          prev.map((p) => (p.id === id ? apiUpdated : p))
        );
        setFirestoreSpecialPosts((prev) =>
          prev.map((p) => (p.id === id ? apiUpdated : p))
        );
        setAllBackendSpecialsCache((prev) =>
          prev.map((p) => (p.id === id ? apiUpdated : p))
        );
      }

      await Promise.all([loadOwnerData(), loadDailySpecialPosts()]);
    } catch (err) {
      console.error('Update daily special post error:', err);
      throw err;
    }
  };

  const handleDeleteDailySpecialPost = async (id: string, imageOrPath?: string | null) => {
    try {
      setOwnerDailySpecialPosts((prev) => prev.filter((p) => p.id !== id));
      setDailySpecialPosts((prev) => prev.filter((p) => p.id !== id));
      setFirestoreSpecialPosts((prev) => prev.filter((p) => p.id !== id));
      setAllBackendSpecialsCache((prev) => prev.filter((p) => p.id !== id));

      await Promise.all([
        apiClient.deleteDailySpecialPost(id, token).catch(() => false),
        firestoreService.deleteDailySpecialPost(id, imageOrPath).catch((fbErr) => {
          console.warn('Direct Firestore daily special delete notice:', fbErr);
        }),
      ]);
      await Promise.all([loadOwnerData(), loadDailySpecialPosts()]);
    } catch (err) {
      console.error('Delete daily special post error:', err);
    }
  };

  const handleDeleteShopAccount = async () => {
    const targetShop = ownerShop;
    if (!targetShop) {
      throw new Error('Shop profile could not be found.');
    }

    const scopedItems = mergeUniqueMenuItems(
      ownerMenuItems,
      menuItems,
      allBackendItemsCache,
      firestoreItemsCache
    ).filter((item) => item.shopId === targetShop.id);
    const scopedSpecials = mergeUniqueDailySpecialPosts(
      ownerDailySpecialPosts,
      dailySpecialPosts,
      allBackendSpecialsCache,
      firestoreSpecialPosts
    ).filter((post) => post.shopId === targetShop.id);

    const res = await deleteShopAccount(targetShop, {
      menuItems: scopedItems,
      dailySpecialPosts: scopedSpecials,
    });

    if (!res.success) {
      throw new Error(res.error || 'Failed to delete shop account.');
    }

    const deletedShopId = targetShop.id;
    setOwnerShop(null);
    setOwnerMenuItems([]);
    setOwnerDailySpecialPosts([]);
    setShops((prev) => filterOutDeletedShopEntities(prev, deletedShopId));
    setFirestoreShopsCache((prev) => filterOutDeletedShopEntities(prev, deletedShopId));
    setAllBackendShopsCache((prev) => filterOutDeletedShopEntities(prev, deletedShopId));
    setMenuItems((prev) => filterOutDeletedShopScopedItems(prev, deletedShopId));
    setFirestoreItemsCache((prev) => filterOutDeletedShopScopedItems(prev, deletedShopId));
    setAllBackendItemsCache((prev) => filterOutDeletedShopScopedItems(prev, deletedShopId));
    setSavedItems((prev) => filterOutDeletedShopScopedItems(prev, deletedShopId));
    setDailySpecialPosts((prev) => filterOutDeletedShopScopedItems(prev, deletedShopId));
    setFirestoreSpecialPosts((prev) => filterOutDeletedShopScopedItems(prev, deletedShopId));
    setAllBackendSpecialsCache((prev) => filterOutDeletedShopScopedItems(prev, deletedShopId));
    setFirestoreFollowedIds([]);
    setBackendFollowedIds([]);
    setFirestoreSavedIds([]);
    setBackendSavedIds([]);
    setProfileActivities([]);
    setSelectedShopId(null);
    setSelectedItemForDetail(null);
    setCurrentTab('feed');
  };

  const handleAdminStatusUpdate = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    if (!token) return;
    try {
      await apiClient.adminUpdateStatus(id, status, token);
      await loadShops();
      await loadMenuItems();
    } catch (err) {
      console.error('Admin status update error:', err);
    }
  };

  const allKnownShops = React.useMemo(
    () =>
      mergeUniqueShops(
        allBackendShopsCache,
        shops,
        firestoreShopsCache,
        ownerShop ? [ownerShop] : []
      ),
    [allBackendShopsCache, shops, firestoreShopsCache, ownerShop]
  );

  const allKnownItems = React.useMemo(
    () =>
      partitionWeeklyMenuItems(
        mergeUniqueMenuItems(
          allBackendItemsCache,
          menuItems,
          firestoreItemsCache,
          savedItems,
          ownerMenuItems
        ),
        expiryClockMs
      ).active,
    [allBackendItemsCache, menuItems, firestoreItemsCache, savedItems, ownerMenuItems, expiryClockMs]
  );

  const activeOwnerMenuItems = React.useMemo(
    () => partitionWeeklyMenuItems(ownerMenuItems, expiryClockMs).active,
    [ownerMenuItems, expiryClockMs]
  );

  // Sweep expired 48h Weekly items from local state + trigger authoritative backend/storage purge when timer crosses 48h
  useEffect(() => {
    const expiredPool = partitionWeeklyMenuItems(
      mergeUniqueMenuItems(
        allBackendItemsCache,
        menuItems,
        firestoreItemsCache,
        savedItems,
        ownerMenuItems
      ),
      expiryClockMs
    ).expired;
    if (expiredPool.length === 0) return;

    const expiredIds = new Set(expiredPool.map((i) => i.id));
    setMenuItems((prev) => prev.filter((i) => !expiredIds.has(i.id)));
    setOwnerMenuItems((prev) => prev.filter((i) => !expiredIds.has(i.id)));
    setFirestoreItemsCache((prev) => prev.filter((i) => !expiredIds.has(i.id)));
    setAllBackendItemsCache((prev) => prev.filter((i) => !expiredIds.has(i.id)));
    setSavedItems((prev) => prev.filter((i) => !expiredIds.has(i.id)));

    if (typeof fetch === 'function') {
      void fetch('/api/menu-items/purge-expired', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: Array.from(expiredIds) }),
      }).catch(() => {});
    }
    const mediaTargets = expiredPool.flatMap((m) => collectMenuItemMediaTargets(m));
    if (mediaTargets.length > 0) {
      void deleteSupabaseStorageObjectsLazy(mediaTargets).catch(() => {});
    }
    void Promise.all(
      expiredPool.map((m) => firestoreService.deleteMenuItem(m.id).catch(() => {}))
    );
  }, [expiryClockMs]);

  const unfilteredDisplayedShops = React.useMemo(
    () =>
      buildDisplayedShops(
        shops,
        firestoreShopsCache,
        effectiveFollowedIds,
        {
          country: selectedCountry,
          regionId: selectedRegionId,
        },
        allKnownItems,
        expiryClockMs
      ),
    [shops, firestoreShopsCache, effectiveFollowedIds, selectedCountry, selectedRegionId, allKnownItems, expiryClockMs]
  );

  const displayedShops = React.useMemo(
    () =>
      !debouncedShopSearchQuery
        ? unfilteredDisplayedShops
        : buildDisplayedShops(
            shops,
            firestoreShopsCache,
            effectiveFollowedIds,
            {
              country: selectedCountry,
              regionId: selectedRegionId,
            },
            allKnownItems,
            expiryClockMs,
            debouncedShopSearchQuery
          ),
    [unfilteredDisplayedShops, shops, firestoreShopsCache, effectiveFollowedIds, selectedCountry, selectedRegionId, allKnownItems, expiryClockMs, debouncedShopSearchQuery]
  );

  const followedShopsList = React.useMemo(
    () => filterFollowedShops(allKnownShops, effectiveFollowedIds),
    [allKnownShops, effectiveFollowedIds]
  );

  const followedRowDishes = React.useMemo(
    () =>
      filterFollowedMenuItems(
        allKnownItems,
        effectiveFollowedIds,
        effectiveSavedIds,
        { nowMs: expiryClockMs },
        allKnownShops
      ),
    [allKnownItems, effectiveFollowedIds, effectiveSavedIds, allKnownShops, expiryClockMs]
  );

  const displayedMenuItems = React.useMemo(() => {
    if (currentTab === 'following') {
      return filterFollowedMenuItems(
        allKnownItems,
        effectiveFollowedIds,
        effectiveSavedIds,
        {
          menuType: selectedMenuType,
          category: selectedCategory,
          isVegetarian,
          isHalal,
          query: debouncedSearchQuery,
          nowMs: expiryClockMs,
        },
        allKnownShops
      );
    }
    return buildDisplayedMenuItems(menuItems, firestoreItemsCache, allKnownShops, effectiveSavedIds, {
      shopId: selectedShopId,
      country: selectedCountry,
      regionId: selectedRegionId,
      menuType: selectedMenuType,
      category: selectedCategory,
      isVegetarian,
      isHalal,
      query: debouncedSearchQuery,
      followedIds: effectiveFollowedIds,
      sortSeed: !selectedShopId && currentTab === 'feed' ? feedSortSeed : undefined,
      nowMs: expiryClockMs,
    });
  }, [
    currentTab,
    selectedShopId,
    allKnownItems,
    allKnownShops,
    menuItems,
    firestoreItemsCache,
    effectiveFollowedIds,
    effectiveSavedIds,
    selectedCountry,
    selectedRegionId,
    selectedMenuType,
    selectedCategory,
    isVegetarian,
    isHalal,
    debouncedSearchQuery,
    feedSortSeed,
    expiryClockMs,
  ]);

  const allKnownDailySpecialPosts = React.useMemo(() => {
    const shopMap = new Map(allKnownShops.map((s) => [s.id, s]));
    return partitionDailySpecialPosts(
      mergeUniqueDailySpecialPosts(
        allBackendSpecialsCache,
        dailySpecialPosts,
        firestoreSpecialPosts,
        ownerDailySpecialPosts
      ),
      expiryClockMs
    ).active.filter((post) => {
      const shop = shopMap.get(post.shopId);
      return !shop || isShopOpenForPublic(shop);
    });
  }, [
    allKnownShops,
    allBackendSpecialsCache,
    dailySpecialPosts,
    firestoreSpecialPosts,
    ownerDailySpecialPosts,
    expiryClockMs,
  ]);

  const regionCatalogItems = React.useMemo(
    () =>
      !selectedShopId && !debouncedSearchQuery && currentTab === 'feed'
        ? displayedMenuItems
        : buildDisplayedMenuItems(menuItems, firestoreItemsCache, allKnownShops, effectiveSavedIds, {
            country: selectedCountry,
            regionId: selectedRegionId,
            menuType: selectedMenuType,
            category: selectedCategory,
            isVegetarian,
            isHalal,
            nowMs: expiryClockMs,
          }),
    [
      selectedShopId,
      debouncedSearchQuery,
      currentTab,
      displayedMenuItems,
      menuItems,
      firestoreItemsCache,
      allKnownShops,
      effectiveSavedIds,
      selectedCountry,
      selectedRegionId,
      selectedMenuType,
      selectedCategory,
      isVegetarian,
      isHalal,
      expiryClockMs,
    ]
  );

  const didYouMeanQuery = React.useMemo(() => {
    if (displayedMenuItems.length > 0 || !debouncedSearchQuery) return null;
    const pool = currentTab === 'following' ? allKnownItems : regionCatalogItems;
    return getDidYouMeanSuggestion(debouncedSearchQuery, pool, allKnownShops);
  }, [displayedMenuItems.length, debouncedSearchQuery, currentTab, allKnownItems, regionCatalogItems, allKnownShops]);

  const displayedSavedItems = React.useMemo(
    () => filterSavedMenuItems(allKnownItems, effectiveSavedIds, allKnownShops, expiryClockMs),
    [allKnownItems, effectiveSavedIds, allKnownShops, expiryClockMs]
  );

  // Scroll-triggered incremental pagination:
  // - All Menu / Weekly Highlights & Regular Menu: 14 initially + 14 per scroll
  // - Shops, Saved, Followed Shops: 10 initially + 10 per scroll
  const isConsumerView = user?.role !== 'SHOP_OWNER' && !selectedShopId;

  const paginatedHomeDishes = useInfiniteScrollLimit(
    displayedMenuItems,
    PAGE_LIMITS.WEEKLY_AND_MASTER,
    `feed:${selectedMenuType}:${selectedCategory}:${isVegetarian}:${isHalal}:${selectedCountry}:${selectedRegionId}:${debouncedSearchQuery}:${feedSortSeed}`,
    isConsumerView && currentTab === 'feed'
  );

  const paginatedFollowedShops = useInfiniteScrollLimit(
    followedShopsList,
    PAGE_LIMITS.FOLLOWED_SHOPS,
    `following:SHOPS:${user?.id || 'anon'}`,
    isConsumerView && currentTab === 'following' && followingViewMode === 'SHOPS'
  );

  const paginatedFollowingDishes = useInfiniteScrollLimit(
    displayedMenuItems,
    PAGE_LIMITS.WEEKLY_AND_MASTER,
    `following:${selectedMenuType}:${selectedCategory}:${isVegetarian}:${isHalal}:${debouncedSearchQuery}:${user?.id || 'anon'}`,
    isConsumerView && currentTab === 'following' && followingViewMode === 'DISHES'
  );

  const paginatedSavedItems = useInfiniteScrollLimit(
    displayedSavedItems,
    PAGE_LIMITS.SAVED_ITEMS,
    `saved:${user?.id || 'anon'}`,
    isConsumerView && currentTab === 'saved'
  );

  const paginatedShops = useInfiniteScrollLimit(
    displayedShops,
    PAGE_LIMITS.SHOPS,
    `shops:${currentTab === 'shops'}:${selectedCountry}:${selectedRegionId}:${debouncedShopSearchQuery}`,
    isConsumerView && currentTab === 'shops'
  );

  const activeDetailShop = React.useMemo(() => {
    if (!selectedShopId) return undefined;
    const found =
      displayedShops.find((s) => s.id === selectedShopId) ||
      followedShopsList.find((s) => s.id === selectedShopId) ||
      allKnownShops.find((s) => s.id === selectedShopId);
    if (!found) return undefined;
    if (!isShopOpenForPublic(found) && user?.role !== 'ADMIN' && found.ownerId !== user?.id) {
      return undefined;
    }
    return {
      ...found,
      isFollowed: effectiveFollowedIds.has(found.id),
    };
  }, [selectedShopId, displayedShops, followedShopsList, allKnownShops, effectiveFollowedIds, user?.role, user?.id]);

  // If a customer is viewing a shop/item that gets closed by the owner in real time, leave the closed view cleanly
  useEffect(() => {
    if (user?.role === 'ADMIN' || user?.role === 'SHOP_OWNER') return;
    if (selectedShopId) {
      const targetShop = allKnownShops.find((s) => s.id === selectedShopId);
      if (targetShop && !isShopOpenForPublic(targetShop)) {
        setSelectedShopId(null);
        if (currentTab === 'shop_detail') {
          setCurrentTab('feed');
        }
      }
    }
    if (selectedItemForDetail) {
      const itemShop = allKnownShops.find((s) => s.id === selectedItemForDetail.shopId);
      if (itemShop && !isShopOpenForPublic(itemShop)) {
        setSelectedItemForDetail(null);
      }
    }
  }, [allKnownShops, selectedShopId, selectedItemForDetail, currentTab, user?.role]);

  // Real owner shop resolved from Firestore / SQLite (never falls back to mock shop data)

  // Strict Role Segregation: enforce shop tabs for SHOP_OWNER and reset protected tabs on logout
  useEffect(() => {
    const hasPendingShare = Boolean(
      pendingShareRef.current.shopSlug ||
        pendingShareRef.current.shopId ||
        pendingShareRef.current.itemId
    );
    if (user?.role === 'SHOP_OWNER') {
      if (hasPendingShare) return;
      const validShopTabs = ['shop_overview', 'shop_menus', 'shop_profile', 'shop_settings', 'shop_detail'];
      if (!validShopTabs.includes(currentTab)) {
        setCurrentTab('shop_overview');
      }
    } else if (!user && !isAuthLoading) {
      const authOnlyTabs = ['shop_overview', 'shop_menus', 'shop_profile', 'shop_settings', 'admin'];
      if (authOnlyTabs.includes(currentTab)) {
        setSelectedShopId(null);
        setCurrentTab('feed');
      }
    }
  }, [user, user?.role, isAuthLoading, currentTab, shareResolutionTick]);

  const hasNavigatedRef = useRef(false);

  const prevUserIdRef = useRef<string | undefined>(user?.id);
  useEffect(() => {
    if (prevUserIdRef.current !== user?.id) {
      prevUserIdRef.current = user?.id;
      setFeedSortSeed(createFeedSortSeed());
    }
  }, [user?.id]);

  const allKnownShopsRef = useRef(allKnownShops);
  allKnownShopsRef.current = allKnownShops;
  const allKnownItemsRef = useRef(allKnownItems);
  allKnownItemsRef.current = allKnownItems;
  const userRoleRef = useRef(user?.role);
  userRoleRef.current = user?.role;
  const userIdRef = useRef(user?.id);
  userIdRef.current = user?.id;

  // Sync browser URL (/theshopname, /theshopname?item=id) and document title with the currently viewed page
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (
      pendingShareRef.current.shopSlug ||
      pendingShareRef.current.shopId ||
      pendingShareRef.current.itemId
    ) {
      return;
    }

    const currentSlug = parseShopSlugFromPathname(window.location.pathname);
    const viewedShop =
      activeDetailShop ||
      (user?.role === 'SHOP_OWNER' &&
      currentTab === 'shop_detail' &&
      (!selectedShopId || selectedShopId === ownerShop?.id)
        ? ownerShop
        : undefined);

    if (viewedShop && (currentTab === 'shop_detail' || selectedShopId)) {
      const computedSlug = buildShopSlug(viewedShop, allKnownShops);
      const targetSlug =
        !hasHydratedFirestoreShopsRef.current &&
        currentSlug &&
        findShopBySlug(currentSlug, [viewedShop])?.id === viewedShop.id
          ? currentSlug
          : computedSlug;
      const targetBasePath = `/${encodeURIComponent(targetSlug)}`;
      const url = new URL(window.location.href);
      if (url.hash.startsWith('#/')) {
        url.hash = '';
      }
      const currentItemParam = url.searchParams.get('item') || '';
      const nextItemParam = selectedItemForDetail?.id || '';
      const shopChanged = (currentSlug || '').toLowerCase() !== targetSlug.toLowerCase();

      url.pathname = targetBasePath;
      url.searchParams.delete('shop');
      if (nextItemParam) {
        url.searchParams.set('item', nextItemParam);
      } else {
        url.searchParams.delete('item');
      }
      const nextRelativeUrl = `${url.pathname}${url.search}${url.hash}`;

      if (shopChanged) {
        window.history.pushState(
          { shopId: viewedShop.id, shopSlug: targetSlug, itemId: nextItemParam || undefined },
          '',
          nextRelativeUrl
        );
      } else if (
        currentItemParam !== nextItemParam ||
        window.location.pathname !== targetBasePath ||
        window.location.search !== url.search
      ) {
        window.history.replaceState(
          { shopId: viewedShop.id, shopSlug: targetSlug, itemId: nextItemParam || undefined },
          '',
          nextRelativeUrl
        );
      }

      const meta = buildDynamicSeoMetadata({
        currentTab,
        viewedShop,
        selectedItem: selectedItemForDetail,
        knownShops: allKnownShops,
        pathname: window.location.pathname,
        selectedCountry,
        selectedRegionId,
        origin: window.location.origin,
      });

      const applyHeadMeta = (seo: ReturnType<typeof buildDynamicSeoMetadata>) => {
        document.title = seo.title;
        const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
          let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
          if (!el) {
            el = document.createElement('meta');
            el.setAttribute(attr, key);
            document.head.appendChild(el);
          }
          el.setAttribute('content', content);
        };
        const upsertCanonical = (href: string) => {
          let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
          if (!link) {
            link = document.createElement('link');
            link.setAttribute('rel', 'canonical');
            document.head.appendChild(link);
          }
          link.setAttribute('href', href);
        };

        upsertMeta('name', 'description', seo.description);
        upsertMeta('name', 'robots', seo.robots);
        upsertCanonical(seo.canonicalUrl);
        upsertMeta('property', 'og:url', seo.ogUrl);
        upsertMeta('property', 'og:title', seo.ogTitle);
        upsertMeta('property', 'og:description', seo.ogDescription);
        upsertMeta('property', 'og:image', seo.ogImage);
        upsertMeta('name', 'twitter:url', seo.ogUrl);
        upsertMeta('name', 'twitter:title', seo.ogTitle);
        upsertMeta('name', 'twitter:description', seo.ogDescription);
        upsertMeta('name', 'twitter:image', seo.ogImage);

        const existingLd = document.getElementById('burmeal-dynamic-jsonld');
        if (seo.structuredDataJson) {
          const scriptEl = existingLd || document.createElement('script');
          scriptEl.id = 'burmeal-dynamic-jsonld';
          scriptEl.setAttribute('type', 'application/ld+json');
          scriptEl.textContent = seo.structuredDataJson;
          if (!existingLd) {
            document.head.appendChild(scriptEl);
          }
        } else if (existingLd) {
          existingLd.remove();
        }
      };

      applyHeadMeta(meta);
      return;
    }

    const url = new URL(window.location.href);
    const currentItemParam = url.searchParams.get('item') || '';
    const nextItemParam = selectedItemForDetail?.id || '';

    if (currentSlug && currentTab !== 'shop_detail' && !selectedShopId) {
      url.pathname = '/';
      url.searchParams.delete('shop');
      if (nextItemParam) {
        url.searchParams.set('item', nextItemParam);
      } else {
        url.searchParams.delete('item');
      }
      window.history.pushState({}, '', `${url.pathname}${url.search}${url.hash}`);
    } else if (currentItemParam !== nextItemParam) {
      if (nextItemParam) {
        url.searchParams.set('item', nextItemParam);
      } else {
        url.searchParams.delete('item');
      }
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }

    const meta = buildDynamicSeoMetadata({
      currentTab,
      selectedItem: selectedItemForDetail,
      knownShops: allKnownShops,
      pathname: window.location.pathname,
      selectedCountry,
      selectedRegionId,
      origin: window.location.origin,
    });
    document.title = meta.title;
    const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
      let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };
    let canonicalLink = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', meta.canonicalUrl);
    upsertMeta('name', 'description', meta.description);
    upsertMeta('name', 'robots', meta.robots);
    upsertMeta('property', 'og:url', meta.ogUrl);
    upsertMeta('property', 'og:title', meta.ogTitle);
    upsertMeta('property', 'og:description', meta.ogDescription);
    upsertMeta('property', 'og:image', meta.ogImage);
    upsertMeta('name', 'twitter:url', meta.ogUrl);
    upsertMeta('name', 'twitter:title', meta.ogTitle);
    upsertMeta('name', 'twitter:description', meta.ogDescription);
    upsertMeta('name', 'twitter:image', meta.ogImage);

    const existingLd = document.getElementById('burmeal-dynamic-jsonld');
    if (meta.structuredDataJson) {
      const scriptEl = existingLd || document.createElement('script');
      scriptEl.id = 'burmeal-dynamic-jsonld';
      scriptEl.setAttribute('type', 'application/ld+json');
      scriptEl.textContent = meta.structuredDataJson;
      if (!existingLd) {
        document.head.appendChild(scriptEl);
      }
    } else if (existingLd) {
      existingLd.remove();
    }
  }, [
    activeDetailShop,
    ownerShop,
    currentTab,
    selectedShopId,
    selectedItemForDetail,
    allKnownShops,
    user?.role,
    shareResolutionTick,
    selectedCountry,
    selectedRegionId,
  ]);

  // Handle browser Back/Forward buttons between / and /{shopSlug} (and optional ?item=id)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const target = parseShareTargetFromLocation(
        window.location.search,
        window.location.pathname,
        window.location.hash
      );
      if (target.itemId) {
        const matchedItem = allKnownItemsRef.current.find((i) => i.id === target.itemId);
        setSelectedItemForDetail(matchedItem || null);
      } else {
        setSelectedItemForDetail(null);
      }
      if (target.shopId || target.shopSlug) {
        const pool = allKnownShopsRef.current;
        const matched = target.shopId
          ? pool.find((s) => s.id === target.shopId)
          : target.shopSlug
          ? findShopBySlug(target.shopSlug, pool)
          : undefined;
        if (
          matched &&
          (isShopOpenForPublic(matched) ||
            userRoleRef.current === 'ADMIN' ||
            matched.ownerId === userIdRef.current)
        ) {
          setSelectedShopId(matched.id);
          setCurrentTab('shop_detail');
          return;
        }
      }
      setSelectedShopId(null);
      if (currentTabRef.current === 'shop_detail') {
        const fallbackTab =
          userRoleRef.current === 'SHOP_OWNER'
            ? 'shop_overview'
            : lastReturnTabRef.current && lastReturnTabRef.current !== 'shop_detail'
            ? lastReturnTabRef.current
            : 'feed';
        setCurrentTab(fallbackTab);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!hasNavigatedRef.current) {
      hasNavigatedRef.current = true;
      return;
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [selectedShopId, currentTab, profileSubView]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FCF8F2] dark:bg-[#13100E] bg-[image:radial-gradient(ellipse_68%_46%_at_10%_0%,rgba(251,191,36,0.16),transparent_68%),radial-gradient(ellipse_60%_44%_at_92%_4%,rgba(249,115,22,0.13),transparent_70%),radial-gradient(ellipse_52%_42%_at_84%_52%,rgba(239,68,68,0.06),transparent_72%),radial-gradient(ellipse_58%_45%_at_14%_88%,rgba(245,158,11,0.09),transparent_72%)] dark:bg-[image:radial-gradient(ellipse_68%_46%_at_12%_0%,rgba(217,119,6,0.16),transparent_70%),radial-gradient(ellipse_58%_44%_at_90%_6%,rgba(185,28,28,0.12),transparent_72%),radial-gradient(ellipse_60%_45%_at_22%_92%,rgba(180,83,9,0.10),transparent_74%)] bg-no-repeat text-stone-900 dark:text-stone-100 pb-20 md:pb-8">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 dark:bg-amber-950/90 border-b border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 dark:text-amber-100 hover:text-amber-800 dark:hover:text-amber-300"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {/* Top Navbar */}
      <Navbar
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        onOpenAuth={(role) => {
          setAuthDefaultRole(role || 'CUSTOMER');
          setIsAuthModalOpen(true);
        }}
        hasFollowedShops={followedShopsList.length > 0}
      />

      <PWAInstallBanner isBlockedByOtherModal={isLocationModalOpen || showCookiePopup} />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
        {user?.role === 'SHOP_OWNER' ? (
          currentTab === 'shop_detail' &&
          (selectedShopId && selectedShopId !== ownerShop?.id ? activeDetailShop : ownerShop) ? (
            <Suspense
              fallback={
                <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200/80 dark:border-stone-800 p-10 text-center text-xs text-stone-400">
                  Loading shop storefront...
                </div>
              }
            >
              {(() => {
                const viewingOwnShop = !selectedShopId || selectedShopId === ownerShop?.id;
                const shopToRender = viewingOwnShop ? ownerShop! : activeDetailShop!;
                const shopItemsToRender = viewingOwnShop
                  ? activeOwnerMenuItems
                  : buildDisplayedMenuItems(
                      menuItems,
                      mergeUniqueMenuItems(firestoreItemsCache, allBackendItemsCache),
                      allKnownShops,
                      effectiveSavedIds,
                      { shopId: shopToRender.id, nowMs: expiryClockMs }
                    );
                const shopSpecialsToRender = viewingOwnShop
                  ? ownerDailySpecialPosts
                  : allKnownDailySpecialPosts.filter((p) => p.shopId === shopToRender.id);
                return (
                  <ShopProfileView
                    shop={shopToRender}
                    knownShops={allKnownShops}
                    menuItems={shopItemsToRender}
                    dailySpecialPosts={shopSpecialsToRender}
                    onBack={() => {
                      pendingShareRef.current = {};
                      setSelectedShopId(null);
                      setCurrentTab('shop_overview');
                    }}
                    onFollowToggle={handleToggleFollow}
                    onToggleSave={handleToggleSave}
                    onSelectItem={handleSelectItem}
                    onViewImage={setLightboxImage}
                  />
                );
              })()}
            </Suspense>
          ) : isOwnerLoading && !ownerShop ? (
            <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-12 text-center text-xs text-stone-500 dark:text-stone-400">
              Loading your shop dashboard...
            </div>
          ) : !ownerShop ? (
            <div className="max-w-xl mx-auto bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-6 sm:p-8 shadow-xs space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Store className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-lg sm:text-xl font-bold font-display text-stone-900 dark:text-stone-100">
                    Set Up Your Real Shop Profile
                  </h1>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Create your live storefront to start publishing real dishes for customers.
                  </p>
                </div>
              </div>

              <form onSubmit={handleCreateOwnerShop} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Shop Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newOwnerShopName}
                    onChange={(e) => setNewOwnerShopName(e.target.value)}
                    placeholder="e.g. Yangon Home Kitchen"
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Cuisine Style *
                    </label>
                    <input
                      type="text"
                      required
                      value={newOwnerCuisine}
                      onChange={(e) => setNewOwnerCuisine(e.target.value)}
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Country *
                    </label>
                    <select
                      value={newOwnerCountry}
                      onChange={(e) => {
                        const next = e.target.value;
                        setNewOwnerCountry(next);
                        setNewOwnerRegion(getDefaultRegionNameForCountry(next) || next);
                      }}
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.name}>
                          {c.flag} {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      City *
                    </label>
                    <input
                      type="text"
                      required
                      value={newOwnerCity}
                      onChange={(e) => setNewOwnerCity(e.target.value)}
                      placeholder="e.g. Yangon, Indianapolis"
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      State / Region *
                    </label>
                    <input
                      type="text"
                      required
                      value={newOwnerRegion}
                      onChange={(e) => setNewOwnerRegion(e.target.value)}
                      placeholder="e.g. Yangon Region"
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Street Address
                  </label>
                  <input
                    type="text"
                    value={newOwnerAddress}
                    onChange={(e) => setNewOwnerAddress(e.target.value)}
                    placeholder="Kitchen street address or neighborhood"
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isCreatingOwnerShop}
                  className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {isCreatingOwnerShop ? 'Creating Storefront...' : 'Create Storefront & Open Dashboard'}
                </button>
              </form>
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200/80 dark:border-stone-800 p-10 text-center text-xs text-stone-400">
                  Loading shop dashboard...
                </div>
              }
            >
              <ShopDashboard
                shop={ownerShop}
                knownShops={allKnownShops}
                menuItems={activeOwnerMenuItems}
                dailySpecialPosts={ownerDailySpecialPosts}
                activeSubTab={
                  (['shop_overview', 'shop_menus', 'shop_profile', 'shop_settings'].includes(currentTab)
                    ? currentTab
                    : 'shop_overview') as 'shop_overview' | 'shop_menus' | 'shop_profile' | 'shop_settings'
                }
                onSubTabChange={(tab) => setCurrentTab(tab)}
                onVisitShop={handleSelectShop}
                onRefresh={loadOwnerData}
                onUpdateShopProfile={handleUpdateShopProfile}
                onCreateMenuItem={handleCreateMenuItem}
                onUpdateMenuItem={handleUpdateMenuItem}
                onDeleteMenuItem={handleDeleteMenuItem}
                onCreateDailySpecialPost={handleCreateDailySpecialPost}
                onUpdateDailySpecialPost={handleUpdateDailySpecialPost}
                onDeleteDailySpecialPost={handleDeleteDailySpecialPost}
                onDeleteShopAccount={handleDeleteShopAccount}
                onViewImage={setLightboxImage}
              />
            </Suspense>
          )
        ) : (
          <>
            {(currentTab === 'shop_detail' || (selectedShopId && currentTab !== 'admin')) && activeDetailShop ? (
              /* ================= VIEW 6: SHOP PROFILE VIEW (WITH DEDICATED CONTACT SECTION) ================= */
              <Suspense
                fallback={
                  <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200/80 dark:border-stone-800 p-10 text-center text-xs text-stone-400">
                    Loading shop storefront...
                  </div>
                }
              >
                <ShopProfileView
                  shop={activeDetailShop}
                  knownShops={allKnownShops}
                  menuItems={buildDisplayedMenuItems(
                    menuItems,
                    mergeUniqueMenuItems(firestoreItemsCache, allBackendItemsCache),
                    allKnownShops,
                    effectiveSavedIds,
                    { shopId: activeDetailShop.id, nowMs: expiryClockMs }
                  )}
                  dailySpecialPosts={allKnownDailySpecialPosts.filter((p) => p.shopId === activeDetailShop.id)}
                  onBack={() => {
                    pendingShareRef.current = {};
                    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
                    setSelectedShopId(null);
                    setCurrentTab(
                      lastReturnTabRef.current && lastReturnTabRef.current !== 'shop_detail'
                        ? lastReturnTabRef.current
                        : 'feed'
                    );
                  }}
                  onFollowToggle={handleToggleFollow}
                  onToggleSave={handleToggleSave}
                  onSelectItem={handleSelectItem}
                  onViewImage={setLightboxImage}
                />
              </Suspense>
            ) : (
              <div
                key={currentTab}
                data-testid={`tab-view-${currentTab}`}
                className="animate-tab-enter"
              >
            {/* ================= VIEW 1: TAB 1 (HOME FEED - PUBLIC FOOD ITEMS GRID) ================= */}
            {currentTab === 'feed' && !selectedShopId && (
          <div className="space-y-4 sm:space-y-6">
            {/* Search & Filter Bar */}
            <FilterBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedMenuType={selectedMenuType}
              onMenuTypeChange={setSelectedMenuType}
              isVegetarian={isVegetarian}
              onVegetarianToggle={() => setIsVegetarian(!isVegetarian)}
              isHalal={isHalal}
              onHalalToggle={() => setIsHalal(!isHalal)}
              selectedCategory={selectedCategory}
              onCategoryChange={setSelectedCategory}
              items={regionCatalogItems}
              shops={unfilteredDisplayedShops}
            />

            {/* Results Header & Semantic H1 for Regional / Homepage Discovery */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <h1 className="text-base sm:text-lg font-extrabold font-display text-stone-900 dark:text-stone-100 leading-snug">
                  {(() => {
                    const regionalRoute =
                      typeof window !== 'undefined'
                        ? parseRegionalLandingPath(window.location.pathname)
                        : null;
                    if (regionalRoute) {
                      return `Authentic Burmese Home Kitchens & Weekly Menus in ${regionalRoute.label}`;
                    }
                    if (hasChosenLocation && selectedRegionName && selectedRegionName !== 'Select Region') {
                      return `Authentic Burmese Home Cooking in ${selectedRegionName}`;
                    }
                    return 'Authentic Burmese Home Cooking & Weekly Menus';
                  })()}
                </h1>
                <span className="text-xs font-semibold text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
                  <span>
                    {displayedMenuItems.length}{' '}
                    {selectedMenuType === 'GROCERY'
                      ? displayedMenuItems.length === 1
                        ? 'grocery item'
                        : 'grocery items'
                      : selectedMenuType === 'ALL'
                      ? displayedMenuItems.length === 1
                        ? 'item'
                        : 'items'
                      : t.dishes}{' '}
                    in {selectedRegionName} {selectedFlag}
                  </span>
                  {searchQuery && <span>for "{searchQuery}"</span>}
                </span>
              </div>
              {(selectedMenuType !== 'ALL' || isVegetarian || isHalal || searchQuery || selectedCategory !== 'ALL') && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedMenuType('ALL');
                    setIsVegetarian(false);
                    setIsHalal(false);
                    setSelectedCategory('ALL');
                  }}
                  className="text-xs font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  {t.resetFilters}
                </button>
              )}
            </div>

            {displayedMenuItems.length === 0 ? (
              <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-10 sm:p-12 text-center text-xs text-stone-400 space-y-3">
                <Store className="w-10 h-10 mx-auto text-stone-300 dark:text-stone-600" />
                <p className="font-semibold text-sm text-stone-700 dark:text-stone-300">
                  {selectedRegionName} — {t.noDishesFound}
                </p>
                {didYouMeanQuery && (
                  <p className="text-xs text-stone-600 dark:text-stone-300">
                    {t.didYouMean}:{' '}
                    <button
                      type="button"
                      data-testid="did-you-mean-btn"
                      onClick={() => setSearchQuery(didYouMeanQuery)}
                      className="font-bold text-amber-700 dark:text-amber-400 underline hover:text-amber-800 cursor-pointer"
                    >
                      {didYouMeanQuery}
                    </button>
                    ?
                  </p>
                )}
                <p className="text-[11px] text-stone-500 dark:text-stone-400 max-w-sm mx-auto leading-relaxed">
                  {t.noDishesFoundDesc}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    onClick={openLocationModal}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-transform active:scale-95 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{t.changeRegion}</span>
                  </button>
                  {!isSignedIn && (
                    <button
                      onClick={() => {
                        setAuthDefaultRole('SHOP_OWNER');
                        setIsAuthModalOpen(true);
                      }}
                      className="px-4 py-2 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 font-bold text-xs rounded-xl border border-stone-200 dark:border-stone-700 transition-transform active:scale-95 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Store className="w-3.5 h-3.5 text-amber-600" />
                      <span>{t.registerKitchen}</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
                  {paginatedHomeDishes.visibleItems.map((item) => (
                    <MenuCard
                      key={item.id}
                      item={item}
                      knownShops={allKnownShops}
                      onToggleSave={handleToggleSave}
                      onSelectItem={handleSelectItem}
                      onSelectShop={handleSelectShop}
                      onViewImage={setLightboxImage}
                      searchQuery={searchQuery}
                    />
                  ))}
                </div>
                <ScrollLoadMoreSentinel
                  sentinelRef={paginatedHomeDishes.sentinelRef}
                  visibleCount={paginatedHomeDishes.visibleCount}
                  totalCount={paginatedHomeDishes.totalCount}
                  pageSize={PAGE_LIMITS.WEEKLY_AND_MASTER}
                  hasMore={paginatedHomeDishes.hasMore}
                  onLoadMore={paginatedHomeDishes.loadMore}
                  itemLabel="dishes"
                />
              </div>
            )}
          </div>
        )}

        {/* ================= VIEW 2: TAB 2 (DEDICATED "FOLLOW" TAB - REQUIREMENT 2) ================= */}
        {currentTab === 'following' && !selectedShopId && (
          <div className="space-y-4 sm:space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold font-display text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Heart className="w-5 h-5 text-rose-500 fill-current" />
                  <span>{t.navFollowing}</span>
                </h1>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                  Followed culinary kitchens listed vertically with rotating menus and direct contacts.
                </p>
              </div>

              {/* View Switcher: Followed Kitchens vs All Followed Dishes Feed */}
              {isSignedIn && followedShopsList.length > 0 && (
                <div className="inline-flex p-1 bg-stone-100 dark:bg-stone-800 rounded-2xl border border-stone-200/80 dark:border-stone-700 self-start sm:self-auto shadow-2xs">
                  <button
                    onClick={() => setFollowingViewMode('SHOPS')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1.5 ${
                      followingViewMode === 'SHOPS'
                        ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                        : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-300'
                    }`}
                  >
                    <Store className="w-3.5 h-3.5 text-amber-600" />
                    <span>Followed Kitchens ({followedShopsList.length})</span>
                  </button>
                  <button
                    onClick={() => setFollowingViewMode('DISHES')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1.5 ${
                      followingViewMode === 'DISHES'
                        ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                        : 'text-stone-500 hover:text-stone-800 dark:hover:text-stone-300'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>
                      Dishes Feed ({displayedMenuItems.length})
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* REQUIREMENT 2: Strict Inclusion of ONLY Followed Shops, Strict Exclusion of non-followed shops */}
            {!isSignedIn ? (
              <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200/80 dark:border-stone-800 p-10 sm:p-14 text-center max-w-lg mx-auto shadow-xs">
                <div className="w-16 h-16 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-4">
                  <Heart className="w-8 h-8" />
                </div>
                <h2 className="text-lg font-bold font-display text-stone-900 dark:text-stone-100 mb-2">
                  Sign In to Follow Local Shops
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400 mb-6 leading-relaxed">
                  Save your favorite home kitchens and restaurants to curate your personalized culinary feed.
                </p>
                <button
                  onClick={() => {
                    setAuthDefaultRole('CUSTOMER');
                    setIsAuthModalOpen(true);
                  }}
                  className="px-6 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-transform active:scale-95"
                >
                  {t.signIn}
                </button>
              </div>
            ) : followedShopsList.length === 0 ? (
              /* Requirement 2 Clean Empty State: If zero shops are followed, display a clean empty-state placeholder with "Discover Local Shops" CTA */
              <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200/80 dark:border-stone-800 p-10 sm:p-14 text-center max-w-lg mx-auto shadow-xs">
                <div className="w-16 h-16 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-500 flex items-center justify-center mx-auto mb-4">
                  <Heart className="w-8 h-8" />
                </div>
                <h2 className="text-lg sm:text-xl font-bold font-display text-stone-900 dark:text-stone-100 mb-2">
                  {t.noFollowedShops}
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400 mb-6 leading-relaxed max-w-sm mx-auto">
                  Follow local artisan shops to view their daily specials, rotating menus, and direct contact numbers here in real time.
                </p>
                <button
                  onClick={() => handleSelectTab('shops')}
                  className="px-6 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-transform active:scale-95 inline-flex items-center gap-2"
                >
                  <Store className="w-4 h-4" />
                  <span>Discover Local Shops</span>
                </button>
              </div>
            ) : followingViewMode === 'SHOPS' ? (
              /* VERTICAL LIST OF FOLLOWED SHOPS */
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                    Showing {followedShopsList.length} followed food kitchen{followedShopsList.length === 1 ? '' : 's'}
                  </span>
                  <button
                    onClick={() => handleSelectTab('shops')}
                    className="text-xs font-bold text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-1"
                  >
                    <Store className="w-3.5 h-3.5" />
                    <span>Find More Kitchens</span>
                  </button>
                </div>

                <div className="flex flex-col gap-4 sm:gap-5">
                  <Suspense fallback={null}>
                    {paginatedFollowedShops.visibleItems.map((fShop) => (
                      <FollowedShopRow
                        key={fShop.id}
                        shop={fShop}
                        dishes={followedRowDishes}
                        onSelectShop={handleSelectShop}
                        onToggleFollow={handleToggleFollow}
                        onSelectDish={handleSelectItem}
                        onViewImage={setLightboxImage}
                      />
                    ))}
                  </Suspense>
                  <ScrollLoadMoreSentinel
                    sentinelRef={paginatedFollowedShops.sentinelRef}
                    visibleCount={paginatedFollowedShops.visibleCount}
                    totalCount={paginatedFollowedShops.totalCount}
                    pageSize={PAGE_LIMITS.FOLLOWED_SHOPS}
                    hasMore={paginatedFollowedShops.hasMore}
                    onLoadMore={paginatedFollowedShops.loadMore}
                    itemLabel="shops"
                  />
                </div>
              </div>
            ) : (
              /* DISHES FEED VIEW */
              <>
                {/* Search/Filter Bar */}
                <FilterBar
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  selectedMenuType={selectedMenuType}
                  onMenuTypeChange={setSelectedMenuType}
                  isVegetarian={isVegetarian}
                  onVegetarianToggle={() => setIsVegetarian(!isVegetarian)}
                  isHalal={isHalal}
                  onHalalToggle={() => setIsHalal(!isHalal)}
                  selectedCategory={selectedCategory}
                  onCategoryChange={setSelectedCategory}
                  items={followedRowDishes}
                  shops={followedShopsList}
                />

                {/* Grid of Dishes STRICTLY from followed shops */}
                {displayedMenuItems.length === 0 ? (
                  <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200/80 dark:border-stone-800 p-10 text-center text-xs text-stone-400 space-y-3">
                    <p className="font-semibold text-stone-700 dark:text-stone-300">
                      No active dishes currently matching filters from your followed shops.
                    </p>
                    <p className="text-[11px] text-stone-400 max-w-sm mx-auto">
                      Explore more local food kitchens across your region to expand your feed.
                    </p>
                    <div className="flex items-center justify-center gap-2 pt-2">
                      <button
                        onClick={() => setFollowingViewMode('SHOPS')}
                        className="px-4 py-2 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 font-bold text-xs rounded-xl shadow-xs transition-transform active:scale-95 inline-flex items-center gap-1.5"
                      >
                        <Store className="w-3.5 h-3.5" />
                        <span>View Followed Kitchens</span>
                      </button>
                      <button
                        onClick={() => handleSelectTab('shops')}
                        className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-transform active:scale-95 inline-flex items-center gap-1.5"
                      >
                        <Store className="w-3.5 h-3.5" />
                        <span>Discover More Shops</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
                      {paginatedFollowingDishes.visibleItems.map((item) => (
                        <MenuCard
                          key={item.id}
                          item={item}
                          knownShops={allKnownShops}
                          onToggleSave={handleToggleSave}
                          onSelectItem={handleSelectItem}
                          onSelectShop={handleSelectShop}
                          onViewImage={setLightboxImage}
                          searchQuery={searchQuery}
                        />
                      ))}
                    </div>
                    <ScrollLoadMoreSentinel
                      sentinelRef={paginatedFollowingDishes.sentinelRef}
                      visibleCount={paginatedFollowingDishes.visibleCount}
                      totalCount={paginatedFollowingDishes.totalCount}
                      pageSize={PAGE_LIMITS.WEEKLY_AND_MASTER}
                      hasMore={paginatedFollowingDishes.hasMore}
                      onLoadMore={paginatedFollowingDishes.loadMore}
                      itemLabel="dishes"
                    />
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ================= VIEW 3: TAB 3 (SAVED ITEMS) ================= */}
        {currentTab === 'saved' && !selectedShopId && (
          <div className="space-y-4 sm:space-y-6">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold font-display text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Bookmark className="w-5 h-5 text-amber-600 fill-current" />
                <span>{t.navSaved}</span>
              </h1>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                Dishes you have bookmarked for quick ordering and review.
              </p>
            </div>

            {!isSignedIn ? (
              <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-8 text-center max-w-md mx-auto">
                <p className="text-xs text-stone-600 dark:text-stone-300 mb-3">Please sign in to access your saved items across devices.</p>
                <button
                  onClick={() => setIsAuthModalOpen(true)}
                  className="px-4 py-2 bg-amber-600 text-white text-xs font-bold rounded-xl"
                >
                  {t.signIn}
                </button>
              </div>
            ) : displayedSavedItems.length === 0 ? (
              <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-12 text-center text-xs text-stone-400">
                {t.noSavedItems}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
                  {paginatedSavedItems.visibleItems.map((item) => (
                    <MenuCard
                      key={item.id}
                      item={item}
                      knownShops={allKnownShops}
                      onToggleSave={handleToggleSave}
                      onSelectItem={handleSelectItem}
                      onSelectShop={handleSelectShop}
                      onViewImage={setLightboxImage}
                    />
                  ))}
                </div>
                <ScrollLoadMoreSentinel
                  sentinelRef={paginatedSavedItems.sentinelRef}
                  visibleCount={paginatedSavedItems.visibleCount}
                  totalCount={paginatedSavedItems.totalCount}
                  pageSize={PAGE_LIMITS.SAVED_ITEMS}
                  hasMore={paginatedSavedItems.hasMore}
                  onLoadMore={paginatedSavedItems.loadMore}
                  itemLabel="saved items"
                />
              </div>
            )}
          </div>
        )}

        {/* ================= VIEW 4: TAB 4 (CUSTOMER PROFILE + SUB-VIEWS) ================= */}
        {currentTab === 'profile' && !selectedShopId && (
          <Suspense
            fallback={
              <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200/80 dark:border-stone-800 p-10 text-center text-xs text-stone-400">
                Loading profile...
              </div>
            }
          >
            <CustomerProfile
              user={user}
              followedShops={followedShopsList}
              savedItems={displayedSavedItems}
              activities={profileActivities}
              subView={profileSubView}
              isLoading={isAuthLoading}
              onChangeSubView={setProfileSubView}
              onSelectShop={handleSelectShop}
              onSelectItem={handleSelectItem}
              onToggleFollow={handleToggleFollow}
              onToggleSave={handleToggleSave}
              onExploreShops={() => handleSelectTab('shops')}
              onExploreFeed={() => handleSelectTab('feed')}
              onOpenAuth={() => setIsAuthModalOpen(true)}
              onNameUpdated={(newName) => {
                if (user?.id) {
                  setProfileActivities(
                    recordProfileActivity(
                      typeof window !== 'undefined' ? window.localStorage : null,
                      user.id,
                      {
                        type: 'updated_name',
                        label: `Updated display name to ${newName}`,
                        targetId: user.id,
                      }
                    )
                  );
                }
              }}
            />
          </Suspense>
        )}

        {/* ================= VIEW 5: ALL SHOPS DISCOVERY ================= */}
        {currentTab === 'shops' && !selectedShopId && (
          <div className="space-y-4 sm:space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold font-display text-stone-900 dark:text-stone-100">
                  {t.navShops} in {selectedCountry} {selectedFlag}
                </h1>
                {(() => {
                  const regionSummary = formatShopRegionSummary(
                    unfilteredDisplayedShops.length,
                    displayedShops.length,
                    selectedRegionName,
                    shopSearchQuery
                  );
                  return (
                    <p
                      data-testid="shops-region-summary"
                      className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed"
                    >
                      {regionSummary.prefix}
                      <span className="font-semibold text-stone-700 dark:text-stone-200 tabular-nums">
                        {regionSummary.countLabel}
                      </span>{' '}
                      in{' '}
                      <span className="font-medium text-stone-700 dark:text-stone-300">
                        {regionSummary.regionName}
                      </span>
                      {regionSummary.suffix}
                    </p>
                  );
                })()}
              </div>
              <button
                onClick={openLocationModal}
                className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 transition-colors"
              >
                Change Region ({selectedRegionName})
              </button>
            </div>

            <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200/80 dark:border-stone-800/90 p-3 sm:p-4 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={shopSearchQuery}
                  onChange={(e) => setShopSearchQuery(e.target.value)}
                  placeholder={t.searchShopsPlaceholder}
                  aria-label={t.searchShopsPlaceholder}
                  data-testid="smart-shop-search-input"
                  className="w-full pl-10 pr-9 py-2.5 text-xs sm:text-sm bg-stone-50/70 dark:bg-stone-800/80 border border-stone-200/80 dark:border-stone-700/80 rounded-xl text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-3 focus:ring-amber-500/20 focus:border-amber-500 focus:bg-white dark:focus:bg-stone-900 transition-all"
                />
                {shopSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setShopSearchQuery('')}
                    aria-label="Clear shop search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {displayedShops.length === 0 ? (
              <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-10 sm:p-12 text-center text-xs text-stone-400 space-y-3">
                <Store className="w-10 h-10 mx-auto text-stone-300 dark:text-stone-600" />
                <p className="font-semibold text-sm text-stone-700 dark:text-stone-300">
                  {shopSearchQuery.trim()
                    ? `No kitchens found matching "${shopSearchQuery.trim()}" in ${selectedRegionName}`
                    : `No shops registered yet in ${selectedRegionName}`}
                </p>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 max-w-sm mx-auto leading-relaxed">
                  {shopSearchQuery.trim()
                    ? 'Try a broader keyword, cuisine style, or dish name, or switch your region.'
                    : 'Switch your location or register your own shop to be the first kitchen featured in this area.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  {shopSearchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => setShopSearchQuery('')}
                      className="px-4 py-2 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 font-bold text-xs rounded-xl border border-stone-200 dark:border-stone-700 transition-transform active:scale-95 cursor-pointer"
                    >
                      {t.resetFilters}
                    </button>
                  )}
                  <button
                    onClick={openLocationModal}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-transform active:scale-95 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Switch Region</span>
                  </button>
                  {!isSignedIn && (
                    <button
                      onClick={() => {
                        setAuthDefaultRole('SHOP_OWNER');
                        setIsAuthModalOpen(true);
                      }}
                      className="px-4 py-2 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 font-bold text-xs rounded-xl border border-stone-200 dark:border-stone-700 transition-transform active:scale-95 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Store className="w-3.5 h-3.5 text-amber-600" />
                      <span>Register Your Kitchen</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                  {paginatedShops.visibleItems.map((shop) => (
                    <ShopCard
                      key={shop.id}
                      shop={shop}
                      knownShops={allKnownShops}
                      onFollowToggle={handleToggleFollow}
                      onSelectShop={handleSelectShop}
                    />
                  ))}
                </div>
                <ScrollLoadMoreSentinel
                  sentinelRef={paginatedShops.sentinelRef}
                  visibleCount={paginatedShops.visibleCount}
                  totalCount={paginatedShops.totalCount}
                  pageSize={PAGE_LIMITS.SHOPS}
                  hasMore={paginatedShops.hasMore}
                  onLoadMore={paginatedShops.loadMore}
                  itemLabel="shops"
                />
              </div>
            )}
          </div>
        )}

        {/* ================= VIEW 8: ADMIN APPROVAL PANEL ================= */}
        {currentTab === 'admin' && user?.role === 'ADMIN' && (
          <Suspense
            fallback={
              <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200/80 dark:border-stone-800 p-10 text-center text-xs text-stone-400">
                Loading admin panel...
              </div>
            }
          >
            <AdminPanel
              shops={filterOutSeededMockShops(allKnownShops)}
              onUpdateStatus={handleAdminStatusUpdate}
              onRefresh={() => {
                loadShops();
                loadMenuItems();
              }}
            />
          </Suspense>
        )}

        {/* ================= VIEW 9: PLATFORM SETTINGS ================= */}
        {currentTab === 'settings' && !selectedShopId && (
          <Suspense
            fallback={
              <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200/80 dark:border-stone-800 p-10 text-center text-xs text-stone-400">
                Loading settings...
              </div>
            }
          >
            <SettingsView />
          </Suspense>
        )}
              </div>
            )}
          </>
        )}
      </main>

      {user?.role !== 'SHOP_OWNER' &&
        (currentTab === 'feed' || currentTab === 'shops' || currentTab === 'shop_detail') && (
          <SeoRegionalFooter
            selectedCountry={selectedCountry}
            selectedRegionId={selectedRegionId}
            onNavigateRegion={(route: SeoRegionRoute) => {
              pendingShareRef.current = {};
              setSelectedShopId(null);
              setSelectedItemForDetail(null);
              setLocation(route.countryName, route.regionId);
              if (currentTab !== 'feed') {
                setCurrentTab('feed');
              }
              if (typeof window !== 'undefined') {
                if (window.location.pathname !== route.path) {
                  window.history.pushState(
                    { countryName: route.countryName, regionId: route.regionId },
                    '',
                    route.path
                  );
                }
                window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
              }
            }}
          />
        )}

      {/* Item Detail Modal (prominent Visit Shop Profile action, NO item contact buttons) */}
      {selectedItemForDetail && (
        <Suspense fallback={null}>
          <ItemDetailModal
            item={{
              ...selectedItemForDetail,
              isSaved: effectiveSavedIds.has(selectedItemForDetail.id),
              saveCount:
                allKnownItems.find((it) => it.id === selectedItemForDetail.id)?.saveCount ??
                selectedItemForDetail.saveCount,
              shopCountry:
                selectedItemForDetail.shopCountry ||
                selectedItemForDetail.country ||
                allKnownShops.find((s) => s.id === selectedItemForDetail.shopId)?.country,
            }}
            knownShops={allKnownShops}
            onClose={handleCloseItemModal}
            onToggleSave={handleToggleSave}
            onVisitShop={(targetShopId) => {
              pendingShareRef.current = {};
              if (currentTabRef.current !== 'shop_detail') {
                lastReturnTabRef.current = currentTabRef.current;
              }
              window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
              setSelectedShopId(targetShopId);
              setCurrentTab('shop_detail');
            }}
            onViewImage={setLightboxImage}
          />
        </Suspense>
      )}

      {lightboxImage && (
        <Suspense fallback={null}>
          <ImageLightboxModal
            image={lightboxImage}
            onClose={handleCloseLightbox}
          />
        </Suspense>
      )}

      {/* Dual Login / Register Modal */}
      {isAuthModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={handleCloseAuthModal}
            defaultRole={authDefaultRole}
          />
        </Suspense>
      )}

      {/* Country / Region Onboarding & Selection Modal */}
      {isLocationModalOpen && (
        <Suspense fallback={null}>
          <LocationModal
            isOpen={isLocationModalOpen}
            onClose={closeLocationModal}
            canDismiss={hasChosenLocation}
            isFirstTime={!hasChosenLocation}
          />
        </Suspense>
      )}

      <CookieConsentPopup
        isOpen={showCookiePopup}
        onSelectConsent={handleSelectCookieConsent}
      />

      <OfflineIndicator />

      {/* Public read-only BurMeal Help Assistant (completely separated from Shop Owner AI Dashboard) */}
      {user?.role !== 'SHOP_OWNER' && currentTab !== 'admin' && (
        <PublicHelpDrawer
          onSelectShop={handleSelectShop}
          savedItemIds={effectiveSavedIds}
          catalogShops={allKnownShops
            .filter((s) => s.status === 'APPROVED')
            .map((s) => ({
              id: s.id,
              name: s.name,
              bio: (s.bio || '').slice(0, 180),
              cuisineType: s.cuisineType || 'Burmese Cuisine',
              locationArea: s.locationArea || '',
              city: s.city || '',
              region: s.region || '',
              country: s.country || '',
              isOpen: s.isOpen !== false,
              operatingHours: s.operatingHours || '',
              avatarImage: s.profileImageUrl || s.avatarImage || '',
              itemCount: s.itemCount || 0,
              serviceBadges: s.serviceBadges || [],
              contactLinks: {
                whatsappPhone: s.whatsappPhone,
                viberPhone: s.viberPhone,
                lineId: s.lineId,
                facebookUrl: s.facebookUrl,
                phoneNumber: s.phoneNumber,
              },
            }))}
          catalogDishes={allKnownItems
            .filter((i) => i.menuType !== 'ALL')
            .map((i) => {
              const parentShop = allKnownShops.find((s) => s.id === i.shopId);
              return {
                id: i.id,
                shopId: i.shopId,
                shopName: i.shopName || parentShop?.name || '',
                title: i.title,
                description: (i.description || '').slice(0, 180),
                category: i.category || '',
                menuType: i.menuType as 'WEEKLY' | 'PERMANENT' | 'SPECIAL' | 'GROCERY',
                price: Number(i.price) || 0,
                image: i.image || '',
                isHalal: Boolean(i.isHalal),
                isVegetarian: Boolean(i.isVegetarian),
                city: i.shopCity || parentShop?.city || '',
                region: i.shopRegion || parentShop?.region || '',
                country: i.shopCountry || i.country || parentShop?.country || '',
                stockStatus: i.stockStatus || null,
                availableDays: i.availableDays || null,
                specialDate: i.specialDate || null,
                unitLabel: i.unitLabel || null,
                serviceBadges: parentShop?.serviceBadges || [],
                contactLinks: parentShop
                  ? {
                      whatsappPhone: parentShop.whatsappPhone,
                      viberPhone: parentShop.viberPhone,
                      lineId: parentShop.lineId,
                      facebookUrl: parentShop.facebookUrl,
                      phoneNumber: parentShop.phoneNumber,
                    }
                  : i.contactLinks,
              };
            })}
          onToggleSaveItem={(dish) => {
            const existing = allKnownItems.find((m) => m.id === dish.id);
            if (existing) {
              void handleToggleSave(existing);
              return;
            }
            void handleToggleSave({
              id: dish.id,
              shopId: dish.shopId,
              shopName: dish.shopName,
              title: dish.title,
              description: dish.description,
              category: dish.category,
              menuType: dish.menuType,
              price: dish.price,
              image: dish.image,
              isHalal: dish.isHalal,
              isVegetarian: dish.isVegetarian,
              shopCity: dish.city,
              shopRegion: dish.region,
              shopCountry: dish.country,
              stockStatus: (dish.stockStatus as MenuItem['stockStatus']) || undefined,
              availableDays: dish.availableDays || undefined,
              specialDate: dish.specialDate || undefined,
              unitLabel: dish.unitLabel || undefined,
              contactLinks: dish.contactLinks,
              createdAt: new Date().toISOString(),
            });
          }}
          onSelectItemById={(dish) => {
            const existing = allKnownItems.find((m) => m.id === dish.id);
            if (existing) {
              handleSelectItem(existing);
              return;
            }
            handleSelectItem({
              id: dish.id,
              shopId: dish.shopId,
              shopName: dish.shopName,
              title: dish.title,
              description: dish.description,
              category: dish.category,
              menuType: dish.menuType,
              price: dish.price,
              image: dish.image,
              isHalal: dish.isHalal,
              isVegetarian: dish.isVegetarian,
              shopCity: dish.city,
              shopRegion: dish.region,
              shopCountry: dish.country,
              stockStatus: (dish.stockStatus as MenuItem['stockStatus']) || undefined,
              availableDays: dish.availableDays || undefined,
              specialDate: dish.specialDate || undefined,
              unitLabel: dish.unitLabel || undefined,
              contactLinks: dish.contactLinks,
              createdAt: new Date().toISOString(),
            });
          }}
        />
      )}

      {/* Mobile Bottom Navigation Bar (Strict 3-Tab layout for Shop Owners, 5-Tab for Customers) */}
      <BottomNav
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        role={user?.role === 'SHOP_OWNER' ? 'SHOP_OWNER' : 'CUSTOMER'}
        hasFollowedShops={followedShopsList.length > 0}
      />
    </div>
  );
}
