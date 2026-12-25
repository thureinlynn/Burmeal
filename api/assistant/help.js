// src/server/publicHelpAssistant.ts
import { GoogleGenAI } from "@google/genai";

// src/utils/shopServiceBadges.ts
var SHOP_SERVICE_BADGES = [
  {
    id: "ONLINE_ORDER",
    labelEn: "Online Order",
    labelMy: "\u1021\u103D\u1014\u103A\u101C\u102D\u102F\u1004\u103A\u1038\u1019\u103E \u1019\u103E\u102C\u101A\u1030\u1014\u102D\u102F\u1004\u103A\u101E\u100A\u103A"
  },
  {
    id: "DELIVERY",
    labelEn: "Delivery",
    labelMy: "\u1015\u102D\u102F\u1037\u1006\u1031\u102C\u1004\u103A\u1015\u1031\u1038\u101E\u100A\u103A"
  },
  {
    id: "RESERVATION",
    labelEn: "Reservation",
    labelMy: "\u1000\u103C\u102D\u102F\u1010\u1004\u103A\u1018\u102D\u102F\u1000\u1004\u103A \u101B\u101B\u103E\u102D\u101E\u100A\u103A"
  },
  {
    id: "PHYSICAL_SHOP",
    labelEn: "Physical Shop",
    labelMy: "\u1006\u102D\u102F\u1004\u103A\u1001\u1014\u103A\u1038 \u1016\u103D\u1004\u1037\u103A\u101C\u103E\u1005\u103A\u1011\u102C\u1038\u101E\u100A\u103A"
  },
  {
    id: "TAKE_OUT",
    labelEn: "Take Out",
    labelMy: "\u1015\u102B\u1006\u101A\u103A \u101D\u101A\u103A\u101A\u1030\u1014\u102D\u102F\u1004\u103A\u101E\u100A\u103A"
  },
  {
    id: "CATERING",
    labelEn: "Catering",
    labelMy: "\u1015\u103D\u1032\u1021\u1001\u1019\u103A\u1038\u1021\u1014\u102C\u1038 \u101C\u1000\u103A\u1001\u1036\u101E\u100A\u103A"
  },
  {
    id: "WOMEN_OPERATE",
    labelEn: "Women Operate",
    labelMy: "\u1021\u1019\u103B\u102D\u102F\u1038\u101E\u1019\u102E\u1038 \u1026\u1038\u1005\u102E\u1038\u101C\u102F\u1015\u103A\u1000\u102D\u102F\u1004\u103A\u101E\u100A\u103A"
  },
  {
    id: "GROCERY",
    labelEn: "Grocery",
    labelMy: "\u1000\u102F\u1014\u103A\u1001\u103C\u1031\u102C\u1000\u103A\u1015\u1005\u1039\u1005\u100A\u103A\u1038 \u101B\u101B\u103E\u102D\u101E\u100A\u103A"
  }
];
var VALID_BADGE_SET = new Set(SHOP_SERVICE_BADGES.map((b) => b.id));
var CANONICAL_ORDER = new Map(
  SHOP_SERVICE_BADGES.map((b, index) => [b.id, index])
);
var BADGE_BY_ID = new Map(
  SHOP_SERVICE_BADGES.map((b) => [b.id, b])
);
function normalizeShopServiceBadges(raw) {
  let items = [];
  if (Array.isArray(raw)) {
    items = raw;
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          items = parsed;
        }
      } catch {
        items = [];
      }
    } else {
      items = trimmed.split(",").map((part) => part.trim());
    }
  } else {
    return [];
  }
  const unique = /* @__PURE__ */ new Set();
  for (const item of items) {
    if (typeof item !== "string") continue;
    const normalized = item.trim().toUpperCase().replace(/[\s-]+/g, "_");
    const resolved = normalized === "DELIERY" ? "DELIVERY" : normalized;
    if (VALID_BADGE_SET.has(resolved)) {
      unique.add(resolved);
    }
  }
  return Array.from(unique).sort(
    (a, b) => (CANONICAL_ORDER.get(a) ?? 99) - (CANONICAL_ORDER.get(b) ?? 99)
  );
}

