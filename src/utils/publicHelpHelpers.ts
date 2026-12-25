import { normalizeShopServiceBadges } from './shopServiceBadges';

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
  {
    id: 'budget_en',
    text: 'Affordable dishes under $15',
  },
  {
    id: 'delivery_en',
    text: 'Shops with delivery or pickup',
  },
] as const;

export type PublicHelpGuideTabId = 'discover' | 'owners' | 'tips';

export interface PublicHelpGuideItem {
  id: string;
  labelEn: string;
  labelMy: string;
  hintEn: string;
  hintMy: string;
  promptEn: string;
  promptMy: string;
}

export interface PublicHelpGuideCategory {
  id: Exclude<PublicHelpGuideTabId, 'tips'>;
  labelEn: string;
  labelMy: string;
  items: PublicHelpGuideItem[];
}

export const PUBLIC_HELP_GUIDE_CATEGORIES: readonly PublicHelpGuideCategory[] = [
  {
    id: 'discover',
    labelEn: 'Discover',
    labelMy: 'ရှာဖွေရန်',
    items: [
      {
        id: 'find_mohinga_my',
        labelEn: 'Cravings & classic dishes',
        labelMy: 'စားချင်သည့် ဟင်းလျာရှာမယ်',
        hintEn: 'Mohinga, Shan noodles, Tea Leaf Salad & more',
        hintMy: 'မုန့်ဟင်းခါး၊ ရှမ်းခေါက်ဆွဲ၊ လက်ဖက်သုပ် စသည်',
        promptEn: 'Find authentic Mohinga or Shan noodles available near me.',
        promptMy: 'ဟာလာလ် မုန့်ဟင်းခါး ဒါမှမဟုတ် ရှမ်းခေါက်ဆွဲ ရနိုင်တဲ့ဆိုင် ရှာပေးပါ။',
      },
      {
        id: 'budget_en',
        labelEn: 'Budget-friendly picks',
        labelMy: 'ဈေးနှုန်းသက်သာသော အစားအစာ',
        hintEn: 'Filter real menu prices under your budget',
        hintMy: 'သတ်မှတ်ထားသော ဈေးနှုန်းအောက် ဟင်းလျာများ',
        promptEn: 'Affordable dishes under $15',
        promptMy: 'ဈေးနှုန်းသက်သာပြီး တန်တဲ့ ဟင်းလျာတွေ အကြံပြုပေးပါ။',
      },
      {
        id: 'find_veg_en',
        labelEn: 'Halal & Vegetarian options',
        labelMy: 'ဟာလာလ်နဲ့ သက်သတ်လွတ်',
        hintEn: 'Find dishes marked Halal or Veg',
        hintMy: 'ဟာလာလ် / သက်သတ်လွတ် အမှတ်အသားပါ ဟင်းလျာ',
        promptEn: 'Show me vegetarian or halal dishes available now',
        promptMy: 'လက်ရှိရနိုင်တဲ့ သက်သတ်လွတ် ဒါမှမဟုတ် ဟာလာလ် ဟင်းလျာတွေ ပြပေးပါ။',
      },
      {
        id: 'delivery_en',
        labelEn: 'Delivery & pickup shops',
        labelMy: 'ပို့ဆောင်ပေး / ပါဆယ်ဆိုင်များ',
        hintEn: 'See shops offering delivery, pickup, or dine-in',
        hintMy: 'အိမ်အရောက်ပို့၊ ပါဆယ်နဲ့ ဆိုင်စား ရသောဆိုင်',
        promptEn: 'Shops with delivery or pickup',
        promptMy: 'အိမ်အရောက်ပို့ ဒါမှမဟုတ် ပါဆယ်ရတဲ့ ဆိုင်တွေ ရှာပေးပါ။',
      },
    ],
  },
  {
    id: 'owners',
    labelEn: 'Shop Owners',
    labelMy: 'ဆိုင်ပိုင်ရှင်',
    items: [
      {
        id: 'open_shop_my',
        labelEn: 'How to open a shop',
        labelMy: 'ဆိုင်ဘယ်လိုဖွင့်ရမလဲ',
        hintEn: 'Set up your storefront, hours & map pin',
        hintMy: 'ဆိုင်အကောင့်ဖွင့်ပြီး လိပ်စာနဲ့ ဖွင့်ချိန်ထည့်နည်း',
        promptEn: 'How do I open a shop account on BurMeal?',
        promptMy: 'ဆိုင်ဘယ်လိုဖွင့်ရမလဲ?',
      },
      {
        id: 'menu_types_my',
        labelEn: 'Menu types explained',
        labelMy: 'Menu အမျိုးအစားများ အကြောင်း',
        hintEn: 'Regular, Weekly (48h), Special & Grocery',
        hintMy: 'ပုံမှန်၊ အပတ်စဉ် (၄၈ နာရီ)၊ အထူးနဲ့ ကုန်ခြောက်',
        promptEn: 'Explain the difference between Regular, Weekly, One-Day Special, and Grocery menus.',
        promptMy: 'ဘယ်လို Menu တွေ တင်လို့ရလဲ?',
      },
      {
        id: 'one_day_special_en',
        labelEn: 'Post a One-Day Special',
        labelMy: 'တစ်ရက်စာ အထူးပို့စ်တင်နည်း',
        hintEn: 'Highlight limited weekend dishes to followers',
        hintMy: 'အထူးဟင်းလျာကို နောက်လိုက်များဆီ မျှဝေနည်း',
        promptEn: 'How do I post a One-Day Special?',
        promptMy: 'တစ်ရက်စာ အထူးဟင်း (One-Day Special) ဘယ်လိုတင်ရမလဲ?',
      },
      {
        id: 'order_contact_my',
        labelEn: 'How ordering & contact work',
        labelMy: 'ဘယ်လို ဆက်သွယ်ဝယ်ယူရမလဲ',
        hintEn: 'Direct WhatsApp, Viber, LINE, Facebook & Call',
        hintMy: 'WhatsApp, Viber, LINE, Facebook ဖြင့် တိုက်ရိုက်မှာယူ',
        promptEn: 'How do customers order and contact shops on BurMeal?',
        promptMy: 'ဆိုင်နဲ့ ဘယ်လို ဆက်သွယ်ဝယ်ရမလဲ?',
      },
    ],
  },
] as const;

