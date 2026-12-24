import { GroceryStockStatus, MenuItem, MenuType } from '../types';
import {
  DEFAULT_FOOD_CATEGORY,
  DEFAULT_GROCERY_CATEGORY,
  FOOD_CATEGORIES,
} from './foodCategories';
import { isPublicHttpUrl, normalizeExternalImageUrl } from './shopLocationHelpers';

export const ALLOWED_ASSISTANT_MENU_TYPES: readonly Exclude<MenuType, 'ALL'>[] = [
  'WEEKLY',
  'PERMANENT',
  'SPECIAL',
  'GROCERY',
];

export const ALLOWED_STOCK_STATUSES: readonly GroceryStockStatus[] = [
  'IN_STOCK',
  'LOW_STOCK',
  'OUT_OF_STOCK',
];

export const ALLOWED_DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export const SHOP_ASSISTANT_QUICK_PROMPTS = [
  {
    id: 'insights_en',
    lang: 'en' as const,
    label: 'Shop health check',
    prompt: 'Check my shop health, menu breakdown, and anything missing from my profile.',
  },
  {
    id: 'promo_en',
    lang: 'en' as const,
    label: 'Draft promo post',
    prompt: 'Write a catchy Facebook and Viber promo caption in Burmese and English using my top menu items.',
  },
  {
    id: 'add_en',
    lang: 'en' as const,
    label: 'Add a dish',
    prompt: 'Add Mohinga for 150 as a weekly menu item, halal, available Sat and Sun.',
  },
  {
    id: 'insights_my',
    lang: 'my' as const,
    label: 'ဆိုင်အခြေအနေ စစ်ဆေးမယ်',
    prompt: 'ငါ့ဆိုင်ရဲ့ ပရိုဖိုင် ပြည့်စုံမှုနဲ့ မီနူးအခြေအနေကို စစ်ဆေးပြီး အကြံပြုပေးပါ။',
  },
  {
    id: 'promo_my',
    lang: 'my' as const,
    label: 'ကြော်ငြာစာ ရေးပေးမယ်',
    prompt: 'ငါ့ဆိုင်မီနူးတွေနဲ့ Facebook / Viber မှာ တင်လို့ရမယ့် ကြော်ငြာစာတိုလေး ရေးပေးပါ။',
  },
  {
    id: 'hours_my',
    lang: 'my' as const,
    label: 'ဆိုင်ဖွင့်ချိန်ပြောင်းမယ်',
    prompt: 'ဆိုင်ဖွင့်ချိန်ကို မနက် ၉ နာရီမှ ည ၈ နာရီအထိ ပြောင်းပြီး ဆိုင်ဖွင့်ထားကြောင်း သတ်မှတ်ပေးပါ။',
  },
] as const;

export type AssistantActionType =
  | 'SHOP_UPDATED'
  | 'ITEM_ADDED'
  | 'ITEM_UPDATED'
  | 'ITEM_DELETED'
  | 'CONFIRM_DELETE_REQUIRED'
  | 'SHOP_INSIGHTS'
  | 'BULK_UPDATED'
  | 'SPECIAL_POST_CREATED'
  | 'PROMO_DRAFTED';

export interface AssistantShopInsightsPayload {
  completenessScore: number;
  missingProfileFields: string[];
  totalItems: number;
  byMenuType: {
    PERMANENT: number;
    WEEKLY: number;
    SPECIAL: number;
    GROCERY: number;
  };
  missingDescriptionCount: number;
  lowOrOutOfStockCount: number;
  halalCount: number;
  vegetarianCount: number;
  followerCount: number;
  activeDailySpecialCount: number;
}

export interface AssistantPromoDraftPayload {
  title: string;
  captionEn: string;
  captionMy: string;
  channel: string;
}