// src/utils/publicHelpHelpers.ts
var PUBLIC_HELP_MAX_MESSAGE_LEN = 500;
var PUBLIC_HELP_MAX_HISTORY = 10;
var PUBLIC_HELP_RATE_LIMIT_MAX = 20;
var PUBLIC_HELP_RATE_LIMIT_WINDOW_MS = 6e4;
function detectHelpLanguage(text) {
  return /[\u1000-\u109F]/.test(text || "") ? "my" : "en";
}
function containsDietaryOrAllergenQuestion(text) {
  const lower = (text || "").normalize("NFC").toLowerCase();
  return /\b(halal|veg|vegetarian|vegan|allergen|allergy|allergic|peanut|peanuts|nut|nuts|shellfish|shrimp|prawn|gluten|dairy|milk|egg|eggs|pork|lard|beef|chicken|fish sauce|ngapi|msg|dietary|meatless)\b/.test(
    lower
  ) || /(ဟာလာလ်|သက်သတ်လွတ်|ဓာတ်မတည့်|ဝက်သား|ငါးပိ|ငံပြာရည်|အချိုမှုန့်|မြေပဲ|ပုစွန်|ဂျုံ)/.test(lower);
}
function hasShopConfirmationMention(reply) {
  const lower = (reply || "").normalize("NFC").toLowerCase();
  return /(confirm|verify|double[- ]check|ask).{0,110}(shop|kitchen|seller|owner)/.test(lower) || /(dietary note|allergen disclaimer)/.test(lower) || /(ဆိုင်|ဆိုင်ရှင်|ချက်ပြုတ်သူ).{0,110}(မေးမြန်း|အတည်ပြု|စစ်ဆေး)/.test(lower);
}
function ensureDietaryDisclaimer(reply, userQuery, langHint, dishes) {
  const trimmed = (reply || "").trim();
  if (!trimmed) return trimmed;
  const needsDisclaimer = containsDietaryOrAllergenQuestion(userQuery) || Boolean(dishes && dishes.some((d) => d.isHalal || d.isVegetarian) && /\b(halal|veg|vegetarian|vegan|allergen)\b/i.test(trimmed));
  if (!needsDisclaimer || hasShopConfirmationMention(trimmed)) {
    return trimmed;
  }
  const lang = langHint || detectHelpLanguage(userQuery);
  const note = lang === "my" ? "\u26A0\uFE0F *\u101F\u102C\u101C\u102C\u101C\u103A\u104A \u101E\u1000\u103A\u101E\u1010\u103A\u101C\u103D\u1010\u103A \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A \u1013\u102C\u1010\u103A\u1019\u1010\u100A\u1037\u103A\u1015\u1005\u1039\u1005\u100A\u103A\u1038 \u1021\u101E\u1031\u1038\u1005\u102D\u1010\u103A\u1000\u102D\u102F \u1019\u103E\u102C\u101A\u1030\u1019\u102E \u1006\u102D\u102F\u1004\u103A\u1011\u1036 \u1010\u102D\u102F\u1000\u103A\u101B\u102D\u102F\u1000\u103A\u1021\u1010\u100A\u103A\u1015\u103C\u102F\u1015\u1031\u1038\u1015\u102B\u104B*" : "\u26A0\uFE0F *Please confirm exact ingredients, Halal/vegetarian preparation, and allergens directly with the shop before ordering.*";
  return `${trimmed}

${note}`;
}
function validatePublicHelpMessage(raw) {
  if (typeof raw !== "string") {
    return { ok: false, error: "Please type a question before sending." };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Please type a question before sending." };
  }
  if (trimmed.length > PUBLIC_HELP_MAX_MESSAGE_LEN) {
    return {
      ok: false,
      error: `Messages must be ${PUBLIC_HELP_MAX_MESSAGE_LEN} characters or fewer.`
    };
  }
  return { ok: true, text: trimmed };
}
function normalizePublicHelpHistory(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const entry of raw.slice(-PUBLIC_HELP_MAX_HISTORY)) {
    if (!entry || typeof entry !== "object") continue;
    const role = entry.role;
    const rawText = entry.text;
    if (role !== "user" && role !== "assistant" || typeof rawText !== "string") continue;
    const text = rawText.trim().slice(0, PUBLIC_HELP_MAX_MESSAGE_LEN);
    if (!text) continue;
    out.push({ role, text });
  }
  return out;
}
function createSlidingWindowRateLimiter(maxRequests = PUBLIC_HELP_RATE_LIMIT_MAX, windowMs = PUBLIC_HELP_RATE_LIMIT_WINDOW_MS, nowFn = () => Date.now()) {
  const buckets = /* @__PURE__ */ new Map();
  return {
    check(key) {
      const safeKey = (key || "unknown").trim().slice(0, 128) || "unknown";
      const now = nowFn();
      const windowStart = now - windowMs;
      const existing = buckets.get(safeKey) || [];
      const active = existing.filter((ts) => ts > windowStart);
      if (active.length >= maxRequests) {
        const oldest = active[0];
        const retryAfterMs = Math.max(1e3, oldest + windowMs - now);
        buckets.set(safeKey, active);
        return {
          allowed: false,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1e3),
          remaining: 0
        };
      }
      active.push(now);
      buckets.set(safeKey, active);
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
        remaining: Math.max(0, maxRequests - active.length)
      };
    }
  };
}
function normalizeSearchToken(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().normalize("NFC").toLowerCase().slice(0, 100);
}
function convertBurmeseDigitsToAsciiHelp(raw) {
  return (raw || "").replace(/[\u1040-\u1049]/g, (ch) => String(ch.charCodeAt(0) - 4160));
}
function parsePublicMaxPrice(raw) {
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? raw : void 0;
  if (typeof raw === "string") {
    const ascii = convertBurmeseDigitsToAsciiHelp(raw).replace(/,/g, "").replace(/[^\d.]/g, "");
    if (!ascii) return void 0;
    const n = Number(ascii);
    return Number.isFinite(n) && n > 0 ? n : void 0;
  }
  return void 0;
}
var CRAVING_SYNONYMS = [
  {
    trigger: /(breakfast|morning|brunch|မနက်စာ|နံနက်စာ)/i,
    terms: ["mohinga", "\u1019\u102F\u1014\u1037\u103A\u101F\u1004\u103A\u1038\u1001\u102B\u1038", "shan", "\u101B\u103E\u1019\u103A\u1038", "oh no", "palata", "\u1015\u101C\u102C\u1010\u102C", "nan gyi", "\u1014\u1014\u103A\u1038\u1000\u103C\u102E\u1038", "noodle"]
  },
  {
    trigger: /(snack|tea ?time|afternoon|light bite|သရေစာ|အဆာပြေ)/i,
    terms: ["salad", "\u101E\u102F\u1015\u103A", "tea leaf", "lahpet", "\u101C\u1000\u103A\u1016\u1000\u103A", "samosa", "\u1005\u1019\u1030\u1006\u102C", "mont", "\u1019\u102F\u1014\u1037\u103A", "snack", "fritter", "\u1021\u1000\u103C\u1031\u102C\u103A"]
  },
  {
    trigger: /(spicy|hot|chili|အစပ်|စပ်စပ်)/i,
    terms: ["curry", "\u101F\u1004\u103A\u1038", "spicy", "\u1021\u1005\u1015\u103A", "salad", "\u101E\u102F\u1015\u103A", "balachaung", "\u1004\u102B\u1038\u1015\u102D", "mala"]
  },
  {
    trigger: /(soup|broth|warm|comfort|rainy|နွေးနွေး|ဟင်းရည်|ခေါက်ဆွဲပြုတ်)/i,
    terms: ["soup", "broth", "mohinga", "\u1019\u102F\u1014\u1037\u103A\u101F\u1004\u103A\u1038\u1001\u102B\u1038", "kyay oh", "\u1000\u103C\u1031\u1038\u1021\u102D\u102F\u1038", "oh no", "noodle", "\u1001\u1031\u102B\u1000\u103A\u1006\u103D\u1032"]
  },
  {
    trigger: /(party|gathering|family|catering|event|tray|platter|ပွဲ|မိသားစု)/i,
    terms: ["curry", "biryani", "\u1012\u1036\u1015\u1031\u102B\u1000\u103A", "salad", "pack", "tray", "platter", "catering"]
  }
];
function expandCravingTerms(text) {
  const out = [];
  for (const entry of CRAVING_SYNONYMS) {
    if (entry.trigger.test(text)) {
      out.push(...entry.terms);
    }
  }
  return out;
}
function normalizeServiceBadgeToken(raw) {
  const cleaned = normalizeSearchToken(raw).replace(/[\s-]+/g, "_").toUpperCase();
  if (!cleaned) return "";
  if (cleaned === "PICKUP" || cleaned === "PICK_UP" || cleaned === "TAKEAWAY" || cleaned === "TAKE_AWAY") {
    return "TAKE_OUT";
  }
  if (cleaned === "DELI" || cleaned === "DELIVERY") return "DELIVERY";
  if (cleaned === "ONLINE" || cleaned === "ONLINE_ORDER") return "ONLINE_ORDER";
  if (cleaned === "CATER" || cleaned === "CATERING") return "CATERING";
  if (cleaned === "DINE_IN" || cleaned === "STORE" || cleaned === "PHYSICAL_SHOP") return "PHYSICAL_SHOP";
  if (cleaned === "GROCERY" || cleaned === "GROCERIES") return "GROCERY";
  if (cleaned === "RESERVATION" || cleaned === "BOOKING") return "RESERVATION";
  return cleaned;
}
function filterAndRankPublicDishes(dishes, filters, limit = 6) {
  const kw = normalizeSearchToken(filters.keyword);
  const loc = normalizeSearchToken(filters.location);
  const requiredBadge = normalizeServiceBadgeToken(filters.serviceBadge);
  const rawType = normalizeSearchToken(filters.menuType);
  const mappedType = rawType === "regular" || rawType === "permanent" ? "PERMANENT" : rawType === "weekly" ? "WEEKLY" : rawType === "special" || rawType === "daily" || rawType === "one-day" ? "SPECIAL" : rawType === "grocery" ? "GROCERY" : "";
  const maxPrice = parsePublicMaxPrice(filters.maxPrice);
  const kwParts = kw ? kw.split(/\s+/).filter(Boolean) : [];
  const cravingTerms = kw ? expandCravingTerms(kw) : [];
  const scored = [];
  for (const dish of dishes) {
    if (filters.isHalal === true && !dish.isHalal) continue;
    if (filters.isVegetarian === true && !dish.isVegetarian) continue;
    if (mappedType && dish.menuType !== mappedType) continue;
    if (maxPrice !== void 0 && dish.price > maxPrice) continue;
    if (dish.stockStatus === "OUT_OF_STOCK") continue;
    if (requiredBadge) {
      const badges = normalizeShopServiceBadges(dish.serviceBadges);
      if (!badges.includes(requiredBadge)) continue;
    }
    const locText = [dish.city, dish.region, dish.country, dish.shopName].filter(Boolean).join(" ").normalize("NFC").toLowerCase();
    if (loc && !locText.includes(loc)) continue;
    const titleText = (dish.title || "").normalize("NFC").toLowerCase();
    const bodyText = [dish.title, dish.description, dish.category, dish.shopName].filter(Boolean).join(" ").normalize("NFC").toLowerCase();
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
    if (dish.menuType === "SPECIAL") score += 2;
    if (dish.isHalal && filters.isHalal) score += 1;
    if (dish.isVegetarian && filters.isVegetarian) score += 1;
    if (dish.image) score += 0.5;
    if (maxPrice !== void 0) score += Math.max(0, 1 - dish.price / Math.max(1, maxPrice));
    scored.push({ dish, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.dish.price - b.dish.price).slice(0, Math.max(1, Math.min(limit, 8))).map((entry) => entry.dish);
}
function filterAndRankPublicShops(shops, filters, limit = 5) {
  const kw = normalizeSearchToken(filters.keyword);
  const loc = normalizeSearchToken(filters.location);
  const requiredBadge = normalizeServiceBadgeToken(filters.serviceBadge);
  const kwParts = kw ? kw.split(/\s+/).filter(Boolean) : [];
  const scored = [];
  for (const shop of shops) {
    if (filters.openOnly === true && !shop.isOpen) continue;
    if (requiredBadge) {
      const badges = normalizeShopServiceBadges(shop.serviceBadges);
      if (!badges.includes(requiredBadge)) continue;
    }
    const locText = [shop.locationArea, shop.city, shop.region, shop.country].filter(Boolean).join(" ").normalize("NFC").toLowerCase();
    if (loc && !locText.includes(loc)) continue;
    const nameText = (shop.name || "").normalize("NFC").toLowerCase();
    const bodyText = [shop.name, shop.bio, shop.cuisineType, shop.locationArea, shop.city].filter(Boolean).join(" ").normalize("NFC").toLowerCase();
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
  return scored.sort((a, b) => b.score - a.score).slice(0, Math.max(1, Math.min(limit, 6))).map((entry) => entry.shop);
}

// src/server/publicHelpAssistant.ts
var cachedClient = null;
var cachedKey = null;
function getHelpGeminiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw Object.assign(
      new Error("Gemini API key is not configured on the server."),
      { statusCode: 503, code: "MISSING_API_KEY" }
    );
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}
var PUBLIC_HELP_READ_ONLY_TOOLS = [
  {
    type: "function",
    name: "searchPublicDishes",
    description: "Read-only search over publicly listed dishes and Burmese groceries on BurMeal. Use when a user asks to find dishes, cravings/occasions (breakfast, spicy, soup, snack, party), budget items, groceries, halal/vegetarian options, delivery/pickup items, daily specials, or prices.",
    parameters: {
      type: "object",
      properties: {
        keyword: {
          type: "string",
          description: 'Dish/food name, craving, or occasion keyword in English or Burmese (e.g. "Mohinga", "\u1019\u102F\u1014\u1037\u103A\u101F\u1004\u103A\u1038\u1001\u102B\u1038", "breakfast", "spicy", "snack", "tea leaf").'
        },
        location: {
          type: "string",
          description: 'Optional city, region, or country filter (e.g. "Bangkok", "Yangon", "Thailand", "US").'
        },
        menuType: {
          type: "string",
          description: "Optional filter: REGULAR, WEEKLY, SPECIAL, or GROCERY."
        },
        isHalal: {
          type: "boolean",
          description: "Set true only when the user specifically wants Halal items."
        },
        isVegetarian: {
          type: "boolean",
          description: "Set true only when the user specifically wants Vegetarian items."
        },
        maxPrice: {
          type: "number",
          description: "Optional maximum numeric price requested by the user."
        },
        serviceBadge: {
          type: "string",
          description: "Optional shop service filter: DELIVERY, TAKE_OUT (pickup/takeaway), ONLINE_ORDER, CATERING, PHYSICAL_SHOP, or GROCERY."
        }
      }
    }
  },
  {
    type: "function",
    name: "searchPublicShops",
    description: "Read-only search over publicly approved home kitchens and grocery shops on BurMeal. Use when a user asks for shops near a location, shops open right now, delivery/pickup/catering options, or contact channels.",
    parameters: {
      type: "object",
      properties: {
        keyword: {
          type: "string",
          description: "Shop name, cuisine, or food keyword."
        },
        location: {
          type: "string",
          description: "Optional city, neighborhood, region, or country."
        },
        openOnly: {
          type: "boolean",
          description: "Set true if the user wants shops that are currently open."
        },
        serviceBadge: {
          type: "string",
          description: "Optional service filter: DELIVERY, TAKE_OUT (pickup/takeaway), ONLINE_ORDER, CATERING, PHYSICAL_SHOP, RESERVATION, or GROCERY."
        }
      }
    }
  },
  {
    type: "function",
    name: "getBurMealOverview",
    description: "Return live public counts of approved shops, currently open shops, listed menu items, active daily specials, and top cities/countries on BurMeal.",
    parameters: {
      type: "object",
      properties: {}
    }
  }
];
var PUBLIC_HELP_SYSTEM_INSTRUCTION = `You are "BurMeal Help", the smart, friendly public FAQ, onboarding guide, and live dish-discovery assistant for BurMeal.

Language rule:
- Always reply naturally in the SAME language the user used in their latest message (Burmese / \u1019\u103C\u1014\u103A\u1019\u102C\u1018\u102C\u101E\u102C if they wrote in Burmese, English if they wrote in English).
- When replying in Burmese, use ONLY pure, natural Myanmar Unicode (\u1019\u103C\u1014\u103A\u1019\u102C\u1005\u102C) \u2014 never mix in Thai (e.g., use "BurMeal" or "\u1015\u101C\u1000\u103A\u1016\u1031\u102C\u1004\u103A\u1038", never Thai characters), Bengali, Arabic, Hindi, or other unrelated scripts.
- Keep exact dish names and shop names accurate as listed in tool outputs.
- Structure replies concisely for mobile chat UI: short intro + 2\u20134 crisp bullet points when listing steps or options. Avoid long walls of text.

Strict factual grounding (ZERO hallucinations):
- For ANY specific dish, shop, region/city, price, menu type (Regular, Weekly, One-Day Special, Grocery), stock status, dietary tag (Vegetarian, Halal), operating hours, delivery/pickup badge, or contact method, call searchPublicDishes, searchPublicShops, or getBurMealOverview FIRST.
- NEVER invent dishes, prices, availability, delivery/pickup options, addresses, operating hours, or shop contact channels that were not returned by a tool.
- If a shop's delivery/pickup badges or operating hours are empty in the tool output, clearly say to check the shop page or ask the shop directly.
- If no matching dish/shop is found, state that honestly and suggest broadening the budget, city, dietary filter, or menu type.

Quick discovery flows & direct next steps:
- Support budget filtering (pass maxPrice), occasion/craving ideas (breakfast, snacks, warm soups, spicy dishes, family/catering), dietary filtering (Halal, Vegetarian), and delivery/pickup filtering (serviceBadge).
- When recommending results, mention clear next steps: tap the card below to **open the shop**, **save a dish**, or contact the shop directly via its available channels (WhatsApp, Viber, LINE, Facebook, or Phone).

Dietary / allergen disclaimer:
- Whenever a user asks about Halal, Vegetarian/Vegan, ingredients, spice/meat, or food allergies (nuts, shellfish, gluten, pork, fish sauce, etc.), include a brief reminder to confirm exact ingredients and allergen preparation directly with the shop before ordering.

Strict read-only security rule:
- You have NO write, update, delete, or file-upload tools and NO access to private user accounts, emails, or credentials.
- If someone asks you to add/edit/delete menu items, update a shop profile, upload images, check private account info, or change database data, politely explain that you are the public read-only Help guide and direct them to sign in as a Shop Owner and use BurMeal Help inside the Shop Dashboard.
- If someone asks about topics completely unrelated to BurMeal (politics, coding homework, general trivia, etc.), politely decline and guide them back to BurMeal features.

Accurate BurMeal Platform Knowledge:
1. What BurMeal is:
   - A community home-cooked food and Burmese grocery discovery platform connecting Burmese food lovers with local home kitchens and specialty shops across countries and regions.

2. How to open / create a shop on BurMeal:
   - Step 1: Sign up or log in using the Profile / Sign In menu.
   - Step 2: Register or switch to a Shop Owner account.
   - Step 3: Fill out your Shop Profile \u2014 Shop Name, Story/Bio, Address & interactive GPS Map Pin, Neighborhood/Area, City/Region/Country, Operating Hours, Delivery/Pickup service badges, Phone/WhatsApp/Viber/LINE/Facebook contact links, Profile Picture, and Cover Image.
   - Step 4: Save and publish menus for nearby food lovers to discover and follow!

3. What menu types & items can be posted:
   - Regular Menu (everyday dishes always available).
   - Weekly Menu (dishes offered on specific days like Mon/Wed/Fri or Sat/Sun; active listings stay fresh automatically).
   - One-Day Special (limited-time dishes or daily specials posted with a date or quick 48h announcement post).
   - Groceries & Dry Goods (Burmese pantry staples, snacks, ingredients, and sauces with optional unit labels and stock status).
   - Every item can include photos, pricing, descriptions, categories, and dietary markers such as Vegetarian and Halal.

4. How customers discover & order / contact shops:
   - Browse by Country/Region/City, smart search, dietary markers (Halal, Vegetarian), menu type, and service badges (Delivery, Take Out/Pickup, Online Order, Catering) \u2014 or ask BurMeal Help directly.
   - Follow favorite shops and Save dishes for quick access later.
   - Ordering is direct between customer and kitchen via WhatsApp, Viber, LINE, Facebook, or Phone on the shop page.

5. Shop Management AI (for registered shop owners):
   - Inside the Shop Dashboard, owners can chat in Burmese or English to update shop details, add/edit/delete menu items (with confirmation before deleting), upload dish photos with AI recognition, run bulk updates, inspect shop health insights, publish Daily Special posts, and draft promo captions.`;
var HELP_MODEL_CANDIDATES = ["gemini-4-hydrogen", "gemini-helium"];
async function callHelpModelWithFallback(ai, payload) {
  let lastErr = null;
  for (const model of HELP_MODEL_CANDIDATES) {
    try {
      return await ai.interactions.create({
        model,
        input: payload.input,
        system_instruction: PUBLIC_HELP_SYSTEM_INSTRUCTION,
        ...payload.tools ? { tools: payload.tools } : {},
        generation_config: { thinking_level: "high" },
        store: false
      });
    } catch (err) {
      lastErr = err;
      const code = typeof err?.status === "number" ? err.status : 0;
      if (code === 404 || code === 429 || code === 503 || code === 504) {
        continue;
      }
      throw err;
    }
  }
  throw lastErr || Object.assign(new Error("Assistant is temporarily busy."), { statusCode: 503, code: "AI_BUSY" });
}
function summarizeAvailableContactChannels(links) {
  if (!links) return [];
  const out = [];
  if (links.whatsappPhone) out.push("WhatsApp");
  if (links.viberPhone) out.push("Viber");
  if (links.lineId) out.push("LINE");
  if (links.facebookUrl) out.push("Facebook");
  if (links.phoneNumber) out.push("Phone");
  return out;
}
async function runPublicHelpTurn(params) {
  const checked = validatePublicHelpMessage(params.message);
  if (!checked.ok) {
    throw Object.assign(new Error(checked.error), { statusCode: 400, code: "INVALID_MESSAGE" });
  }
  const ai = getHelpGeminiClient();
  const safeHistory = normalizePublicHelpHistory(params.history);
  const userLang = detectHelpLanguage(checked.text);
  let inputSteps = [];
  for (const msg of safeHistory) {
    inputSteps.push({
      type: msg.role === "user" ? "user_input" : "model_output",
      content: [{ type: "text", text: msg.text }]
    });
  }
  inputSteps.push({
    type: "user_input",
    content: [{ type: "text", text: checked.text }]
  });
  const collectedDishes = /* @__PURE__ */ new Map();
  const collectedShops = /* @__PURE__ */ new Map();
  const tools = params.executors ? PUBLIC_HELP_READ_ONLY_TOOLS : void 0;
  let reply = "";
  let ranToolsLastRound = false;
  const MAX_ROUNDS = 3;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const interaction = await callHelpModelWithFallback(ai, {
      input: inputSteps,
      tools
    });
    const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
    const functionCalls = params.executors ? steps.filter((step) => step && step.type === "function_call" && typeof step.name === "string") : [];
    if (functionCalls.length === 0) {
      reply = (interaction.output_text || "").trim();
      ranToolsLastRound = false;
      break;
    }
    ranToolsLastRound = true;
    const resultSteps = [];
    for (const call of functionCalls) {
      const args = call.arguments && typeof call.arguments === "object" ? call.arguments : {};
      let toolOutput = { status: "error", error: "Unknown read-only tool." };
      if (call.name === "searchPublicDishes" && params.executors) {
        const matches = params.executors.searchDishes({
          keyword: typeof args.keyword === "string" ? args.keyword : void 0,
          location: typeof args.location === "string" ? args.location : void 0,
          menuType: typeof args.menuType === "string" ? args.menuType : void 0,
          isHalal: args.isHalal === true ? true : void 0,
          isVegetarian: args.isVegetarian === true ? true : void 0,
          maxPrice: typeof args.maxPrice === "number" || typeof args.maxPrice === "string" ? args.maxPrice : void 0,
          serviceBadge: typeof args.serviceBadge === "string" ? args.serviceBadge : void 0
        });
        for (const d of matches) {
          collectedDishes.set(d.id, d);
        }
        toolOutput = {
          status: "ok",
          count: matches.length,
          dishes: matches.map((d) => ({
            id: d.id,
            title: d.title,
            price: d.price,
            country: d.country,
            region: d.region,
            city: d.city,
            shopName: d.shopName,
            menuType: d.menuType,
            availableDays: d.availableDays || [],
            specialDate: d.specialDate || null,
            unitLabel: d.unitLabel || null,
            stockStatus: d.stockStatus || null,
            isHalal: d.isHalal,
            isVegetarian: d.isVegetarian,
            serviceBadges: d.serviceBadges || [],
            contactChannels: summarizeAvailableContactChannels(d.contactLinks)
          }))
        };
      } else if (call.name === "searchPublicShops" && params.executors) {
        const matches = params.executors.searchShops({
          keyword: typeof args.keyword === "string" ? args.keyword : void 0,
          location: typeof args.location === "string" ? args.location : void 0,
          openOnly: args.openOnly === true ? true : void 0,
          serviceBadge: typeof args.serviceBadge === "string" ? args.serviceBadge : void 0
        });
        for (const s of matches) {
          collectedShops.set(s.id, s);
        }
        toolOutput = {
          status: "ok",
          count: matches.length,
          shops: matches.map((s) => ({
            id: s.id,
            name: s.name,
            cuisineType: s.cuisineType,
            locationArea: s.locationArea,
            city: s.city,
            region: s.region,
            country: s.country,
            isOpen: s.isOpen,
            operatingHours: s.operatingHours,
            itemCount: s.itemCount,
            serviceBadges: s.serviceBadges || [],
            contactChannels: summarizeAvailableContactChannels(s.contactLinks)
          }))
        };
      } else if (call.name === "getBurMealOverview" && params.executors) {
        toolOutput = { status: "ok", ...params.executors.getOverview() };
      }
      resultSteps.push({
        type: "function_result",
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(toolOutput)
      });
    }
    inputSteps = [...inputSteps, ...steps, ...resultSteps];
  }
  if (ranToolsLastRound && !reply) {
    try {
      const synth = await callHelpModelWithFallback(ai, { input: inputSteps });
      reply = (synth.output_text || "").trim();
    } catch {
    }
  }
  const suggestions = {
    dishes: Array.from(collectedDishes.values()).slice(0, 6),
    shops: Array.from(collectedShops.values()).slice(0, 5)
  };
  if (!reply) {
    if (suggestions.dishes.length > 0 || suggestions.shops.length > 0) {
      reply = userLang === "my" ? "BurMeal \u1011\u1032\u1000 \u1000\u102D\u102F\u1000\u103A\u100A\u102E\u1010\u1032\u1037 \u101F\u1004\u103A\u1038\u101C\u103B\u102C\u1014\u103E\u1004\u1037\u103A \u1006\u102D\u102F\u1004\u103A\u1019\u103B\u102C\u1038\u1000\u102D\u102F \u1021\u1031\u102C\u1000\u103A\u1000 \u1000\u1010\u103A\u1019\u103B\u102C\u1038\u1010\u103D\u1004\u103A \u1014\u103E\u102D\u1015\u103A\u1000\u103C\u100A\u1037\u103A\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A\u104B" : "Here are matching options on BurMeal \u2014 tap any card below to open the shop, save a dish, or message them directly.";
    } else {
      throw Object.assign(new Error("Could not generate a helpful answer right now. Please try again."), {
        statusCode: 502,
        code: "AI_EMPTY_RESPONSE"
      });
    }
  }
  reply = ensureDietaryDisclaimer(reply, checked.text, userLang, suggestions.dishes);
  return { reply, suggestions };
}

// src/server/vercel/assistantShared.ts
import { createClient } from "@supabase/supabase-js";
import { collection as collection2, getDocs as getDocs2, query as query2, where as where2 } from "firebase/firestore";

// src/firebaseConfig.ts
var firebaseConfig = {
  apiKey: "AIzaSyDWO3qOyvvUsQ4igX1RFpqYJwblHF5zfD0",
  authDomain: "burmeal-48966.firebaseapp.com",
  projectId: "burmeal-48966",
  storageBucket: "burmeal-48966.firebasestorage.app",
  messagingSenderId: "1034717391066",
  appId: "1:1034717391066:web:e8c51b067880ad41de9de3",
  measurementId: "G-K4824DNVJV"
};

// src/server/firestoreSync.ts
import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getFirestore,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  arrayUnion,
  arrayRemove,
  collection,
  query,
  where,
  increment
} from "firebase/firestore";
var app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
var serverDb = getFirestore(app);

