import { User, Shop, MenuItem, MenuType, DailySpecialPost } from '../types/index';
import { filterMenuItems, matchesRegionFilter } from '../utils/filter';
import {
  applyDailySpecialPostUpdate,
  canCreateDailySpecialPost,
  computeDailySpecialExpiry,
  filterDailySpecialPosts,
  isHardBusinessRejectionStatus,
  partitionDailySpecialPosts,
  shouldRetryWithBackendSync,
} from '../utils/dailySpecialHelpers';
import { validateMenuItemLimit } from '../utils/menuLimitHelpers';
import {
  collectMenuItemMediaTargets,
  computeWeeklyMenuExpiry,
  partitionWeeklyMenuItems,
  resolveMenuItemExpiryOnUpdate,
} from '../utils/weeklyMenuHelpers';
import { classifyShopDeleteApiResponse } from '../utils/shopAccountDeletionHelpers';
const deleteSupabaseStorageObjectsLazy = (urlsOrPaths: Array<string | null | undefined>) =>
  import('./supabaseClient').then((m) => m.deleteSupabaseStorageObjects(urlsOrPaths));

export interface BackendSyncContext {
  user?: User | null;
  shop?: Shop | null;
  onSessionSynced?: (sync: { token?: string; shopId?: string | null }) => void;
}

const TOKEN_KEY = 'burmeal_token';
const SHOP_ID_KEY = 'burmeal_shop_id';
const REAL_DELTA_KEY = 'burmeal_real_delta_v1';
const LEGACY_MOCK_DELTA_KEY = 'burmeal_delta_v3';

interface DbState {
  users: User[];
  shops: Shop[];
  menuItems: MenuItem[];
  follows: { customerId: string; shopId: string }[];
  savedItems: { customerId: string; itemId: string }[];
}

const BASE_MOCK_SHOPS: Shop[] = [];
const BASE_MOCK_MENU_ITEMS: MenuItem[] = [];
const BASE_MOCK_USERS: User[] = [];

interface LocalDelta {
  customShops: Shop[];
  updatedShops: Record<string, Partial<Shop>>;
  customMenuItems: MenuItem[];
  updatedMenuItems: Record<string, Partial<MenuItem>>;
  deletedMenuItemIds: string[];
  customDailySpecials: DailySpecialPost[];
  follows: { customerId: string; shopId: string }[];
  savedItems: { customerId: string; itemId: string }[];
  customUsers: User[];
}

const DEFAULT_DELTA: LocalDelta = {
  customShops: [],
  updatedShops: {},
  customMenuItems: [],
  updatedMenuItems: {},
  deletedMenuItemIds: [],
  customDailySpecials: [],
  follows: [],
  savedItems: [],
  customUsers: [],
};

function getLocalDelta(): LocalDelta {
  try {
    localStorage.removeItem(LEGACY_MOCK_DELTA_KEY);
    const raw = localStorage.getItem(REAL_DELTA_KEY);
    if (!raw) return { ...DEFAULT_DELTA };
    const parsed = JSON.parse(raw);
    const { active } = partitionDailySpecialPosts(
      (Array.isArray(parsed.customDailySpecials) ? parsed.customDailySpecials : []) as DailySpecialPost[]
    );
    return {
      customShops: parsed.customShops || [],
      updatedShops: parsed.updatedShops || {},
      customMenuItems: parsed.customMenuItems || [],
      updatedMenuItems: parsed.updatedMenuItems || {},
      deletedMenuItemIds: parsed.deletedMenuItemIds || [],
      customDailySpecials: active,
      follows: parsed.follows || [],
      savedItems: parsed.savedItems || [],
      customUsers: parsed.customUsers || [],
    };
  } catch {
    return { ...DEFAULT_DELTA };
  }
}

function saveLocalDelta(delta: LocalDelta) {
  try {
    localStorage.setItem(REAL_DELTA_KEY, JSON.stringify(delta));
  } catch (e) {
    console.warn('Failed to save delta to localStorage', e);
  }
}

let cachedState: DbState | null = null;

function getLocalDb(): DbState {
  if (cachedState) return cachedState;
  const delta = getLocalDelta();

  const shops = BASE_MOCK_SHOPS.map((s) => {
    return delta.updatedShops[s.id] ? { ...s, ...delta.updatedShops[s.id] } : s;
  }).concat(delta.customShops || []);

  const { active: activeCustomMenuItems, expired: expiredCustomMenuItems } =
    partitionWeeklyMenuItems(delta.customMenuItems || []);

  if (expiredCustomMenuItems.length > 0) {
    const expiredIds = new Set(expiredCustomMenuItems.map((m) => m.id));
    saveLocalDelta({
      ...delta,
      customMenuItems: activeCustomMenuItems,
      savedItems: (delta.savedItems || []).filter((s) => !expiredIds.has(s.itemId)),
    });
    const mediaTargets = expiredCustomMenuItems.flatMap((m) => collectMenuItemMediaTargets(m));
    if (mediaTargets.length > 0) {
      void deleteSupabaseStorageObjectsLazy(mediaTargets).catch(() => {});
    }
  }

  const deletedIds = new Set(delta.deletedMenuItemIds || []);
  const menuItems = BASE_MOCK_MENU_ITEMS.filter((m) => !deletedIds.has(m.id))
    .map((m) => (delta.updatedMenuItems[m.id] ? { ...m, ...delta.updatedMenuItems[m.id] } : m))
    .concat(activeCustomMenuItems);

  const users = [...BASE_MOCK_USERS, ...(delta.customUsers || [])];

  cachedState = {
    users,
    shops,
    menuItems,
    follows: delta.follows || DEFAULT_DELTA.follows,
    savedItems: (delta.savedItems || DEFAULT_DELTA.savedItems).filter(
      (s) => Boolean(s?.customerId && s?.itemId) && !deletedIds.has(s.itemId)
    ),
  };
  return cachedState;
}

function saveLocalDb(state: DbState) {
  cachedState = state;
  const baseShopMap = new Map(BASE_MOCK_SHOPS.map((s) => [s.id, s]));
  const updatedShops: Record<string, Partial<Shop>> = {};
  const customShops: Shop[] = [];

  for (const s of state.shops) {
    const base = baseShopMap.get(s.id);
    if (!base) {
      customShops.push(s);
    } else {
      if (
        s.name !== base.name ||
        s.bio !== base.bio ||
        s.coverImage !== base.coverImage ||
        s.avatarImage !== base.avatarImage ||
        s.profileImageUrl !== base.profileImageUrl ||
        s.address !== base.address ||
        s.latitude !== base.latitude ||
        s.longitude !== base.longitude ||
        s.phoneNumber !== base.phoneNumber ||
        s.facebookUrl !== base.facebookUrl ||
        s.website !== base.website ||
        s.whatsappPhone !== base.whatsappPhone ||
        s.status !== base.status
      ) {
        updatedShops[s.id] = s;
      }
    }
  }

  const baseItemMap = new Map(BASE_MOCK_MENU_ITEMS.map((m) => [m.id, m]));
  const updatedMenuItems: Record<string, Partial<MenuItem>> = {};
  const customMenuItems: MenuItem[] = [];
  const currentItemIds = new Set(state.menuItems.map((m) => m.id));
  const deletedMenuItemIds: string[] = [];

  for (const base of BASE_MOCK_MENU_ITEMS) {
    if (!currentItemIds.has(base.id)) {
      deletedMenuItemIds.push(base.id);
    }
  }

  for (const m of state.menuItems) {
    const base = baseItemMap.get(m.id);
    if (!base) {
      customMenuItems.push(m);
    } else {
      if (m.title !== base.title || m.price !== base.price || m.category !== base.category || m.menuType !== base.menuType) {
        updatedMenuItems[m.id] = m;
      }
    }
  }

  const baseUserIds = new Set(BASE_MOCK_USERS.map((u) => u.id));
  const customUsers = state.users.filter((u) => !baseUserIds.has(u.id));

  const prevDelta = getLocalDelta();
  saveLocalDelta({
    customShops,
    updatedShops,
    customMenuItems,
    updatedMenuItems,
    deletedMenuItemIds,
    customDailySpecials: prevDelta.customDailySpecials || [],
    follows: state.follows,
    savedItems: state.savedItems,
    customUsers,
  });
}