export interface AssistantActionCard {
  id: string;
  type: AssistantActionType;
  summary: string;
  shopChanges?: Record<string, string | boolean | number | null>;
  item?: {
    id: string;
    title: string;
    category?: string;
    description?: string;
    price?: number;
    menuType?: string;
    availableDays?: string[] | null;
    isHalal?: boolean;
    isVegetarian?: boolean;
    image?: string;
    stockStatus?: string | null;
    unitLabel?: string | null;
    specialDate?: string | null;
  };
  updatedFields?: Record<string, unknown>;
  resolution?: 'pending' | 'confirmed' | 'cancelled';
  insights?: AssistantShopInsightsPayload;
  bulkSummary?: {
    updatedCount: number;
    itemTitles: string[];
    changesDescription: string;
  };
  specialPost?: {
    id: string;
    title: string;
    post: string;
    image?: string;
    expiresAt: string;
  };
  promoDraft?: AssistantPromoDraftPayload;
}

export interface AssistantHistoryMessage {
  role: 'user' | 'assistant';
  text: string;
  imageUrl?: string;
}

export const EDITABLE_SHOP_FIELDS = [
  'name',
  'bio',
  'operatingHours',
  'phoneNumber',
  'isOpen',
  'address',
  'cuisineType',
  'locationArea',
  'whatsappPhone',
  'viberPhone',
  'lineId',
  'facebookUrl',
  'website',
  'city',
  'region',
  'country',
] as const;

const MAX_STRING_LEN = 1200;
const MAX_HISTORY_MESSAGES = 12;
const MAX_HISTORY_TEXT_LEN = 1500;

function cleanTrimmedString(value: unknown, maxLen = MAX_STRING_LEN): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

export function validateShopAssistantImageUrl(rawUrl: unknown): string | undefined {
  if (typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return undefined;
  const normalized = normalizeExternalImageUrl(trimmed);
  if (!normalized || !isPublicHttpUrl(normalized)) return undefined;
  return normalized.slice(0, 1000);
}

/**
 * Returns true when the string matches the 3-segment dot-separated shape of a
 * Firebase Auth RS256 ID token (never legacy `tok_` session tokens).
 */
export function isFirebaseJwtFormat(rawToken: unknown): boolean {
  if (typeof rawToken !== 'string') return false;
  const trimmed = rawToken.trim();
  if (!trimmed || trimmed.startsWith('tok_')) return false;
  const parts = trimmed.split('.');
  return (
    parts.length === 3 &&
    parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part)) &&
    parts[0].startsWith('ey') &&
    parts[1].startsWith('ey')
  );
}

export interface AssistantBearerResolution {
  token: string | null;
  source: 'firebase' | 'cached_jwt' | 'legacy_session' | 'none';
}

/**
 * Selects the safest bearer token for Shop Assistant API calls.
 * Always prefers a live Firebase ID token over any cached/legacy token so
 * serverless endpoints never receive a `tok_` token when a Firebase user exists.
 */
export function selectAssistantBearerToken(params: {
  firebaseIdToken?: string | null;
  contextToken?: string | null;
  storedToken?: string | null;
}): AssistantBearerResolution {
  const fb = typeof params.firebaseIdToken === 'string' ? params.firebaseIdToken.trim() : '';
  if (isFirebaseJwtFormat(fb)) {
    return { token: fb, source: 'firebase' };
  }

  const ctx = typeof params.contextToken === 'string' ? params.contextToken.trim() : '';
  const stored = typeof params.storedToken === 'string' ? params.storedToken.trim() : '';

  if (isFirebaseJwtFormat(ctx)) {
    return { token: ctx, source: 'cached_jwt' };
  }
  if (isFirebaseJwtFormat(stored)) {
    return { token: stored, source: 'cached_jwt' };
  }

  const legacy = ctx || stored;
  if (legacy && legacy.startsWith('tok_')) {
    return { token: legacy, source: 'legacy_session' };
  }

  return { token: null, source: 'none' };
}