export const PUBLIC_HELP_TIPS = [
  {
    id: 'help_tip_craving',
    titleEn: 'Ask by craving, city, or budget',
    titleMy: 'စားချင်တာ၊ မြို့၊ ဈေးနှုန်းနဲ့ တိုက်ရိုက်မေးပါ',
    bodyEn: 'Try natural phrases like "spicy noodles under $12" or "open shops for weekend brunch". Answers stay grounded in real listed menus.',
    bodyMy: '"$12 အောက် ခေါက်ဆွဲအစပ်" သို့မဟုတ် "အခုဖွင့်နေတဲ့ မုန့်ဆိုင်" လို့ မေးနိုင်ပါသည်။ BurMeal ထဲက တကယ့်မီနူးများကိုသာ ရှာပေးပါသည်။',
  },
  {
    id: 'help_tip_save',
    titleEn: 'Save dishes & order direct',
    titleMy: 'နှစ်သက်ရာ သိမ်းပြီး တိုက်ရိုက်မှာပါ',
    bodyEn: 'Tap the heart on any dish card to bookmark it, or jump straight to WhatsApp, Viber, LINE, Facebook, or Call to confirm orders with the shop.',
    bodyMy: 'ဟင်းကတ်ပြားက အသည်းပုံလေး နှိပ်ပြီး သိမ်းနိုင်သလို WhatsApp, Viber, LINE, Facebook သို့မဟုတ် ဖုန်းနဲ့ တိုက်ရိုက်ဆက်သွယ်နိုင်ပါသည်။',
  },
  {
    id: 'help_tip_dietary',
    titleEn: 'Double-check allergens & hours',
    titleMy: 'ဓာတ်မတည့်မှုနဲ့ ဖွင့်ချိန် အတည်ပြုပါ',
    bodyEn: 'Tags come from each shop listing. Always confirm ingredients, spice level, allergens, or exact availability directly with the shop before ordering.',
    bodyMy: 'ဟာလာလ်/သက်သတ်လွတ် အမှတ်အသားများကို ဆိုင်ပိုင်ရှင်ထံ မှာယူမီ ပါဝင်ပစ္စည်းနဲ့ လက်ကျန်အခြေအနေ တိုက်ရိုက်ပြန်လည် အတည်ပြုပေးပါ။',
  },
] as const;

