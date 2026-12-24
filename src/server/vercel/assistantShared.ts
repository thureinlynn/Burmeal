import { createClient } from '@supabase/supabase-js';
import { collection, getDocs, query, where } from 'firebase/firestore';
import {
  AssistantMenuItemSnapshot,
  AssistantShopSnapshot,
  InlineVisionImage,
} from '../shopAssistant';
import { verifyFirebaseIdTokenDetailed } from '../firebaseAuthVerify';
import {
  getShopByIdFromFirestore,
  getShopItemsFromFirestore,
  serverDb,
} from '../firestoreSync';
import {
  isTrustedSupabaseAssetUrl,
  normalizeSupabaseOriginUrl,
  validateShopAssistantImageUrl,
} from '../../utils/shopAssistantHelpers';
import {
  PublicDishSuggestion,
  PublicShopSuggestion,
} from '../../utils/publicHelpHelpers';
import { isDailySpecialExpired } from '../../utils/dailySpecialHelpers';
import { isWeeklyMenuItemExpired } from '../../utils/weeklyMenuHelpers';
import { normalizeShopServiceBadges } from '../../utils/shopServiceBadges';

export const SHOP_PROFILES_BUCKET = 'shop-profiles';

export async function readJsonBody(req: any): Promise<Record<string, any>> {
  if (req?.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req?.body === 'string' && req.body.trim()) {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  if (typeof req?.on !== 'function') return {};
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: any) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf-8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

export function ensurePostJson(req: any, res: any): boolean {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return false;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return false;
  }
  return true;
}

export function mapFsShopToSnapshot(shop: any): AssistantShopSnapshot {
  return {
    id: String(shop.id || ''),
    ownerId: String(shop.ownerId || shop.owner_id || ''),
    ownerEmail: String(shop.ownerEmail || shop.owner_email || ''),
    name: String(shop.name || ''),
    bio: String(shop.bio || ''),
    cuisineType: String(shop.cuisineType || shop.cuisine_type || ''),
    locationArea: String(shop.locationArea || shop.location_area || ''),
    address: String(shop.address || ''),
    city: String(shop.city || ''),
    region: String(shop.region || ''),
    country: String(shop.country || ''),
    phoneNumber: String(shop.phoneNumber || shop.phone_number || ''),
    whatsappPhone: String(shop.whatsappPhone || shop.whatsapp_phone || ''),
    viberPhone: String(shop.viberPhone || shop.viber_phone || ''),
    lineId: String(shop.lineId || shop.line_id || ''),
    facebookUrl: String(shop.facebookUrl || shop.facebook_url || ''),
    website: String(shop.website || ''),
    operatingHours: String(shop.operatingHours || shop.operating_hours || ''),
    isOpen: shop.isOpen !== undefined ? Boolean(shop.isOpen) : true,
    isPremium: Boolean(shop.isPremium ?? shop.is_premium),
    latitude: typeof shop.latitude === 'number' ? shop.latitude : null,
    longitude: typeof shop.longitude === 'number' ? shop.longitude : null,
    profileImageUrl: String(shop.profileImageUrl || shop.profile_image_url || ''),
    avatarImage: String(shop.avatarImage || shop.avatar_image || ''),
    coverImage: String(shop.coverImage || shop.cover_image || ''),
  };
}

export function mapFsItemToSnapshot(item: any): AssistantMenuItemSnapshot {
  const availableDays = Array.isArray(item.availableDays)
    ? item.availableDays.filter((d: unknown) => typeof d === 'string')
    : null;
  return {
    id: String(item.id || ''),
    shopId: String(item.shopId || item.shop_id || ''),
    title: String(item.title || ''),
    category: String(item.category || 'Noodles & Broth'),
    description: String(item.description || ''),
    price: Number(item.price) || 0,
    menuType: (item.menuType || item.menu_type || 'PERMANENT') as AssistantMenuItemSnapshot['menuType'],
    availableDays,
    isHalal: Boolean(item.isHalal ?? item.is_halal),
    isVegetarian: Boolean(item.isVegetarian ?? item.is_vegetarian),
    image: String(item.image || ''),
    imageStoragePath: item.imageStoragePath || item.image_storage_path || null,
    unitLabel: item.unitLabel || item.unit_label || null,
    stockStatus: item.stockStatus || item.stock_status || null,
    specialDate: item.specialDate || item.special_date || null,
    createdAt: item.createdAt || item.created_at || new Date().toISOString(),
    expiresAt: item.expiresAt || item.expires_at || null,
  };
}