export function normalizeCategoryInput(rawCategory: unknown, menuType: Exclude<MenuType, 'ALL'>): string {
  const fallback = menuType === 'GROCERY' ? DEFAULT_GROCERY_CATEGORY : DEFAULT_FOOD_CATEGORY;
  const text = cleanTrimmedString(rawCategory, 100);
  if (!text) return fallback;

  const exact = FOOD_CATEGORIES.find((cat) => cat.toLowerCase() === text.toLowerCase());
  if (exact) return exact;

  const partial = FOOD_CATEGORIES.find(
    (cat) => cat.toLowerCase().includes(text.toLowerCase()) || text.toLowerCase().includes(cat.toLowerCase())
  );
  if (partial) return partial;

  return text;
}

export function normalizeMenuTypeInput(raw: unknown): Exclude<MenuType, 'ALL'> {
  if (typeof raw !== 'string') return 'PERMANENT';
  const trimmed = raw.trim();
  const upper = trimmed.toUpperCase();
  if (upper === 'WEEKLY' || trimmed.includes('အပတ်စဉ်')) return 'WEEKLY';
  if (upper === 'SPECIAL' || upper === 'DAILY' || trimmed.includes('အထူး') || trimmed.includes('နေ့စဉ်')) return 'SPECIAL';
  if (upper === 'GROCERY' || trimmed.includes('ကုန်ခြောက်')) return 'GROCERY';
  if (upper === 'REGULAR' || upper === 'PERMANENT' || trimmed.includes('ပုံမှန်')) return 'PERMANENT';
  return 'PERMANENT';
}

export const ALLOWED_ASSISTANT_UPLOAD_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export const MAX_ASSISTANT_UPLOAD_BYTES = 5 * 1024 * 1024;

export function normalizeSupabaseOriginUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  let cleaned = rawUrl.trim();
  if (!cleaned) return null;
  // Strip accidental wrapping quotes from .env or dashboard paste
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (!cleaned) return null;
  if (!/^https?:\/\//i.test(cleaned)) return null;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function sanitizeAssistantUploadFilename(rawFilename: unknown, mimeType?: string): string {
  const extFromMime =
    mimeType === 'image/png'
      ? '.png'
      : mimeType === 'image/webp'
      ? '.webp'
      : mimeType === 'image/gif'
      ? '.gif'
      : '.jpg';
  const base = typeof rawFilename === 'string' ? rawFilename.trim() : '';
  const stripped = base.split(/[\\/]/).pop() || 'dish';
  const extMatch = stripped.match(/\.([a-z0-9]{2,5})$/i);
  const rawExt = extMatch ? extMatch[1].toLowerCase() : '';
  const safeExt = /^(jpe?g|png|webp|gif)$/.test(rawExt) ? `.${rawExt === 'jpeg' ? 'jpg' : rawExt}` : extFromMime;
  const rawStem = extMatch ? stripped.slice(0, -extMatch[0].length) : stripped;
  const cleanStem = rawStem
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
  return `${cleanStem || 'dish'}${safeExt}`;
}

export function buildAssistantMenuUploadPath(
  shopId: string,
  filename: string,
  timestampMs: number,
  mimeType?: string
): string {
  const safeShopId = String(shopId || 'shop')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80);
  const safeName = sanitizeAssistantUploadFilename(filename, mimeType);
  return `menu-items/${safeShopId || 'shop'}/${Math.floor(timestampMs)}-${safeName}`;
}

export function normalizeAvailableDays(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const dayLookup = new Map<string, string>([
    ['mon', 'Mon'], ['monday', 'Mon'], ['တနင်္လာ', 'Mon'],
    ['tue', 'Tue'], ['tuesday', 'Tue'], ['အင်္ဂါ', 'Tue'],
    ['wed', 'Wed'], ['wednesday', 'Wed'], ['ဗုဒ္ဓဟူး', 'Wed'],
    ['thu', 'Thu'], ['thursday', 'Thu'], ['ကြာသပတေး', 'Thu'],
    ['fri', 'Fri'], ['friday', 'Fri'], ['သောကြာ', 'Fri'],
    ['sat', 'Sat'], ['saturday', 'Sat'], ['စနေ', 'Sat'],
    ['sun', 'Sun'], ['sunday', 'Sun'], ['တနင်္ဂနွေ', 'Sun'],
  ]);
  const out = new Set<string>();
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const key = entry.trim().toLowerCase();
    const matched = dayLookup.get(key);
    if (matched) out.add(matched);
  }
  return out.size > 0 ? Array.from(out) : null;
}

