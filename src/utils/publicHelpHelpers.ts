export const PUBLIC_HELP_MAX_MESSAGE_LEN = 500;
export const PUBLIC_HELP_MAX_HISTORY = 10;
export const PUBLIC_HELP_RATE_LIMIT_MAX = 20;
export const PUBLIC_HELP_RATE_LIMIT_WINDOW_MS = 60_000;

export const PUBLIC_HELP_STARTER_CHIPS = [
  {
    id: 'open_shop_my',
    text: 'ဆိုင်ဘယ်လိုဖွင့်ရမလဲ?',
  },
  {
    id: 'menu_types_my',
    text: 'ဘယ်လို Menu တွေ တင်လို့ရလဲ?',
  },
  {
    id: 'order_contact_my',
    text: 'ဆိုင်နဲ့ ဘယ်လို ဆက်သွယ်ဝယ်ရမလဲ?',
  },
  {
    id: 'one_day_special_en',
    text: 'How do I post a One-Day Special?',
  },
  {
    id: 'find_mohinga_my',
    text: 'ဟာလာလ် မုန့်ဟင်းခါး ရှာပေးပါ',
  },
  {
    id: 'find_veg_en',
    text: 'Show me vegetarian dishes available now',
  },
] as const;

export interface PublicDishSuggestion {
  id: string;
  shopId: string;
  shopName: string;
  title: string;
  description: string;
  category: string;
  menuType: 'WEEKLY' | 'PERMANENT' | 'SPECIAL' | 'GROCERY';
  price: number;
  image: string;
  isHalal: boolean;
  isVegetarian: boolean;
  city?: string;
  region?: string;
  country?: string;
  stockStatus?: string | null;
  availableDays?: string[] | null;
}

export interface PublicShopSuggestion {
  id: string;
  name: string;
  bio: string;
  cuisineType: string;
  locationArea: string;
  city?: string;
  region?: string;
  country?: string;
  isOpen: boolean;
  operatingHours?: string;
  avatarImage: string;
  itemCount?: number;
}

export interface PublicHelpSuggestions {
  dishes: PublicDishSuggestion[];
  shops: PublicShopSuggestion[];
}

export interface PublicHelpHistoryMessage {
  role: 'user' | 'assistant';
  text: string;
}

export function validatePublicHelpMessage(
  raw: unknown
): { ok: true; text: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Please type a question before sending.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please type a question before sending.' };
  }
  if (trimmed.length > PUBLIC_HELP_MAX_MESSAGE_LEN) {
    return {
      ok: false,
      error: `Messages must be ${PUBLIC_HELP_MAX_MESSAGE_LEN} characters or fewer.`,
    };
  }
  return { ok: true, text: trimmed };
}