export async function verifyOwnedShopInFirestore(req: any, shopId: string) {
  const authHeader = String(req.headers?.authorization || req.headers?.Authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!bearer) {
    return {
      status: 401 as const,
      code: 'AUTH_REQUIRED' as const,
      error: 'Authentication required. Please sign in as the shop owner.',
    };
  }

  const verifyResult = await verifyFirebaseIdTokenDetailed(bearer);
  if (!verifyResult.user?.uid) {
    if (verifyResult.reason === 'cert_fetch_failed') {
      return {
        status: 503 as const,
        code: 'AUTH_VERIFICATION_UNAVAILABLE' as const,
        error: 'Could not verify your sign-in right now. Please try again in a moment.',
      };
    }
    if (verifyResult.reason === 'not_jwt') {
      return {
        status: 401 as const,
        code: 'LEGACY_TOKEN_NOT_SUPPORTED' as const,
        error: 'Your sign-in session needs a quick refresh. Please sign out and sign in again to use the AI Shop Assistant.',
      };
    }
    if (verifyResult.reason === 'expired') {
      return {
        status: 401 as const,
        code: 'EXPIRED_FIREBASE_TOKEN' as const,
        error: 'Your sign-in session expired. Please tap Retry or sign in again.',
      };
    }
    return {
      status: 401 as const,
      code: 'INVALID_FIREBASE_TOKEN' as const,
      error: 'Invalid or expired Firebase sign-in session. Please sign in again.',
    };
  }
  const verified = verifyResult.user;

  const cleanShopId = (shopId || '').trim();
  if (!cleanShopId) {
    return { status: 400 as const, code: 'SHOP_ID_REQUIRED' as const, error: 'Shop ID is required.' };
  }

  const shop = await getShopByIdFromFirestore(cleanShopId);
  if (!shop) {
    return { status: 404 as const, code: 'SHOP_NOT_FOUND' as const, error: 'Shop not found.' };
  }

  const ownerId = String(shop.ownerId || shop.owner_id || '');
  const ownerEmail = String(shop.ownerEmail || shop.owner_email || '').trim().toLowerCase();
  const userEmail = String(verified.email || '').trim().toLowerCase();

  const matchesOwner =
    (ownerId && ownerId === verified.uid) ||
    (ownerEmail && userEmail && ownerEmail === userEmail);

  if (!matchesOwner) {
    return {
      status: 403 as const,
      code: 'SHOP_ACCESS_DENIED' as const,
      error: 'You are not authorized to manage this shop.',
    };
  }

  return {
    status: 200 as const,
    user: verified,
    shopData: shop,
    shopSnapshot: mapFsShopToSnapshot(shop),
  };
}

export async function loadActiveShopItemsFromFirestore(shopId: string): Promise<AssistantMenuItemSnapshot[]> {
  const items = await getShopItemsFromFirestore(shopId);
  return items
    .map(mapFsItemToSnapshot)
    .filter(
      (item) =>
        !isWeeklyMenuItemExpired({
          menuType: item.menuType,
          createdAt: item.createdAt,
          expiresAt: item.expiresAt || undefined,
        })
    );
}

export function getServiceSupabase() {
  const supabaseUrl = normalizeSupabaseOriginUrl(
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  );
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim().replace(/^['"]|['"]$/g, '');
  if (!supabaseUrl || !serviceKey) return null;
  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function extractDeletableSupabasePath(rawUrlOrPath: string, bucket: string): string | null {
  const trimmed = (rawUrlOrPath || '').trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) {
    const marker = `/storage/v1/object/public/${bucket}/`;
    const idx = trimmed.indexOf(marker);
    if (idx === -1) return null;
    const rel = trimmed.slice(idx + marker.length).split('?')[0].trim();
    return rel ? decodeURIComponent(rel) : null;
  }
  if (trimmed.includes('..') || trimmed.startsWith('/')) return null;
  return trimmed;
}

export async function loadTrustedVisionImage(imageUrl: string | undefined): Promise<InlineVisionImage | undefined> {
  const safe = validateShopAssistantImageUrl(imageUrl);
  if (!safe) return undefined;
  const configuredSupabaseUrl =
    normalizeSupabaseOriginUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL) || '';
  if (!isTrustedSupabaseAssetUrl(safe, configuredSupabaseUrl, SHOP_PROFILES_BUCKET)) {
    return undefined;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(safe, { signal: controller.signal });
    if (!resp.ok) return undefined;
    const rawMime = (resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const mimeType =
      rawMime === 'image/png' || rawMime === 'image/jpeg' || rawMime === 'image/webp' || rawMime === 'image/gif'
        ? rawMime
        : 'image/jpeg';
    const contentLength = Number(resp.headers.get('content-length') || '0');
    if (contentLength > 3 * 1024 * 1024) return undefined;
    const arrayBuf = await resp.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 3 * 1024 * 1024) return undefined;
    return { mimeType, dataBase64: Buffer.from(arrayBuf).toString('base64') };
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeout);
  }
}