export function normalizeSafeExternalLink(raw: unknown): string | undefined {
  const value = cleanTrimmedString(raw, 400);
  if (!value) return undefined;
  if (/^(javascript|data|vbscript|file):/i.test(value)) return undefined;
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  return isPublicHttpUrl(withScheme) ? withScheme : undefined;
}

export function sanitizeShopUpdateArgs(raw: Record<string, unknown> | null | undefined): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') return {};
  const updates: Record<string, unknown> = {};

  const strFields: Array<typeof EDITABLE_SHOP_FIELDS[number]> = [
    'name',
    'bio',
    'operatingHours',
    'phoneNumber',
    'address',
    'cuisineType',
    'locationArea',
    'whatsappPhone',
    'viberPhone',
    'lineId',
    'city',
    'region',
    'country',
  ];

  for (const field of strFields) {
    const cleaned = cleanTrimmedString(raw[field], field === 'bio' ? 800 : 200);
    if (cleaned !== undefined) {
      updates[field] = cleaned;
    }
  }

  if (typeof raw.isOpen === 'boolean') {
    updates.isOpen = raw.isOpen;
  }

  const facebookUrl = normalizeSafeExternalLink(raw.facebookUrl);
  if (facebookUrl !== undefined) updates.facebookUrl = facebookUrl;

  const website = normalizeSafeExternalLink(raw.website);
  if (website !== undefined) updates.website = website;

  return updates;
}

export interface SanitizedNewMenuItemInput {
  title: string;
  category: string;
  description: string;
  price: number;
  menuType: Exclude<MenuType, 'ALL'>;
  availableDays: string[] | null;
  isHalal: boolean;
  isVegetarian: boolean;
  image: string;
  unitLabel: string | null;
  stockStatus: GroceryStockStatus | null;
  specialDate: string | null;
}

export function convertBurmeseDigitsToAscii(raw: string): string {
  return raw.replace(/[\u1040-\u1049]/g, (ch) => String(ch.charCodeAt(0) - 0x1040));
}

export function parseAssistantPrice(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (typeof raw !== 'string') return NaN;
  const ascii = convertBurmeseDigitsToAscii(raw).replace(/,/g, '');
  const cleaned = ascii.replace(/[^\d.-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') return NaN;
  return Number(cleaned);
}

export function isTrustedSupabaseAssetUrl(
  rawUrl: unknown,
  configuredSupabaseUrl: string | undefined,
  bucketName: string
): boolean {
  const safe = validateShopAssistantImageUrl(rawUrl);
  const baseOrigin = normalizeSupabaseOriginUrl(configuredSupabaseUrl);
  if (!safe || !baseOrigin) return false;
  try {
    const assetParsed = new URL(safe);
    const baseParsed = new URL(baseOrigin);
    if (assetParsed.protocol !== 'https:' || assetParsed.hostname !== baseParsed.hostname) {
      return false;
    }
    const prefix = `/storage/v1/object/public/${bucketName}/`;
    return assetParsed.pathname.startsWith(prefix);
  } catch {
    return false;
  }
}

export function sanitizeMenuItemAddArgs(
  raw: Record<string, unknown> | null | undefined,
  attachedImageUrl?: string
): { valid: true; data: SanitizedNewMenuItemInput } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Missing menu item details.' };
  }

  const title = cleanTrimmedString(raw.title, 120);
  if (!title) {
    return { valid: false, error: 'Menu item title is required.' };
  }

  const rawPrice = parseAssistantPrice(raw.price);
  if (!Number.isFinite(rawPrice) || rawPrice < 0) {
    return { valid: false, error: 'Please provide a valid non-negative price for this menu item.' };
  }

  const menuType = normalizeMenuTypeInput(raw.menuType);
  const category = normalizeCategoryInput(raw.category, menuType);
  const description = cleanTrimmedString(raw.description, 800) || '';
  const availableDays = normalizeAvailableDays(raw.availableDays);
  const isHalal = Boolean(raw.isHalal);
  const isVegetarian = Boolean(raw.isVegetarian);

  const safeAttached = validateShopAssistantImageUrl(attachedImageUrl);
  const safeArgImage = validateShopAssistantImageUrl(raw.image);
  const image = safeAttached || safeArgImage || '';

  const unitLabel = cleanTrimmedString(raw.unitLabel, 60) || null;
  let stockStatus: GroceryStockStatus | null = null;
  if (typeof raw.stockStatus === 'string') {
    const upper = raw.stockStatus.trim().toUpperCase();
    if ((ALLOWED_STOCK_STATUSES as readonly string[]).includes(upper)) {
      stockStatus = upper as GroceryStockStatus;
    }
  } else if (menuType === 'GROCERY') {
    stockStatus = 'IN_STOCK';
  }

  const specialDateRaw = cleanTrimmedString(raw.specialDate, 20);
  const specialDate = specialDateRaw && /^\d{4}-\d{2}-\d{2}$/.test(specialDateRaw) ? specialDateRaw : null;

  return {
    valid: true,
    data: {
      title,
      category,
      description,
      price: Math.round(rawPrice * 100) / 100,
      menuType,
      availableDays,
      isHalal,
      isVegetarian,
      image,
      unitLabel,
      stockStatus,
      specialDate,
    },
  };
}