export function normalizePublicHelpHistory(raw: unknown): PublicHelpHistoryMessage[] {
  if (!Array.isArray(raw)) return [];
  const out: PublicHelpHistoryMessage[] = [];
  for (const entry of raw.slice(-PUBLIC_HELP_MAX_HISTORY)) {
    if (!entry || typeof entry !== 'object') continue;
    const role = (entry as any).role;
    const rawText = (entry as any).text;
    if ((role !== 'user' && role !== 'assistant') || typeof rawText !== 'string') continue;
    const text = rawText.trim().slice(0, PUBLIC_HELP_MAX_MESSAGE_LEN);
    if (!text) continue;
    out.push({ role, text });
  }
  return out;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

export function createSlidingWindowRateLimiter(
  maxRequests: number = PUBLIC_HELP_RATE_LIMIT_MAX,
  windowMs: number = PUBLIC_HELP_RATE_LIMIT_WINDOW_MS,
  nowFn: () => number = () => Date.now()
) {
  const buckets = new Map<string, number[]>();

  return {
    check(key: string): RateLimitResult {
      const safeKey = (key || 'unknown').trim().slice(0, 128) || 'unknown';
      const now = nowFn();
      const windowStart = now - windowMs;

      const existing = buckets.get(safeKey) || [];
      const active = existing.filter((ts) => ts > windowStart);

      if (active.length >= maxRequests) {
        const oldest = active[0];
        const retryAfterMs = Math.max(1000, oldest + windowMs - now);
        buckets.set(safeKey, active);
        return {
          allowed: false,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
          remaining: 0,
        };
      }

      active.push(now);
      buckets.set(safeKey, active);

      // Periodic lightweight pruning to avoid unbounded memory growth
      if (buckets.size > 500) {
        for (const [k, list] of buckets.entries()) {
          if (list.length === 0 || list[list.length - 1] <= windowStart) {
            buckets.delete(k);
          }
        }
      }

      return {
        allowed: true,
        retryAfterSeconds: 0,
        remaining: Math.max(0, maxRequests - active.length),
      };
    },
  };
}

function normalizeSearchToken(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().normalize('NFC').toLowerCase().slice(0, 100);
}

function parsePublicMaxPrice(raw: unknown): number | undefined {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? raw : undefined;
  if (typeof raw === 'string') {
    const ascii = raw
      .replace(/[\u1040-\u1049]/g, (ch) => String(ch.charCodeAt(0) - 0x1040))
      .replace(/,/g, '')
      .replace(/[^\d.]/g, '');
    if (!ascii) return undefined;
    const n = Number(ascii);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }
  return undefined;
}

export interface PublicDishFilterInput {
  keyword?: string;
  location?: string;
  menuType?: string;
  isHalal?: boolean;
  isVegetarian?: boolean;
  maxPrice?: number | string;
}

export function filterAndRankPublicDishes(
  dishes: PublicDishSuggestion[],
  filters: PublicDishFilterInput,
  limit = 6
): PublicDishSuggestion[] {
  const kw = normalizeSearchToken(filters.keyword);
  const loc = normalizeSearchToken(filters.location);
  const rawType = normalizeSearchToken(filters.menuType);
  const mappedType =
    rawType === 'regular' || rawType === 'permanent'
      ? 'PERMANENT'
      : rawType === 'weekly'
      ? 'WEEKLY'
      : rawType === 'special' || rawType === 'daily'
      ? 'SPECIAL'
      : rawType === 'grocery'
      ? 'GROCERY'
      : '';
  const maxPrice = parsePublicMaxPrice(filters.maxPrice);

  const kwParts = kw ? kw.split(/\s+/).filter(Boolean) : [];
  const scored: Array<{ dish: PublicDishSuggestion; score: number }> = [];

  for (const dish of dishes) {
    if (filters.isHalal === true && !dish.isHalal) continue;
    if (filters.isVegetarian === true && !dish.isVegetarian) continue;
    if (mappedType && dish.menuType !== mappedType) continue;
    if (maxPrice !== undefined && dish.price > maxPrice) continue;
    if (dish.stockStatus === 'OUT_OF_STOCK') continue;

    const locText = [dish.city, dish.region, dish.country, dish.shopName]
      .filter(Boolean)
      .join(' ')
      .normalize('NFC')
      .toLowerCase();
    if (loc && !locText.includes(loc)) continue;

    const titleText = (dish.title || '').normalize('NFC').toLowerCase();
    const bodyText = [dish.title, dish.description, dish.category, dish.shopName]
      .filter(Boolean)
      .join(' ')
      .normalize('NFC')
      .toLowerCase();

    let score = 0;
    if (kwParts.length > 0) {
      let matchedAny = false;
      for (const part of kwParts) {
        if (titleText.includes(part)) {
          score += 5;
          matchedAny = true;
        } else if (bodyText.includes(part)) {
          score += 2;
          matchedAny = true;
        }
      }
      if (!matchedAny) continue;
    } else {
      score = 1;
    }

    if (dish.menuType === 'SPECIAL') score += 2;
    if (dish.isHalal && filters.isHalal) score += 1;
    if (dish.isVegetarian && filters.isVegetarian) score += 1;
    if (dish.image) score += 0.5;
    scored.push({ dish, score });
  }

  return scored
    .sort((a, b) => b.score - a.score || a.dish.price - b.dish.price)
    .slice(0, Math.max(1, Math.min(limit, 8)))
    .map((entry) => entry.dish);
}

export interface PublicShopFilterInput {
  keyword?: string;
  location?: string;
  openOnly?: boolean;
}

export function filterAndRankPublicShops(
  shops: PublicShopSuggestion[],
  filters: PublicShopFilterInput,
  limit = 5
): PublicShopSuggestion[] {
  const kw = normalizeSearchToken(filters.keyword);
  const loc = normalizeSearchToken(filters.location);
  const kwParts = kw ? kw.split(/\s+/).filter(Boolean) : [];
  const scored: Array<{ shop: PublicShopSuggestion; score: number }> = [];

  for (const shop of shops) {
    if (filters.openOnly === true && !shop.isOpen) continue;

    const locText = [shop.locationArea, shop.city, shop.region, shop.country]
      .filter(Boolean)
      .join(' ')
      .normalize('NFC')
      .toLowerCase();
    if (loc && !locText.includes(loc)) continue;

    const nameText = (shop.name || '').normalize('NFC').toLowerCase();
    const bodyText = [shop.name, shop.bio, shop.cuisineType, shop.locationArea, shop.city]
      .filter(Boolean)
      .join(' ')
      .normalize('NFC')
      .toLowerCase();

    let score = 0;
    if (kwParts.length > 0) {
      let matchedAny = false;
      for (const part of kwParts) {
        if (nameText.includes(part)) {
          score += 5;
          matchedAny = true;
        } else if (bodyText.includes(part)) {
          score += 2;
          matchedAny = true;
        }
      }
      if (!matchedAny) continue;
    } else {
      score = 1;
    }

    if (shop.isOpen) score += 2;
    score += Math.min(3, (shop.itemCount || 0) * 0.2);
    scored.push({ shop, score });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(limit, 6)))
    .map((entry) => entry.shop);
}