export interface PublicContactLinks {
  whatsappPhone?: string;
  viberPhone?: string;
  lineId?: string;
  facebookUrl?: string;
  phoneNumber?: string;
}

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
  specialDate?: string | null;
  unitLabel?: string | null;
  serviceBadges?: string[];
  contactLinks?: PublicContactLinks;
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
  serviceBadges?: string[];
  contactLinks?: PublicContactLinks;
}

export interface PublicHelpSuggestions {
  dishes: PublicDishSuggestion[];
  shops: PublicShopSuggestion[];
}

export interface PublicHelpHistoryMessage {
  role: 'user' | 'assistant';
  text: string;
}

export function detectHelpLanguage(text: string): 'my' | 'en' {
  return /[\u1000-\u109F]/.test(text || '') ? 'my' : 'en';
}

export function containsDietaryOrAllergenQuestion(text: string): boolean {
  const lower = (text || '').normalize('NFC').toLowerCase();
  return /\b(halal|veg|vegetarian|vegan|allergen|allergy|allergic|peanut|peanuts|nut|nuts|shellfish|shrimp|prawn|gluten|dairy|milk|egg|eggs|pork|lard|beef|chicken|fish sauce|ngapi|msg|dietary|meatless)\b/.test(
    lower
  ) || /(ဟာလာလ်|သက်သတ်လွတ်|ဓာတ်မတည့်|ဝက်သား|ငါးပိ|ငံပြာရည်|အချိုမှုန့်|မြေပဲ|ပုစွန်|ဂျုံ)/.test(lower);
}

export function hasShopConfirmationMention(reply: string): boolean {
  const lower = (reply || '').normalize('NFC').toLowerCase();
  return (
    /(confirm|verify|double[- ]check|ask).{0,110}(shop|kitchen|seller|owner)/.test(lower) ||
    /(dietary note|allergen disclaimer)/.test(lower) ||
    /(ဆိုင်|ဆိုင်ရှင်|ချက်ပြုတ်သူ).{0,110}(မေးမြန်း|အတည်ပြု|စစ်ဆေး)/.test(lower)
  );
}