export function sanitizeMenuItemUpdateArgs(
  raw: Record<string, unknown> | null | undefined,
  attachedImageUrl?: string
): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') return {};
  const updates: Record<string, unknown> = {};

  const title = cleanTrimmedString(raw.title, 120);
  if (title !== undefined) updates.title = title;

  const description = typeof raw.description === 'string' ? raw.description.trim().slice(0, 800) : undefined;
  if (description !== undefined && (description.length > 0 || raw.clearDescription === true)) {
    updates.description = description;
  }

  if (raw.price !== undefined && raw.price !== null && raw.price !== '') {
    const parsedPrice = parseAssistantPrice(raw.price);
    if (Number.isFinite(parsedPrice) && parsedPrice >= 0) {
      updates.price = Math.round(parsedPrice * 100) / 100;
    }
  }

  let nextMenuType: Exclude<MenuType, 'ALL'> | undefined;
  if (raw.menuType !== undefined && raw.menuType !== null && String(raw.menuType).trim()) {
    nextMenuType = normalizeMenuTypeInput(raw.menuType);
    updates.menuType = nextMenuType;
  }

  if (raw.category !== undefined && raw.category !== null && String(raw.category).trim()) {
    updates.category = normalizeCategoryInput(raw.category, nextMenuType || 'PERMANENT');
  }

  if (Array.isArray(raw.availableDays)) {
    if (raw.availableDays.length === 0) {
      updates.availableDays = null;
    } else {
      const days = normalizeAvailableDays(raw.availableDays);
      if (days) updates.availableDays = days;
    }
  }

  if (typeof raw.isHalal === 'boolean') updates.isHalal = raw.isHalal;
  if (typeof raw.isVegetarian === 'boolean') updates.isVegetarian = raw.isVegetarian;

  if (typeof raw.unitLabel === 'string') {
    const unitLabel = cleanTrimmedString(raw.unitLabel, 60);
    if (unitLabel !== undefined) updates.unitLabel = unitLabel;
  }

  if (typeof raw.stockStatus === 'string') {
    const upper = raw.stockStatus.trim().toUpperCase();
    if ((ALLOWED_STOCK_STATUSES as readonly string[]).includes(upper)) {
      updates.stockStatus = upper;
    }
  }

  if (typeof raw.specialDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.specialDate.trim())) {
    updates.specialDate = raw.specialDate.trim();
  }

  const safeImage = validateShopAssistantImageUrl(attachedImageUrl) || validateShopAssistantImageUrl(raw.image);
  if (safeImage) {
    updates.image = safeImage;
  }

  return updates;
}

