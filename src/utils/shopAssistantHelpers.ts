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
    id: 'hours_en',
    lang: 'en' as const,
    label: 'Update opening hours',
    prompt: 'Update my opening hours to 9:00 AM - 9:00 PM and mark the shop as open.',
  },
  {
    id: 'add_en',
    lang: 'en' as const,
    label: 'Add a dish',
    prompt: 'Add Mohinga for 150 as a weekly menu item, halal, available Sat and Sun.',
  },
  {
    id: 'hours_my',
    lang: 'my' as const,
    label: 'ဆိုင်ဖွင့်ချိန်ပြောင်းမယ်',
    prompt: 'ဆိုင်ဖွင့်ချိန်ကို မနက် ၉ နာရီမှ ည ၈ နာရီအထိ ပြောင်းပြီး ဆိုင်ဖွင့်ထားကြောင်း သတ်မှတ်ပေးပါ။',
  },
  {
    id: 'list_my',
    lang: 'my' as const,
    label: 'မီနူးစာရင်းကြည့်မယ်',
    prompt: 'လက်ရှိဆိုင်မှာရှိတဲ့ မီနူးစာရင်းနဲ့ ဈေးနှုန်းတွေ ပြပေးပါ။',
  },
] as const;

export type AssistantActionType =
  | 'SHOP_UPDATED'
  | 'ITEM_ADDED'
  | 'ITEM_UPDATED'
  | 'ITEM_DELETED'
  | 'CONFIRM_DELETE_REQUIRED';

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
  const cleaned = stripped
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/\.{2,}/g, '.')
    .slice(0, 64);
  if (!cleaned) return `dish${extFromMime}`;
  if (/\.(jpe?g|png|webp|gif)$/i.test(cleaned)) return cleaned;
  return `${cleaned}${extFromMime}`;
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

  const rawPrice = typeof raw.price === 'string' ? Number(raw.price.replace(/[^\d.-]/g, '')) : Number(raw.price);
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

  const description = cleanTrimmedString(raw.description, 800);
  if (description !== undefined) updates.description = description;

  if (raw.price !== undefined && raw.price !== null && raw.price !== '') {
    const parsedPrice =
      typeof raw.price === 'string' ? Number(raw.price.replace(/[^\d.-]/g, '')) : Number(raw.price);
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
    const days = normalizeAvailableDays(raw.availableDays);
    if (days) updates.availableDays = days;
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