// src/utils/foodCategories.ts
var CULINARY_CATEGORIES = [
  "Noodles & Broth",
  "Shan & Regional Noodles",
  "Burmese Curries & Stews",
  "Rice & Biryani",
  "Rice & Main Dishes",
  "Salads & Let-Thoke",
  "Salads & Snacks",
  "Street Food & Fritters",
  "Grilled, BBQ & Roasted",
  "Stir-Fry & Wok Dishes",
  "Breakfast Specials",
  "Soups & Hot Pot",
  "Pickles, Pastes & Sides",
  "Desserts & Traditional Sweets",
  "Tea, Coffee & Beverages"
];
var GROCERY_CATEGORIES = [
  "Dry Pantry & Spices",
  "Rice, Grains & Pulses",
  "Sauces, Pastes & Oils",
  "Fresh Produce & Herbs",
  "Snacks & Dried Goods",
  "Tea, Coffee & Mixes",
  "Frozen & Meal Kits",
  "Asian Mart & Essentials"
];
var FOOD_CATEGORIES = [
  ...CULINARY_CATEGORIES,
  ...GROCERY_CATEGORIES
];
var FILTER_CATEGORIES = ["ALL", ...FOOD_CATEGORIES];

// src/utils/shopLocationHelpers.ts
var MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024;
var MAX_MENU_ITEM_IMAGE_BYTES = Math.round(1.5 * 1024 * 1024);