export function matchShopMenuItemByNameOrId<T extends { id: string; title: string }>(
  items: T[],
  queryName?: string | null,
  itemId?: string | null
): T | null {
  if (!Array.isArray(items) || items.length === 0) return null;

  const cleanId = typeof itemId === 'string' ? itemId.trim() : '';
  if (cleanId) {
    const byId = items.find((item) => item.id === cleanId);
    if (byId) return byId;
  }

  const cleanQuery = typeof queryName === 'string' ? queryName.trim().normalize('NFC').toLowerCase() : '';
  if (!cleanQuery) return null;

  const exact = items.find(
    (item) => (item.title || '').trim().normalize('NFC').toLowerCase() === cleanQuery
  );
  if (exact) return exact;

  const contains = items.find((item) => {
    const normalizedTitle = (item.title || '').trim().normalize('NFC').toLowerCase();
    return normalizedTitle.includes(cleanQuery) || cleanQuery.includes(normalizedTitle);
  });
  return contains || null;
}

export function shouldExecuteDelete(confirmed: unknown): boolean {
  return confirmed === true;
}

export function normalizeAssistantChatHistory(raw: unknown): AssistantHistoryMessage[] {
  if (!Array.isArray(raw)) return [];
  const out: AssistantHistoryMessage[] = [];
  for (const entry of raw.slice(-MAX_HISTORY_MESSAGES)) {
    if (!entry || typeof entry !== 'object') continue;
    const role = (entry as any).role;
    const text = cleanTrimmedString((entry as any).text, MAX_HISTORY_TEXT_LEN);
    if ((role !== 'user' && role !== 'assistant') || !text) continue;
    const imageUrl = validateShopAssistantImageUrl((entry as any).imageUrl);
    out.push({ role, text, ...(imageUrl ? { imageUrl } : {}) });
  }
  return out;
}

export function formatShopChangeFieldLabel(field: string, lang: 'en' | 'my'): string {
  const labels: Record<string, { en: string; my: string }> = {
    name: { en: 'Shop Name', my: 'ဆိုင်အမည်' },
    bio: { en: 'Bio', my: 'ဆိုင်အကြောင်း' },
    operatingHours: { en: 'Opening Hours', my: 'ဖွင့်ချိန်' },
    phoneNumber: { en: 'Phone', my: 'ဖုန်းနံပါတ်' },
    isOpen: { en: 'Shop Status', my: 'ဆိုင်အခြေအနေ' },
    address: { en: 'Address', my: 'လိပ်စာ' },
    cuisineType: { en: 'Cuisine', my: 'ဟင်းလျာအမျိုးအစား' },
    locationArea: { en: 'Area', my: 'နေရာ/ရပ်ကွက်' },
    whatsappPhone: { en: 'WhatsApp', my: 'WhatsApp' },
    viberPhone: { en: 'Viber', my: 'Viber' },
    lineId: { en: 'LINE ID', my: 'LINE ID' },
    facebookUrl: { en: 'Facebook', my: 'Facebook' },
    website: { en: 'Website', my: 'ဝဘ်ဆိုဒ်' },
    city: { en: 'City', my: 'မြို့' },
    region: { en: 'Region', my: 'ဒေသ' },
    country: { en: 'Country', my: 'နိုင်ငံ' },
    title: { en: 'Title', my: 'အမည်' },
    price: { en: 'Price', my: 'ဈေးနှုန်း' },
    category: { en: 'Category', my: 'အမျိုးအစား' },
    description: { en: 'Description', my: 'အသေးစိတ်' },
    menuType: { en: 'Menu Type', my: 'မီနူးအမျိုးအစား' },
    availableDays: { en: 'Available Days', my: 'ရရှိနိုင်သောနေ့များ' },
    isHalal: { en: 'Halal', my: 'ဟာလာလ်' },
    isVegetarian: { en: 'Vegetarian', my: 'သက်သတ်လွတ်' },
    stockStatus: { en: 'Stock', my: 'လက်ကျန်' },
    unitLabel: { en: 'Unit', my: 'အတိုင်းအတာ' },
    specialDate: { en: 'Special Date', my: 'အထူးရက်' },
    image: { en: 'Photo', my: 'ဓာတ်ပုံ' },
  };
  return labels[field]?.[lang] || field;
}