export function ensureDietaryDisclaimer(
  reply: string,
  userQuery: string,
  langHint?: 'my' | 'en',
  dishes?: PublicDishSuggestion[]
): string {
  const trimmed = (reply || '').trim();
  if (!trimmed) return trimmed;
  const needsDisclaimer =
    containsDietaryOrAllergenQuestion(userQuery) ||
    Boolean(dishes && dishes.some((d) => d.isHalal || d.isVegetarian) && /\b(halal|veg|vegetarian|vegan|allergen)\b/i.test(trimmed));
  if (!needsDisclaimer || hasShopConfirmationMention(trimmed)) {
    return trimmed;
  }
  const lang = langHint || detectHelpLanguage(userQuery);
  const note =
    lang === 'my'
      ? '⚠️ *ဟာလာလ်၊ သက်သတ်လွတ် သို့မဟုတ် ဓာတ်မတည့်ပစ္စည်း အသေးစိတ်ကို မှာယူမီ ဆိုင်ထံ တိုက်ရိုက်အတည်ပြုပေးပါ။*'
      : '⚠️ *Please confirm exact ingredients, Halal/vegetarian preparation, and allergens directly with the shop before ordering.*';
  return `${trimmed}\n\n${note}`;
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

export function convertBurmeseDigitsToAsciiHelp(raw: string): string {
  return (raw || '').replace(/[\u1040-\u1049]/g, (ch) => String(ch.charCodeAt(0) - 0x1040));
}

function parsePublicMaxPrice(raw: unknown): number | undefined {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? raw : undefined;
  if (typeof raw === 'string') {
    const ascii = convertBurmeseDigitsToAsciiHelp(raw)
      .replace(/,/g, '')
      .replace(/[^\d.]/g, '');
    if (!ascii) return undefined;
    const n = Number(ascii);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }
  return undefined;
}

const CRAVING_SYNONYMS: Array<{ trigger: RegExp; terms: string[] }> = [
  {
    trigger: /(breakfast|morning|brunch|မနက်စာ|နံနက်စာ)/i,
    terms: ['mohinga', 'မုန့်ဟင်းခါး', 'shan', 'ရှမ်း', 'oh no', 'palata', 'ပလာတာ', 'nan gyi', 'နန်းကြီး', 'noodle'],
  },
  {
    trigger: /(snack|tea ?time|afternoon|light bite|သရေစာ|အဆာပြေ)/i,
    terms: ['salad', 'သုပ်', 'tea leaf', 'lahpet', 'လက်ဖက်', 'samosa', 'စမူဆာ', 'mont', 'မုန့်', 'snack', 'fritter', 'အကြော်'],
  },
  {
    trigger: /(spicy|hot|chili|အစပ်|စပ်စပ်)/i,
    terms: ['curry', 'ဟင်း', 'spicy', 'အစပ်', 'salad', 'သုပ်', 'balachaung', 'ငါးပိ', 'mala'],
  },
  {
    trigger: /(soup|broth|warm|comfort|rainy|နွေးနွေး|ဟင်းရည်|ခေါက်ဆွဲပြုတ်)/i,
    terms: ['soup', 'broth', 'mohinga', 'မုန့်ဟင်းခါး', 'kyay oh', 'ကြေးအိုး', 'oh no', 'noodle', 'ခေါက်ဆွဲ'],
  },
  {
    trigger: /(party|gathering|family|catering|event|tray|platter|ပွဲ|မိသားစု)/i,
    terms: ['curry', 'biryani', 'ဒံပေါက်', 'salad', 'pack', 'tray', 'platter', 'catering'],
  },
];

function expandCravingTerms(text: string): string[] {
  const out: string[] = [];
  for (const entry of CRAVING_SYNONYMS) {
    if (entry.trigger.test(text)) {
      out.push(...entry.terms);
    }
  }
  return out;
}

function normalizeServiceBadgeToken(raw: unknown): string {
  const cleaned = normalizeSearchToken(raw).replace(/[\s-]+/g, '_').toUpperCase();
  if (!cleaned) return '';
  if (cleaned === 'PICKUP' || cleaned === 'PICK_UP' || cleaned === 'TAKEAWAY' || cleaned === 'TAKE_AWAY') {
    return 'TAKE_OUT';
  }
  if (cleaned === 'DELI' || cleaned === 'DELIVERY') return 'DELIVERY';
  if (cleaned === 'ONLINE' || cleaned === 'ONLINE_ORDER') return 'ONLINE_ORDER';
  if (cleaned === 'CATER' || cleaned === 'CATERING') return 'CATERING';
  if (cleaned === 'DINE_IN' || cleaned === 'STORE' || cleaned === 'PHYSICAL_SHOP') return 'PHYSICAL_SHOP';
  if (cleaned === 'GROCERY' || cleaned === 'GROCERIES') return 'GROCERY';
  if (cleaned === 'RESERVATION' || cleaned === 'BOOKING') return 'RESERVATION';
  return cleaned;
}

export interface PublicDishFilterInput {
  keyword?: string;
  location?: string;
  menuType?: string;
  isHalal?: boolean;
  isVegetarian?: boolean;
  maxPrice?: number | string;
  serviceBadge?: string;
}

export function filterAndRankPublicDishes(
  dishes: PublicDishSuggestion[],
  filters: PublicDishFilterInput,
  limit = 6
): PublicDishSuggestion[] {
  const kw = normalizeSearchToken(filters.keyword);
  const loc = normalizeSearchToken(filters.location);
  const requiredBadge = normalizeServiceBadgeToken(filters.serviceBadge);
  const rawType = normalizeSearchToken(filters.menuType);
  const mappedType =
    rawType === 'regular' || rawType === 'permanent'
      ? 'PERMANENT'
      : rawType === 'weekly'
      ? 'WEEKLY'
      : rawType === 'special' || rawType === 'daily' || rawType === 'one-day'
      ? 'SPECIAL'
      : rawType === 'grocery'
      ? 'GROCERY'
      : '';
  const maxPrice = parsePublicMaxPrice(filters.maxPrice);

  const kwParts = kw ? kw.split(/\s+/).filter(Boolean) : [];
  const cravingTerms = kw ? expandCravingTerms(kw) : [];
  const scored: Array<{ dish: PublicDishSuggestion; score: number }> = [];

  for (const dish of dishes) {
    if (filters.isHalal === true && !dish.isHalal) continue;
    if (filters.isVegetarian === true && !dish.isVegetarian) continue;
    if (mappedType && dish.menuType !== mappedType) continue;
    if (maxPrice !== undefined && dish.price > maxPrice) continue;
    if (dish.stockStatus === 'OUT_OF_STOCK') continue;

    if (requiredBadge) {
      const badges = normalizeShopServiceBadges(dish.serviceBadges);
      if (!badges.includes(requiredBadge as any)) continue;
    }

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
      if (!matchedAny && cravingTerms.length > 0) {
        for (const term of cravingTerms) {
          if (titleText.includes(term)) {
            score += 4;
            matchedAny = true;
          } else if (bodyText.includes(term)) {
            score += 2;
            matchedAny = true;
          }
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
    if (maxPrice !== undefined) score += Math.max(0, 1 - dish.price / Math.max(1, maxPrice));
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
  serviceBadge?: string;
}

export function filterAndRankPublicShops(
  shops: PublicShopSuggestion[],
  filters: PublicShopFilterInput,
  limit = 5
): PublicShopSuggestion[] {
  const kw = normalizeSearchToken(filters.keyword);
  const loc = normalizeSearchToken(filters.location);
  const requiredBadge = normalizeServiceBadgeToken(filters.serviceBadge);
  const kwParts = kw ? kw.split(/\s+/).filter(Boolean) : [];
  const scored: Array<{ shop: PublicShopSuggestion; score: number }> = [];

  for (const shop of shops) {
    if (filters.openOnly === true && !shop.isOpen) continue;
    if (requiredBadge) {
      const badges = normalizeShopServiceBadges(shop.serviceBadges);
      if (!badges.includes(requiredBadge as any)) continue;
    }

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

/**
 * Pure, grounded local catalog fallback used when /api/assistant/help is temporarily unreachable.
 * Never invents dishes, prices, availability, or shop details — uses only real loaded catalog records.
 */
export function buildLocalHelpFallback(params: {
  message: string;
  dishes: PublicDishSuggestion[];
  shops: PublicShopSuggestion[];
  langHint?: 'my' | 'en';
}): { reply: string; suggestions: PublicHelpSuggestions; usedFallback: true } {
  const raw = (params.message || '').trim();
  const lower = convertBurmeseDigitsToAsciiHelp(raw).normalize('NFC').toLowerCase();
  const lang = detectHelpLanguage(raw) === 'my' ? 'my' : params.langHint || 'en';
  const isMy = lang === 'my';

  // 1. Onboarding / Platform FAQ intents (strictly accurate BurMeal guides)
  if (/(open|create|register|start).{0,20}shop|ဆိုင်.{0,12}(ဖွင့်|လျှောက်|တည်ထောင်)/i.test(lower)) {
    const reply = isMy
      ? [
          'BurMeal မှာ ဆိုင်ဖွင့်ရန် အဆင့်များ —',
          '• **Profile / Sign In** မှ အကောင့်ဝင်ပြီး **Shop Owner** အဖြစ် ရွေးချယ်ပါ။',
          '• ဆိုင်အမည်၊ Bio၊ လိပ်စာ/မြေပုံ Pin၊ ဖွင့်ချိန်နှင့် WhatsApp/Viber/LINE/Facebook လင့်ခ်များ ဖြည့်ပါ။',
          '• ပုံတင်ပြီး သိမ်းလိုက်ပါက ဖောက်သည်များ ရှာဖွေ Follow လုပ်နိုင်ပါပြီ။',
        ].join('\n')
      : [
          'How to open a shop on BurMeal:',
          '• Sign in via **Profile**, then register or switch to a **Shop Owner** account.',
          '• Fill out your shop name, bio, address/map pin, hours, and WhatsApp/Viber/LINE/Facebook contacts.',
          '• Save your profile and start posting Regular, Weekly, One-Day Special, or Grocery items.',
        ].join('\n');
    return { reply, suggestions: { dishes: [], shops: [] }, usedFallback: true };
  }

  if (/(one[- ]?day|daily special|special menu|တစ်ရက်စာ|အထူးဟင်း)/i.test(lower) && /(post|how|add|create|ဘယ်လို|တင်)/i.test(lower)) {
    const reply = isMy
      ? [
          '**One-Day Special** တင်ရန် —',
          '• Shop Dashboard မှ Menu Item အသစ်ထည့်ပြီး Menu Type ကို **Special / One-Day Special** ရွေးပါ။',
          '• နေ့ရက် (`specialDate`)၊ စျေးနှုန်း၊ ဓာတ်ပုံနှင့် Halal/Vegetarian အမှတ်အသား ထည့်ပြီး သိမ်းပါ။',
          '• သို့မဟုတ် Dashboard ထဲက **BurMeal Help** ကို စကားပြောပြီးလည်း တိုက်ရိုက်တင်နိုင်ပါတယ်။',
        ].join('\n')
      : [
          'How to post a **One-Day Special**:',
          '• Open your Shop Dashboard and add a menu item with type **Special / One-Day Special**.',
          '• Set the date, price, photo, description, and any Halal/Vegetarian tags, then publish.',
          '• You can also chat with **BurMeal Help** inside the Shop Dashboard to post a 48h Daily Special.',
        ].join('\n');
    return { reply, suggestions: { dishes: [], shops: [] }, usedFallback: true };
  }

  if (/(menu type|what menu|ဘယ်လို menu|မီနူး.*တင်|menu.*post)/i.test(lower)) {
    const reply = isMy
      ? [
          'BurMeal မှာ တင်နိုင်သော Menu အမျိုးအစားများ —',
          '• **Regular Menu** — နေ့စဉ် အမြဲရရှိသော ဟင်းလျာများ။',
          '• **Weekly Menu** — ရက်အလိုက် (ဥပမာ တနင်္လာ/ဗုဒ္ဓဟူး/သောကြာ) ရရှိသော ဟင်းလျာများ။',
          '• **One-Day Special** — အကန့်အသတ်ရှိသော တစ်ရက်စာ အထူးဟင်းများ။',
          '• **Groceries** — မြန်မာ့ကုန်ခြောက်၊ မုန့်နှင့် ဟင်းခတ်အမွှေးအကြိုင်များ။',
        ].join('\n')
      : [
          'Menu types you can post on BurMeal:',
          '• **Regular** — Everyday dishes available anytime the shop is open.',
          '• **Weekly** — Rotating dishes offered on specific days (e.g., Mon/Wed/Fri).',
          '• **One-Day Special** — Limited-time dishes with a specific date or 48h post.',
          '• **Groceries** — Burmese pantry staples, snacks, sauces, and dry goods.',
        ].join('\n');
    return { reply, suggestions: { dishes: [], shops: [] }, usedFallback: true };
  }

  if (/(order|contact|whatsapp|viber|line|facebook|ဆက်သွယ်|မှာယူ|ဝယ်ရ)/i.test(lower) && !/(find|show|search|ရှာ)/.test(lower)) {
    const reply = isMy
      ? [
          'BurMeal မှာ ဆိုင်နဲ့ တိုက်ရိုက်မှာယူနည်း —',
          '• လိုချင်သော ဟင်းလျာ သို့မဟုတ် ဆိုင်ကတ်ကို နှိပ်ပြီး ဆိုင်စာမျက်နှာကို ဖွင့်ပါ။',
          '• **WhatsApp, Viber, LINE, Facebook** သို့မဟုတ် ဖုန်းခလုတ်မှတစ်ဆင့် တိုက်ရိုက်ဆက်သွယ် မှာယူနိုင်ပါတယ်။',
          '• နှစ်သက်သော ဟင်းလျာကို **Save** လုပ်ပြီး ဆိုင်ကို **Follow** လုပ်ထားနိုင်ပါတယ်။',
        ].join('\n')
      : [
          'How to order & contact shops on BurMeal:',
          '• Open any dish or shop card to check menu details, hours, and delivery/pickup badges.',
          '• Message the kitchen directly via **WhatsApp, Viber, LINE, Facebook**, or **Phone**.',
          '• Tap **Save** on dishes or **Follow** shops to keep track of favorites.',
        ].join('\n');
    return { reply, suggestions: { dishes: [], shops: [] }, usedFallback: true };
  }

  // 2. Live catalog discovery fallback (strictly grounded in passed dishes & shops)
  const isHalal = /(halal|ဟာလာလ်)/i.test(lower);
  const isVegetarian = /(vegetarian|vegan|veg\b|သက်သတ်လွတ်)/i.test(lower);
  const openOnly = /(open now|currently open|ဖွင့်ထား)/i.test(lower);

  let serviceBadge: string | undefined;
  if (/(delivery|deliver|ပို့ဆောင်)/i.test(lower)) serviceBadge = 'DELIVERY';
  else if (/(pickup|pick up|take ?out|take ?away|ပါဆယ်)/i.test(lower)) serviceBadge = 'TAKE_OUT';
  else if (/(catering|event|party|ပွဲ)/i.test(lower)) serviceBadge = 'CATERING';

  let menuType: string | undefined;
  if (/(weekly|အပတ်စဉ်)/i.test(lower)) menuType = 'WEEKLY';
  else if (/(one[- ]?day|daily|special|အထူး)/i.test(lower)) menuType = 'SPECIAL';
  else if (/(grocer|pantry|dry good|ကုန်ခြောက်)/i.test(lower)) menuType = 'GROCERY';
  else if (/(regular|everyday|ပုံမှန်)/i.test(lower)) menuType = 'PERMANENT';

  const priceMatch = lower.match(/(?:under|below|less than|max|<=|<=|အောက်)\s*\$?\s*(\d+(?:\.\d+)?)/i) ||
    lower.match(/\$?\s*(\d+(?:\.\d+)?)\s*(?:under|below|or less|အောက်)/i);
  const maxPrice = priceMatch ? Number(priceMatch[1]) : undefined;

  const stopWords = new Set([
    'show', 'me', 'find', 'search', 'dish', 'dishes', 'food', 'shop', 'shops', 'under', 'below',
    'less', 'than', 'affordable', 'cheap', 'budget', 'with', 'or', 'and', 'the', 'for', 'now',
    'available', 'open', 'halal', 'veg', 'vegetarian', 'vegan', 'delivery', 'deliver', 'pickup',
    'pick', 'up', 'takeout', 'take', 'out', 'menu', 'regular', 'weekly', 'special', 'grocery',
    'groceries', 'in', 'near', 'any', 'have', 'want', 'need', 'please', 'some', 'good',
    'ရှာပေးပါ', 'ရှာပါ', 'ပြပါ', 'ရမလဲ', 'ရှိလား', 'ဟာလာလ်', 'သက်သတ်လွတ်', 'အောက်', 'ပို့ဆောင်', 'ပါဆယ်',
  ]);
  const tokens = lower
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stopWords.has(t) && !/^\d+$/.test(t));
  const keyword = tokens.join(' ');

  let matchedDishes = filterAndRankPublicDishes(
    params.dishes,
    {
      keyword: keyword || undefined,
      menuType,
      isHalal: isHalal || undefined,
      isVegetarian: isVegetarian || undefined,
      maxPrice,
      serviceBadge,
    },
    5
  );

  // If keyword matched nothing specifically, try matching shops or broadening without keyword when filters exist
  let matchedShops = filterAndRankPublicShops(
    params.shops,
    {
      keyword: keyword || undefined,
      openOnly: openOnly || undefined,
      serviceBadge,
    },
    4
  );

  if (matchedDishes.length === 0 && matchedShops.length === 0 && (isHalal || isVegetarian || menuType || maxPrice || serviceBadge)) {
    matchedDishes = filterAndRankPublicDishes(
      params.dishes,
      { menuType, isHalal: isHalal || undefined, isVegetarian: isVegetarian || undefined, maxPrice, serviceBadge },
      5
    );
    matchedShops = filterAndRankPublicShops(params.shops, { openOnly: openOnly || undefined, serviceBadge }, 4);
  }

  // Generic catalog fallback when user just says "hello" or asks something broad
  const isBroad = !keyword && !isHalal && !isVegetarian && !menuType && !maxPrice && !serviceBadge && !openOnly;
  if (isBroad && matchedDishes.length === 0) {
    matchedDishes = filterAndRankPublicDishes(params.dishes, {}, 4);
  }
  if (isBroad && matchedShops.length === 0) {
    matchedShops = filterAndRankPublicShops(params.shops, { openOnly: false }, 3);
  }

  let reply = '';
  if (matchedDishes.length > 0 || matchedShops.length > 0) {
    const parts: string[] = [];
    if (isMy) {
      parts.push(
        `လက်ရှိ BurMeal Catalog ထဲကနေ ကိုက်ညီတဲ့ **ဟင်းလျာ ${matchedDishes.length} မျိုး** နဲ့ **ဆိုင် ${matchedShops.length} ဆိုင်** ကို ရှာတွေ့ထားပါတယ်။`
      );
      parts.push('• ကတ်ကိုနှိပ်ပြီး ဆိုင်ဖွင့်ရန်၊ **Save** လုပ်ရန် သို့မဟုတ် **WhatsApp / Viber / LINE / Facebook** ဖြင့် တိုက်ရိုက်ဆက်သွယ်နိုင်ပါတယ်။');
    } else {
      const filtersUsed = [
        isHalal ? 'Halal' : '',
        isVegetarian ? 'Vegetarian' : '',
        maxPrice ? `under ${maxPrice}` : '',
        serviceBadge === 'DELIVERY' ? 'Delivery' : serviceBadge === 'TAKE_OUT' ? 'Pickup/Take Out' : '',
        menuType === 'SPECIAL' ? 'Special' : menuType === 'WEEKLY' ? 'Weekly' : menuType === 'GROCERY' ? 'Grocery' : '',
      ].filter(Boolean);
      const filterSuffix = filtersUsed.length > 0 ? ` (${filtersUsed.join(' · ')})` : '';
      parts.push(
        `Here are **${matchedDishes.length} dish${matchedDishes.length === 1 ? '' : 'es'}** and **${matchedShops.length} shop${matchedShops.length === 1 ? '' : 's'}** currently in the BurMeal catalog${filterSuffix}.`
      );
      parts.push('• Tap any card below to open the shop, **Save** a dish, or message directly via **WhatsApp / Viber / LINE / Facebook**.');
    }
    reply = parts.join('\n');
  } else {
    reply = isMy
      ? 'လက်ရှိ BurMeal Catalog ထဲမှာ အဲဒီရှာဖွေမှုနဲ့ ကိုက်ညီတဲ့ ဟင်းလျာ/ဆိုင် မတွေ့သေးပါ။ တခြားမြို့ သို့မဟုတ် Menu အမျိုးအစားနဲ့ ထပ်ရှာကြည့်ပါ။'
      : 'No matching dishes or shops are currently listed in the BurMeal catalog for that filter. Try broadening your budget, city, or dietary filter.';
  }

  reply = ensureDietaryDisclaimer(reply, raw, lang, matchedDishes);

  return {
    reply,
    suggestions: {
      dishes: matchedDishes,
      shops: matchedShops,
    },
    usedFallback: true,
  };
}