export async function loadPublicCatalogFromFirestore(): Promise<{
  dishes: PublicDishSuggestion[];
  shops: PublicShopSuggestion[];
  activeDailySpecials: number;
}> {
  const [shopsSnap, menuSnap, legacySnap, specialsSnap] = await Promise.all([
    getDocs(query(collection(serverDb, 'shops'), where('status', '==', 'APPROVED'))).catch(() => null),
    getDocs(collection(serverDb, 'menu_items')).catch(() => null),
    getDocs(collection(serverDb, 'items')).catch(() => null),
    getDocs(collection(serverDb, 'daily_special_posts')).catch(() => null),
  ]);

  const approvedShopIds = new Set<string>();
  const shopNameMap = new Map<string, string>();
  const shopMetaMap = new Map<
    string,
    { serviceBadges: string[]; contactLinks: PublicShopSuggestion['contactLinks'] }
  >();
  const shops: PublicShopSuggestion[] = [];

  shopsSnap?.forEach((d) => {
    const s = d.data() || {};
    const id = d.id;
    approvedShopIds.add(id);
    shopNameMap.set(id, String(s.name || ''));
    const serviceBadges = normalizeShopServiceBadges(s.serviceBadges ?? s.service_badges);
    const contactLinks = {
      whatsappPhone: typeof (s.whatsappPhone || s.whatsapp_phone) === 'string' ? (s.whatsappPhone || s.whatsapp_phone) : undefined,
      viberPhone: typeof (s.viberPhone || s.viber_phone) === 'string' ? (s.viberPhone || s.viber_phone) : undefined,
      lineId: typeof (s.lineId || s.line_id) === 'string' ? (s.lineId || s.line_id) : undefined,
      facebookUrl: typeof (s.facebookUrl || s.facebook_url) === 'string' ? (s.facebookUrl || s.facebook_url) : undefined,
      phoneNumber: typeof (s.phoneNumber || s.phone_number) === 'string' ? (s.phoneNumber || s.phone_number) : undefined,
    };
    shopMetaMap.set(id, { serviceBadges, contactLinks });
    // Strictly public non-PII storefront fields only (never ownerId or ownerEmail).
    shops.push({
      id,
      name: String(s.name || ''),
      bio: String(s.bio || '').slice(0, 180),
      cuisineType: String(s.cuisineType || s.cuisine_type || 'Burmese Cuisine'),
      locationArea: String(s.locationArea || s.location_area || ''),
      city: String(s.city || ''),
      region: String(s.region || ''),
      country: String(s.country || ''),
      isOpen: s.isOpen !== undefined ? Boolean(s.isOpen) : true,
      operatingHours: String(s.operatingHours || s.operating_hours || ''),
      avatarImage: String(s.profileImageUrl || s.avatarImage || ''),
      itemCount: typeof s.itemCount === 'number' ? s.itemCount : 0,
      serviceBadges,
      contactLinks,
    });
  });

  const mergedDishes = new Map<string, any>();
  legacySnap?.forEach((d) => mergedDishes.set(d.id, { id: d.id, ...d.data() }));
  menuSnap?.forEach((d) => mergedDishes.set(d.id, { id: d.id, ...d.data() }));

  const dishes: PublicDishSuggestion[] = [];
  for (const r of mergedDishes.values()) {
    const shopId = String(r.shopId || r.shop_id || '');
    if (!approvedShopIds.has(shopId)) continue;
    const menuType = (r.menuType || r.menu_type || 'PERMANENT') as PublicDishSuggestion['menuType'];
    if (
      isWeeklyMenuItemExpired({
        menuType,
        createdAt: r.createdAt || r.created_at,
        expiresAt: r.expiresAt || r.expires_at || undefined,
      })
    ) {
      continue;
    }
    const meta = shopMetaMap.get(shopId);
    dishes.push({
      id: String(r.id),
      shopId,
      shopName: String(r.shopName || shopNameMap.get(shopId) || ''),
      title: String(r.title || ''),
      description: String(r.description || '').slice(0, 180),
      category: String(r.category || ''),
      menuType,
      price: Number(r.price) || 0,
      image: String(r.image || ''),
      isHalal: Boolean(r.isHalal ?? r.is_halal),
      isVegetarian: Boolean(r.isVegetarian ?? r.is_vegetarian),
      city: String(r.shopCity || r.city || ''),
      region: String(r.shopRegion || r.region || ''),
      country: String(r.shopCountry || r.country || ''),
      stockStatus: r.stockStatus || r.stock_status || null,
      availableDays: Array.isArray(r.availableDays)
        ? r.availableDays.filter((v: unknown) => typeof v === 'string')
        : null,
      specialDate: r.specialDate || r.special_date || null,
      unitLabel: r.unitLabel || r.unit_label || null,
      serviceBadges: meta?.serviceBadges || [],
      contactLinks: meta?.contactLinks,
    });
  }

  let activeDailySpecials = 0;
  specialsSnap?.forEach((d) => {
    const p = d.data() || {};
    if (!isDailySpecialExpired({ createdAt: p.createdAt, expiresAt: p.expiresAt })) {
      activeDailySpecials += 1;
    }
  });

  return { dishes, shops, activeDailySpecials };
}