export interface ShopInsightsInputShop {
  name?: string;
  bio?: string;
  operatingHours?: string;
  phoneNumber?: string;
  whatsappPhone?: string;
  viberPhone?: string;
  lineId?: string;
  facebookUrl?: string;
  address?: string;
  locationArea?: string;
  latitude?: number | null;
  longitude?: number | null;
  profileImageUrl?: string;
  avatarImage?: string;
  coverImage?: string;
}

export interface ShopInsightsInputItem {
  id: string;
  menuType: 'WEEKLY' | 'PERMANENT' | 'SPECIAL' | 'GROCERY';
  description?: string;
  isHalal?: boolean;
  isVegetarian?: boolean;
  stockStatus?: string | null;
}

export function computeShopInsights(
  shop: ShopInsightsInputShop,
  items: ShopInsightsInputItem[],
  followerCount = 0,
  activeDailySpecialCount = 0
): AssistantShopInsightsPayload {
  const checks: Array<{ ok: boolean; label: string }> = [
    { ok: Boolean(shop.bio && shop.bio.trim().length >= 12), label: 'Shop bio / story' },
    { ok: Boolean(shop.operatingHours && shop.operatingHours.trim()), label: 'Opening hours' },
    {
      ok: Boolean(
        (shop.whatsappPhone && shop.whatsappPhone.trim()) ||
          (shop.viberPhone && shop.viberPhone.trim()) ||
          (shop.lineId && shop.lineId.trim()) ||
          (shop.phoneNumber && shop.phoneNumber.trim()) ||
          (shop.facebookUrl && shop.facebookUrl.trim())
      ),
      label: 'Direct contact link (Phone/WhatsApp/Viber/LINE/Facebook)',
    },
    {
      ok: Boolean(
        (shop.address && shop.address.trim()) ||
          (shop.locationArea && shop.locationArea.trim())
      ),
      label: 'Address or neighborhood',
    },
    {
      ok: typeof shop.latitude === 'number' && typeof shop.longitude === 'number' && Number.isFinite(shop.latitude) && Number.isFinite(shop.longitude),
      label: 'GPS map pin',
    },
    {
      ok: Boolean(
        (shop.profileImageUrl && shop.profileImageUrl.trim()) ||
          (shop.avatarImage && shop.avatarImage.trim() && !shop.avatarImage.includes('ui-avatars.com'))
      ),
      label: 'Shop profile photo',
    },
    {
      ok: Boolean(shop.coverImage && shop.coverImage.trim()),
      label: 'Shop cover banner',
    },
    {
      ok: items.length > 0,
      label: 'At least 1 menu item',
    },
  ];

  const passed = checks.filter((c) => c.ok).length;
  const completenessScore = Math.round((passed / checks.length) * 100);
  const missingProfileFields = checks.filter((c) => !c.ok).map((c) => c.label);

  const byMenuType = { PERMANENT: 0, WEEKLY: 0, SPECIAL: 0, GROCERY: 0 };
  let missingDescriptionCount = 0;
  let lowOrOutOfStockCount = 0;
  let halalCount = 0;
  let vegetarianCount = 0;

  for (const item of items) {
    if (item.menuType in byMenuType) {
      byMenuType[item.menuType] += 1;
    }
    if (!item.description || item.description.trim().length < 5) {
      missingDescriptionCount += 1;
    }
    if (item.stockStatus === 'LOW_STOCK' || item.stockStatus === 'OUT_OF_STOCK') {
      lowOrOutOfStockCount += 1;
    }
    if (item.isHalal) halalCount += 1;
    if (item.isVegetarian) vegetarianCount += 1;
  }

  return {
    completenessScore,
    missingProfileFields,
    totalItems: items.length,
    byMenuType,
    missingDescriptionCount,
    lowOrOutOfStockCount,
    halalCount,
    vegetarianCount,
    followerCount: Math.max(0, Math.floor(followerCount || 0)),
    activeDailySpecialCount: Math.max(0, Math.floor(activeDailySpecialCount || 0)),
  };
}