// Helper to determine active user id from token
function getUserIdFromToken(token?: string | null): string | null {
  if (!token) return null;
  const db = getLocalDb();
  if (token.startsWith('tok_')) {
    const id = token.replace('tok_', '');
    const user = db.users.find((u) => u.id === id);
    if (user) return user.id;
  }
  const storedUser = localStorage.getItem('burmeal_user_data');
  if (storedUser) {
    try {
      const u = JSON.parse(storedUser);
      if (u?.id) return u.id;
    } catch {}
  }
  return null;
}

export const apiClient = {
  // Get all shops (with optional country & region filtering)
  async getShops(
    params?: { country?: string; regionId?: string; status?: string; followedOnly?: boolean } | string | null,
    tokenParam?: string | null,
    syncContext?: BackendSyncContext
  ): Promise<Shop[]> {
    let activeToken = (typeof params === 'string' ? params : tokenParam) || null;
    const filterParams = typeof params === 'object' && params !== null ? params : {};

    const buildUrl = () => {
      const sp = new URLSearchParams();
      if (filterParams.country) sp.append('country', filterParams.country);
      if (filterParams.regionId) sp.append('regionId', filterParams.regionId);
      if (filterParams.status) sp.append('status', filterParams.status);
      if (filterParams.followedOnly) sp.append('followedOnly', 'true');
      return `/api/shops${sp.toString() ? `?${sp.toString()}` : ''}`;
    };

    try {
      const url = buildUrl();
      const attemptGet = async (bearer?: string | null) => {
        const headers: Record<string, string> = {};
        if (bearer) headers['Authorization'] = `Bearer ${bearer}`;
        return fetch(url, { headers });
      };

      let res = await attemptGet(activeToken);
      if (filterParams.followedOnly && shouldRetryWithBackendSync(res.status) && syncContext?.user) {
        const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
        if (synced.token) {
          activeToken = synced.token;
          syncContext.onSessionSynced?.(synced);
          res = await attemptGet(activeToken);
        }
      }

      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = await res.json();
          if (Array.isArray(data)) {
            return data;
          }
        }
      }
    } catch (e) {
      // Serverless or Vercel static fallback
    }

    // Client persistent fallback
    const db = getLocalDb();
    const userId = getUserIdFromToken(activeToken);
    let shops = db.shops;

    // Apply followedOnly or region/country filtering and exclude closed shops in public lists
    shops = shops.filter((s) => s.isOpen !== false);
    if (filterParams.followedOnly) {
      if (!userId) return [];
      const followedIds = db.follows.filter((f) => f.customerId === userId).map((f) => f.shopId);
      shops = shops.filter((s) => followedIds.includes(s.id));
    } else {
      shops = shops.filter((s) => matchesRegionFilter(s, filterParams.regionId, filterParams.country));
    }

    return shops.map((s) => ({
      ...s,
      isFollowed: userId ? db.follows.some((f) => f.customerId === userId && f.shopId === s.id) : false,
      itemCount: db.menuItems.filter((m) => m.shopId === s.id).length,
      followerCount: db.follows.filter((f) => f.shopId === s.id).length,
    }));
  },

  // Get authenticated owner's own shop (even when closed)
  async getOwnerShop(token?: string | null): Promise<Shop | null> {
    try {
      if (token) {
        const res = await fetch('/api/owner/shop', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const ct = res.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            return await res.json();
          }
        }
      }
    } catch {}

    const db = getLocalDb();
    const userId = getUserIdFromToken(token);
    if (!userId) return null;
    const owner = db.users.find((u) => u.id === userId);
    const shop = db.shops.find(
      (s) =>
        s.ownerId === userId ||
        (owner?.email && s.ownerEmail?.toLowerCase() === owner.email.toLowerCase())
    );
    return shop || null;
  },

  // Get single shop
  async getShop(id: string, token?: string | null): Promise<Shop | null> {
    try {
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`/api/shops/${id}`, { headers });
      if (res.ok) {
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          return await res.json();
        }
      }
    } catch {}

    const db = getLocalDb();
    const shop = db.shops.find((s) => s.id === id);
    if (!shop) return null;
    const userId = getUserIdFromToken(token);
    return {
      ...shop,
      isFollowed: userId ? db.follows.some((f) => f.customerId === userId && f.shopId === shop.id) : false,
      itemCount: db.menuItems.filter((m) => m.shopId === shop.id).length,
      followerCount: db.follows.filter((f) => f.shopId === shop.id).length,
    };
  },

  // Update shop profile
  async updateShop(
    shopId: string,
    data: Partial<Shop>,
    token?: string | null,
    syncContext?: BackendSyncContext
  ): Promise<{ success: boolean; shop?: Shop }> {
    let serverSuccess = false;
    const attemptPut = async (bearerToken: string) =>
      fetch(`/api/shops/${shopId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify(data),
      });

    try {
      let activeToken = token || null;
      if (!activeToken && syncContext?.user) {
        const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
        if (synced.token) {
          activeToken = synced.token;
          syncContext.onSessionSynced?.(synced);
        }
      }

      if (activeToken) {
        let res = await attemptPut(activeToken);
        if (shouldRetryWithBackendSync(res.status) && syncContext?.user) {
          const synced = await apiClient.syncFirebaseAccount(
            syncContext.user,
            syncContext.shop ? { ...syncContext.shop, ...data } : undefined
          );
          if (synced.token) {
            activeToken = synced.token;
            syncContext.onSessionSynced?.(synced);
            res = await attemptPut(activeToken);
          }
        }
        if (res.ok) {
          serverSuccess = true;
        }
      }
    } catch {}

    // Always update client storage to guarantee instant responsiveness
    const db = getLocalDb();
    const idx = db.shops.findIndex((s) => s.id === shopId);
    if (idx !== -1) {
      db.shops[idx] = { ...db.shops[idx], ...data };
      saveLocalDb(db);
      return { success: true, shop: db.shops[idx] };
    } else if (syncContext?.shop) {
      const mergedShop: Shop = { ...syncContext.shop, ...data, id: shopId };
      db.shops.unshift(mergedShop);
      saveLocalDb(db);
      return { success: true, shop: mergedShop };
    }
    return { success: serverSuccess };
  },

  // Get menu items with query/filters, region scoping, and strict FOLLOWED feed logic
  async getMenuItems(
    params: {
      shopId?: string | null;
      menuType?: MenuType | 'ALL';
      category?: string;
      isVegetarian?: boolean;
      isHalal?: boolean;
      query?: string;
      feedType?: 'FOLLOWED';
      country?: string;
      regionId?: string;
    },
    token?: string | null
  ): Promise<{ items: MenuItem[]; feedSource: string; followedCount: number }> {
    try {
      const sp = new URLSearchParams();
      if (params.shopId) sp.append('shopId', params.shopId);
      if (params.menuType && params.menuType !== 'ALL') sp.append('menuType', params.menuType);
      if (params.category && params.category !== 'ALL') sp.append('category', params.category);
      if (params.isVegetarian) sp.append('isVegetarian', 'true');
      if (params.isHalal) sp.append('isHalal', 'true');
      if (params.query) sp.append('query', params.query);
      if (params.feedType) sp.append('feedType', params.feedType);
      if (params.country) sp.append('country', params.country);
      if (params.regionId) sp.append('regionId', params.regionId);

      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/menu-items?${sp.toString()}`, { headers });
      if (res.ok) {
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const json = await res.json();
          if (json && Array.isArray(json.items)) {
            return json;
          }
        }
      }
    } catch {}

    // Client fallback
    cachedState = null;
    const db = getLocalDb();
    const userId = getUserIdFromToken(token);
    const activeUser = userId ? db.users.find((u) => u.id === userId) : undefined;
    const isAdminOrOwnerOfRequestedShop = Boolean(
      activeUser?.role === 'ADMIN' ||
        (params.shopId &&
          db.shops.some(
            (s) =>
              s.id === params.shopId &&
              (s.ownerId === userId ||
                (activeUser?.email && s.ownerEmail?.toLowerCase() === activeUser.email.toLowerCase()))
          ))
    );
    const closedShopIds = new Set(db.shops.filter((s) => s.isOpen === false).map((s) => s.id));

    let items = partitionWeeklyMenuItems([...db.menuItems]).active;

    if (!isAdminOrOwnerOfRequestedShop) {
      items = items.filter((i) => !closedShopIds.has(i.shopId));
    }

    if (params.shopId) {
      items = items.filter((i) => i.shopId === params.shopId);
    }

    // Country/Region scoping across shops (unless inspecting a specific shop directly)
    if (!params.shopId && (params.country || params.regionId)) {
      const allowedShopIds = new Set(
        db.shops
          .filter((s) => s.isOpen !== false && matchesRegionFilter(s, params.regionId, params.country))
          .map((s) => s.id)
      );
      items = items.filter((i) => allowedShopIds.has(i.shopId));
    }

    if (params.menuType === 'ALL') {
      items = items.filter(
        (i) => i.menuType === 'WEEKLY' || i.menuType === 'PERMANENT' || i.menuType === 'GROCERY'
      );
    } else if (params.menuType) {
      items = items.filter((i) => i.menuType === params.menuType);
    }
    if (params.category && params.category !== 'ALL') {
      items = items.filter((i) => i.category === params.category);
    }
    if (params.isVegetarian) {
      items = items.filter((i) => i.isVegetarian);
    }
    if (params.isHalal) {
      items = items.filter((i) => i.isHalal);
    }
    if (params.query) {
      items = filterMenuItems(items, { query: params.query }, db.shops);
    }

    const followedShopIds = userId
      ? db.follows.filter((f) => f.customerId === userId).map((f) => f.shopId)
      : [];

    let feedSource = 'DISCOVER';
    if (params.feedType === 'FOLLOWED') {
      // REQUIREMENT 2: STRICT INCLUSION of ONLY followed shops, STRICT EXCLUSION of non-followed
      items = items.filter((i) => followedShopIds.includes(i.shopId));
      feedSource = 'FOLLOWED';
    }

    const mapped = items.map((it) => {
      const s = db.shops.find((shp) => shp.id === it.shopId);
      return {
        ...it,
        shopName: s?.name || it.shopName || 'Local Kitchen',
        shopCountry: s?.country || it.shopCountry,
        shopRegion: s?.region || it.shopRegion,
        shopCity: s?.city || it.shopCity,
        country: s?.country || it.country || it.shopCountry,
        isSaved: userId ? db.savedItems.some((sv) => sv.customerId === userId && sv.itemId === it.id) : false,
        saveCount: db.savedItems.filter((sv) => sv.itemId === it.id).length,
        contactLinks: s
          ? {
              whatsappPhone: s.whatsappPhone,
              viberPhone: s.viberPhone,
              lineId: s.lineId,
              facebookUrl: s.facebookUrl,
              phoneNumber: s.phoneNumber,
            }
          : undefined,
      };
    });

    return {
      items: mapped,
      feedSource,
      followedCount: followedShopIds.length,
    };
  },

  // Create menu item
  async createMenuItem(
    data: Partial<MenuItem>,
    token?: string | null,
    syncContext?: BackendSyncContext
  ): Promise<MenuItem> {
    const attemptPost = async (bearerToken?: string | null) => {
      return fetch('/api/menu-items', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
        },
        body: JSON.stringify(data),
      });
    };

    try {
      let activeToken = token || null;
      if (!activeToken && syncContext?.user) {
        const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
        if (synced.token) {
          activeToken = synced.token;
          syncContext.onSessionSynced?.(synced);
        }
      }

      if (activeToken) {
        let res = await attemptPost(activeToken);
        if (shouldRetryWithBackendSync(res.status) && syncContext?.user) {
          const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
          if (synced.token) {
            activeToken = synced.token;
            syncContext.onSessionSynced?.(synced);
            res = await attemptPost(activeToken);
          }
        }

        if (res.ok) {
          const ct = res.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            const created = await res.json();
            const normalizedItem: MenuItem = created.item || {
              ...(data as MenuItem),
              id: created.id || created.itemId || data.id || 'item_' + Date.now(),
            };
            const db = getLocalDb();
            db.menuItems = [
              normalizedItem,
              ...db.menuItems.filter((m) => m.id !== normalizedItem.id),
            ];
            saveLocalDb(db);
            return normalizedItem;
          }
        } else if (isHardBusinessRejectionStatus(res.status)) {
          const errBody = await res.json().catch(() => ({}));
          const apiErr = new Error(errBody.error || `Failed to create menu item (${res.status})`);
          (apiErr as any).isApiError = true;
          throw apiErr;
        }
      }
    } catch (err: any) {
      if (err?.isApiError) throw err;
    }

    // Client fallback
    const db = getLocalDb();
    const targetShop = db.shops.find((s) => s.id === data.shopId);
    const resolvedShopId = data.shopId || targetShop?.id || '';
    const resolvedMenuType: MenuType = data.menuType || 'WEEKLY';
    const newId = data.id || 'item_' + Date.now();

    const shopExistingItems = db.menuItems.filter((m) => m.shopId === resolvedShopId);
    const limitCheck = validateMenuItemLimit(
      shopExistingItems,
      resolvedMenuType,
      newId,
      Boolean(targetShop?.isPremium)
    );
    if (!limitCheck.allowed) {
      throw new Error(limitCheck.error);
    }

    const createdAt = data.createdAt || new Date().toISOString();
    const expiresAt =
      resolvedMenuType === 'WEEKLY'
        ? data.expiresAt || computeWeeklyMenuExpiry(createdAt)
        : undefined;

    const newItem: MenuItem = {
      id: newId,
      shopId: resolvedShopId,
      shopName: data.shopName || targetShop?.name || '',
      title: data.title || 'Untitled Dish',
      description: data.description || '',
      image: data.image || '/src/assets/images/burmeal_mohinga_dish_1793906770254.jpg',
      imageStoragePath: data.imageStoragePath,
      price: typeof data.price === 'number' ? data.price : parseFloat(data.price as any) || 5.0,
      category: data.category || (resolvedMenuType === 'GROCERY' ? 'Dry Pantry & Spices' : 'Noodles & Broth'),
      menuType: resolvedMenuType,
      isVegetarian: Boolean(data.isVegetarian),
      isHalal: Boolean(data.isHalal),
      specialDate: data.specialDate || (resolvedMenuType === 'SPECIAL' ? new Date().toISOString().slice(0, 10) : undefined),
      availableDays: data.availableDays || (resolvedMenuType === 'WEEKLY' ? ['Mon', 'Wed', 'Fri'] : undefined),
      unitLabel: data.unitLabel,
      stockStatus: data.stockStatus,
      createdAt,
      ...(expiresAt ? { expiresAt } : {}),
      isSaved: false,
    };

    db.menuItems.unshift(newItem);
    saveLocalDb(db);
    return newItem;
  },

  // Update menu item
  async updateMenuItem(
    id: string,
    data: Partial<MenuItem>,
    token?: string | null,
    syncContext?: BackendSyncContext
  ): Promise<boolean> {
    const attemptPut = async (bearerToken: string) =>
      fetch(`/api/menu-items/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify(data),
      });

    try {
      let activeToken = token || null;
      if (!activeToken && syncContext?.user) {
        const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
        if (synced.token) {
          activeToken = synced.token;
          syncContext.onSessionSynced?.(synced);
        }
      }

      if (activeToken) {
        let res = await attemptPut(activeToken);
        if (shouldRetryWithBackendSync(res.status) && syncContext?.user) {
          const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
          if (synced.token) {
            activeToken = synced.token;
            syncContext.onSessionSynced?.(synced);
            res = await attemptPut(activeToken);
          }
        }

        if (res.ok) {
          const updatedRes = await res.json().catch(() => null);
          const db = getLocalDb();
          const idx = db.menuItems.findIndex((m) => m.id === id);
          if (idx !== -1) {
            const existing = db.menuItems[idx];
            const nextExpiresAt = resolveMenuItemExpiryOnUpdate({
              existingMenuType: existing.menuType,
              existingCreatedAt: existing.createdAt,
              existingExpiresAt: existing.expiresAt,
              nextMenuType: data.menuType || existing.menuType,
              requestedExpiresAt: updatedRes?.expiresAt ?? data.expiresAt,
            });
            db.menuItems[idx] = {
              ...existing,
              ...data,
              ...(updatedRes?.image ? { image: updatedRes.image } : {}),
              ...(updatedRes?.imageStoragePath !== undefined
                ? { imageStoragePath: updatedRes.imageStoragePath }
                : {}),
              expiresAt: nextExpiresAt || undefined,
            };
            saveLocalDb(db);
          }
          return true;
        } else if (isHardBusinessRejectionStatus(res.status) || res.status === 403) {
          const errBody = await res.json().catch(() => ({}));
          const apiErr = new Error(errBody.error || `Failed to update menu item (${res.status})`);
          (apiErr as any).isApiError = true;
          throw apiErr;
        }
      }
    } catch (err: any) {
      if (err?.isApiError) throw err;
    }

    const db = getLocalDb();
    const idx = db.menuItems.findIndex((m) => m.id === id);
    if (idx !== -1) {
      const existing = db.menuItems[idx];
      const nextMenuType = data.menuType || existing.menuType;
      const targetShop = db.shops.find((s) => s.id === existing.shopId);
      const limitCheck = validateMenuItemLimit(
        db.menuItems.filter((m) => m.shopId === existing.shopId),
        nextMenuType,
        id,
        Boolean(targetShop?.isPremium)
      );
      if (!limitCheck.allowed) {
        throw new Error(limitCheck.error);
      }
      const nextExpiresAt = resolveMenuItemExpiryOnUpdate({
        existingMenuType: existing.menuType,
        existingCreatedAt: existing.createdAt,
        existingExpiresAt: existing.expiresAt,
        nextMenuType,
        requestedExpiresAt: data.expiresAt,
      });
      if (data.image !== undefined && existing.image && existing.image !== data.image) {
        void deleteSupabaseStorageObjectsLazy(collectMenuItemMediaTargets(existing)).catch(() => {});
      }
      db.menuItems[idx] = {
        ...existing,
        ...data,
        expiresAt: nextExpiresAt || undefined,
      };
      saveLocalDb(db);
      return true;
    }

    if (data.shopId) {
      const targetShop = db.shops.find((s) => s.id === data.shopId);
      const nextMenuType = data.menuType || 'WEEKLY';
      const createdAt = data.createdAt || new Date().toISOString();
      const upsertedItem: MenuItem = {
        id,
        shopId: data.shopId,
        shopName: data.shopName || targetShop?.name || '',
        title: data.title || 'Untitled Dish',
        description: data.description || '',
        image: data.image || '/src/assets/images/burmeal_mohinga_dish_1793906770254.jpg',
        imageStoragePath: data.imageStoragePath,
        price: typeof data.price === 'number' ? data.price : parseFloat(data.price as any) || 0,
        category: data.category || (nextMenuType === 'GROCERY' ? 'Dry Pantry & Spices' : 'Noodles & Broth'),
        menuType: nextMenuType,
        isVegetarian: Boolean(data.isVegetarian),
        isHalal: Boolean(data.isHalal),
        specialDate: data.specialDate,
        availableDays: data.availableDays,
        unitLabel: data.unitLabel,
        stockStatus: data.stockStatus,
        createdAt,
        expiresAt:
          nextMenuType === 'WEEKLY'
            ? data.expiresAt || computeWeeklyMenuExpiry(createdAt)
            : undefined,
        isSaved: false,
      };
      db.menuItems.unshift(upsertedItem);
      saveLocalDb(db);
    }
    return true;
  },

  // Delete menu item
  async deleteMenuItem(id: string, token?: string | null): Promise<boolean> {
    const db = getLocalDb();
    const existing = db.menuItems.find((m) => m.id === id);

    try {
      if (token) {
        await fetch(`/api/menu-items/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch {}

    if (existing) {
      const targets = collectMenuItemMediaTargets(existing);
      if (targets.length > 0) {
        void deleteSupabaseStorageObjectsLazy(targets).catch(() => {});
      }
    }

    db.menuItems = db.menuItems.filter((m) => m.id !== id);
    db.savedItems = db.savedItems.filter((s) => s.itemId !== id);
    saveLocalDb(db);
    return true;
  },

  // Get saved items for current user
  async getSavedItems(
    token?: string | null,
    syncContext?: BackendSyncContext
  ): Promise<MenuItem[]> {
    let activeToken = token || null;
    try {
      if (!activeToken && syncContext?.user) {
        const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
        if (synced.token) {
          activeToken = synced.token;
          syncContext.onSessionSynced?.(synced);
        }
      }

      if (activeToken) {
        const attemptGet = (bearer: string) =>
          fetch('/api/saved-items', {
            headers: { Authorization: `Bearer ${bearer}` },
          });
        let res = await attemptGet(activeToken);
        if (shouldRetryWithBackendSync(res.status) && syncContext?.user) {
          const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
          if (synced.token) {
            activeToken = synced.token;
            syncContext.onSessionSynced?.(synced);
            res = await attemptGet(activeToken);
          }
        }
        if (res.ok) {
          const ct = res.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            const items = await res.json();
            if (Array.isArray(items)) {
              return items;
            }
          }
        }
      }
    } catch {}

    cachedState = null;
    const db = getLocalDb();
    const userId = getUserIdFromToken(activeToken) || syncContext?.user?.id || null;
    if (!userId) return [];

    const savedIds = db.savedItems.filter((s) => s.customerId === userId).map((s) => s.itemId);
    const closedShopIds = new Set(db.shops.filter((s) => s.isOpen === false).map((s) => s.id));
    return partitionWeeklyMenuItems(db.menuItems).active
      .filter((m) => savedIds.includes(m.id) && !closedShopIds.has(m.shopId))
      .map((m) => {
        const s = db.shops.find((shp) => shp.id === m.shopId);
        return {
          ...m,
          shopName: s?.name || m.shopName,
          shopCountry: s?.country || m.shopCountry,
          shopRegion: s?.region || m.shopRegion,
          shopCity: s?.city || m.shopCity,
          country: s?.country || m.country || m.shopCountry,
          isSaved: true,
          saveCount: db.savedItems.filter((sv) => sv.itemId === m.id).length,
        };
      });
  },

  async getUserSocialIds(
    token?: string | null,
    syncContext?: BackendSyncContext
  ): Promise<{ followedShopIds: string[]; savedItemIds: string[]; ok: boolean }> {
    let activeToken = token || null;
    try {
      if (!activeToken && syncContext?.user) {
        const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
        if (synced.token) {
          activeToken = synced.token;
          syncContext.onSessionSynced?.(synced);
        }
      }

      if (activeToken) {
        const attemptGet = (bearer: string) =>
          fetch('/api/user/social-ids', {
            headers: { Authorization: `Bearer ${bearer}` },
          });
        let res = await attemptGet(activeToken);
        if (shouldRetryWithBackendSync(res.status) && syncContext?.user) {
          const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
          if (synced.token) {
            activeToken = synced.token;
            syncContext.onSessionSynced?.(synced);
            res = await attemptGet(activeToken);
          }
        }
        if (res.ok) {
          const ct = res.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            const data = await res.json();
            const followedShopIds = Array.isArray(data?.followedShopIds)
              ? data.followedShopIds.filter((id: unknown): id is string => typeof id === 'string' && Boolean(id))
              : [];
            const savedItemIds = Array.isArray(data?.savedItemIds)
              ? data.savedItemIds.filter((id: unknown): id is string => typeof id === 'string' && Boolean(id))
              : [];

            const userId = getUserIdFromToken(activeToken) || syncContext?.user?.id || null;
            if (userId) {
              const db = getLocalDb();
              db.follows = [
                ...db.follows.filter((f) => f.customerId !== userId),
                ...followedShopIds.map((shopId: string) => ({ customerId: userId, shopId })),
              ];
              db.savedItems = [
                ...db.savedItems.filter((s) => s.customerId !== userId),
                ...savedItemIds.map((itemId: string) => ({ customerId: userId, itemId })),
              ];
              saveLocalDb(db);
            }

            return {
              followedShopIds,
              savedItemIds,
              ok: true,
            };
          }
        }
      }
    } catch {}

    const db = getLocalDb();
    const userId = getUserIdFromToken(activeToken) || syncContext?.user?.id || null;
    if (!userId) {
      return { followedShopIds: [], savedItemIds: [], ok: false };
    }
    return {
      followedShopIds: db.follows.filter((f) => f.customerId === userId).map((f) => f.shopId),
      savedItemIds: db.savedItems.filter((s) => s.customerId === userId).map((s) => s.itemId),
      ok: false,
    };
  },

  async syncUserSocialIds(
    payload: {
      followedShopIds?: string[];
      savedItemIds?: string[];
      unfollowedShopIds?: string[];
      unsavedItemIds?: string[];
    },
    token?: string | null,
    syncContext?: BackendSyncContext
  ): Promise<{ ok: boolean; followedShopIds?: string[]; savedItemIds?: string[] }> {
    try {
      let activeToken = token || null;
      if (!activeToken && syncContext?.user) {
        const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
        if (synced.token) {
          activeToken = synced.token;
          syncContext.onSessionSynced?.(synced);
        }
      }
      if (!activeToken) return { ok: false };

      const attemptPost = (bearer: string) =>
        fetch('/api/user/social-sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${bearer}`,
          },
          body: JSON.stringify(payload),
        });

      let res = await attemptPost(activeToken);
      if (shouldRetryWithBackendSync(res.status) && syncContext?.user) {
        const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
        if (synced.token) {
          activeToken = synced.token;
          syncContext.onSessionSynced?.(synced);
          res = await attemptPost(activeToken);
        }
      }
      if (res.ok) {
        const data = await res.json().catch(() => null);
        return {
          ok: true,
          followedShopIds: Array.isArray(data?.followedShopIds) ? data.followedShopIds : undefined,
          savedItemIds: Array.isArray(data?.savedItemIds) ? data.savedItemIds : undefined,
        };
      }
    } catch {}
    return { ok: false };
  },

  // Toggle save
  async toggleSave(
    itemId: string,
    token?: string | null,
    desiredState?: boolean,
    options?: { skipFirestoreCounterSync?: boolean },
    syncContext?: BackendSyncContext
  ): Promise<{ saved: boolean; saveCount?: number; serverSynced?: boolean }> {
    let serverSynced = false;
    let serverSaved: boolean | undefined;
    let serverSaveCount: number | undefined;
    let activeToken = token || null;

    try {
      if (!activeToken && syncContext?.user) {
        const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
        if (synced.token) {
          activeToken = synced.token;
          syncContext.onSessionSynced?.(synced);
        }
      }

      if (activeToken) {
        const attemptPost = (bearer: string) =>
          fetch(`/api/menu-items/${itemId}/save`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${bearer}`,
            },
            body: JSON.stringify({
              ...(desiredState !== undefined ? { desiredState } : {}),
              ...(options?.skipFirestoreCounterSync ? { skipFirestoreCounterSync: true } : {}),
            }),
          });

        let res = await attemptPost(activeToken);
        if (shouldRetryWithBackendSync(res.status) && syncContext?.user) {
          const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
          if (synced.token) {
            activeToken = synced.token;
            syncContext.onSessionSynced?.(synced);
            res = await attemptPost(activeToken);
          }
        }

        if (res.ok) {
          const ct = res.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            const data = await res.json();
            if (typeof data?.saved === 'boolean') {
              serverSynced = true;
              serverSaved = data.saved;
              serverSaveCount = typeof data.saveCount === 'number' ? data.saveCount : undefined;
            }
          }
        }
      }
    } catch {}

    const db = getLocalDb();
    const userId = getUserIdFromToken(activeToken) || syncContext?.user?.id || null;
    if (!userId) {
      return serverSynced
        ? { saved: Boolean(serverSaved), saveCount: serverSaveCount, serverSynced: true }
        : { saved: false, serverSynced: false };
    }
    const exists = db.savedItems.some((s) => s.customerId === userId && s.itemId === itemId);
    const nextSaved =
      typeof serverSaved === 'boolean'
        ? serverSaved
        : desiredState !== undefined
        ? desiredState
        : !exists;
    if (!nextSaved) {
      db.savedItems = db.savedItems.filter((s) => !(s.customerId === userId && s.itemId === itemId));
    } else if (!exists) {
      db.savedItems.push({ customerId: userId, itemId });
    }
    saveLocalDb(db);
    return {
      saved: nextSaved,
      saveCount:
        typeof serverSaveCount === 'number'
          ? serverSaveCount
          : db.savedItems.filter((s) => s.itemId === itemId).length,
      serverSynced,
    };
  },

  // Toggle follow shop
  async toggleFollow(
    shopId: string,
    token?: string | null,
    desiredState?: boolean,
    options?: { skipFirestoreCounterSync?: boolean },
    syncContext?: BackendSyncContext
  ): Promise<{ followed: boolean; followerCount?: number; serverSynced?: boolean }> {
    let serverSynced = false;
    let serverFollowed: boolean | undefined;
    let serverFollowerCount: number | undefined;
    let activeToken = token || null;

    try {
      if (!activeToken && syncContext?.user) {
        const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
        if (synced.token) {
          activeToken = synced.token;
          syncContext.onSessionSynced?.(synced);
        }
      }

      if (activeToken) {
        const attemptPost = (bearer: string) =>
          fetch(`/api/shops/${shopId}/follow`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${bearer}`,
            },
            body: JSON.stringify({
              ...(desiredState !== undefined ? { desiredState } : {}),
              ...(options?.skipFirestoreCounterSync ? { skipFirestoreCounterSync: true } : {}),
            }),
          });

        let res = await attemptPost(activeToken);
        if (shouldRetryWithBackendSync(res.status) && syncContext?.user) {
          const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
          if (synced.token) {
            activeToken = synced.token;
            syncContext.onSessionSynced?.(synced);
            res = await attemptPost(activeToken);
          }
        }

        if (res.ok) {
          const ct = res.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            const data = await res.json();
            if (typeof data?.followed === 'boolean') {
              serverSynced = true;
              serverFollowed = data.followed;
              serverFollowerCount =
                typeof data.followerCount === 'number' ? data.followerCount : undefined;
            }
          }
        }
      }
    } catch {}

    const db = getLocalDb();
    const userId = getUserIdFromToken(activeToken) || syncContext?.user?.id || null;
    if (!userId) {
      return serverSynced
        ? { followed: Boolean(serverFollowed), followerCount: serverFollowerCount, serverSynced: true }
        : { followed: false, serverSynced: false };
    }
    const exists = db.follows.some((f) => f.customerId === userId && f.shopId === shopId);
    const nextFollowed =
      typeof serverFollowed === 'boolean'
        ? serverFollowed
        : desiredState !== undefined
        ? desiredState
        : !exists;
    if (!nextFollowed) {
      db.follows = db.follows.filter((f) => !(f.customerId === userId && f.shopId === shopId));
    } else if (!exists) {
      db.follows.push({ customerId: userId, shopId });
    }
    saveLocalDb(db);
    return {
      followed: nextFollowed,
      followerCount:
        typeof serverFollowerCount === 'number'
          ? serverFollowerCount
          : db.follows.filter((f) => f.shopId === shopId).length,
      serverSynced,
    };
  },

  // Auth: Login
  async login(email: string, password?: string): Promise<{ success: boolean; user?: User; shopId?: string; token?: string; error?: string }> {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const data = await res.json();
        if (res.ok && data && data.token) {
          localStorage.setItem(TOKEN_KEY, data.token);
          localStorage.setItem('burmeal_user_data', JSON.stringify(data.user));
          if (data.shopId) localStorage.setItem(SHOP_ID_KEY, data.shopId);
          else localStorage.removeItem(SHOP_ID_KEY);
          return { success: true, user: data.user, shopId: data.shopId, token: data.token };
        }
        return { success: false, error: data?.error || 'Invalid email or password.' };
      }
    } catch {}

    // Client fallback login (static/offline mode only — never auto-creates a fake CUSTOMER)
    const db = getLocalDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email.toLowerCase());

    if (!user) {
      return { success: false, error: 'Account not found. Please check your email or sign up first.' };
    }

    let shopId: string | undefined = undefined;
    if (user.role === 'SHOP_OWNER') {
      const shop = db.shops.find((s) => s.ownerId === user?.id || s.ownerEmail === user?.email);
      if (shop) shopId = shop.id;
    }

    const token = 'tok_' + user.id;
    localStorage.setItem(TOKEN_KEY, token);
    if (shopId) localStorage.setItem(SHOP_ID_KEY, shopId);
    else localStorage.removeItem(SHOP_ID_KEY);
    localStorage.setItem('burmeal_user_data', JSON.stringify(user));

    return {
      success: true,
      user,
      shopId,
      token,
    };
  },

  // Auth: Firebase Customer Login (Google)
  async firebaseLogin(payload: {
    uid: string;
    email?: string | null;
    name?: string | null;
    avatarUrl?: string | null;
    provider?: string;
  }): Promise<{ success: boolean; user?: User; shopId?: string; token?: string; error?: string }> {
    try {
      const res = await fetch('/api/auth/firebase-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const data = await res.json();
          if (data && data.token) {
            localStorage.setItem(TOKEN_KEY, data.token);
            localStorage.setItem('burmeal_user_data', JSON.stringify(data.user));
            return { success: true, user: data.user, shopId: data.shopId, token: data.token };
          }
        }
      }
    } catch {}

    // Fallback in-memory/localStorage
    const db = getLocalDb();
    let user = db.users.find((u) => u.id === payload.uid || (payload.email && u.email === payload.email));
    if (!user) {
      user = {
        id: payload.uid,
        email: payload.email || `${payload.uid}@customer.burmeal.com`,
        name: payload.name || 'Customer',
        role: 'CUSTOMER',
        avatarUrl: payload.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${payload.uid}`,
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
      saveLocalDb(db);
    }
    const token = 'tok_' + user.id;
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem('burmeal_user_data', JSON.stringify(user));
    return { success: true, user, token };
  },

  // Sync Firebase user & shop into SQLite session and local cache
  async syncFirebaseAccount(user: User, shop?: Shop | null): Promise<{ token?: string; shopId?: string | null }> {
    const db = getLocalDb();
    const userIdx = db.users.findIndex(
      (u) => u.id === user.id || u.email.toLowerCase() === user.email.toLowerCase()
    );
    if (userIdx === -1) {
      db.users.push(user);
    } else {
      db.users[userIdx] = { ...db.users[userIdx], ...user };
    }
    if (shop) {
      const shopIdx = db.shops.findIndex((s) => s.id === shop.id);
      if (shopIdx === -1) {
        db.shops.unshift(shop);
      } else {
        db.shops[shopIdx] = { ...db.shops[shopIdx], ...shop };
      }
    }
    saveLocalDb(db);

    try {
      const res = await fetch('/api/auth/firebase-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user, shop }),
      });
      if (res.ok) {
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const data = await res.json();
          if (data?.token) {
            localStorage.setItem(TOKEN_KEY, data.token);
            if (data.shopId) {
              localStorage.setItem(SHOP_ID_KEY, data.shopId);
            }
          }
          return { token: data.token, shopId: data.shopId };
        }
      }
    } catch {}
    return { shopId: shop?.id || null };
  },

  // Auth: Register (Supports both CUSTOMER and SHOP_OWNER)
  async register(formData: any): Promise<{ success: boolean; user?: User; shopId?: string; token?: string; error?: string }> {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const data = await res.json();
        if (res.ok && data && data.token) {
          localStorage.setItem(TOKEN_KEY, data.token);
          localStorage.setItem('burmeal_user_data', JSON.stringify(data.user));
          if (data.shopId) localStorage.setItem(SHOP_ID_KEY, data.shopId);
          else localStorage.removeItem(SHOP_ID_KEY);
          return { success: true, user: data.user, shopId: data.shopId, token: data.token };
        }
        return { success: false, error: data?.error || 'Registration failed.' };
      }
    } catch {}

    // Client storage fallback: guarantees 100% registration success on Vercel deployments
    const db = getLocalDb();
    const { email, name, role, shopName, cuisineType, locationArea, address, city, region, country } = formData;

    const existingUser = db.users.find((u) => u.email.toLowerCase() === email?.toLowerCase());
    if (existingUser) {
      return { success: false, error: 'An account with this email already exists. Please sign in.' };
    }

    const userId = 'usr_' + Date.now();
    const newUser: User = {
      id: userId,
      email: email || `user_${Date.now()}@example.com`,
      name: name || 'New Foodie',
      role: role === 'SHOP_OWNER' ? 'SHOP_OWNER' : 'CUSTOMER',
      avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${name || 'user'}`,
      createdAt: new Date().toISOString(),
    };
    db.users.push(newUser);

    let createdShopId: string | undefined = undefined;
    if (newUser.role === 'SHOP_OWNER') {
      createdShopId = 'shop_' + Date.now();
      const newShop: Shop = {
        id: createdShopId,
        ownerId: userId,
        ownerEmail: newUser.email,
        name: shopName || `${newUser.name}'s Kitchen`,
        bio: 'Welcome to our authentic kitchen! We specialize in home-cooked specialties and daily chef selections.',
        coverImage: '/src/assets/images/burmeal_hero_spread_1793906769541.jpg',
        avatarImage: `https://api.dicebear.com/7.x/identicon/svg?seed=${shopName || 'shop'}`,
        status: 'APPROVED', // Immediately approved on client so user can start testing without admin bottleneck!
        cuisineType: cuisineType || 'Traditional Burmese Cuisine',
        locationArea: locationArea || (city ? `${city}, ${country || 'Myanmar'}` : 'Downtown Central'),
        address: address || 'Main Road',
        city: city || 'Yangon',
        region: region || 'Yangon Region',
        country: country || 'Myanmar',
        facebookUrl: '',
        whatsappPhone: '',
        viberPhone: '',
        lineId: '',
        phoneNumber: '',
        createdAt: new Date().toISOString(),
        followerCount: 0,
        itemCount: 0,
      };
      db.shops.unshift(newShop);
    }

    saveLocalDb(db);

    const token = 'tok_' + userId;
    localStorage.setItem(TOKEN_KEY, token);
    if (createdShopId) localStorage.setItem(SHOP_ID_KEY, createdShopId);
    localStorage.setItem('burmeal_user_data', JSON.stringify(newUser));

    return {
      success: true,
      user: newUser,
      shopId: createdShopId,
      token,
    };
  },

  // Get current user session
  async getMe(token: string): Promise<{ user: User; shopId?: string } | null> {
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const data = await res.json();
          return { user: data.user, shopId: data.shopId };
        }
      }
      if (res.status === 401) {
        return null;
      }
    } catch {}

    const db = getLocalDb();
    const userId = getUserIdFromToken(token);
    if (!userId) return null;
    const user = db.users.find((u) => u.id === userId);
    if (!user) return null;

    let shopId: string | undefined = undefined;
    if (user.role === 'SHOP_OWNER') {
      const shop = db.shops.find((s) => s.ownerId === user.id || s.ownerEmail === user.email);
      if (shop) shopId = shop.id;
    }
    return { user, shopId };
  },

  // Admin approval
  async adminUpdateStatus(shopId: string, status: 'APPROVED' | 'REJECTED', token?: string | null): Promise<boolean> {
    try {
      if (token) {
        await fetch(`/api/admin/shops/${shopId}/status`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status }),
        });
      }
    } catch {}

    const db = getLocalDb();
    const shop = db.shops.find((s) => s.id === shopId);
    if (shop) {
      shop.status = status;
      saveLocalDb(db);
      return true;
    }
    return false;
  },

  // Daily Special Posts (Facebook-style 48h feed)
  async getDailySpecialPosts(
    params?: {
      shopId?: string | null;
      query?: string;
      feedType?: 'FOLLOWED';
      country?: string;
      regionId?: string;
    },
    token?: string | null
  ): Promise<DailySpecialPost[]> {
    try {
      const sp = new URLSearchParams();
      if (params?.shopId) sp.append('shopId', params.shopId);
      if (params?.query) sp.append('query', params.query);
      if (params?.feedType) sp.append('feedType', params.feedType);
      if (params?.country) sp.append('country', params.country);
      if (params?.regionId) sp.append('regionId', params.regionId);

      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/daily-specials${sp.toString() ? `?${sp.toString()}` : ''}`, {
        headers,
      });
      if (res.ok) {
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const json = await res.json();
          if (json && Array.isArray(json.posts)) {
            return partitionDailySpecialPosts(json.posts as DailySpecialPost[]).active;
          }
        }
      }
    } catch {}

    const delta = getLocalDelta();
    const db = getLocalDb();
    return filterDailySpecialPosts(delta.customDailySpecials || [], {
      shopId: params?.shopId,
      country: params?.country,
      regionId: params?.regionId,
      query: params?.query,
      shopsLookup: db.shops,
    });
  },

  async createDailySpecialPost(
    data: Partial<DailySpecialPost>,
    token?: string | null,
    syncContext?: BackendSyncContext
  ): Promise<DailySpecialPost> {
    let clientError: Error | null = null;
    const attemptPost = async (bearerToken?: string | null) => {
      return fetch('/api/daily-specials', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
        },
        body: JSON.stringify(data),
      });
    };

    try {
      let activeToken = token || null;
      if (!activeToken && syncContext?.user) {
        const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
        if (synced.token) {
          activeToken = synced.token;
          syncContext.onSessionSynced?.(synced);
        }
      }

      if (activeToken) {
        let res = await attemptPost(activeToken);
        if (shouldRetryWithBackendSync(res.status) && syncContext?.user) {
          const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
          if (synced.token) {
            activeToken = synced.token;
            syncContext.onSessionSynced?.(synced);
            res = await attemptPost(activeToken);
          }
        }

        const ct = res.headers.get('content-type') || '';
        if (res.ok) {
          if (ct.includes('application/json')) {
            const created = await res.json();
            if (created?.post) {
              const delta = getLocalDelta();
              delta.customDailySpecials = [
                created.post,
                ...delta.customDailySpecials.filter((p) => p.id !== created.post.id),
              ];
              saveLocalDelta(delta);
              return created.post;
            }
          }
        } else if (isHardBusinessRejectionStatus(res.status)) {
          let errMessage = 'Could not publish Daily Special post.';
          if (ct.includes('application/json')) {
            const errJson = await res.json().catch(() => null);
            if (errJson?.error) errMessage = errJson.error;
          }
          clientError = new Error(errMessage);
        }
      }
    } catch {}

    if (clientError) {
      throw clientError;
    }

    const db = getLocalDb();
    const targetShop = db.shops.find((s) => s.id === data.shopId);
    const resolvedShopId = data.shopId || targetShop?.id || '';
    const delta = getLocalDelta();
    if (!canCreateDailySpecialPost(delta.customDailySpecials || [], resolvedShopId)) {
      throw new Error(
        'Only 1 active Daily Special post is allowed at a time. Wait 48 hours for it to expire or delete your current post first.'
      );
    }

    const createdAt = data.createdAt || new Date().toISOString();
    const newPost: DailySpecialPost = {
      id: data.id || `dsp_${Date.now()}`,
      shopId: resolvedShopId,
      shopName: data.shopName || targetShop?.name || 'Local Kitchen',
      shopAvatarImage: data.shopAvatarImage || targetShop?.profileImageUrl || targetShop?.avatarImage,
      shopCountry: data.shopCountry || targetShop?.country,
      shopRegion: data.shopRegion || targetShop?.region,
      shopCity: data.shopCity || targetShop?.city,
      title: (data.title || '').trim(),
      post: (data.post || '').trim(),
      image: data.image || '',
      imageStoragePath: data.imageStoragePath || '',
      createdAt,
      expiresAt: data.expiresAt || computeDailySpecialExpiry(createdAt),
    };

    delta.customDailySpecials = [
      newPost,
      ...delta.customDailySpecials.filter((p) => p.id !== newPost.id),
    ];
    saveLocalDelta(delta);
    return newPost;
  },

  async updateDailySpecialPost(
    id: string,
    data: {
      title: string;
      post: string;
      image?: string;
      imageStoragePath?: string;
    },
    token?: string | null,
    syncContext?: BackendSyncContext
  ): Promise<DailySpecialPost | null> {
    const attemptPatch = async (bearerToken: string) =>
      fetch(`/api/daily-specials/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify(data),
      });

    try {
      let activeToken = token || null;
      if (activeToken) {
        let res = await attemptPatch(activeToken);
        if (shouldRetryWithBackendSync(res.status) && syncContext?.user) {
          const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
          if (synced.token) {
            activeToken = synced.token;
            syncContext.onSessionSynced?.(synced);
            res = await attemptPatch(activeToken);
          }
        }
        if (res.ok) {
          const ct = res.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            const updated = await res.json();
            if (updated?.post) {
              const delta = getLocalDelta();
              delta.customDailySpecials = (delta.customDailySpecials || []).map((p) =>
                p.id === id ? updated.post : p
              );
              saveLocalDelta(delta);
              return updated.post as DailySpecialPost;
            }
          }
        }
      }
    } catch {}

    const delta = getLocalDelta();
    let updatedLocal: DailySpecialPost | null = null;
    delta.customDailySpecials = (delta.customDailySpecials || []).map((p) => {
      if (p.id !== id) return p;
      updatedLocal = applyDailySpecialPostUpdate(p, data);
      return updatedLocal;
    });
    saveLocalDelta(delta);
    return updatedLocal;
  },

  async deleteDailySpecialPost(id: string, token?: string | null): Promise<boolean> {
    try {
      if (token) {
        await fetch(`/api/daily-specials/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch {}

    const delta = getLocalDelta();
    delta.customDailySpecials = delta.customDailySpecials.filter((p) => p.id !== id);
    saveLocalDelta(delta);
    return true;
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<{ success: boolean; error?: string }> {
    try {
      const token = localStorage.getItem(TOKEN_KEY);
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token || ''}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return { success: true };
      }
      return { success: false, error: data.error || 'Failed to update password.' };
    } catch (err) {
      return { success: false, error: 'Network error while updating password.' };
    }
  },

  async updateProfileName(
    name: string,
    token?: string | null,
    syncContext?: BackendSyncContext
  ): Promise<{ success: boolean; user?: User; error?: string }> {
    const cleanName = (name || '').trim().replace(/\s+/g, ' ');
    if (!cleanName || cleanName.length < 2) {
      return { success: false, error: 'Display name must be at least 2 characters.' };
    }

    const attemptPatch = async (bearerToken: string) =>
      fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({ name: cleanName }),
      });

    try {
      let activeToken = token || localStorage.getItem(TOKEN_KEY) || null;
      if (!activeToken) {
        return { success: false, error: 'Authentication required to update display name.' };
      }

      let res = await attemptPatch(activeToken);
      if (shouldRetryWithBackendSync(res.status) && syncContext?.user) {
        const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
        if (synced.token) {
          activeToken = synced.token;
          syncContext.onSessionSynced?.(synced);
          res = await attemptPatch(activeToken);
        }
      }

      const ct = res.headers.get('content-type') || '';
      const data = ct.includes('application/json') ? await res.json().catch(() => ({})) : {};
      if (res.ok && data?.success) {
        return { success: true, user: data.user as User | undefined };
      }
      return {
        success: false,
        error: data?.error || 'Failed to update display name.',
      };
    } catch {
      return { success: false, error: 'Network error while updating display name.' };
    }
  },

  async deleteShopAccount(
    shopId: string,
    token?: string | null,
    options?: {
      deleteAccount?: boolean;
      mediaPaths?: string[];
      ownerId?: string | null;
    },
    syncContext?: BackendSyncContext
  ): Promise<{
    success: boolean;
    deletedShopId?: string;
    deletedMenuItemIds?: string[];
    deletedDailySpecialIds?: string[];
    error?: string;
  }> {
    let clientError: string | null = null;
    let deletedFromServer = false;
    let deletedMenuItemIds: string[] = [];
    let deletedDailySpecialIds: string[] = [];

    const sendDeleteRequest = async (bearerToken: string, method: 'DELETE' | 'POST') => {
      const targetUrl =
        method === 'POST'
          ? `/api/shops/${encodeURIComponent(shopId)}/delete`
          : `/api/shops/${encodeURIComponent(shopId)}`;
      return fetch(targetUrl, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({
          deleteAccount: options?.deleteAccount !== false,
          ...(Array.isArray(options?.mediaPaths) && options.mediaPaths.length > 0
            ? { mediaPaths: options.mediaPaths }
            : {}),
        }),
      });
    };

    const parseAndClassify = async (res: Response, method: 'DELETE' | 'POST') => {
      const contentType = res.headers.get('content-type') || '';
      const body = contentType.toLowerCase().includes('application/json')
        ? ((await res.json().catch(() => null)) as Record<string, any> | null)
        : null;
      return classifyShopDeleteApiResponse({
        status: res.status,
        contentType,
        body,
        method,
      });
    };

    try {
      let activeToken = token || localStorage.getItem(TOKEN_KEY) || null;
      if (!activeToken && syncContext?.user) {
        const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
        if (synced.token) {
          activeToken = synced.token;
          syncContext.onSessionSynced?.(synced);
        }
      }

      if (activeToken) {
        let res = await sendDeleteRequest(activeToken, 'DELETE');
        let classification = await parseAndClassify(res, 'DELETE');

        if (classification.outcome === 'retry_auth' && syncContext?.user) {
          const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
          if (synced.token) {
            activeToken = synced.token;
            syncContext.onSessionSynced?.(synced);
            res = await sendDeleteRequest(activeToken, 'DELETE');
            classification = await parseAndClassify(res, 'DELETE');
          }
        }

        if (classification.outcome === 'retry_post') {
          res = await sendDeleteRequest(activeToken, 'POST');
          classification = await parseAndClassify(res, 'POST');

          if (classification.outcome === 'retry_auth' && syncContext?.user) {
            const synced = await apiClient.syncFirebaseAccount(syncContext.user, syncContext.shop);
            if (synced.token) {
              activeToken = synced.token;
              syncContext.onSessionSynced?.(synced);
              res = await sendDeleteRequest(activeToken, 'POST');
              classification = await parseAndClassify(res, 'POST');
            }
          }
        }

        if (classification.outcome === 'server_deleted') {
          deletedFromServer = true;
          deletedMenuItemIds = classification.deletedMenuItemIds;
          deletedDailySpecialIds = classification.deletedDailySpecialIds;
        } else if (classification.outcome === 'retry_auth') {
          clientError = 'Authentication required to delete this shop account. Please sign in again.';
        } else if (classification.outcome === 'error') {
          clientError = classification.error;
        }
      }
    } catch {
      // Allow static/offline fallback only when network request could not complete
    }

    if (clientError) {
      return { success: false, error: clientError };
    }

    // Purge local cache / delta records
    const db = getLocalDb();
    const removedItemIds = new Set<string>(deletedMenuItemIds);
    for (const item of db.menuItems) {
      if (item.shopId === shopId) removedItemIds.add(item.id);
    }

    db.shops = db.shops.filter((s) => s.id !== shopId);
    db.menuItems = db.menuItems.filter((m) => m.shopId !== shopId);
    db.follows = db.follows.filter((f) => f.shopId !== shopId);
    db.savedItems = db.savedItems.filter((s) => !removedItemIds.has(s.itemId));
    if (options?.ownerId) {
      db.users = db.users.filter((u) => u.id !== options.ownerId);
      db.follows = db.follows.filter((f) => f.customerId !== options.ownerId);
      db.savedItems = db.savedItems.filter((s) => s.customerId !== options.ownerId);
    }
    saveLocalDb(db);

    const delta = getLocalDelta();
    delta.customShops = delta.customShops.filter((s) => s.id !== shopId);
    delete delta.updatedShops[shopId];
    delta.customMenuItems = delta.customMenuItems.filter((m) => m.shopId !== shopId);
    delta.customDailySpecials = delta.customDailySpecials.filter((p) => p.shopId !== shopId);
    delta.follows = delta.follows.filter(
      (f) => f.shopId !== shopId && (!options?.ownerId || f.customerId !== options.ownerId)
    );
    delta.savedItems = delta.savedItems.filter(
      (s) => !removedItemIds.has(s.itemId) && (!options?.ownerId || s.customerId !== options.ownerId)
    );
    if (options?.ownerId) {
      delta.customUsers = delta.customUsers.filter((u) => u.id !== options.ownerId);
    }
    saveLocalDelta(delta);

    void deletedFromServer;
    return {
      success: true,
      deletedShopId: shopId,
      deletedMenuItemIds: Array.from(removedItemIds),
      deletedDailySpecialIds,
    };
  },
};