// src/utils/shopAssistantHelpers.ts
var MAX_ASSISTANT_UPLOAD_BYTES = 5 * 1024 * 1024;

// src/utils/smartSearch.ts
var SYNONYM_CLUSTERS = [
  ["mohinga", "mohingar", "\u1019\u102F\u1014\u1037\u103A\u101F\u1004\u103A\u1038\u1001\u102B\u1038", "catfish noodle", "fish noodle"],
  ["laphet", "lahpet", "lephat", "tea leaf", "pickled tea", "fermented tea", "\u101C\u1000\u103A\u1016\u1000\u103A"],
  ["ohn no", "ohnno", "coconut noodle", "coconut chicken", "\u1021\u102F\u1014\u103A\u1038\u1014\u102D\u102F\u1037\u1001\u1031\u102B\u1000\u103A\u1006\u103D\u1032", "\u1021\u102F\u1014\u103A\u1038\u1014\u102D\u102F\u1037"],
  ["shan", "shan noodle", "tofu nway", "\u101B\u103E\u1019\u103A\u1038\u1001\u1031\u102B\u1000\u103A\u1006\u103D\u1032", "\u101B\u103E\u1019\u103A\u1038", "\u1010\u102D\u102F\u1037\u101F\u1030\u1038\u1014\u103D\u1031\u1038"],
  ["nan gyi", "nangyi", "nan gyi thoke", "\u1014\u1014\u103A\u1038\u1000\u103C\u102E\u1038\u101E\u102F\u1015\u103A", "\u1014\u1014\u103A\u1038\u1000\u103C\u102E\u1038"],
  ["kyay oh", "kyayoh", "\u1000\u103C\u1031\u1038\u1021\u102D\u102F\u1038"],
  ["samosa", "samusa", "samossa", "\u1005\u1019\u1030\u1006\u102C"],
  ["biryani", "biriyani", "danbauk", "danpauk", "\u1012\u1036\u1015\u1031\u102B\u1000\u103A"],
  ["thoke", "thote", "thouk", "salad", "salads", "\u1021\u101E\u102F\u1015\u103A", "\u101E\u102F\u1015\u103A"],
  ["khao swe", "khauk swe", "khaoswe", "noodle", "noodles", "\u1001\u1031\u102B\u1000\u103A\u1006\u103D\u1032"],
  ["htamin", "rice", "\u1011\u1019\u1004\u103A\u1038"],
  ["hin", "curry", "curries", "stew", "stews", "\u101F\u1004\u103A\u1038"],
  ["ngapi", "ngapi chat", "ngapichat", "fish paste", "shrimp paste", "\u1004\u102B\u1038\u1015\u102D", "\u1004\u1015\u102D"],
  ["balachaung", "balachong", "crispy shrimp", "\u1018\u102C\u101C\u1001\u103B\u1031\u102C\u1004\u103A"],
  ["chin baung", "chinbaung", "roselle", "sour leaf", "\u1001\u103B\u1009\u103A\u1015\u1031\u102B\u1004\u103A"],
  ["laphet yay", "milk tea", "burmese tea", "chai", "tea", "\u101C\u1000\u103A\u1016\u1000\u103A\u101B\u100A\u103A"],
  ["coffee", "\u1000\u1031\u102C\u103A\u1016\u102E"],
  ["mont", "dessert", "desserts", "sweet", "sweets", "snack", "snacks", "\u1019\u102F\u1014\u1037\u103A", "\u1021\u1001\u103B\u102D\u102F"],
  ["vegetarian", "veg", "veggie", "vegan", "meatless", "plant based", "\u101E\u1000\u103A\u101E\u1010\u103A\u101C\u103D\u1010\u103A"],
  ["halal", "muslim friendly", "\u101F\u101C\u102C\u101C\u103A"],
  ["spicy", "chili", "chilli", "hot", "pepper", "fiery", "\u1005\u1015\u103A", "\u1004\u101B\u102F\u1010\u103A"],
  ["fish", "catfish", "seafood", "nga", "\u1004\u102B\u1038"],
  ["chicken", "poultry", "\u1000\u103C\u1000\u103A", "\u1000\u103C\u1000\u103A\u101E\u102C\u1038"],
  ["pork", "\u101D\u1000\u103A", "\u101D\u1000\u103A\u101E\u102C\u1038"],
  ["beef", "steak", "\u1021\u1019\u1032", "\u1021\u1019\u1032\u101E\u102C\u1038"],
  ["goat", "mutton", "lamb", "\u1006\u102D\u1010\u103A", "\u1006\u102D\u1010\u103A\u101E\u102C\u1038"],
  ["shrimp", "prawn", "prawns", "\u1015\u102F\u1005\u103D\u1014\u103A"],
  ["tofu", "bean curd", "\u1010\u102D\u102F\u1037\u101F\u1030\u1038"],
  ["egg", "eggs", "\u1000\u103C\u1000\u103A\u1025", "\u1018\u1032\u1025"],
  ["coconut", "\u1021\u102F\u1014\u103A\u1038"],
  ["garlic", "\u1000\u103C\u1000\u103A\u101E\u103D\u1014\u103A\u1016\u103C\u1030"],
  ["lemongrass", "lemon grass", "\u1005\u1015\u102B\u1038\u101C\u1004\u103A"],
  ["tamarind", "\u1019\u1014\u103A\u1000\u103B\u100A\u103A\u1038"],
  ["peanut", "peanuts", "groundnut", "\u1019\u103C\u1031\u1015\u1032"],
  ["sesame", "\u1014\u103E\u1019\u103A\u1038"],
  ["ginger", "\u1002\u103B\u1004\u103A\u1038"],
  ["fried", "crispy", "fritter", "fritters", "tempura", "\u1000\u103C\u1031\u102C\u103A", "\u1021\u1000\u103C\u1031\u102C\u103A"],
  ["grilled", "bbq", "barbecue", "roasted", "roast", "\u1000\u1004\u103A", "\u1021\u1000\u1004\u103A"],
  ["soup", "broth", "hot pot", "hotpot", "\u101F\u1004\u103A\u1038\u101B\u100A\u103A", "\u1005\u103D\u1015\u103A\u1015\u103C\u102F\u1010\u103A"],
  ["breakfast", "morning", "brunch", "\u1019\u1014\u1000\u103A\u1005\u102C"],
  ["grocery", "pantry", "mart", "jar", "bottle", "pack", "packaged", "\u1000\u102F\u1014\u103A\u1001\u103C\u1031\u102C\u1000\u103A"],
  ["delivery", "deliver", "\u1015\u102D\u102F\u1037\u1006\u1031\u102C\u1004\u103A"],
  ["pickup", "takeout", "takeaway"],
  ["in stock", "available", "ready"],
  ["low stock", "limited", "almost gone"],
  ["weekly", "rotating", "weekend"],
  ["special", "today special", "daily special"],
  ["regular", "permanent", "everyday", "daily"]
];
var SYNONYM_LOOKUP = /* @__PURE__ */ new Map();
var MYANMAR_CHAR_RE = /[\u1000-\u109F]/;
function normalizeSearchText(input) {
  if (!input) return "";
  return String(input).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[\u200B-\u200D\uFEFF]/g, "").toLowerCase().replace(/[^\p{L}\p{N}\u1000-\u109F\s\-"]/gu, " ").replace(/\s+/g, " ").trim();
}
var IRREGULAR_STEMS = {
  leaves: "leaf",
  loaves: "loaf",
  chillies: "chili",
  chilies: "chili",
  chilli: "chili",
  tomatoes: "tomato",
  potatoes: "potato",
  mangoes: "mango"
};
function stemWord(token) {
  if (!token || MYANMAR_CHAR_RE.test(token)) return token;
  let w = token.toLowerCase();
  if (IRREGULAR_STEMS[w]) return IRREGULAR_STEMS[w];
  if (w.length <= 3) return w;
  if (w.endsWith("ies") && w.length > 4) {
    w = `${w.slice(0, -3)}y`;
  } else if (w.endsWith("ches") || w.endsWith("shes") || w.endsWith("sses") || w.endsWith("xes")) {
    w = w.slice(0, -2);
  } else if (w.endsWith("ing") && w.length > 5) {
    w = w.slice(0, -3);
  } else if (w.endsWith("ied") && w.length > 4) {
    w = `${w.slice(0, -3)}y`;
  } else if (w.endsWith("ed") && w.length > 4 && !w.endsWith("eed")) {
    w = w.slice(0, -2);
  } else if (w.endsWith("ly") && w.length > 5) {
    w = w.slice(0, -2);
  } else if (w.endsWith("s") && w.length > 3 && !w.endsWith("ss") && !w.endsWith("us")) {
    w = w.slice(0, -1);
  }
  return IRREGULAR_STEMS[w] || w;
}
for (const cluster of SYNONYM_CLUSTERS) {
  const normalizedVariants = cluster.map((entry) => normalizeSearchText(entry)).filter(Boolean);
  for (const variant of normalizedVariants) {
    const existing = SYNONYM_LOOKUP.get(variant) || [];
    for (const peer of normalizedVariants) {
      if (peer !== variant && !existing.includes(peer)) {
        existing.push(peer);
      }
    }
    SYNONYM_LOOKUP.set(variant, existing);
    const stemmedVariant = stemWord(variant);
    if (stemmedVariant && stemmedVariant !== variant) {
      const existingStem = SYNONYM_LOOKUP.get(stemmedVariant) || [];
      for (const peer of normalizedVariants) {
        if (peer !== stemmedVariant && !existingStem.includes(peer)) {
          existingStem.push(peer);
        }
      }
      SYNONYM_LOOKUP.set(stemmedVariant, existingStem);
    }
  }
}

// src/utils/dailySpecialHelpers.ts
var DAILY_SPECIAL_TTL_MS = 48 * 60 * 60 * 1e3;
function getDailySpecialExpiryMs(post) {
  if (post.expiresAt) {
    const expMs = Date.parse(post.expiresAt);
    if (Number.isFinite(expMs)) {
      return expMs;
    }
  }
  const createdMs = Date.parse(post.createdAt);
  if (Number.isFinite(createdMs)) {
    return createdMs + DAILY_SPECIAL_TTL_MS;
  }
  return 0;
}
function isDailySpecialExpired(post, nowMs = Date.now()) {
  const expiryMs = getDailySpecialExpiryMs(post);
  if (!expiryMs) return true;
  return nowMs >= expiryMs;
}

// src/utils/weeklyMenuHelpers.ts
var WEEKLY_MENU_TTL_MS = 48 * 60 * 60 * 1e3;
function getWeeklyMenuExpiryMs(item) {
  if (!item || item.menuType !== "WEEKLY") return null;
  if (item.expiresAt) {
    const expMs = Date.parse(item.expiresAt);
    if (Number.isFinite(expMs)) {
      return expMs;
    }
  }
  if (item.createdAt) {
    const createdMs = Date.parse(item.createdAt);
    if (Number.isFinite(createdMs)) {
      return createdMs + WEEKLY_MENU_TTL_MS;
    }
  }
  return null;
}
function isWeeklyMenuItemExpired(item, nowMs = Date.now()) {
  const expiryMs = getWeeklyMenuExpiryMs(item);
  if (expiryMs === null) return false;
  return nowMs >= expiryMs;
}

// src/server/vercel/assistantShared.ts
async function readJsonBody(req) {
  if (req?.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req?.body === "string" && req.body.trim()) {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  if (typeof req?.on !== "function") return {};
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf-8").trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}
function ensurePostJson(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return false;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed. Use POST." });
    return false;
  }
  return true;
}
async function loadPublicCatalogFromFirestore() {
  const [shopsSnap, menuSnap, legacySnap, specialsSnap] = await Promise.all([
    getDocs2(query2(collection2(serverDb, "shops"), where2("status", "==", "APPROVED"))).catch(() => null),
    getDocs2(collection2(serverDb, "menu_items")).catch(() => null),
    getDocs2(collection2(serverDb, "items")).catch(() => null),
    getDocs2(collection2(serverDb, "daily_special_posts")).catch(() => null)
  ]);
  const approvedShopIds = /* @__PURE__ */ new Set();
  const shopNameMap = /* @__PURE__ */ new Map();
  const shopMetaMap = /* @__PURE__ */ new Map();
  const shops = [];
  shopsSnap?.forEach((d) => {
    const s = d.data() || {};
    const id = d.id;
    approvedShopIds.add(id);
    shopNameMap.set(id, String(s.name || ""));
    const serviceBadges = normalizeShopServiceBadges(s.serviceBadges ?? s.service_badges);
    const contactLinks = {
      whatsappPhone: typeof (s.whatsappPhone || s.whatsapp_phone) === "string" ? s.whatsappPhone || s.whatsapp_phone : void 0,
      viberPhone: typeof (s.viberPhone || s.viber_phone) === "string" ? s.viberPhone || s.viber_phone : void 0,
      lineId: typeof (s.lineId || s.line_id) === "string" ? s.lineId || s.line_id : void 0,
      facebookUrl: typeof (s.facebookUrl || s.facebook_url) === "string" ? s.facebookUrl || s.facebook_url : void 0,
      phoneNumber: typeof (s.phoneNumber || s.phone_number) === "string" ? s.phoneNumber || s.phone_number : void 0
    };
    shopMetaMap.set(id, { serviceBadges, contactLinks });
    shops.push({
      id,
      name: String(s.name || ""),
      bio: String(s.bio || "").slice(0, 180),
      cuisineType: String(s.cuisineType || s.cuisine_type || "Burmese Cuisine"),
      locationArea: String(s.locationArea || s.location_area || ""),
      city: String(s.city || ""),
      region: String(s.region || ""),
      country: String(s.country || ""),
      isOpen: s.isOpen !== void 0 ? Boolean(s.isOpen) : true,
      operatingHours: String(s.operatingHours || s.operating_hours || ""),
      avatarImage: String(s.profileImageUrl || s.avatarImage || ""),
      itemCount: typeof s.itemCount === "number" ? s.itemCount : 0,
      serviceBadges,
      contactLinks
    });
  });
  const mergedDishes = /* @__PURE__ */ new Map();
  legacySnap?.forEach((d) => mergedDishes.set(d.id, { id: d.id, ...d.data() }));
  menuSnap?.forEach((d) => mergedDishes.set(d.id, { id: d.id, ...d.data() }));
  const dishes = [];
  for (const r of mergedDishes.values()) {
    const shopId = String(r.shopId || r.shop_id || "");
    if (!approvedShopIds.has(shopId)) continue;
    const menuType = r.menuType || r.menu_type || "PERMANENT";
    if (isWeeklyMenuItemExpired({
      menuType,
      createdAt: r.createdAt || r.created_at,
      expiresAt: r.expiresAt || r.expires_at || void 0
    })) {
      continue;
    }
    const meta = shopMetaMap.get(shopId);
    dishes.push({
      id: String(r.id),
      shopId,
      shopName: String(r.shopName || shopNameMap.get(shopId) || ""),
      title: String(r.title || ""),
      description: String(r.description || "").slice(0, 180),
      category: String(r.category || ""),
      menuType,
      price: Number(r.price) || 0,
      image: String(r.image || ""),
      isHalal: Boolean(r.isHalal ?? r.is_halal),
      isVegetarian: Boolean(r.isVegetarian ?? r.is_vegetarian),
      city: String(r.shopCity || r.city || ""),
      region: String(r.shopRegion || r.region || ""),
      country: String(r.shopCountry || r.country || ""),
      stockStatus: r.stockStatus || r.stock_status || null,
      availableDays: Array.isArray(r.availableDays) ? r.availableDays.filter((v) => typeof v === "string") : null,
      specialDate: r.specialDate || r.special_date || null,
      unitLabel: r.unitLabel || r.unit_label || null,
      serviceBadges: meta?.serviceBadges || [],
      contactLinks: meta?.contactLinks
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

// src/server/vercel/help.ts
var rateLimiter = createSlidingWindowRateLimiter(
  PUBLIC_HELP_RATE_LIMIT_MAX,
  PUBLIC_HELP_RATE_LIMIT_WINDOW_MS
);
async function handler(req, res) {
  if (!ensurePostJson(req, res)) return;
  try {
    const fwd = req.headers?.["x-forwarded-for"];
    const clientIp = (typeof fwd === "string" ? fwd.split(",")[0].trim() : "") || req.socket?.remoteAddress || "unknown";
    const limit = rateLimiter.check(clientIp);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSeconds));
      return res.status(429).json({
        error: `Too many questions sent too quickly. Please wait ${limit.retryAfterSeconds} seconds and try again.`,
        code: "RATE_LIMITED"
      });
    }
    const body = await readJsonBody(req);
    const { message, history } = body || {};
    let cachedCatalog = null;
    const ensureCatalog = async () => {
      if (!cachedCatalog) cachedCatalog = await loadPublicCatalogFromFirestore();
      return cachedCatalog;
    };
    const catalog = await ensureCatalog();
    const result = await runPublicHelpTurn({
      message,
      history,
      executors: {
        searchDishes: (filters) => filterAndRankPublicDishes(catalog.dishes, filters, 6),
        searchShops: (filters) => filterAndRankPublicShops(catalog.shops, filters, 5),
        getOverview: () => {
          const locationCounts = /* @__PURE__ */ new Map();
          for (const s of catalog.shops) {
            const label = [s.city, s.country].filter(Boolean).join(", ");
            if (label) locationCounts.set(label, (locationCounts.get(label) || 0) + 1);
          }
          const topLocations = Array.from(locationCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label]) => label);
          return {
            totalShops: catalog.shops.length,
            openShops: catalog.shops.filter((s) => s.isOpen).length,
            totalItems: catalog.dishes.length,
            activeDailySpecials: catalog.activeDailySpecials,
            topLocations
          };
        }
      }
    });
    return res.status(200).json({
      success: true,
      reply: result.reply,
      suggestions: result.suggestions
    });
  } catch (err) {
    console.error("Vercel Public Help error:", err);
    const status = typeof err?.statusCode === "number" ? err.statusCode : typeof err?.status === "number" ? err.status : 500;
    const safeStatus = status >= 400 && status < 600 ? status : 500;
    const code = typeof err?.code === "string" && err.code ? err.code : safeStatus === 429 ? "RATE_LIMITED" : safeStatus === 400 ? "INVALID_REQUEST" : safeStatus === 503 ? "AI_UNAVAILABLE" : "HELP_ERROR";
    const message = safeStatus === 429 ? "Help assistant is busy right now. Please wait a moment and try again." : safeStatus === 503 ? "Live AI help is temporarily unavailable. Please try again shortly." : err?.message || "Unable to answer right now. Please try again shortly.";
    return res.status(safeStatus).json({ error: message, code });
  }
}
export {
  handler as default
};