export const MAX_BULK_UPDATE_ITEMS = 25;

export interface SanitizedBulkUpdateArgs {
  targetMenuType?: Exclude<MenuType, 'ALL'>;
  targetCategory?: string;
  itemIds?: string[];
  percentDelta?: number;
  fixedDelta?: number;
  availableDays?: string[] | null;
  stockStatus?: GroceryStockStatus;
  isHalal?: boolean;
  isVegetarian?: boolean;
}

export function sanitizeBulkUpdateArgs(
  raw: Record<string, unknown> | null | undefined
): { valid: true; data: SanitizedBulkUpdateArgs } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Missing bulk update parameters.' };
  }

  const data: SanitizedBulkUpdateArgs = {};
  if (typeof raw.targetMenuType === 'string' && raw.targetMenuType.trim()) {
    data.targetMenuType = normalizeMenuTypeInput(raw.targetMenuType);
  }
  if (typeof raw.targetCategory === 'string' && raw.targetCategory.trim()) {
    data.targetCategory = raw.targetCategory.trim().slice(0, 100);
  }
  if (Array.isArray(raw.itemIds)) {
    const ids = Array.from(
      new Set(
        raw.itemIds
          .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
          .map((v) => v.trim())
      )
    ).slice(0, MAX_BULK_UPDATE_ITEMS);
    if (ids.length > 0) data.itemIds = ids;
  }

  if (raw.percentDelta !== undefined && raw.percentDelta !== null && raw.percentDelta !== '') {
    const pct = parseAssistantPrice(raw.percentDelta);
    if (!Number.isFinite(pct) || pct < -80 || pct > 200) {
      return { valid: false, error: 'percentDelta must be between -80 and +200.' };
    }
    if (pct !== 0) data.percentDelta = pct;
  }

  if (raw.fixedDelta !== undefined && raw.fixedDelta !== null && raw.fixedDelta !== '') {
    const delta = parseAssistantPrice(raw.fixedDelta);
    if (!Number.isFinite(delta) || Math.abs(delta) > 1_000_000) {
      return { valid: false, error: 'fixedDelta is out of allowed range.' };
    }
    if (delta !== 0) data.fixedDelta = delta;
  }

  if (Array.isArray(raw.availableDays)) {
    data.availableDays = raw.availableDays.length === 0 ? null : normalizeAvailableDays(raw.availableDays);
  }

  if (typeof raw.stockStatus === 'string') {
    const upper = raw.stockStatus.trim().toUpperCase();
    if ((ALLOWED_STOCK_STATUSES as readonly string[]).includes(upper)) {
      data.stockStatus = upper as GroceryStockStatus;
    }
  }

  if (typeof raw.isHalal === 'boolean') data.isHalal = raw.isHalal;
  if (typeof raw.isVegetarian === 'boolean') data.isVegetarian = raw.isVegetarian;

  const hasMutation =
    data.percentDelta !== undefined ||
    data.fixedDelta !== undefined ||
    data.availableDays !== undefined ||
    data.stockStatus !== undefined ||
    data.isHalal !== undefined ||
    data.isVegetarian !== undefined;

  if (!hasMutation) {
    return { valid: false, error: 'Specify at least one change (price delta, stock status, available days, or dietary tag).' };
  }

  return { valid: true, data };
}

export function computeBulkPriceValue(
  currentPrice: number,
  percentDelta?: number,
  fixedDelta?: number
): number {
  let next = Number.isFinite(currentPrice) ? currentPrice : 0;
  if (percentDelta !== undefined && Number.isFinite(percentDelta)) {
    next = next * (1 + percentDelta / 100);
  }
  if (fixedDelta !== undefined && Number.isFinite(fixedDelta)) {
    next = next + fixedDelta;
  }
  return Math.max(0, Math.round(next * 100) / 100);
}

