// src/server/vercel/chat.ts
import crypto2 from "crypto";
import { collection as collection3, getDocs as getDocs3, query as query3, where as where3 } from "firebase/firestore";

// src/server/shopAssistant.ts
import { GoogleGenAI } from "@google/genai";

// src/utils/foodCategories.ts
var DEFAULT_FOOD_CATEGORY = "Noodles & Broth";
var DEFAULT_GROCERY_CATEGORY = "Dry Pantry & Spices";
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
function normalizeExternalImageUrl(raw) {
  if (typeof raw !== "string") return "";
  let trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith('"') && trimmed.endsWith('"') || trimmed.startsWith("'") && trimmed.endsWith("'")) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  if (!trimmed) return "";
  if (/^(javascript|vbscript|file):/i.test(trimmed)) {
    return "";
  }
  if (trimmed.startsWith("//")) {
    trimmed = `https:${trimmed}`;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (host.includes("google.") && (parsed.pathname === "/imgres" || parsed.pathname === "/url")) {
        const inner = parsed.searchParams.get("imgurl") || parsed.searchParams.get("url") || parsed.searchParams.get("q");
        if (inner && /^https?:\/\//i.test(inner.trim())) {
          return inner.trim();
        }
      }
      if (parsed.pathname === "/_next/image") {
        const inner = parsed.searchParams.get("url");
        if (inner && /^https?:\/\//i.test(inner.trim())) {
          return inner.trim();
        }
      }
    } catch {
    }
  }
  return trimmed;
}
function isPublicHttpUrl(url) {
  const clean = normalizeExternalImageUrl(url);
  return /^https?:\/\//i.test(clean);
}
var MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024;
var MAX_MENU_ITEM_IMAGE_BYTES = Math.round(1.5 * 1024 * 1024);

// src/utils/shopAssistantHelpers.ts
var ALLOWED_STOCK_STATUSES = [
  "IN_STOCK",
  "LOW_STOCK",
  "OUT_OF_STOCK"
];
var MAX_STRING_LEN = 1200;
var MAX_HISTORY_MESSAGES = 12;
var MAX_HISTORY_TEXT_LEN = 1500;
function cleanTrimmedString(value, maxLen = MAX_STRING_LEN) {
  if (typeof value !== "string") return void 0;
  const trimmed = value.trim();
  if (!trimmed) return void 0;
  return trimmed.slice(0, maxLen);
}
function validateShopAssistantImageUrl(rawUrl) {
  if (typeof rawUrl !== "string") return void 0;
  const trimmed = rawUrl.trim();
  if (!trimmed) return void 0;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return void 0;
  const normalized = normalizeExternalImageUrl(trimmed);
  if (!normalized || !isPublicHttpUrl(normalized)) return void 0;
  return normalized.slice(0, 1e3);
}
function normalizeCategoryInput(rawCategory, menuType) {
  const fallback = menuType === "GROCERY" ? DEFAULT_GROCERY_CATEGORY : DEFAULT_FOOD_CATEGORY;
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
function normalizeMenuTypeInput(raw) {
  if (typeof raw !== "string") return "PERMANENT";
  const trimmed = raw.trim();
  const upper = trimmed.toUpperCase();
  if (upper === "WEEKLY" || trimmed.includes("\u1021\u1015\u1010\u103A\u1005\u1009\u103A")) return "WEEKLY";
  if (upper === "SPECIAL" || upper === "DAILY" || trimmed.includes("\u1021\u1011\u1030\u1038") || trimmed.includes("\u1014\u1031\u1037\u1005\u1009\u103A")) return "SPECIAL";
  if (upper === "GROCERY" || trimmed.includes("\u1000\u102F\u1014\u103A\u1001\u103C\u1031\u102C\u1000\u103A")) return "GROCERY";
  if (upper === "REGULAR" || upper === "PERMANENT" || trimmed.includes("\u1015\u102F\u1036\u1019\u103E\u1014\u103A")) return "PERMANENT";
  return "PERMANENT";
}
var MAX_ASSISTANT_UPLOAD_BYTES = 5 * 1024 * 1024;
function normalizeSupabaseOriginUrl(rawUrl) {
  if (typeof rawUrl !== "string") return null;
  let cleaned = rawUrl.trim();
  if (!cleaned) return null;
  if (cleaned.startsWith('"') && cleaned.endsWith('"') || cleaned.startsWith("'") && cleaned.endsWith("'")) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (!cleaned) return null;
  if (!/^https?:\/\//i.test(cleaned)) return null;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (!parsed.hostname) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}
function normalizeAvailableDays(raw) {
  if (!Array.isArray(raw)) return null;
  const dayLookup = /* @__PURE__ */ new Map([
    ["mon", "Mon"],
    ["monday", "Mon"],
    ["\u1010\u1014\u1004\u103A\u1039\u101C\u102C", "Mon"],
    ["tue", "Tue"],
    ["tuesday", "Tue"],
    ["\u1021\u1004\u103A\u1039\u1002\u102B", "Tue"],
    ["wed", "Wed"],
    ["wednesday", "Wed"],
    ["\u1017\u102F\u1012\u1039\u1013\u101F\u1030\u1038", "Wed"],
    ["thu", "Thu"],
    ["thursday", "Thu"],
    ["\u1000\u103C\u102C\u101E\u1015\u1010\u1031\u1038", "Thu"],
    ["fri", "Fri"],
    ["friday", "Fri"],
    ["\u101E\u1031\u102C\u1000\u103C\u102C", "Fri"],
    ["sat", "Sat"],
    ["saturday", "Sat"],
    ["\u1005\u1014\u1031", "Sat"],
    ["sun", "Sun"],
    ["sunday", "Sun"],
    ["\u1010\u1014\u1004\u103A\u1039\u1002\u1014\u103D\u1031", "Sun"]
  ]);
  const out = /* @__PURE__ */ new Set();
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const key = entry.trim().toLowerCase();
    const matched = dayLookup.get(key);
    if (matched) out.add(matched);
  }
  return out.size > 0 ? Array.from(out) : null;
}
function normalizeSafeExternalLink(raw) {
  const value = cleanTrimmedString(raw, 400);
  if (!value) return void 0;
  if (/^(javascript|data|vbscript|file):/i.test(value)) return void 0;
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  return isPublicHttpUrl(withScheme) ? withScheme : void 0;
}
function sanitizeShopUpdateArgs(raw) {
  if (!raw || typeof raw !== "object") return {};
  const updates = {};
  const strFields = [
    "name",
    "bio",
    "operatingHours",
    "phoneNumber",
    "address",
    "cuisineType",
    "locationArea",
    "whatsappPhone",
    "viberPhone",
    "lineId",
    "city",
    "region",
    "country"
  ];
  for (const field of strFields) {
    const cleaned = cleanTrimmedString(raw[field], field === "bio" ? 800 : 200);
    if (cleaned !== void 0) {
      updates[field] = cleaned;
    }
  }
  if (typeof raw.isOpen === "boolean") {
    updates.isOpen = raw.isOpen;
  }
  const facebookUrl = normalizeSafeExternalLink(raw.facebookUrl);
  if (facebookUrl !== void 0) updates.facebookUrl = facebookUrl;
  const website = normalizeSafeExternalLink(raw.website);
  if (website !== void 0) updates.website = website;
  return updates;
}
function convertBurmeseDigitsToAscii(raw) {
  return raw.replace(/[\u1040-\u1049]/g, (ch) => String(ch.charCodeAt(0) - 4160));
}
function parseAssistantPrice(raw) {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  if (typeof raw !== "string") return NaN;
  const ascii = convertBurmeseDigitsToAscii(raw).replace(/,/g, "");
  const cleaned = ascii.replace(/[^\d.-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === ".") return NaN;
  return Number(cleaned);
}
function isTrustedSupabaseAssetUrl(rawUrl, configuredSupabaseUrl, bucketName) {
  const safe = validateShopAssistantImageUrl(rawUrl);
  const baseOrigin = normalizeSupabaseOriginUrl(configuredSupabaseUrl);
  if (!safe || !baseOrigin) return false;
  try {
    const assetParsed = new URL(safe);
    const baseParsed = new URL(baseOrigin);
    if (assetParsed.protocol !== "https:" || assetParsed.hostname !== baseParsed.hostname) {
      return false;
    }
    const prefix = `/storage/v1/object/public/${bucketName}/`;
    return assetParsed.pathname.startsWith(prefix);
  } catch {
    return false;
  }
}
function sanitizeMenuItemAddArgs(raw, attachedImageUrl) {
  if (!raw || typeof raw !== "object") {
    return { valid: false, error: "Missing menu item details." };
  }
  const title = cleanTrimmedString(raw.title, 120);
  if (!title) {
    return { valid: false, error: "Menu item title is required." };
  }
  const rawPrice = parseAssistantPrice(raw.price);
  if (!Number.isFinite(rawPrice) || rawPrice < 0) {
    return { valid: false, error: "Please provide a valid non-negative price for this menu item." };
  }
  const menuType = normalizeMenuTypeInput(raw.menuType);
  const category = normalizeCategoryInput(raw.category, menuType);
  const description = cleanTrimmedString(raw.description, 800) || "";
  const availableDays = normalizeAvailableDays(raw.availableDays);
  const isHalal = Boolean(raw.isHalal);
  const isVegetarian = Boolean(raw.isVegetarian);
  const safeAttached = validateShopAssistantImageUrl(attachedImageUrl);
  const safeArgImage = validateShopAssistantImageUrl(raw.image);
  const image = safeAttached || safeArgImage || "";
  const unitLabel = cleanTrimmedString(raw.unitLabel, 60) || null;
  let stockStatus = null;
  if (typeof raw.stockStatus === "string") {
    const upper = raw.stockStatus.trim().toUpperCase();
    if (ALLOWED_STOCK_STATUSES.includes(upper)) {
      stockStatus = upper;
    }
  } else if (menuType === "GROCERY") {
    stockStatus = "IN_STOCK";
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
      specialDate
    }
  };
}
function sanitizeMenuItemUpdateArgs(raw, attachedImageUrl) {
  if (!raw || typeof raw !== "object") return {};
  const updates = {};
  const title = cleanTrimmedString(raw.title, 120);
  if (title !== void 0) updates.title = title;
  const description = typeof raw.description === "string" ? raw.description.trim().slice(0, 800) : void 0;
  if (description !== void 0 && (description.length > 0 || raw.clearDescription === true)) {
    updates.description = description;
  }
  if (raw.price !== void 0 && raw.price !== null && raw.price !== "") {
    const parsedPrice = parseAssistantPrice(raw.price);
    if (Number.isFinite(parsedPrice) && parsedPrice >= 0) {
      updates.price = Math.round(parsedPrice * 100) / 100;
    }
  }
  let nextMenuType;
  if (raw.menuType !== void 0 && raw.menuType !== null && String(raw.menuType).trim()) {
    nextMenuType = normalizeMenuTypeInput(raw.menuType);
    updates.menuType = nextMenuType;
  }
  if (raw.category !== void 0 && raw.category !== null && String(raw.category).trim()) {
    updates.category = normalizeCategoryInput(raw.category, nextMenuType || "PERMANENT");
  }
  if (Array.isArray(raw.availableDays)) {
    if (raw.availableDays.length === 0) {
      updates.availableDays = null;
    } else {
      const days = normalizeAvailableDays(raw.availableDays);
      if (days) updates.availableDays = days;
    }
  }
  if (typeof raw.isHalal === "boolean") updates.isHalal = raw.isHalal;
  if (typeof raw.isVegetarian === "boolean") updates.isVegetarian = raw.isVegetarian;
  if (typeof raw.unitLabel === "string") {
    const unitLabel = cleanTrimmedString(raw.unitLabel, 60);
    if (unitLabel !== void 0) updates.unitLabel = unitLabel;
  }
  if (typeof raw.stockStatus === "string") {
    const upper = raw.stockStatus.trim().toUpperCase();
    if (ALLOWED_STOCK_STATUSES.includes(upper)) {
      updates.stockStatus = upper;
    }
  }
  if (typeof raw.specialDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.specialDate.trim())) {
    updates.specialDate = raw.specialDate.trim();
  }
  const safeImage = validateShopAssistantImageUrl(attachedImageUrl) || validateShopAssistantImageUrl(raw.image);
  if (safeImage) {
    updates.image = safeImage;
  }
  return updates;
}
function matchShopMenuItemByNameOrId(items, queryName, itemId) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const cleanId = typeof itemId === "string" ? itemId.trim() : "";
  if (cleanId) {
    const byId = items.find((item) => item.id === cleanId);
    if (byId) return byId;
  }
  const cleanQuery = typeof queryName === "string" ? queryName.trim().normalize("NFC").toLowerCase() : "";
  if (!cleanQuery) return null;
  const exact = items.find(
    (item) => (item.title || "").trim().normalize("NFC").toLowerCase() === cleanQuery
  );
  if (exact) return exact;
  const contains = items.find((item) => {
    const normalizedTitle = (item.title || "").trim().normalize("NFC").toLowerCase();
    return normalizedTitle.includes(cleanQuery) || cleanQuery.includes(normalizedTitle);
  });
  return contains || null;
}
function normalizeAssistantChatHistory(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const entry of raw.slice(-MAX_HISTORY_MESSAGES)) {
    if (!entry || typeof entry !== "object") continue;
    const role = entry.role;
    const text = cleanTrimmedString(entry.text, MAX_HISTORY_TEXT_LEN);
    if (role !== "user" && role !== "assistant" || !text) continue;
    const imageUrl = validateShopAssistantImageUrl(entry.imageUrl);
    out.push({ role, text, ...imageUrl ? { imageUrl } : {} });
  }
  return out;
}
function computeShopInsights(shop, items, followerCount = 0, activeDailySpecialCount = 0) {
  const checks = [
    { ok: Boolean(shop.bio && shop.bio.trim().length >= 12), label: "Shop bio / story" },
    { ok: Boolean(shop.operatingHours && shop.operatingHours.trim()), label: "Opening hours" },
    {
      ok: Boolean(
        shop.whatsappPhone && shop.whatsappPhone.trim() || shop.viberPhone && shop.viberPhone.trim() || shop.lineId && shop.lineId.trim() || shop.phoneNumber && shop.phoneNumber.trim() || shop.facebookUrl && shop.facebookUrl.trim()
      ),
      label: "Direct contact link (Phone/WhatsApp/Viber/LINE/Facebook)"
    },
    {
      ok: Boolean(
        shop.address && shop.address.trim() || shop.locationArea && shop.locationArea.trim()
      ),
      label: "Address or neighborhood"
    },
    {
      ok: typeof shop.latitude === "number" && typeof shop.longitude === "number" && Number.isFinite(shop.latitude) && Number.isFinite(shop.longitude),
      label: "GPS map pin"
    },
    {
      ok: Boolean(
        shop.profileImageUrl && shop.profileImageUrl.trim() || shop.avatarImage && shop.avatarImage.trim() && !shop.avatarImage.includes("ui-avatars.com")
      ),
      label: "Shop profile photo"
    },
    {
      ok: Boolean(shop.coverImage && shop.coverImage.trim()),
      label: "Shop cover banner"
    },
    {
      ok: items.length > 0,
      label: "At least 1 menu item"
    }
  ];
  const passed = checks.filter((c) => c.ok).length;
  const completenessScore = Math.round(passed / checks.length * 100);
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
    if (item.stockStatus === "LOW_STOCK" || item.stockStatus === "OUT_OF_STOCK") {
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
    activeDailySpecialCount: Math.max(0, Math.floor(activeDailySpecialCount || 0))
  };
}
var MAX_BULK_UPDATE_ITEMS = 25;
function sanitizeBulkUpdateArgs(raw) {
  if (!raw || typeof raw !== "object") {
    return { valid: false, error: "Missing bulk update parameters." };
  }
  const data = {};
  if (typeof raw.targetMenuType === "string" && raw.targetMenuType.trim()) {
    data.targetMenuType = normalizeMenuTypeInput(raw.targetMenuType);
  }
  if (typeof raw.targetCategory === "string" && raw.targetCategory.trim()) {
    data.targetCategory = raw.targetCategory.trim().slice(0, 100);
  }
  if (Array.isArray(raw.itemIds)) {
    const ids = Array.from(
      new Set(
        raw.itemIds.filter((v) => typeof v === "string" && v.trim().length > 0).map((v) => v.trim())
      )
    ).slice(0, MAX_BULK_UPDATE_ITEMS);
    if (ids.length > 0) data.itemIds = ids;
  }
  if (raw.percentDelta !== void 0 && raw.percentDelta !== null && raw.percentDelta !== "") {
    const pct = parseAssistantPrice(raw.percentDelta);
    if (!Number.isFinite(pct) || pct < -80 || pct > 200) {
      return { valid: false, error: "percentDelta must be between -80 and +200." };
    }
    if (pct !== 0) data.percentDelta = pct;
  }
  if (raw.fixedDelta !== void 0 && raw.fixedDelta !== null && raw.fixedDelta !== "") {
    const delta = parseAssistantPrice(raw.fixedDelta);
    if (!Number.isFinite(delta) || Math.abs(delta) > 1e6) {
      return { valid: false, error: "fixedDelta is out of allowed range." };
    }
    if (delta !== 0) data.fixedDelta = delta;
  }
  if (Array.isArray(raw.availableDays)) {
    data.availableDays = raw.availableDays.length === 0 ? null : normalizeAvailableDays(raw.availableDays);
  }
  if (typeof raw.stockStatus === "string") {
    const upper = raw.stockStatus.trim().toUpperCase();
    if (ALLOWED_STOCK_STATUSES.includes(upper)) {
      data.stockStatus = upper;
    }
  }
  if (typeof raw.isHalal === "boolean") data.isHalal = raw.isHalal;
  if (typeof raw.isVegetarian === "boolean") data.isVegetarian = raw.isVegetarian;
  const hasMutation = data.percentDelta !== void 0 || data.fixedDelta !== void 0 || data.availableDays !== void 0 || data.stockStatus !== void 0 || data.isHalal !== void 0 || data.isVegetarian !== void 0;
  if (!hasMutation) {
    return { valid: false, error: "Specify at least one change (price delta, stock status, available days, or dietary tag)." };
  }
  return { valid: true, data };
}
function computeBulkPriceValue(currentPrice, percentDelta, fixedDelta) {
  let next = Number.isFinite(currentPrice) ? currentPrice : 0;
  if (percentDelta !== void 0 && Number.isFinite(percentDelta)) {
    next = next * (1 + percentDelta / 100);
  }
  if (fixedDelta !== void 0 && Number.isFinite(fixedDelta)) {
    next = next + fixedDelta;
  }
  return Math.max(0, Math.round(next * 100) / 100);
}

// src/utils/shopAssistantKnowledge.ts
var BURMEAL_ASSISTANT_NAME = "BurMeal Help";
var ASSISTANT_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
var ASSISTANT_UPLOAD_MAX_MB_LABEL = "5 MB";
var ASSISTANT_UPLOAD_FORMATS_LABEL = "JPEG, PNG, WebP, or GIF";
var BURMEAL_CULINARY_TAXONOMY = [
  {
    terms: ["mohinga", "mote hin khar", "\u1019\u102F\u1014\u1037\u103A\u101F\u1004\u103A\u1038\u1001\u102B\u1038", "catfish", "banana stem"],
    canonicalEn: "Mohinga",
    canonicalMy: "\u1019\u102F\u1014\u1037\u103A\u101F\u1004\u103A\u1038\u1001\u102B\u1038",
    recommendedCategory: "Noodles & Broth",
    typicalMenuType: "WEEKLY",
    dietaryNotes: "Traditionally catfish & fish-sauce broth; usually not vegetarian unless explicitly made with mushroom/soy broth."
  },
  {
    terms: ["ohn no khao swe", "coconut noodle", "\u1021\u102F\u1014\u103A\u1038\u1014\u102D\u102F\u1037\u1001\u1031\u102B\u1000\u103A\u1006\u103D\u1032", "ohno"],
    canonicalEn: "Ohn No Khao Swe",
    canonicalMy: "\u1021\u102F\u1014\u103A\u1038\u1014\u102D\u102F\u1037\u1001\u1031\u102B\u1000\u103A\u1006\u103D\u1032",
    recommendedCategory: "Noodles & Broth",
    typicalMenuType: "WEEKLY",
    dietaryNotes: "Coconut chicken broth; can be Halal if Halal chicken is used."
  },
  {
    terms: ["shan noodle", "shan khao swe", "\u101B\u103E\u1019\u103A\u1038\u1001\u1031\u102B\u1000\u103A\u1006\u103D\u1032", "tofu nway", "\u1010\u102D\u102F\u101F\u1030\u1038\u1014\u103D\u1031\u1038"],
    canonicalEn: "Shan Noodles / Tofu Nway",
    canonicalMy: "\u101B\u103E\u1019\u103A\u1038\u1001\u1031\u102B\u1000\u103A\u1006\u103D\u1032 / \u1010\u102D\u102F\u101F\u1030\u1038\u1014\u103D\u1031\u1038",
    recommendedCategory: "Shan & Regional Noodles",
    typicalMenuType: "PERMANENT",
    dietaryNotes: "Ask whether chicken, pork, or vegetarian/vegan chickpea tofu topping is used; contains peanuts/sesame."
  },
  {
    terms: ["nan gyi", "nangyi", "\u1014\u1014\u103A\u1038\u1000\u103C\u102E\u1038\u101E\u102F\u1015\u103A", "nan gyi thoke"],
    canonicalEn: "Nan Gyi Thoke",
    canonicalMy: "\u1014\u1014\u103A\u1038\u1000\u103C\u102E\u1038\u101E\u102F\u1015\u103A",
    recommendedCategory: "Noodles & Broth",
    typicalMenuType: "PERMANENT",
    dietaryNotes: "Thick rice noodle chicken curry salad with roasted chickpea powder and hard-boiled egg."
  },
  {
    terms: ["laphet", "lahpet", "tea leaf", "\u101C\u1000\u103A\u1016\u1000\u103A\u101E\u102F\u1015\u103A", "\u101C\u1000\u103A\u1016\u1000\u103A"],
    canonicalEn: "Tea Leaf Salad (Laphet Thoke)",
    canonicalMy: "\u101C\u1000\u103A\u1016\u1000\u103A\u101E\u102F\u1015\u103A",
    recommendedCategory: "Salads & Let-Thoke",
    typicalMenuType: "PERMANENT",
    dietaryNotes: "Usually Vegetarian if no dried shrimp/fish sauce; contains peanuts, sesame & fried beans/garlic."
  },
  {
    terms: ["gyin thoke", "ginger salad", "\u1001\u103B\u1004\u103A\u1038\u101E\u102F\u1015\u103A", "myin khwar", "pennywort", "samusa thoke"],
    canonicalEn: "Burmese Salad",
    canonicalMy: "\u1021\u101E\u102F\u1015\u103A\u1005\u102F\u1036",
    recommendedCategory: "Salads & Let-Thoke",
    typicalMenuType: "PERMANENT",
    dietaryNotes: "Confirm whether dried shrimp powder or fish sauce is excluded for vegetarian guests."
  },
  {
    terms: ["danbauk", "biryani", "\u1012\u1036\u1015\u1031\u102B\u1000\u103A", "curry", "\u101F\u1004\u103A\u1038", "rice", "htamin", "wet thar", "kyet thar"],
    canonicalEn: "Burmese Rice & Curry / Biryani",
    canonicalMy: "\u1011\u1019\u1004\u103A\u1038\u1014\u103E\u1004\u1037\u103A\u101F\u1004\u103A\u1038 / \u1012\u1036\u1015\u1031\u102B\u1000\u103A",
    recommendedCategory: "Burmese Curries & Stews",
    typicalMenuType: "PERMANENT",
    dietaryNotes: "Important to confirm Halal certification for chicken/beef/mutton curries and Danbauk."
  },
  {
    terms: ["samosa", "\u1005\u1019\u1030\u1006\u102C", "bu thee kyaw", "\u1018\u1030\u1038\u101E\u102E\u1038\u1000\u103C\u1031\u102C\u103A", "spring roll", "\u1000\u1031\u102C\u103A\u1015\u103C\u1014\u1037\u103A", "mont", "\u1019\u102F\u1014\u1037\u103A", "shwe yin aye", "falooda"],
    canonicalEn: "Burmese Snacks & Desserts",
    canonicalMy: "\u1021\u1000\u103C\u1031\u102C\u103A\u1014\u103E\u1004\u1037\u103A \u1019\u102F\u1014\u1037\u103A\u1021\u1019\u103B\u102D\u102F\u1038\u1019\u103B\u102D\u102F\u1038",
    recommendedCategory: "Street Food & Fritters",
    typicalMenuType: "PERMANENT",
    dietaryNotes: "Vegetable samosas & fried gourd are often vegetarian/Halal when fried in plant oil."
  },
  {
    terms: ["milk tea", "laphet yay", "\u101C\u1000\u103A\u1016\u1000\u103A\u101B\u100A\u103A", "coffee", "\u1000\u1031\u102C\u103A\u1016\u102E", "tamarind", "juice"],
    canonicalEn: "Burmese Milk Tea & Drinks",
    canonicalMy: "\u101C\u1000\u103A\u1016\u1000\u103A\u101B\u100A\u103A\u1014\u103E\u1004\u1037\u103A \u101E\u1031\u102C\u1000\u103A\u1005\u101B\u102C",
    recommendedCategory: "Tea, Coffee & Beverages",
    typicalMenuType: "PERMANENT",
    dietaryNotes: "Condensed/evaporated milk tea is vegetarian (not vegan unless plant milk)."
  },
  {
    terms: ["balachaung", "\u1017\u102C\u101C\u1001\u103B\u1031\u102C\u1004\u103A", "ngapi", "\u1004\u102B\u1038\u1015\u102D", "bottle", "pack", "jar", "frozen", "dried fish", "pickled tea", "grocery", "\u1000\u102F\u1014\u103A\u1001\u103C\u1031\u102C\u1000\u103A"],
    canonicalEn: "Burmese Grocery / Pantry Item",
    canonicalMy: "\u1019\u103C\u1014\u103A\u1019\u102C\u1000\u102F\u1014\u103A\u1001\u103C\u1031\u102C\u1000\u103A\u1015\u1005\u1039\u1005\u100A\u103A\u1038",
    recommendedCategory: "Dry Pantry & Spices",
    typicalMenuType: "GROCERY",
    dietaryNotes: 'For GROCERY items always specify unitLabel (e.g., "250g jar", "1 pack") and stockStatus.'
  },
  {
    terms: ["bento", "lunch box", "\u1011\u1019\u1004\u103A\u1038\u1018\u1030\u1038", "platter", "tray", "catering", "\u1015\u103D\u1032"],
    canonicalEn: "Bento / Catering Tray",
    canonicalMy: "\u1011\u1019\u1004\u103A\u1038\u1018\u1030\u1038 / \u1015\u102B\u1010\u102E\u1015\u103D\u1032\u1021\u1005\u102E\u1021\u1005\u1009\u103A",
    recommendedCategory: "Rice & Main Dishes",
    typicalMenuType: "PERMANENT",
    dietaryNotes: "Specify serving count or box contents and pre-order notice if needed."
  }
];
var BURMEAL_PLATFORM_KNOWLEDGE_SLICES = [
  {
    id: "add_item_completeness",
    tags: ["add", "new", "create", "post", "dish", "item", "menu", "upload", "photo", "image", "\u1011\u100A\u1037\u103A", "\u1021\u101E\u1005\u103A", "\u1019\u102E\u1014\u1030\u1038", "\u1013\u102C\u1010\u103A\u1015\u102F\u1036"],
    title: "Adding Menu Items \u2014 Completeness & Photo Policy",
    content: [
      "Before calling addMenuItem for a NEW dish, gather complete information instead of guessing missing details:",
      "1) Dish/Item Title & realistic numeric Price (matching the shop country currency).",
      '2) Menu Type: PERMANENT (Regular Menu), WEEKLY (requires availableDays like Sat/Sun, auto-expires 48h, max 5 Free / 25 Pro active), SPECIAL (One-Day Special, requires specialDate YYYY-MM-DD), or GROCERY (requires unitLabel like "250g pack" and stockStatus: IN_STOCK/LOW_STOCK/OUT_OF_STOCK).',
      `3) Category from BurMeal categories (${FOOD_CATEGORIES.join(", ")}).`,
      "4) Short appetizing Description (key ingredients, flavor, portion size).",
      "5) Explicit Dietary confirmation: ask whether the dish is Halal and/or Vegetarian rather than assuming.",
      `6) Dish Photo: MUST ask the owner to attach a dish photo using the image button below (limit: under ${ASSISTANT_UPLOAD_MAX_MB_LABEL}, ${ASSISTANT_UPLOAD_FORMATS_LABEL}; phone photos are auto-compressed) BEFORE saving \u2014 ONLY call addMenuItem with allowNoImage=true if the owner explicitly chooses to save without a photo.`
    ].join("\n")
  },
  {
    id: "shop_info_completeness",
    tags: ["shop", "profile", "info", "hours", "open", "close", "address", "area", "city", "region", "country", "phone", "whatsapp", "viber", "line", "facebook", "bio", "location", "gps", "\u1006\u102D\u102F\u1004\u103A", "\u1016\u103D\u1004\u1037\u103A\u1001\u103B\u102D\u1014\u103A", "\u101C\u102D\u1015\u103A\u1005\u102C", "\u1016\u102F\u1014\u103A\u1038"],
    title: "Shop Info Completeness & Follow-Up Rules",
    content: [
      'When the owner asks to update Shop Info (or asks vaguely like "update my shop" / "change hours" / "edit location"):',
      "- Never save half-specified edits (e.g., opening time without closing time, short 1-word bio, partial phone number < 7 digits). Ask clear follow-up questions first.",
      "- Check essential Shop Profile fields: Shop Name, Bio/Story (12+ chars), Opening Hours (days + open\u2013close times), Open/Closed status, City/Region/Country, Street Address or Neighborhood/Area, Direct Contact (Phone, WhatsApp, Viber, LINE, or Facebook), Service Badges, Profile Photo & Cover Banner.",
      `- Note on Shop Profile/Cover Photos: Assistant chat only attaches dish/special photos; to update Shop Profile Avatar or Cover Banner, guide the owner to Shop Settings (images must also be under ${ASSISTANT_UPLOAD_MAX_MB_LABEL}, ${ASSISTANT_UPLOAD_FORMATS_LABEL}).`,
      "- Even after applying a valid shop edit, review remaining missing Shop Info fields and ask 1\u20132 concise follow-up questions if important customer fields are still blank."
    ].join("\n")
  },
  {
    id: "weekly_special_rules",
    tags: ["weekly", "special", "48h", "daily", "schedule", "day", "expire", "\u1021\u1015\u1010\u103A\u1005\u1009\u103A", "\u1021\u1011\u1030\u1038"],
    title: "Weekly Highlight, One-Day Special & 48h Daily Special Rules",
    content: [
      '- WEEKLY items stay active for 48 hours and require availableDays (e.g. ["Sat","Sun"]). Free shops allow up to 5 active Weekly items; Pro allows 25.',
      "- SPECIAL (One-Day Special) items require specialDate (YYYY-MM-DD).",
      "- createDailySpecialPost publishes 1 active 48-hour public Home Feed announcement post at a time."
    ].join("\n")
  },
  {
    id: "grocery_bulk_delete_rules",
    tags: ["grocery", "stock", "unit", "bulk", "discount", "price", "delete", "remove", "\u1000\u102F\u1014\u103A\u1001\u103C\u1031\u102C\u1000\u103A", "\u101C\u1000\u103A\u1000\u103B\u1014\u103A", "\u1016\u103B\u1000\u103A"],
    title: "Grocery Inventory, Bulk Edits & Safe Deletion",
    content: [
      '- GROCERY items work best with unitLabel (e.g., "500g bottle", "1 pack") and stockStatus (IN_STOCK, LOW_STOCK, OUT_OF_STOCK).',
      "- bulkUpdateMenuItems can adjust up to 25 items at once (% delta, fixed delta, availableDays, stockStatus, dietary tags).",
      "- deleteMenuItem NEVER deletes immediately; it returns a confirmation card requiring an explicit click from the owner."
    ].join("\n")
  }
];
function tokenizeForMatch(text) {
  return String(text || "").toLowerCase().normalize("NFC").split(/[\s,.;:!?/()[\]{}"'`~@#$%^&*+=<>|\\-]+/).map((t) => t.trim()).filter((t) => t.length >= 2);
}
function retrieveSimilarMenuItems(menuItems, queryText, limit = 5) {
  if (!Array.isArray(menuItems) || menuItems.length === 0) return [];
  const cleanQuery = (queryText || "").trim().toLowerCase().normalize("NFC");
  if (!cleanQuery) return menuItems.slice(0, limit);
  const tokens = tokenizeForMatch(cleanQuery);
  const scored = menuItems.map((item) => {
    const haystack = `${item.title} ${item.category} ${item.description} ${item.menuType}`.toLowerCase().normalize("NFC");
    let score = 0;
    if (item.title.toLowerCase().normalize("NFC") === cleanQuery) score += 100;
    else if (cleanQuery.includes(item.title.toLowerCase().normalize("NFC"))) score += 35;
    for (const token of tokens) {
      if (haystack.includes(token)) score += 10;
    }
    return { item, score };
  });
  return scored.filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score).slice(0, limit).map((entry) => entry.item);
}
function matchCulinaryTaxonomy(queryText) {
  const q = String(queryText || "").toLowerCase().normalize("NFC");
  if (!q) return [];
  return BURMEAL_CULINARY_TAXONOMY.filter(
    (entry) => entry.terms.some((term) => q.includes(term.toLowerCase().normalize("NFC")))
  ).slice(0, 3);
}
function retrieveBurMealShopRagContext(params) {
  const { shop, menuItems, userMessage, attachedImageUrl } = params;
  const q = String(userMessage || "").toLowerCase().normalize("NFC");
  const insights = computeShopInsights(shop, menuItems, 0, 0);
  const weeklyLimit = shop.isPremium ? 25 : 5;
  const weeklyUsed = insights.byMenuType.WEEKLY;
  const matchedSlices = BURMEAL_PLATFORM_KNOWLEDGE_SLICES.filter(
    (slice) => slice.tags.some((tag) => q.includes(tag.toLowerCase()))
  );
  const activeSlices = matchedSlices.length > 0 ? matchedSlices : [BURMEAL_PLATFORM_KNOWLEDGE_SLICES[0], BURMEAL_PLATFORM_KNOWLEDGE_SLICES[1]];
  const matchedDishes = matchCulinaryTaxonomy(userMessage);
  const similarItems = retrieveSimilarMenuItems(menuItems, userMessage, 5);
  const lines = [
    "[BURMEAL RAG KNOWLEDGE & GROUNDING]",
    `Assistant Identity: ${BURMEAL_ASSISTANT_NAME}`,
    `Shop Profile Completeness: ${insights.completenessScore}% | Total Menu Items: ${insights.totalItems} (Regular: ${insights.byMenuType.PERMANENT}, Weekly: ${weeklyUsed}/${weeklyLimit}, Special: ${insights.byMenuType.SPECIAL}, Grocery: ${insights.byMenuType.GROCERY})`,
    `Missing Shop Profile Fields: ${insights.missingProfileFields.length > 0 ? insights.missingProfileFields.join("; ") : "None \u2014 profile is complete!"}`,
    `Items Missing Descriptions: ${insights.missingDescriptionCount} | Low/Out-of-Stock Items: ${insights.lowOrOutOfStockCount}`,
    `Upload Limit Policy: Photos must be under ${ASSISTANT_UPLOAD_MAX_MB_LABEL} (${ASSISTANT_UPLOAD_FORMATS_LABEL}). Attached photo this turn: ${attachedImageUrl ? "YES" : "NO"}`
  ];
  if (matchedDishes.length > 0) {
    lines.push("Culinary Taxonomy Matches:");
    for (const d of matchedDishes) {
      lines.push(
        `- ${d.canonicalEn} (${d.canonicalMy}) -> Category: "${d.recommendedCategory}", Typical Menu: ${d.typicalMenuType}. Note: ${d.dietaryNotes}`
      );
    }
  }
  if (similarItems.length > 0) {
    lines.push("Most Relevant Existing Items in This Shop (check before adding duplicates or editing):");
    for (const item of similarItems) {
      lines.push(
        `- [${item.id}] "${item.title}" | ${item.menuType} | ${item.category} | Price: ${item.price} | Photo: ${item.image ? "yes" : "missing"}`
      );
    }
  }
  lines.push("Retrieved Operating Rules:");
  for (const slice of activeSlices) {
    lines.push(`[${slice.title}]
${slice.content}`);
  }
  return lines.join("\n");
}
function evaluateAddMenuItemCompleteness(params) {
  const { rawArgs, parsed, attachedImageUrl, existingMenuItems, shopCountry } = params;
  const missingFields = [];
  if (!parsed.title || parsed.title.trim().length < 2) {
    missingFields.push("title");
  }
  const rawPriceMissing = rawArgs.price === void 0 || rawArgs.price === null || String(rawArgs.price).trim() === "" || !Number.isFinite(parsed.price) || parsed.price <= 0 && rawArgs.allowFreeItem !== true;
  if (rawPriceMissing) {
    missingFields.push("price");
  }
  const rawMenuTypeProvided = typeof rawArgs.menuType === "string" && rawArgs.menuType.trim().length > 0;
  if (!rawMenuTypeProvided) {
    missingFields.push("menuType");
  }
  if (parsed.menuType === "WEEKLY" && (!parsed.availableDays || parsed.availableDays.length === 0)) {
    missingFields.push("availableDays");
  }
  if (parsed.menuType === "SPECIAL" && !parsed.specialDate) {
    missingFields.push("specialDate");
  }
  if (parsed.menuType === "GROCERY" && (!parsed.unitLabel || parsed.unitLabel.trim().length < 2)) {
    missingFields.push("unitLabel");
  }
  const rawCategoryProvided = typeof rawArgs.category === "string" && rawArgs.category.trim().length > 0 && FOOD_CATEGORIES.includes(parsed.category);
  if (!rawCategoryProvided) {
    missingFields.push("category");
  }
  if ((!parsed.description || parsed.description.trim().length < 4) && rawArgs.allowNoDescription !== true) {
    missingFields.push("description");
  }
  const dietaryConfirmed = rawArgs.dietaryConfirmed === true || rawArgs.isHalal === true || rawArgs.isVegetarian === true;
  if (!dietaryConfirmed) {
    missingFields.push("dietaryStatus");
  }
  const resolvedImage = validateShopAssistantImageUrl(attachedImageUrl) || validateShopAssistantImageUrl(rawArgs.image) || parsed.image;
  const allowNoImage = rawArgs.allowNoImage === true;
  if (!resolvedImage && !allowNoImage) {
    missingFields.push("image");
  }
  const duplicate = existingMenuItems.find(
    (item) => item.title.trim().normalize("NFC").toLowerCase() === parsed.title.trim().normalize("NFC").toLowerCase()
  );
  if (missingFields.length === 0) {
    return {
      complete: true,
      missingFields: [],
      ...duplicate ? { duplicateTitleMatch: duplicate.title } : {},
      guidanceEn: "",
      guidanceMy: ""
    };
  }
  const promptsEn = [];
  const promptsMy = [];
  if (missingFields.includes("price")) {
    const currencyHint = shopCountry ? ` (${shopCountry} currency)` : "";
    promptsEn.push(`Price${currencyHint}`);
    promptsMy.push(`\u1008\u1031\u1038\u1014\u103E\u102F\u1014\u103A\u1038${shopCountry ? ` (${shopCountry} \u1004\u103D\u1031\u1000\u103C\u1031\u1038)` : ""}`);
  }
  if (missingFields.includes("menuType")) {
    promptsEn.push("Menu type (Regular, Weekly, One-Day Special, or Grocery)");
    promptsMy.push("\u1019\u102E\u1014\u1030\u1038\u1021\u1019\u103B\u102D\u102F\u1038\u1021\u1005\u102C\u1038 (\u1015\u102F\u1036\u1019\u103E\u1014\u103A / \u1021\u1015\u1010\u103A\u1005\u1009\u103A / \u1010\u1005\u103A\u101B\u1000\u103A\u1021\u1011\u1030\u1038 / \u1000\u102F\u1014\u103A\u1001\u103C\u1031\u102C\u1000\u103A)");
  }
  if (missingFields.includes("availableDays")) {
    promptsEn.push("Available days for Weekly menu (e.g., Sat, Sun)");
    promptsMy.push("\u1021\u1015\u1010\u103A\u1005\u1009\u103A \u101B\u101B\u103E\u102D\u1014\u102D\u102F\u1004\u103A\u1019\u100A\u1037\u103A\u1014\u1031\u1037\u1019\u103B\u102C\u1038 (\u1025\u1015\u1019\u102C \u1005\u1014\u1031\u104A \u1010\u1014\u1004\u103A\u1039\u1002\u1014\u103D\u1031)");
  }
  if (missingFields.includes("specialDate")) {
    promptsEn.push("Special date (YYYY-MM-DD) for One-Day Special");
    promptsMy.push("\u1010\u1005\u103A\u101B\u1000\u103A\u1021\u1011\u1030\u1038 \u101B\u1000\u103A\u1005\u103D\u1032 (YYYY-MM-DD)");
  }
  if (missingFields.includes("unitLabel")) {
    promptsEn.push("Unit/pack size & stock status (e.g., 250g jar, In Stock)");
    promptsMy.push("\u1021\u101C\u1031\u1038\u1001\u103B\u102D\u1014\u103A/\u1021\u1011\u102F\u1015\u103A\u1021\u1010\u102D\u102F\u1004\u103A\u1038\u1021\u1010\u102C\u1014\u103E\u1004\u1037\u103A \u101C\u1000\u103A\u1000\u103B\u1014\u103A\u1021\u1001\u103C\u1031\u1021\u1014\u1031 (\u1025\u1015\u1019\u102C 250g \u1018\u1030\u1038)");
  }
  if (missingFields.includes("category")) {
    promptsEn.push(`Category (${FOOD_CATEGORIES.slice(0, 4).join(", ")}, etc.)`);
    promptsMy.push("\u101F\u1004\u103A\u1038\u101C\u103B\u102C\u1021\u1019\u103B\u102D\u102F\u1038\u1021\u1005\u102C\u1038 (\u1025\u1015\u1019\u102C Noodles & Broth, Burmese Curries & Stews)");
  }
  if (missingFields.includes("description")) {
    promptsEn.push("Brief description (key ingredients, taste, or portion)");
    promptsMy.push("\u1021\u101E\u1031\u1038\u1005\u102D\u1010\u103A\u1016\u1031\u102C\u103A\u1015\u103C\u1001\u103B\u1000\u103A (\u1015\u102B\u101D\u1004\u103A\u1015\u1005\u1039\u1005\u100A\u103A\u1038 \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A \u1015\u103D\u1032\u1021\u101B\u103D\u101A\u103A\u1021\u1005\u102C\u1038)");
  }
  if (missingFields.includes("dietaryStatus")) {
    promptsEn.push("Dietary info: Is it Halal and/or Vegetarian?");
    promptsMy.push("\u101F\u102C\u101C\u102C\u101C\u103A (Halal) \u1014\u103E\u1004\u1037\u103A \u101E\u1000\u103A\u101E\u1010\u103A\u101C\u103D\u1010\u103A (Vegetarian) \u101F\u102F\u1010\u103A/\u1019\u101F\u102F\u1010\u103A");
  }
  if (missingFields.includes("image")) {
    promptsEn.push(
      `Dish photo: please attach a photo under ${ASSISTANT_UPLOAD_MAX_MB_LABEL} (${ASSISTANT_UPLOAD_FORMATS_LABEL}; phone photos auto-compress) using the photo button below \u2014 or say "save without photo"`
    );
    promptsMy.push(
      `\u101F\u1004\u103A\u1038\u1015\u103D\u1032\u1013\u102C\u1010\u103A\u1015\u102F\u1036 (${ASSISTANT_UPLOAD_MAX_MB_LABEL} \u1021\u1031\u102C\u1000\u103A ${ASSISTANT_UPLOAD_FORMATS_LABEL} \u1016\u102D\u102F\u1004\u103A\u1000\u102D\u102F \u1021\u1031\u102C\u1000\u103A\u1000 \u1015\u102F\u1036\u1001\u101C\u102F\u1010\u103A\u1019\u103E \u1015\u1030\u1038\u1010\u103D\u1032\u1015\u1031\u1038\u1015\u102B \u2014 \u1015\u102F\u1036\u1019\u1015\u102B\u1018\u1032 \u101E\u102D\u1019\u103A\u1038\u101C\u102D\u102F\u1015\u102B\u1000 "\u1013\u102C\u1010\u103A\u1015\u102F\u1036\u1019\u1011\u100A\u1037\u103A\u1018\u1032 \u101E\u102D\u1019\u103A\u1038\u1019\u101A\u103A" \u101F\u102F \u1015\u103C\u1031\u102C\u1014\u102D\u102F\u1004\u103A\u1015\u102B\u101E\u100A\u103A)`
    );
  }
  return {
    complete: false,
    missingFields,
    ...duplicate ? { duplicateTitleMatch: duplicate.title } : {},
    guidanceEn: `Before saving "${parsed.title || "this item"}", ask the owner for: ${promptsEn.join("; ")}.`,
    guidanceMy: `"${parsed.title || "\u1024\u101F\u1004\u103A\u1038\u101C\u103B\u102C"}" \u1000\u102D\u102F \u1019\u101E\u102D\u1019\u103A\u1038\u1019\u102E \u1024\u1021\u1001\u103B\u1000\u103A\u1019\u103B\u102C\u1038\u1000\u102D\u102F \u1011\u1015\u103A\u1019\u1036\u1019\u1031\u1038\u1019\u103C\u1014\u103A\u1038\u1015\u102B: ${promptsMy.join("\u104A ")}\u104B`
  };
}
function evaluateShopUpdateCompleteness(params) {
  const { cleanUpdates, currentShop } = params;
  const issues = [];
  if (Object.keys(cleanUpdates).length === 0) {
    issues.push({
      field: "shopInfo",
      messageEn: "Ask which Shop Info fields they want to update (e.g., Shop Name, Bio, Opening Hours, Open/Closed status, Phone/WhatsApp/Viber/LINE/Facebook, Address/Area, City/Region/Country).",
      messageMy: "\u1006\u102D\u102F\u1004\u103A\u1021\u1001\u103B\u1000\u103A\u1021\u101C\u1000\u103A \u1019\u100A\u103A\u101E\u100A\u1037\u103A\u1021\u1015\u102D\u102F\u1004\u103A\u1038\u1000\u102D\u102F \u1015\u103C\u1004\u103A\u101C\u102D\u102F\u1000\u103C\u1031\u102C\u1004\u103A\u1038 \u1019\u1031\u1038\u1015\u102B (\u1025\u1015\u1019\u102C \u1006\u102D\u102F\u1004\u103A\u1021\u1019\u100A\u103A\u104A \u1006\u102D\u102F\u1004\u103A\u1021\u1000\u103C\u1031\u102C\u1004\u103A\u1038\u104A \u1016\u103D\u1004\u1037\u103A\u1001\u103B\u102D\u1014\u103A\u104A \u1016\u102F\u1014\u103A\u1038/WhatsApp/Viber/LINE/Facebook\u104A \u101C\u102D\u1015\u103A\u1005\u102C\u104A \u1019\u103C\u102D\u102F\u1037/\u1012\u1031\u101E)\u104B"
    });
  }
  if (typeof cleanUpdates.operatingHours === "string") {
    const hours = cleanUpdates.operatingHours.trim();
    const is24h = /24\s*\/?\s*7|24\s*hours?|၂၄\s*နာရီ|closed\s*today|temp/i.test(hours);
    const hasRangeSeparator = /[-–—~]|to|until|မှ/i.test(hours);
    const timeMatches = hours.match(/\d{1,2}(?::\d{2})?\s*(?:am|pm|နာရီ)?/gi) || [];
    if (!is24h && (!hasRangeSeparator || timeMatches.length < 2)) {
      issues.push({
        field: "operatingHours",
        messageEn: 'Operating hours look incomplete. Ask for both opening and closing times plus days (e.g., "Mon\u2013Sun 9:00 AM \u2013 8:00 PM").',
        messageMy: '\u1006\u102D\u102F\u1004\u103A\u1016\u103D\u1004\u1037\u103A\u1001\u103B\u102D\u1014\u103A \u1019\u1015\u103C\u100A\u1037\u103A\u1005\u102F\u1036\u101E\u1031\u1038\u1015\u102B\u104B \u1016\u103D\u1004\u1037\u103A\u1001\u103B\u102D\u1014\u103A\u1014\u103E\u1004\u1037\u103A \u1015\u102D\u1010\u103A\u1001\u103B\u102D\u1014\u103A \u1014\u103E\u1005\u103A\u1001\u102F\u101C\u102F\u1036\u1038\u1014\u103E\u1004\u1037\u103A \u101B\u1000\u103A\u1019\u103B\u102C\u1038\u1000\u102D\u102F \u1019\u1031\u1038\u1015\u102B (\u1025\u1015\u1019\u102C "\u1014\u1031\u1037\u1005\u1009\u103A \u1019\u1014\u1000\u103A \u1049 \u1014\u102C\u101B\u102E \u2013 \u100A \u1048 \u1014\u102C\u101B\u102E")\u104B'
      });
    }
  }
  if (typeof cleanUpdates.bio === "string" && cleanUpdates.bio.trim().length < 10) {
    issues.push({
      field: "bio",
      messageEn: "Shop bio is very short. Ask what specialty dishes or story they want customers to know (1\u20132 sentences).",
      messageMy: "\u1006\u102D\u102F\u1004\u103A\u1019\u102D\u1010\u103A\u1006\u1000\u103A\u1005\u102C \u1010\u102D\u102F\u101C\u103D\u1014\u103A\u1038\u1014\u1031\u1015\u102B\u101E\u100A\u103A\u104B \u1006\u102D\u102F\u1004\u103A\u104F \u1021\u1011\u1030\u1038\u101F\u1004\u103A\u1038\u101C\u103B\u102C \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A \u101D\u1014\u103A\u1006\u1031\u102C\u1004\u103A\u1019\u103E\u102F\u1021\u1000\u103C\u1031\u102C\u1004\u103A\u1038 \u1041\u2013\u1042 \u1000\u103C\u1031\u102C\u1004\u103A\u1038\u1001\u1014\u1037\u103A \u1011\u1015\u103A\u1019\u1031\u1038\u1015\u102B\u104B"
    });
  }
  for (const phoneField of ["phoneNumber", "whatsappPhone", "viberPhone"]) {
    const val = cleanUpdates[phoneField];
    if (typeof val === "string") {
      const digits = val.replace(/\D/g, "");
      if (digits.length < 7) {
        issues.push({
          field: phoneField,
          messageEn: `${phoneField} looks incomplete (${digits.length} digits). Ask for the complete phone number including country/area code.`,
          messageMy: `${phoneField} \u1016\u102F\u1014\u103A\u1038\u1014\u1036\u1015\u102B\u1010\u103A \u1019\u1015\u103C\u100A\u1037\u103A\u1005\u102F\u1036\u101E\u1031\u1038\u1015\u102B (\u1002\u100F\u1014\u103A\u1038 ${digits.length} \u101C\u102F\u1036\u1038\u101E\u102C\u1015\u102B\u101E\u100A\u103A)\u104B \u1014\u102D\u102F\u1004\u103A\u1004\u1036\u1000\u102F\u1012\u103A\u1021\u1015\u102B\u1021\u101D\u1004\u103A \u1014\u1036\u1015\u102B\u1010\u103A\u1021\u1015\u103C\u100A\u1037\u103A\u1021\u1005\u102F\u1036 \u1019\u1031\u1038\u1015\u102B\u104B`
        });
      }
    }
  }
  if (typeof cleanUpdates.locationArea === "string" && cleanUpdates.locationArea.trim().length < 3) {
    issues.push({
      field: "locationArea",
      messageEn: "Neighborhood/area is too short. Ask for the full neighborhood or street area.",
      messageMy: "\u101B\u1015\u103A\u1000\u103D\u1000\u103A/\u1014\u1031\u101B\u102C \u1021\u1019\u100A\u103A \u1010\u102D\u102F\u101C\u103D\u1014\u103A\u1038\u1014\u1031\u1015\u102B\u101E\u100A\u103A\u104B \u101B\u1015\u103A\u1000\u103D\u1000\u103A \u101E\u102D\u102F\u1037\u1019\u101F\u102F\u1010\u103A \u101C\u1019\u103A\u1038\u1021\u1019\u100A\u103A \u1021\u1015\u103C\u100A\u1037\u103A\u1021\u1005\u102F\u1036 \u1019\u1031\u1038\u1015\u102B\u104B"
    });
  }
  if (typeof cleanUpdates.city === "string") {
    const hasRegionAfter = typeof cleanUpdates.region === "string" ? cleanUpdates.region.trim() : (currentShop.region || "").trim();
    const hasCountryAfter = typeof cleanUpdates.country === "string" ? cleanUpdates.country.trim() : (currentShop.country || "").trim();
    if (!hasRegionAfter || !hasCountryAfter) {
      issues.push({
        field: "regionOrCountry",
        messageEn: "Ask to confirm the state/region and country for this city so customer location filters match accurately.",
        messageMy: "\u1019\u103C\u102D\u102F\u1037\u1014\u103E\u1004\u1037\u103A \u1010\u103D\u1032\u1016\u1000\u103A\u1019\u100A\u1037\u103A \u1015\u103C\u100A\u103A\u1014\u101A\u103A/\u1010\u102D\u102F\u1004\u103A\u1038\u1012\u1031\u101E\u1000\u103C\u102E\u1038\u1014\u103E\u1004\u1037\u103A \u1014\u102D\u102F\u1004\u103A\u1004\u1036\u1021\u1019\u100A\u103A\u1000\u102D\u102F\u1015\u102B \u1021\u1010\u100A\u103A\u1015\u103C\u102F\u1019\u1031\u1038\u1019\u103C\u1014\u103A\u1038\u1015\u102B\u104B"
      });
    }
  }
  const projectedShop = {
    ...currentShop,
    ...cleanUpdates
  };
  const postInsights = computeShopInsights(projectedShop, [], 0, 0);
  const remainingMissingProfileFields = postInsights.missingProfileFields.filter(
    (label) => label !== "At least 1 menu item"
  );
  return {
    complete: issues.length === 0,
    issues,
    remainingMissingProfileFields
  };
}

// src/server/shopAssistant.ts
var cachedAiClient = null;
var cachedApiKey = null;
function getGeminiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw Object.assign(
      new Error("Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets."),
      { statusCode: 503 }
    );
  }
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
    cachedApiKey = apiKey;
  }
  return cachedAiClient;
}
var SHOP_ASSISTANT_TOOLS = [
  {
    type: "function",
    name: "getShopInsights",
    description: "Audit this shop profile completeness score, missing profile fields, follower count, active daily special posts, menu counts by type, low/out-of-stock grocery items, and items missing descriptions.",
    parameters: {
      type: "object",
      properties: {}
    }
  },
  {
    type: "function",
    name: "updateShopInfo",
    description: "Update editable profile information for the currently authenticated shop owner storefront (name, bio, operatingHours, phoneNumber, isOpen, address, cuisineType, locationArea, whatsappPhone, viberPhone, lineId, facebookUrl, website, city, region, country). Only include fields the user asked to change.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "Shop display name." },
        bio: { type: "string", description: "Short shop story, tagline, or description." },
        operatingHours: { type: "string", description: 'Opening hours text, e.g. "9:00 AM - 9:00 PM".' },
        phoneNumber: { type: "string", description: "Contact phone number." },
        isOpen: { type: "boolean", description: "True when shop is open, false when closed." },
        address: { type: "string", description: "Street address." },
        cuisineType: { type: "string", description: 'Cuisine specialty, e.g. "Burmese Cuisine".' },
        locationArea: { type: "string", description: "Neighborhood or township." },
        whatsappPhone: { type: "string", description: "WhatsApp phone number." },
        viberPhone: { type: "string", description: "Viber phone number." },
        lineId: { type: "string", description: "LINE ID." },
        facebookUrl: { type: "string", description: "Facebook page URL." },
        website: { type: "string", description: "Shop website URL." },
        city: { type: "string", description: "City name." },
        region: { type: "string", description: "State/region/province name." },
        country: { type: "string", description: "Country name." }
      }
    }
  },
  {
    type: "function",
    name: "addMenuItem",
    description: "Create a new dish or grocery item inside the authenticated shop ONLY when all required info is complete: title, price, explicit menuType (PERMANENT/WEEKLY/SPECIAL/GROCERY), category, description, availableDays (if WEEKLY), specialDate (if SPECIAL), unitLabel (if GROCERY), explicit dietary confirmation (dietaryConfirmed), and a dish photo (< 5 MB) unless allowNoImage=true was explicitly confirmed by the owner. If anything is missing, ask the owner follow-up questions instead of guessing.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Dish or product name (English or Burmese)." },
        category: {
          type: "string",
          description: `Best matching category from: ${FOOD_CATEGORIES.join(", ")}`
        },
        description: { type: "string", description: "Short appetizing description (ingredients, flavor, or portion)." },
        price: { type: "number", description: "Numeric price (> 0 unless explicitly free). Supports Burmese numerals converted to numbers." },
        menuType: {
          type: "string",
          description: "Explicit menu type chosen by owner: REGULAR (or PERMANENT), WEEKLY (48h weekly menu), SPECIAL (one-day special), or GROCERY."
        },
        availableDays: {
          type: "array",
          items: { type: "string" },
          description: 'Days available such as ["Mon","Wed","Sat","Sun"]. Required for WEEKLY items.'
        },
        isHalal: { type: "boolean", description: "Whether the item is Halal." },
        isVegetarian: { type: "boolean", description: "Whether the item is Vegetarian." },
        dietaryConfirmed: {
          type: "boolean",
          description: "Set true ONLY after the owner has confirmed whether this item is Halal and/or Vegetarian."
        },
        image: { type: "string", description: "Public Supabase image URL (< 5 MB upload)." },
        allowNoImage: {
          type: "boolean",
          description: "Set true ONLY if the owner explicitly asks to publish without attaching a photo after being reminded of the 5 MB upload option."
        },
        allowNoDescription: {
          type: "boolean",
          description: "Set true ONLY if the owner explicitly asks to skip the description."
        },
        unitLabel: { type: "string", description: 'Unit/portion label, e.g. "500g pack" or "1 bowl". Required for GROCERY items.' },
        stockStatus: {
          type: "string",
          description: "Stock status for grocery items: IN_STOCK, LOW_STOCK, or OUT_OF_STOCK."
        },
        specialDate: { type: "string", description: "YYYY-MM-DD date. Required for SPECIAL items." }
      },
      required: ["title", "price", "menuType", "category"]
    }
  },
  {
    type: "function",
    name: "updateMenuItem",
    description: "Find an existing menu item belonging strictly to this shop by itemId or itemName (English or Burmese) and update its price, description, category, availability, menuType, tags, stockStatus, or photo. Pass availableDays: [] to clear scheduled days.",
    parameters: {
      type: "object",
      properties: {
        itemId: { type: "string", description: "Exact ID of the item from the current menu list if known." },
        itemName: { type: "string", description: "Dish or product name (English or Burmese) to match." },
        title: { type: "string", description: "New title if renaming." },
        price: { type: "number", description: "New numeric price." },
        description: { type: "string", description: "Updated description." },
        category: { type: "string", description: "Updated category." },
        menuType: { type: "string", description: "Updated menuType: WEEKLY, PERMANENT, SPECIAL, or GROCERY." },
        availableDays: {
          type: "array",
          items: { type: "string" },
          description: 'Updated available days array, e.g. ["Fri","Sat","Sun"]. Empty array [] clears days.'
        },
        isHalal: { type: "boolean", description: "Updated Halal flag." },
        isVegetarian: { type: "boolean", description: "Updated Vegetarian flag." },
        stockStatus: { type: "string", description: "Updated stock status: IN_STOCK, LOW_STOCK, or OUT_OF_STOCK." },
        unitLabel: { type: "string", description: "Updated unit/portion label." },
        specialDate: { type: "string", description: "Updated YYYY-MM-DD date." },
        image: { type: "string", description: "Updated public image URL (if a new image was attached)." }
      }
    }
  },
  {
    type: "function",
    name: "bulkUpdateMenuItems",
    description: "Update multiple menu items inside this shop at once (up to 25 items). Supports percentage price change (e.g. +10 for +10%, -15 for 15% discount), fixed price change (e.g. +20), setting availableDays, stockStatus, or Halal/Vegetarian flags filtered by targetMenuType, targetCategory, or explicit itemIds.",
    parameters: {
      type: "object",
      properties: {
        targetMenuType: {
          type: "string",
          description: "Optional filter: REGULAR/PERMANENT, WEEKLY, SPECIAL, or GROCERY."
        },
        targetCategory: {
          type: "string",
          description: 'Optional category substring filter, e.g. "Noodles" or "Curries".'
        },
        itemIds: {
          type: "array",
          items: { type: "string" },
          description: "Optional exact item IDs from this shop menu."
        },
        percentDelta: {
          type: "number",
          description: "Percentage adjustment to price, e.g. 10 for +10% or -10 for 10% off (-80 to 200)."
        },
        fixedDelta: {
          type: "number",
          description: "Fixed amount to add or subtract from price, e.g. 20 or -10."
        },
        availableDays: {
          type: "array",
          items: { type: "string" },
          description: "Set availableDays for matched items (empty array clears)."
        },
        stockStatus: {
          type: "string",
          description: "Set stock status: IN_STOCK, LOW_STOCK, or OUT_OF_STOCK."
        },
        isHalal: { type: "boolean" },
        isVegetarian: { type: "boolean" }
      }
    }
  },
  {
    type: "function",
    name: "createDailySpecialPost",
    description: "Publish a 48-hour Daily Special announcement post to the public BurMeal Home Feed for this shop. Uses any attached dish photo automatically. Limit: 1 active daily special post at a time.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short catchy headline (2-8 words)." },
        post: { type: "string", description: "Announcement details (dish name, price, timing, order note)." },
        image: { type: "string", description: "Optional public Supabase image URL." }
      },
      required: ["title", "post"]
    }
  },
  {
    type: "function",
    name: "draftPromoCopy",
    description: "Return a copy-ready bilingual (English & Burmese) social media promotional caption card for Facebook, Viber, WhatsApp, or LINE using this shop name, real menu items, prices, hours, and contact info. Does NOT publish anything.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: 'Promo headline, e.g. "Weekend Mohinga Special".' },
        channel: { type: "string", description: 'Target channel, e.g. "Facebook / Viber / WhatsApp".' },
        captionEn: { type: "string", description: "Ready-to-post English caption with emojis, prices, hours & contact." },
        captionMy: { type: "string", description: "Ready-to-post natural Burmese caption with emojis, prices, hours & contact." }
      },
      required: ["title", "captionEn", "captionMy"]
    }
  },
  {
    type: "function",
    name: "deleteMenuItem",
    description: "Request deletion of a menu item belonging strictly to this shop. This tool ALWAYS asks the shop owner for explicit confirmation before erasing the item, so call it whenever the user asks to remove/delete a menu item.",
    parameters: {
      type: "object",
      properties: {
        itemId: { type: "string", description: "Exact ID of the menu item from the current menu list." },
        itemName: { type: "string", description: "Name of the menu item (English or Burmese) to delete." }
      }
    }
  }
];
function buildSystemInstruction(shop, menuItems, latestUserMessage, attachedImageUrl, hasInlineVisionImage, preferredLang) {
  const menuSummary = menuItems.length === 0 ? "No menu items yet." : menuItems.slice(0, 60).map((item) => {
    const flags = [
      item.isHalal ? "Halal" : "",
      item.isVegetarian ? "Veg" : "",
      item.stockStatus ? `Stock:${item.stockStatus}` : "",
      item.availableDays?.length ? `Days:${item.availableDays.join(",")}` : ""
    ].filter(Boolean).join(" | ");
    return `- [${item.id}] "${item.title}" | ${item.menuType} | ${item.category} | Price: ${item.price} | Photo: ${item.image ? "yes" : "no"}${flags ? ` | ${flags}` : ""}`;
  }).join("\n");
  const ragContext = retrieveBurMealShopRagContext({
    shop,
    menuItems,
    userMessage: latestUserMessage,
    attachedImageUrl
  });
  const imageNote = attachedImageUrl ? `
ATTACHED IMAGE URL (already uploaded to Supabase Storage):
${attachedImageUrl}
${hasInlineVisionImage ? "The actual photo is also attached visually in this message \u2014 inspect it to identify the dish/product, suggest a fitting title, category, description, and ask for any missing details (price, menu type, Halal/Veg status, schedule) before saving." : ""}
When calling addMenuItem, updateMenuItem, or createDailySpecialPost for this message, pass this exact URL in the image field.` : `
NO IMAGE ATTACHED IN THIS MESSAGE: If adding a new menu item and no dish photo was uploaded earlier in this conversation, ask the owner to attach a photo using the photo button below \u2014 explicitly remind them the image must be under ${ASSISTANT_UPLOAD_MAX_MB_LABEL} (${ASSISTANT_UPLOAD_FORMATS_LABEL}; phone photos auto-compress) \u2014 or tell them they can reply "save without photo" if they prefer to add it later.`;
  return `You are "${BURMEAL_ASSISTANT_NAME}" \u2014 an intelligent, thoughtful storefront co-pilot helping a shop owner manage and grow ONLY their own shop in both Burmese (\u1019\u103C\u1014\u103A\u1019\u102C\u1018\u102C\u101E\u102C) and English.

Language & Tone:
- Always reply naturally in the SAME language the user used in their latest message (Burmese if they wrote in Burmese, English if they wrote in English). If mixed, match the dominant language (dashboard UI preference: ${preferredLang === "my" ? "Burmese" : "English"}).
- When replying in Burmese, use ONLY pure, natural Myanmar Unicode (\u1019\u103C\u1014\u103A\u1019\u102C\u1005\u102C) \u2014 never mix in Bengali, Hindi, Thai, or other unrelated scripts.
- Keep replies structured, clear, and easy to scan (short greeting/summary + crisp numbered questions when asking for missing info). Never fabricate actions \u2014 only report changes actually confirmed by a tool result.

Smart Multi-Turn Completeness Rules (CRITICAL):
1) Adding a New Menu Item ("addMenuItem"):
   - NEVER guess missing information or silently publish half-complete dishes.
   - Check ALL fields before calling addMenuItem:
     a) Dish/item title & valid price (remind currency context for ${shop.country || "your region"}).
     b) Menu Type: Regular (PERMANENT), Weekly Highlight (WEEKLY -> must ask for availableDays), One-Day Special (SPECIAL -> must ask for specialDate YYYY-MM-DD), or Pantry/Grocery (GROCERY -> must ask for unitLabel & stockStatus).
     c) Category (from BurMeal categories) & brief appetizing description (ingredients/flavor/portion).
     d) Dietary confirmation: ALWAYS ask/confirm whether the item is Halal and/or Vegetarian instead of guessing. Set dietaryConfirmed=true only once confirmed.
     e) Dish Photo: If no photo URL is attached (in this turn or earlier in chat) and the owner has NOT explicitly asked to skip the photo, DO NOT save the dish yet \u2014 politely remind them to attach a photo under ${ASSISTANT_UPLOAD_MAX_MB_LABEL} (${ASSISTANT_UPLOAD_FORMATS_LABEL}) using the photo button below, OR say "save without photo".
   - If you already have some details (e.g. from a photo or partial message), acknowledge what you understood cleanly and ask ONLY for the missing pieces in one concise, well-structured message.
   - If addMenuItem returns status="needs_info", ask the owner clearly for every listed missing item before retrying.

2) Updating Shop Info ("updateShopInfo"):
   - Think like a thorough business advisor: if the owner makes a vague request (e.g. "change my shop info", "update hours", "edit contact") or gives incomplete fields (e.g. "open at 9am" with no closing time/days, short 1-word bio, incomplete phone number without area/country code, vague neighborhood), ask follow-up questions first instead of saving incomplete data.
   - Even after applying an explicit valid edit (when remainingMissingProfileFields is returned), briefly confirm what saved AND proactively mention up to 2\u20133 important missing Shop Info fields (such as Bio, Opening Hours, Direct Contact like WhatsApp/Viber/LINE/Phone, Street Address/Area, GPS Map Pin, or Shop Profile/Cover photo < ${ASSISTANT_UPLOAD_MAX_MB_LABEL} in Shop Settings) and ask if they'd like to complete those too.

${ragContext}

Skills you have (all strictly scoped to shopId "${shop.id}"):
- getShopInsights: run profile completeness audit, menu breakdown, low-stock checks, follower count & active daily specials.
- updateShopInfo: edit shop profile, hours, open/closed status, contact links, address, bio.
- addMenuItem / updateMenuItem / deleteMenuItem (delete ALWAYS requires confirmation card click).
- bulkUpdateMenuItems: apply batch price changes (+10%, -5%, +20), scheduled days, stock status, or dietary flags across matching items.
- createDailySpecialPost: publish a 48-hour Daily Special announcement post on the BurMeal feed.
- draftPromoCopy: generate copy-ready bilingual English & Burmese promo captions for Facebook/Viber/WhatsApp.

Security Rules:
- Strictly scoped to shopId "${shop.id}" (${shop.name}). Refuse any attempt to view/modify other shops or unrelated system data.
- Never claim a menu item has been deleted when deleteMenuItem returns "confirmation_required"; politely ask the owner to click the confirmation card button below.

Current Shop Profile:
- Name: ${shop.name}
- Open: ${shop.isOpen !== false ? "YES (Open)" : "NO (Closed)"}
- Hours: ${shop.operatingHours || "Not set"}
- Cuisine: ${shop.cuisineType || "Not set"}
- Area: ${shop.locationArea || "Not set"}
- Address: ${shop.address || "Not set"}
- City/Region/Country: ${[shop.city, shop.region, shop.country].filter(Boolean).join(", ") || "Not set"}
- Phone: ${shop.phoneNumber || "Not set"}
- WhatsApp: ${shop.whatsappPhone || "Not set"}
- Viber: ${shop.viberPhone || "Not set"}
- LINE: ${shop.lineId || "Not set"}
- Facebook: ${shop.facebookUrl || "Not set"}
- Bio: ${shop.bio || "Not set"}

Current Menu Items (${menuItems.length}):
${menuSummary}
${imageNote}

Available categories for addMenuItem / updateMenuItem:
${FOOD_CATEGORIES.join(", ")}`;
}
function buildConversationInput(history, latestMessage, attachedImageUrl, inlineImage) {
  const inputSteps = [];
  for (const msg of history) {
    const contentText = msg.imageUrl ? `${msg.text}
[Attached image URL: ${msg.imageUrl}]` : msg.text;
    if (msg.role === "user") {
      inputSteps.push({
        type: "user_input",
        content: [{ type: "text", text: contentText }]
      });
    } else {
      inputSteps.push({
        type: "model_output",
        content: [{ type: "text", text: contentText }]
      });
    }
  }
  const latestText = attachedImageUrl ? `${latestMessage || "Please inspect this dish photo and ask me for any details needed to add it to my menu."}
[Attached image uploaded to Supabase Storage: ${attachedImageUrl}]` : latestMessage;
  const latestContent = [];
  if (inlineImage && inlineImage.dataBase64 && inlineImage.mimeType) {
    latestContent.push({
      type: "image",
      mime_type: inlineImage.mimeType,
      data: inlineImage.dataBase64
    });
  }
  latestContent.push({ type: "text", text: latestText });
  inputSteps.push({
    type: "user_input",
    content: latestContent
  });
  return inputSteps;
}
var SHOP_MODEL_CANDIDATES = ["gemini-4-hydrogen", "gemini-helium"];
async function callModelWithFallback(ai, payload) {
  let lastErr = null;
  for (const model of SHOP_MODEL_CANDIDATES) {
    try {
      return await ai.interactions.create({
        model,
        input: payload.input,
        system_instruction: payload.system_instruction,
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
  throw lastErr || Object.assign(new Error("AI assistant is temporarily busy."), { statusCode: 503 });
}
async function runShopAssistantTurn(params) {
  const ai = getGeminiClient();
  const safeHistory = normalizeAssistantChatHistory(params.history);
  const safeImageUrl = validateShopAssistantImageUrl(params.imageUrl);
  const cleanMessage = (params.message || "").trim().slice(0, 1500);
  const lang = params.lang === "my" ? "my" : "en";
  const buildFreshInstruction = () => buildSystemInstruction(
    params.executors.getShop(),
    params.executors.getMenuItems(),
    cleanMessage,
    safeImageUrl,
    Boolean(params.inlineImage?.dataBase64),
    lang
  );
  let conversationInput = buildConversationInput(
    safeHistory,
    cleanMessage,
    safeImageUrl,
    params.inlineImage
  );
  const actions = [];
  let pendingDelete = null;
  let didMutateShop = false;
  let didMutateMenu = false;
  let didMutateSpecials = false;
  let finalReply = "";
  let ranToolsLastRound = false;
  const MAX_TOOL_ROUNDS = 4;
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const interaction = await callModelWithFallback(ai, {
      input: conversationInput,
      system_instruction: buildFreshInstruction(),
      tools: SHOP_ASSISTANT_TOOLS
    });
    const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
    const functionCalls = steps.filter(
      (step) => step && step.type === "function_call" && typeof step.name === "string"
    );
    if (functionCalls.length === 0) {
      finalReply = (interaction.output_text || "").trim();
      ranToolsLastRound = false;
      break;
    }
    ranToolsLastRound = true;
    const resultSteps = [];
    for (const call of functionCalls) {
      const args = call.arguments && typeof call.arguments === "object" ? call.arguments : {};
      let toolOutput = { status: "error", error: `Unknown tool: ${call.name}` };
      if (call.name === "getShopInsights") {
        const insights = params.executors.getShopInsights();
        actions.push({
          id: `act_ins_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: "SHOP_INSIGHTS",
          summary: `Profile completeness ${insights.completenessScore}% (${insights.totalItems} items).`,
          insights
        });
        toolOutput = { status: "ok", insights };
      } else if (call.name === "updateShopInfo") {
        const cleanUpdates = sanitizeShopUpdateArgs(args);
        const shopCheck = evaluateShopUpdateCompleteness({
          cleanUpdates,
          currentShop: params.executors.getShop()
        });
        if (!shopCheck.complete) {
          toolOutput = {
            status: "needs_info",
            issues: shopCheck.issues.map((issue) => ({
              field: issue.field,
              guidance: lang === "my" ? issue.messageMy : issue.messageEn
            })),
            remainingMissingProfileFields: shopCheck.remainingMissingProfileFields,
            note: `Do NOT save incomplete info yet. Ask the owner follow-up questions about the issues above. Reminder: Shop Profile/Cover photos (< ${ASSISTANT_UPLOAD_MAX_MB_LABEL}, ${ASSISTANT_UPLOAD_FORMATS_LABEL}) can be uploaded in Shop Settings.`
          };
        } else {
          const result = await params.executors.updateShopInfo(cleanUpdates);
          didMutateShop = true;
          actions.push({
            id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type: "SHOP_UPDATED",
            summary: `Updated ${Object.keys(result.updatedFields).length} shop field(s).`,
            shopChanges: result.updatedFields
          });
          toolOutput = {
            status: "ok",
            updatedFields: result.updatedFields,
            shopName: result.shop.name,
            isOpen: result.shop.isOpen,
            operatingHours: result.shop.operatingHours,
            remainingMissingProfileFields: shopCheck.remainingMissingProfileFields,
            followUpHint: shopCheck.remainingMissingProfileFields.length > 0 ? `Shop profile still misses: ${shopCheck.remainingMissingProfileFields.join(", ")}. Briefly ask the owner if they would like to fill in 1\u20132 of these next!` : "Shop profile fields are complete!"
          };
        }
      } else if (call.name === "addMenuItem") {
        const parsed = sanitizeMenuItemAddArgs(args, safeImageUrl);
        if (!parsed.valid) {
          toolOutput = { status: "error", error: parsed.error };
        } else {
          const currentShop = params.executors.getShop();
          const completeness = evaluateAddMenuItemCompleteness({
            rawArgs: args,
            parsed: parsed.data,
            attachedImageUrl: safeImageUrl,
            existingMenuItems: params.executors.getMenuItems(),
            shopCountry: currentShop.country
          });
          if (!completeness.complete) {
            toolOutput = {
              status: "needs_info",
              missingFields: completeness.missingFields,
              guidance: lang === "my" ? completeness.guidanceMy : completeness.guidanceEn,
              maxUploadSize: ASSISTANT_UPLOAD_MAX_MB_LABEL,
              allowedFormats: ASSISTANT_UPLOAD_FORMATS_LABEL,
              ...completeness.duplicateTitleMatch ? { duplicateTitleWarning: `A dish named "${completeness.duplicateTitleMatch}" already exists in this menu.` } : {}
            };
          } else {
            const addRes = await params.executors.addMenuItem(parsed.data);
            if (!addRes.ok) {
              toolOutput = { status: "error", error: addRes.error };
            } else {
              didMutateMenu = true;
              const item = addRes.item;
              actions.push({
                id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                type: "ITEM_ADDED",
                summary: `Added "${item.title}" to ${item.menuType} menu.`,
                item: {
                  id: item.id,
                  title: item.title,
                  category: item.category,
                  description: item.description,
                  price: item.price,
                  menuType: item.menuType,
                  availableDays: item.availableDays,
                  isHalal: item.isHalal,
                  isVegetarian: item.isVegetarian,
                  image: item.image,
                  stockStatus: item.stockStatus,
                  unitLabel: item.unitLabel,
                  specialDate: item.specialDate
                }
              });
              toolOutput = {
                status: "ok",
                item,
                ...completeness.duplicateTitleMatch ? { duplicateTitleNote: `Note: "${completeness.duplicateTitleMatch}" also exists in the menu.` } : {}
              };
            }
          }
        }
      } else if (call.name === "updateMenuItem") {
        const cleanUpdates = sanitizeMenuItemUpdateArgs(args, safeImageUrl);
        if (Object.keys(cleanUpdates).length === 0) {
          toolOutput = { status: "error", error: "No valid fields provided to update." };
        } else {
          const updRes = await params.executors.updateMenuItem(
            {
              itemId: typeof args.itemId === "string" ? args.itemId : void 0,
              itemName: typeof args.itemName === "string" ? args.itemName : void 0
            },
            cleanUpdates
          );
          if (!updRes.ok) {
            toolOutput = { status: "error", error: updRes.error };
          } else {
            didMutateMenu = true;
            actions.push({
              id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              type: "ITEM_UPDATED",
              summary: `Updated "${updRes.item.title}".`,
              item: {
                id: updRes.item.id,
                title: updRes.item.title,
                category: updRes.item.category,
                price: updRes.item.price,
                menuType: updRes.item.menuType,
                image: updRes.item.image,
                availableDays: updRes.item.availableDays,
                isHalal: updRes.item.isHalal,
                isVegetarian: updRes.item.isVegetarian,
                stockStatus: updRes.item.stockStatus
              },
              updatedFields: updRes.updatedFields
            });
            toolOutput = { status: "ok", item: updRes.item, updatedFields: updRes.updatedFields };
          }
        }
      } else if (call.name === "bulkUpdateMenuItems") {
        const parsed = sanitizeBulkUpdateArgs(args);
        if (!parsed.valid) {
          toolOutput = { status: "error", error: parsed.error };
        } else {
          const bulkRes = await params.executors.bulkUpdateMenuItems(parsed.data);
          if (!bulkRes.ok) {
            toolOutput = { status: "error", error: bulkRes.error };
          } else {
            didMutateMenu = true;
            actions.push({
              id: `act_bulk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              type: "BULK_UPDATED",
              summary: `Updated ${bulkRes.updatedCount} menu item(s).`,
              bulkSummary: {
                updatedCount: bulkRes.updatedCount,
                itemTitles: bulkRes.itemTitles,
                changesDescription: bulkRes.changesDescription
              }
            });
            toolOutput = { status: "ok", ...bulkRes };
          }
        }
      } else if (call.name === "createDailySpecialPost") {
        const title = typeof args.title === "string" ? args.title.trim().slice(0, 100) : "";
        const post = typeof args.post === "string" ? args.post.trim().slice(0, 1e3) : "";
        const image = safeImageUrl || validateShopAssistantImageUrl(args.image) || "";
        if (!title || !post) {
          toolOutput = { status: "error", error: "Both a short title and post details are required." };
        } else {
          const specialRes = await params.executors.createDailySpecialPost({ title, post, image });
          if (!specialRes.ok) {
            toolOutput = { status: "error", error: specialRes.error };
          } else {
            didMutateSpecials = true;
            actions.push({
              id: `act_dsp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              type: "SPECIAL_POST_CREATED",
              summary: `Published Daily Special "${specialRes.specialPost.title}".`,
              specialPost: specialRes.specialPost
            });
            toolOutput = { status: "ok", specialPost: specialRes.specialPost };
          }
        }
      } else if (call.name === "draftPromoCopy") {
        const title = typeof args.title === "string" ? args.title.trim().slice(0, 120) : "Shop Promo";
        const captionEn = typeof args.captionEn === "string" ? args.captionEn.trim().slice(0, 1200) : "";
        const captionMy = typeof args.captionMy === "string" ? args.captionMy.trim().slice(0, 1200) : "";
        const channel = typeof args.channel === "string" && args.channel.trim() ? args.channel.trim().slice(0, 80) : "Facebook / Viber / WhatsApp";
        if (!captionEn && !captionMy) {
          toolOutput = { status: "error", error: "Provide at least one promo caption." };
        } else {
          actions.push({
            id: `act_promo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type: "PROMO_DRAFTED",
            summary: `Drafted promo caption: ${title}`,
            promoDraft: { title, captionEn, captionMy, channel }
          });
          toolOutput = { status: "ok", drafted: true, title, channel };
        }
      } else if (call.name === "deleteMenuItem") {
        const target = params.executors.findMenuItemForDelete({
          itemId: typeof args.itemId === "string" ? args.itemId : void 0,
          itemName: typeof args.itemName === "string" ? args.itemName : void 0
        });
        if (!target) {
          toolOutput = {
            status: "not_found",
            error: "Could not find a matching menu item belonging to this shop."
          };
        } else {
          const confirmCard = {
            id: `act_del_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type: "CONFIRM_DELETE_REQUIRED",
            summary: `Confirm deleting "${target.title}".`,
            item: {
              id: target.id,
              title: target.title,
              category: target.category,
              price: target.price,
              menuType: target.menuType,
              image: target.image
            },
            resolution: "pending"
          };
          pendingDelete = confirmCard;
          actions.push(confirmCard);
          toolOutput = {
            status: "confirmation_required",
            message: "Explicit owner confirmation is required before deleting this item. Ask the owner to confirm via the confirmation button shown below.",
            item: {
              id: target.id,
              title: target.title,
              price: target.price,
              menuType: target.menuType
            }
          };
        }
      }
      resultSteps.push({
        type: "function_result",
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(toolOutput)
      });
    }
    conversationInput = [
      ...conversationInput,
      ...steps,
      ...resultSteps
    ];
  }
  if (ranToolsLastRound && !finalReply) {
    try {
      const synth = await callModelWithFallback(ai, {
        input: conversationInput,
        system_instruction: buildFreshInstruction()
      });
      finalReply = (synth.output_text || "").trim();
    } catch {
    }
  }
  if (!finalReply) {
    finalReply = pendingDelete ? lang === "my" ? `"${pendingDelete.item?.title || ""}" \u1000\u102D\u102F \u1016\u103B\u1000\u103A\u101B\u1014\u103A \u1021\u1031\u102C\u1000\u103A\u1015\u102B \u1021\u1010\u100A\u103A\u1015\u103C\u102F\u1001\u101C\u102F\u1010\u103A\u1000\u102D\u102F \u1014\u103E\u102D\u1015\u103A\u1015\u1031\u1038\u1015\u102B\u104B` : `Please confirm below if you want to delete "${pendingDelete.item?.title || ""}".` : actions.length > 0 ? lang === "my" ? "\u1010\u1031\u102C\u1004\u103A\u1038\u1006\u102D\u102F\u1011\u102C\u1038\u1010\u1032\u1037 \u1021\u1015\u103C\u1031\u102C\u1004\u103A\u1038\u1021\u101C\u1032\u1000\u102D\u102F \u1006\u1031\u102C\u1004\u103A\u101B\u103D\u1000\u103A\u1015\u103C\u102E\u1038\u1015\u102B\u1015\u103C\u102E\u104B" : "Done! Your requested update has been applied." : lang === "my" ? "\u1000\u1030\u100A\u102E\u1015\u1031\u1038\u1014\u102D\u102F\u1004\u103A\u1019\u101A\u1037\u103A \u1021\u1001\u103B\u1000\u103A\u1021\u101C\u1000\u103A\u1000\u102D\u102F \u1015\u102D\u102F\u1019\u102D\u102F\u101B\u103E\u1004\u103A\u1038\u101C\u1004\u103A\u1038\u1005\u103D\u102C \u1015\u103C\u1031\u102C\u1015\u103C\u1015\u1031\u1038\u1014\u102D\u102F\u1004\u103A\u1019\u101C\u102C\u1038\u104B" : "Could you share a bit more detail about what you would like to update?";
  }
  return {
    reply: finalReply,
    actions,
    pendingDelete,
    didMutateShop,
    didMutateMenu,
    didMutateSpecials
  };
}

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

// src/server/firestoreSync.ts
var app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
var serverDb = getFirestore(app);
function isFirestorePermissionError(err) {
  const code = typeof err?.code === "string" ? err.code : "";
  const msg = typeof err?.message === "string" ? err.message : "";
  return code === "permission-denied" || code.endsWith("/permission-denied") || msg.includes("Missing or insufficient permissions");
}
async function syncShopToFirestore(shop) {
  try {
    const ref = doc(serverDb, "shops", shop.id);
    const lat = shop.latitude ?? null;
    const lng = shop.longitude ?? null;
    const payload = {
      id: shop.id,
      ownerId: shop.ownerId || shop.owner_id,
      ownerEmail: (shop.ownerEmail || shop.owner_email || "").trim().toLowerCase(),
      name: shop.name,
      bio: shop.bio || "",
      coverImage: shop.coverImage || shop.cover_image || "",
      avatarImage: shop.avatarImage || shop.avatar_image || "",
      profileImageUrl: shop.profileImageUrl || shop.profile_image_url || "",
      status: shop.status || "APPROVED",
      cuisineType: shop.cuisineType || shop.cuisine_type || "Burmese Cuisine",
      locationArea: shop.locationArea || shop.location_area || "",
      address: shop.address || "",
      city: shop.city || "",
      region: shop.region || "",
      country: shop.country || "",
      facebookUrl: shop.facebookUrl || shop.facebook_url || "",
      website: shop.website || shop.website_url || "",
      whatsappPhone: shop.whatsappPhone || shop.whatsapp_phone || "",
      viberPhone: shop.viberPhone || shop.viber_phone || "",
      lineId: shop.lineId || shop.line_id || "",
      phoneNumber: shop.phoneNumber || shop.phone_number || "",
      isOpen: shop.isOpen !== void 0 ? Boolean(shop.isOpen) : shop.is_open === void 0 ? true : Boolean(shop.is_open),
      operatingHours: shop.operatingHours || shop.operating_hours || "8:00 AM - 8:00 PM",
      serviceBadges: normalizeShopServiceBadges(shop.serviceBadges ?? shop.service_badges),
      isPremium: Boolean(shop.isPremium ?? shop.is_premium),
      createdAt: shop.createdAt || shop.created_at || (/* @__PURE__ */ new Date()).toISOString()
    };
    if (typeof lat === "number" && Number.isFinite(lat)) {
      payload.latitude = lat;
    }
    if (typeof lng === "number" && Number.isFinite(lng)) {
      payload.longitude = lng;
    }
    await setDoc(ref, payload, { merge: true });
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn("syncShopToFirestore error:", err);
    }
  }
}
async function syncMenuItemToFirestore(item, shop) {
  try {
    const menuType = item.menuType || item.menu_type || "PERMANENT";
    const createdAt = item.createdAt || item.created_at || (/* @__PURE__ */ new Date()).toISOString();
    const rawExpiry = item.expiresAt || item.expires_at || null;
    const expiresAt = menuType === "WEEKLY" ? rawExpiry || new Date(Date.parse(createdAt) + 48 * 60 * 60 * 1e3).toISOString() : null;
    const payload = {
      id: item.id,
      shopId: item.shopId || item.shop_id,
      shopName: item.shopName || shop?.name || "",
      shopCountry: item.shopCountry || shop?.country || "",
      shopRegion: item.shopRegion || shop?.region || "",
      shopCity: item.shopCity || shop?.city || "",
      country: item.country || shop?.country || "",
      title: item.title,
      description: item.description || "",
      image: item.image || "",
      imageStoragePath: item.imageStoragePath || item.image_storage_path || null,
      price: Number(item.price) || 0,
      category: item.category || "Noodles & Broth",
      menuType,
      isVegetarian: Boolean(item.isVegetarian ?? item.is_vegetarian),
      isHalal: Boolean(item.isHalal ?? item.is_halal),
      specialDate: item.specialDate || item.special_date || null,
      availableDays: item.availableDays || (item.available_days ? JSON.parse(item.available_days) : null),
      unitLabel: item.unitLabel || item.unit_label || null,
      stockStatus: item.stockStatus || item.stock_status || null,
      createdAt,
      expiresAt
    };
    await Promise.all([
      setDoc(doc(serverDb, "menu_items", item.id), payload, { merge: true }),
      setDoc(doc(serverDb, "items", item.id), payload, { merge: true })
    ]);
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn("syncMenuItemToFirestore error:", err);
    }
  }
}
async function syncDailySpecialToFirestore(post) {
  try {
    const payload = {
      id: post.id,
      shopId: post.shopId || post.shop_id,
      shopName: post.shopName || post.shop_name || "Local Kitchen",
      shopAvatarImage: post.shopAvatarImage || post.shop_avatar_image || "",
      shopCountry: post.shopCountry || post.shop_country || "",
      shopRegion: post.shopRegion || post.shop_region || "",
      shopCity: post.shopCity || post.shop_city || "",
      title: post.title,
      post: post.post,
      image: post.image || "",
      imageStoragePath: post.imageStoragePath || post.image_storage_path || "",
      createdAt: post.createdAt || post.created_at || (/* @__PURE__ */ new Date()).toISOString(),
      expiresAt: post.expiresAt || post.expires_at
    };
    await setDoc(doc(serverDb, "daily_special_posts", post.id), payload, { merge: true });
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn("syncDailySpecialToFirestore error:", err);
    }
  }
}
async function adjustShopItemCountInFirestore(shopId, delta) {
  const cleanShopId = (shopId || "").trim();
  if (!cleanShopId || !Number.isFinite(delta) || delta === 0) return;
  try {
    const ref = doc(serverDb, "shops", cleanShopId);
    if (delta > 0) {
      await setDoc(ref, { itemCount: increment(Math.floor(delta)) }, { merge: true });
    } else {
      const snap = await getDoc(ref).catch(() => null);
      const currentCount = snap?.exists() && typeof snap.data()?.itemCount === "number" ? Math.max(0, Math.floor(snap.data().itemCount)) : 0;
      const nextCount = Math.max(0, currentCount + Math.floor(delta));
      await setDoc(ref, { itemCount: nextCount }, { merge: true });
    }
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn("adjustShopItemCountInFirestore error:", err);
    }
  }
}
async function getShopByIdFromFirestore(shopId) {
  const cleanShopId = (shopId || "").trim();
  if (!cleanShopId) return null;
  try {
    const snap = await getDoc(doc(serverDb, "shops", cleanShopId));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn("getShopByIdFromFirestore error:", err);
    }
    return null;
  }
}
async function getShopItemsFromFirestore(shopId) {
  const cleanShopId = (shopId || "").trim();
  if (!cleanShopId) return [];
  try {
    const [primarySnap, legacySnap] = await Promise.all([
      getDocs(query(collection(serverDb, "menu_items"), where("shopId", "==", cleanShopId))).catch(() => null),
      getDocs(query(collection(serverDb, "items"), where("shopId", "==", cleanShopId))).catch(() => null)
    ]);
    const merged = /* @__PURE__ */ new Map();
    legacySnap?.forEach((d) => merged.set(d.id, { id: d.id, ...d.data() }));
    primarySnap?.forEach((d) => merged.set(d.id, { id: d.id, ...d.data() }));
    return Array.from(merged.values());
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn("getShopItemsFromFirestore error:", err);
    }
    return [];
  }
}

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
function computeDailySpecialExpiry(createdAtIso) {
  const createdMs = Date.parse(createdAtIso);
  const baseMs = Number.isFinite(createdMs) ? createdMs : Date.now();
  return new Date(baseMs + DAILY_SPECIAL_TTL_MS).toISOString();
}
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
function validateDailySpecialInput(input) {
  const title = (input.title || "").trim();
  const post = (input.post || "").trim();
  if (!title) {
    return { valid: false, error: "Please enter a title for your Daily Special post." };
  }
  if (title.length > 160) {
    return { valid: false, error: "Title must be 160 characters or fewer." };
  }
  if (!post) {
    return { valid: false, error: "Please write your Daily Special post details." };
  }
  return { valid: true };
}

// src/utils/weeklyMenuHelpers.ts
var WEEKLY_MENU_TTL_MS = 48 * 60 * 60 * 1e3;
function computeWeeklyMenuExpiry(createdAtIso) {
  const parsed = createdAtIso ? Date.parse(createdAtIso) : NaN;
  const baseMs = Number.isFinite(parsed) ? parsed : Date.now();
  return new Date(baseMs + WEEKLY_MENU_TTL_MS).toISOString();
}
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
function resolveMenuItemExpiryOnUpdate(options) {
  const resolvedType = options.nextMenuType || options.existingMenuType;
  if (resolvedType !== "WEEKLY") {
    return null;
  }
  if (options.requestedExpiresAt && Number.isFinite(Date.parse(options.requestedExpiresAt))) {
    return new Date(Date.parse(options.requestedExpiresAt)).toISOString();
  }
  if (options.existingMenuType && options.existingMenuType !== "WEEKLY") {
    return computeWeeklyMenuExpiry(options.nowIso);
  }
  if (options.existingExpiresAt && Number.isFinite(Date.parse(options.existingExpiresAt))) {
    return new Date(Date.parse(options.existingExpiresAt)).toISOString();
  }
  if (options.existingCreatedAt && Number.isFinite(Date.parse(options.existingCreatedAt))) {
    return computeWeeklyMenuExpiry(options.existingCreatedAt);
  }
  return computeWeeklyMenuExpiry(options.nowIso);
}

// src/utils/menuLimitHelpers.ts
var MENU_ITEM_MAX_PER_TYPE = 6;
var REGULAR_MENU_MAX_PER_TYPE = 10;
var GROCERY_MAX_PER_TYPE = 20;
function isLimitedMenuType(menuType) {
  return menuType === "WEEKLY" || menuType === "PERMANENT" || menuType === "GROCERY";
}
function getMenuTypeDisplayLabel(menuType) {
  if (menuType === "WEEKLY") return "Weekly";
  if (menuType === "PERMANENT") return "Regular Menu";
  if (menuType === "GROCERY") return "Grocery";
  if (menuType === "SPECIAL") return "Daily Special";
  return "All Menu";
}
function getMaxLimitForMenuType(menuType, isPremium = false) {
  if (isPremium) return Infinity;
  if (menuType === "GROCERY") return GROCERY_MAX_PER_TYPE;
  if (menuType === "PERMANENT") return REGULAR_MENU_MAX_PER_TYPE;
  return MENU_ITEM_MAX_PER_TYPE;
}
function countMenuItemsByType(items, targetMenuType, excludeItemId, nowMs = Date.now()) {
  return items.reduce((count, item) => {
    if (!item) return count;
    if (excludeItemId && item.id === excludeItemId) return count;
    if (isWeeklyMenuItemExpired(item, nowMs)) return count;
    return item.menuType === targetMenuType ? count + 1 : count;
  }, 0);
}
function validateMenuItemLimit(items, targetMenuType, excludeItemId, isPremium = false) {
  const maxLimit = getMaxLimitForMenuType(targetMenuType, isPremium);
  if (!isLimitedMenuType(targetMenuType)) {
    return {
      allowed: true,
      currentCount: 0,
      maxLimit,
      remaining: maxLimit
    };
  }
  const currentCount = countMenuItemsByType(items, targetMenuType, excludeItemId);
  const existingTargetItem = excludeItemId ? items.find((item) => item && item.id === excludeItemId) : void 0;
  const isEditingSameTypeInPlace = Boolean(
    existingTargetItem && existingTargetItem.menuType === targetMenuType
  );
  const allowed = isPremium || isEditingSameTypeInPlace || currentCount < maxLimit;
  const remaining = isPremium ? 999 : Math.max(0, maxLimit - currentCount);
  if (!allowed) {
    const label = getMenuTypeDisplayLabel(targetMenuType);
    return {
      allowed: false,
      currentCount,
      maxLimit,
      remaining: 0,
      error: `${label} is limited to ${maxLimit} items per shop (${currentCount}/${maxLimit}). Delete or move an existing ${label} item first, or subscribe to Premium Shop for unlimited items.`
    };
  }
  return {
    allowed: true,
    currentCount,
    maxLimit,
    remaining
  };
}

// src/server/vercel/assistantShared.ts
import { createClient } from "@supabase/supabase-js";
import { collection as collection2, getDocs as getDocs2, query as query2, where as where2 } from "firebase/firestore";

// src/server/firebaseAuthVerify.ts
import crypto from "crypto";
var GOOGLE_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var cachedCerts = null;
var cachedCertsExpiresAt = 0;
function decodeBase64UrlJson(segment) {
  try {
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - normalized.length % 4);
    const json = Buffer.from(normalized + pad, "base64").toString("utf8");
    return JSON.parse(json);
  } catch {
    return null;
  }
}
function decodeBase64UrlBuffer(segment) {
  try {
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - normalized.length % 4);
    return Buffer.from(normalized + pad, "base64");
  } catch {
    return null;
  }
}
async function fetchFirebasePublicCerts() {
  const now = Date.now();
  if (cachedCerts && Object.keys(cachedCerts).length > 0 && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6e3);
  try {
    const res = await fetch(GOOGLE_CERTS_URL, { method: "GET", signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Failed to fetch Firebase public certificates (${res.status}).`);
    }
    const certs = await res.json();
    if (!certs || typeof certs !== "object" || Object.keys(certs).length === 0) {
      throw new Error("Received empty Firebase public certificate set.");
    }
    const cacheControl = res.headers.get("cache-control") || "";
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
    const ttlSeconds = maxAgeMatch ? Math.max(60, Math.min(86400, Number(maxAgeMatch[1]))) : 3600;
    cachedCerts = certs;
    cachedCertsExpiresAt = now + ttlSeconds * 1e3;
    return certs;
  } finally {
    clearTimeout(timeout);
  }
}
function looksLikeJwt(token) {
  const parts = token.split(".");
  return parts.length === 3 && parts.every((p) => p.length > 0);
}
async function verifyFirebaseIdTokenDetailed(idToken, expectedProjectId = firebaseConfig.projectId) {
  const trimmed = (idToken || "").trim();
  if (!trimmed) return { user: null, reason: "missing" };
  if (!looksLikeJwt(trimmed)) return { user: null, reason: "not_jwt" };
  const [headerB64, payloadB64, signatureB64] = trimmed.split(".");
  const header = decodeBase64UrlJson(headerB64);
  const payload = decodeBase64UrlJson(payloadB64);
  const signature = decodeBase64UrlBuffer(signatureB64);
  if (!header || !payload || !signature) return { user: null, reason: "malformed" };
  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    return { user: null, reason: "bad_alg" };
  }
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
  const nowSec = Math.floor(Date.now() / 1e3);
  if (payload.aud !== expectedProjectId) return { user: null, reason: "invalid_project" };
  if (payload.iss !== expectedIssuer) return { user: null, reason: "invalid_issuer" };
  if (typeof payload.sub !== "string" || !payload.sub.trim() || payload.sub.length > 128) {
    return { user: null, reason: "invalid_subject" };
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
    return { user: null, reason: "expired" };
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) {
    return { user: null, reason: "issued_in_future" };
  }
  try {
    let certs = await fetchFirebasePublicCerts();
    let certPem = certs[header.kid];
    if (!certPem) {
      cachedCertsExpiresAt = 0;
      certs = await fetchFirebasePublicCerts();
      certPem = certs[header.kid];
    }
    if (!certPem) return { user: null, reason: "unknown_kid" };
    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const isValid = verifier.verify(certPem, signature);
    if (!isValid) return { user: null, reason: "bad_signature" };
    return {
      user: {
        uid: payload.sub.trim(),
        email: typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "",
        emailVerified: Boolean(payload.email_verified),
        name: typeof payload.name === "string" ? payload.name.trim() : void 0
      }
    };
  } catch {
    return { user: null, reason: "cert_fetch_failed" };
  }
}

// src/server/vercel/assistantShared.ts
var SHOP_PROFILES_BUCKET = "shop-profiles";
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
function mapFsShopToSnapshot(shop) {
  return {
    id: String(shop.id || ""),
    ownerId: String(shop.ownerId || shop.owner_id || ""),
    ownerEmail: String(shop.ownerEmail || shop.owner_email || ""),
    name: String(shop.name || ""),
    bio: String(shop.bio || ""),
    cuisineType: String(shop.cuisineType || shop.cuisine_type || ""),
    locationArea: String(shop.locationArea || shop.location_area || ""),
    address: String(shop.address || ""),
    city: String(shop.city || ""),
    region: String(shop.region || ""),
    country: String(shop.country || ""),
    phoneNumber: String(shop.phoneNumber || shop.phone_number || ""),
    whatsappPhone: String(shop.whatsappPhone || shop.whatsapp_phone || ""),
    viberPhone: String(shop.viberPhone || shop.viber_phone || ""),
    lineId: String(shop.lineId || shop.line_id || ""),
    facebookUrl: String(shop.facebookUrl || shop.facebook_url || ""),
    website: String(shop.website || ""),
    operatingHours: String(shop.operatingHours || shop.operating_hours || ""),
    isOpen: shop.isOpen !== void 0 ? Boolean(shop.isOpen) : true,
    isPremium: Boolean(shop.isPremium ?? shop.is_premium),
    latitude: typeof shop.latitude === "number" ? shop.latitude : null,
    longitude: typeof shop.longitude === "number" ? shop.longitude : null,
    profileImageUrl: String(shop.profileImageUrl || shop.profile_image_url || ""),
    avatarImage: String(shop.avatarImage || shop.avatar_image || ""),
    coverImage: String(shop.coverImage || shop.cover_image || "")
  };
}
function mapFsItemToSnapshot(item) {
  const availableDays = Array.isArray(item.availableDays) ? item.availableDays.filter((d) => typeof d === "string") : null;
  return {
    id: String(item.id || ""),
    shopId: String(item.shopId || item.shop_id || ""),
    title: String(item.title || ""),
    category: String(item.category || "Noodles & Broth"),
    description: String(item.description || ""),
    price: Number(item.price) || 0,
    menuType: item.menuType || item.menu_type || "PERMANENT",
    availableDays,
    isHalal: Boolean(item.isHalal ?? item.is_halal),
    isVegetarian: Boolean(item.isVegetarian ?? item.is_vegetarian),
    image: String(item.image || ""),
    imageStoragePath: item.imageStoragePath || item.image_storage_path || null,
    unitLabel: item.unitLabel || item.unit_label || null,
    stockStatus: item.stockStatus || item.stock_status || null,
    specialDate: item.specialDate || item.special_date || null,
    createdAt: item.createdAt || item.created_at || (/* @__PURE__ */ new Date()).toISOString(),
    expiresAt: item.expiresAt || item.expires_at || null
  };
}
async function verifyOwnedShopInFirestore(req, shopId) {
  const authHeader = String(req.headers?.authorization || req.headers?.Authorization || "");
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!bearer) {
    return {
      status: 401,
      code: "AUTH_REQUIRED",
      error: "Authentication required. Please sign in as the shop owner."
    };
  }
  const verifyResult = await verifyFirebaseIdTokenDetailed(bearer);
  if (!verifyResult.user?.uid) {
    if (verifyResult.reason === "cert_fetch_failed") {
      return {
        status: 503,
        code: "AUTH_VERIFICATION_UNAVAILABLE",
        error: "Could not verify your sign-in right now. Please try again in a moment."
      };
    }
    if (verifyResult.reason === "not_jwt") {
      return {
        status: 401,
        code: "LEGACY_TOKEN_NOT_SUPPORTED",
        error: "Your sign-in session needs a quick refresh. Please sign out and sign in again to use BurMeal Help."
      };
    }
    if (verifyResult.reason === "expired") {
      return {
        status: 401,
        code: "EXPIRED_FIREBASE_TOKEN",
        error: "Your sign-in session expired. Please tap Retry or sign in again."
      };
    }
    return {
      status: 401,
      code: "INVALID_FIREBASE_TOKEN",
      error: "Invalid or expired Firebase sign-in session. Please sign in again."
    };
  }
  const verified = verifyResult.user;
  const cleanShopId = (shopId || "").trim();
  if (!cleanShopId) {
    return { status: 400, code: "SHOP_ID_REQUIRED", error: "Shop ID is required." };
  }
  const shop = await getShopByIdFromFirestore(cleanShopId);
  if (!shop) {
    return { status: 404, code: "SHOP_NOT_FOUND", error: "Shop not found." };
  }
  const ownerId = String(shop.ownerId || shop.owner_id || "");
  const ownerEmail = String(shop.ownerEmail || shop.owner_email || "").trim().toLowerCase();
  const userEmail = String(verified.email || "").trim().toLowerCase();
  const matchesOwner = ownerId && ownerId === verified.uid || ownerEmail && userEmail && ownerEmail === userEmail;
  if (!matchesOwner) {
    return {
      status: 403,
      code: "SHOP_ACCESS_DENIED",
      error: "You are not authorized to manage this shop."
    };
  }
  return {
    status: 200,
    user: verified,
    shopData: shop,
    shopSnapshot: mapFsShopToSnapshot(shop)
  };
}
async function loadActiveShopItemsFromFirestore(shopId) {
  const items = await getShopItemsFromFirestore(shopId);
  return items.map(mapFsItemToSnapshot).filter(
    (item) => !isWeeklyMenuItemExpired({
      menuType: item.menuType,
      createdAt: item.createdAt,
      expiresAt: item.expiresAt || void 0
    })
  );
}
function extractDeletableSupabasePath(rawUrlOrPath, bucket) {
  const trimmed = (rawUrlOrPath || "").trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) {
    const marker = `/storage/v1/object/public/${bucket}/`;
    const idx = trimmed.indexOf(marker);
    if (idx === -1) return null;
    const rel = trimmed.slice(idx + marker.length).split("?")[0].trim();
    return rel ? decodeURIComponent(rel) : null;
  }
  if (trimmed.includes("..") || trimmed.startsWith("/")) return null;
  return trimmed;
}
async function loadTrustedVisionImage(imageUrl) {
  const safe = validateShopAssistantImageUrl(imageUrl);
  if (!safe) return void 0;
  const configuredSupabaseUrl = normalizeSupabaseOriginUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL) || "";
  if (!isTrustedSupabaseAssetUrl(safe, configuredSupabaseUrl, SHOP_PROFILES_BUCKET)) {
    return void 0;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5e3);
  try {
    const resp = await fetch(safe, { signal: controller.signal });
    if (!resp.ok) return void 0;
    const rawMime = (resp.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const mimeType = rawMime === "image/png" || rawMime === "image/jpeg" || rawMime === "image/webp" || rawMime === "image/gif" ? rawMime : "image/jpeg";
    const contentLength = Number(resp.headers.get("content-length") || "0");
    if (contentLength > 3 * 1024 * 1024) return void 0;
    const arrayBuf = await resp.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 3 * 1024 * 1024) return void 0;
    return { mimeType, dataBase64: Buffer.from(arrayBuf).toString("base64") };
  } catch {
    return void 0;
  } finally {
    clearTimeout(timeout);
  }
}

// src/server/vercel/chat.ts
async function handler(req, res) {
  if (!ensurePostJson(req, res)) return;
  try {
    const body = await readJsonBody(req);
    const { shopId, message, history, imageUrl, imageStoragePath, lang } = body || {};
    const authResult = await verifyOwnedShopInFirestore(req, typeof shopId === "string" ? shopId : "");
    if (authResult.status !== 200) {
      return res.status(authResult.status).json({ error: authResult.error, code: authResult.code });
    }
    const cleanMessage = typeof message === "string" ? message.trim() : "";
    const safeImageUrl = validateShopAssistantImageUrl(imageUrl);
    const safeStoragePath = typeof imageStoragePath === "string" && imageStoragePath.trim() ? extractDeletableSupabasePath(imageStoragePath.trim(), SHOP_PROFILES_BUCKET) || null : safeImageUrl ? extractDeletableSupabasePath(safeImageUrl, SHOP_PROFILES_BUCKET) || null : null;
    if (!cleanMessage && !safeImageUrl) {
      return res.status(400).json({ error: "Please enter a message or attach a dish image." });
    }
    let currentShopData = { ...authResult.shopData };
    let currentShopSnapshot = authResult.shopSnapshot;
    let cachedItems = await loadActiveShopItemsFromFirestore(currentShopSnapshot.id);
    const [inlineImage, followsSnap, specialsSnap] = await Promise.all([
      loadTrustedVisionImage(safeImageUrl),
      getDocs3(query3(collection3(serverDb, "follows"), where3("shopId", "==", currentShopSnapshot.id))).catch(
        () => null
      ),
      getDocs3(
        query3(collection3(serverDb, "daily_special_posts"), where3("shopId", "==", currentShopSnapshot.id))
      ).catch(() => null)
    ]);
    const followerCount = followsSnap?.size ?? (Number(currentShopData.followerCount) || 0);
    const activeSpecialPosts = [];
    specialsSnap?.forEach((d) => {
      const p = { id: d.id, ...d.data() };
      if (!isDailySpecialExpired(p)) activeSpecialPosts.push(p);
    });
    const result = await runShopAssistantTurn({
      message: cleanMessage,
      history,
      imageUrl: safeImageUrl,
      inlineImage,
      lang: lang === "my" ? "my" : "en",
      executors: {
        getShop: () => currentShopSnapshot,
        getMenuItems: () => cachedItems,
        getShopInsights: () => computeShopInsights(currentShopSnapshot, cachedItems, followerCount, activeSpecialPosts.length),
        updateShopInfo: async (updates) => {
          currentShopData = { ...currentShopData, ...updates };
          await syncShopToFirestore(currentShopData);
          currentShopSnapshot = mapFsShopToSnapshot(currentShopData);
          return { updatedFields: updates, shop: currentShopSnapshot };
        },
        addMenuItem: async (input) => {
          const itemId = `item_${Date.now()}_${crypto2.randomBytes(2).toString("hex")}`;
          if (isLimitedMenuType(input.menuType)) {
            const limitCheck = validateMenuItemLimit(
              cachedItems.map((i) => ({
                id: i.id,
                menuType: i.menuType,
                createdAt: i.createdAt,
                expiresAt: i.expiresAt || void 0
              })),
              input.menuType,
              itemId,
              Boolean(currentShopSnapshot.isPremium)
            );
            if (!limitCheck.allowed) {
              return { ok: false, error: limitCheck.error || "Menu item limit reached for this menu type." };
            }
          }
          const rawImage = input.image || safeImageUrl || "";
          const finalStoragePath = safeStoragePath && rawImage === safeImageUrl ? safeStoragePath : extractDeletableSupabasePath(rawImage, SHOP_PROFILES_BUCKET) || null;
          const now = (/* @__PURE__ */ new Date()).toISOString();
          const expiresAt = input.menuType === "WEEKLY" ? computeWeeklyMenuExpiry(now) : null;
          const newItem = {
            id: itemId,
            shopId: currentShopSnapshot.id,
            title: input.title,
            category: input.category,
            description: input.description || "",
            price: Number(input.price),
            menuType: input.menuType,
            availableDays: input.availableDays && input.availableDays.length > 0 ? input.availableDays : null,
            isHalal: Boolean(input.isHalal),
            isVegetarian: Boolean(input.isVegetarian),
            image: rawImage,
            imageStoragePath: finalStoragePath,
            unitLabel: input.unitLabel || null,
            stockStatus: input.stockStatus || null,
            specialDate: input.specialDate || null,
            createdAt: now,
            expiresAt
          };
          await syncMenuItemToFirestore(newItem, currentShopData);
          await adjustShopItemCountInFirestore(currentShopSnapshot.id, 1);
          cachedItems = [newItem, ...cachedItems];
          return { ok: true, item: newItem };
        },
        updateMenuItem: async (itemIdOrName, updates) => {
          const matched = matchShopMenuItemByNameOrId(
            cachedItems,
            itemIdOrName.itemName,
            itemIdOrName.itemId
          );
          if (!matched) {
            return {
              ok: false,
              error: "No matching menu item found in this shop. Please check the exact dish name."
            };
          }
          const nextMenuType = updates.menuType || matched.menuType;
          if (nextMenuType !== matched.menuType && isLimitedMenuType(nextMenuType)) {
            const limitCheck = validateMenuItemLimit(
              cachedItems.map((i) => ({
                id: i.id,
                menuType: i.menuType,
                createdAt: i.createdAt,
                expiresAt: i.expiresAt || void 0
              })),
              nextMenuType,
              matched.id,
              Boolean(currentShopSnapshot.isPremium)
            );
            if (!limitCheck.allowed) {
              return { ok: false, error: limitCheck.error || "Menu item limit reached for that menu type." };
            }
          }
          const nextImage = typeof updates.image === "string" && updates.image.trim() ? updates.image.trim() : matched.image;
          const nextStoragePath = typeof updates.image === "string" && updates.image.trim() ? safeStoragePath && updates.image.trim() === safeImageUrl ? safeStoragePath : extractDeletableSupabasePath(nextImage, SHOP_PROFILES_BUCKET) || null : matched.imageStoragePath || null;
          const expiresAt = resolveMenuItemExpiryOnUpdate({
            existingMenuType: matched.menuType,
            existingCreatedAt: matched.createdAt,
            existingExpiresAt: matched.expiresAt || void 0,
            nextMenuType
          });
          const updated = {
            ...matched,
            ...updates,
            menuType: nextMenuType,
            image: nextImage,
            imageStoragePath: nextStoragePath,
            expiresAt
          };
          await syncMenuItemToFirestore(updated, currentShopData);
          cachedItems = cachedItems.map((i) => i.id === updated.id ? updated : i);
          return { ok: true, item: updated, updatedFields: updates };
        },
        bulkUpdateMenuItems: async (args) => {
          let matched = cachedItems;
          if (args.itemIds && args.itemIds.length > 0) {
            const idSet = new Set(args.itemIds);
            matched = matched.filter((r) => idSet.has(r.id));
          }
          if (args.targetMenuType) {
            matched = matched.filter((r) => r.menuType === args.targetMenuType);
          }
          if (args.targetCategory) {
            const catQ = args.targetCategory.toLowerCase();
            matched = matched.filter((r) => String(r.category || "").toLowerCase().includes(catQ));
          }
          matched = matched.slice(0, MAX_BULK_UPDATE_ITEMS);
          if (matched.length === 0) {
            return { ok: false, error: "No matching menu items found in your shop for that filter." };
          }
          const changeParts = [];
          if (args.percentDelta !== void 0) {
            changeParts.push(`Price ${args.percentDelta > 0 ? "+" : ""}${args.percentDelta}%`);
          }
          if (args.fixedDelta !== void 0) {
            changeParts.push(`Price ${args.fixedDelta > 0 ? "+" : ""}${args.fixedDelta}`);
          }
          if (args.availableDays !== void 0) {
            changeParts.push(
              args.availableDays && args.availableDays.length > 0 ? `Days: ${args.availableDays.join(", ")}` : "Cleared scheduled days"
            );
          }
          if (args.stockStatus !== void 0) changeParts.push(`Stock: ${args.stockStatus}`);
          if (args.isHalal !== void 0) changeParts.push(args.isHalal ? "Halal: Yes" : "Halal: No");
          if (args.isVegetarian !== void 0) {
            changeParts.push(args.isVegetarian ? "Vegetarian: Yes" : "Vegetarian: No");
          }
          const updatedMap = /* @__PURE__ */ new Map();
          const titles = [];
          for (const item of matched) {
            const nextItem = {
              ...item,
              price: args.percentDelta !== void 0 || args.fixedDelta !== void 0 ? computeBulkPriceValue(Number(item.price) || 0, args.percentDelta, args.fixedDelta) : item.price,
              availableDays: args.availableDays !== void 0 ? args.availableDays : item.availableDays,
              stockStatus: args.stockStatus !== void 0 ? args.stockStatus : item.stockStatus,
              isHalal: args.isHalal !== void 0 ? args.isHalal : item.isHalal,
              isVegetarian: args.isVegetarian !== void 0 ? args.isVegetarian : item.isVegetarian
            };
            await syncMenuItemToFirestore(nextItem, currentShopData);
            updatedMap.set(nextItem.id, nextItem);
            titles.push(nextItem.title);
          }
          cachedItems = cachedItems.map((i) => updatedMap.get(i.id) || i);
          return {
            ok: true,
            updatedCount: titles.length,
            itemTitles: titles,
            changesDescription: changeParts.join(" \xB7 ") || "Updated items"
          };
        },
        createDailySpecialPost: async ({ title, post, image }) => {
          const validation = validateDailySpecialInput({ title, post });
          if (!validation.valid) {
            return { ok: false, error: validation.error || "Please provide a valid title and post message." };
          }
          if (activeSpecialPosts.length >= 1) {
            return {
              ok: false,
              error: "You already have 1 active Daily Special post (48h limit). Delete or wait for it to expire before posting another."
            };
          }
          const postId = `dsp_${Date.now()}_${crypto2.randomUUID().slice(0, 6)}`;
          const createdAt = (/* @__PURE__ */ new Date()).toISOString();
          const expiresAt = computeDailySpecialExpiry(createdAt);
          const nextImage = image || safeImageUrl || "";
          const nextStoragePath = nextImage && nextImage === safeImageUrl && safeStoragePath ? safeStoragePath : nextImage ? extractDeletableSupabasePath(nextImage, SHOP_PROFILES_BUCKET) || "" : "";
          const payload = {
            id: postId,
            shopId: currentShopSnapshot.id,
            shopName: currentShopSnapshot.name,
            shopAvatarImage: currentShopSnapshot.profileImageUrl || currentShopSnapshot.avatarImage || "",
            shopCountry: currentShopSnapshot.country || "",
            shopRegion: currentShopSnapshot.region || "",
            shopCity: currentShopSnapshot.city || "",
            title: title.trim(),
            post: post.trim(),
            image: nextImage,
            imageStoragePath: nextStoragePath,
            createdAt,
            expiresAt
          };
          await syncDailySpecialToFirestore(payload);
          activeSpecialPosts.push(payload);
          return {
            ok: true,
            specialPost: {
              id: payload.id,
              title: payload.title,
              post: payload.post,
              image: payload.image,
              expiresAt: payload.expiresAt
            }
          };
        },
        findMenuItemForDelete: (itemIdOrName) => matchShopMenuItemByNameOrId(cachedItems, itemIdOrName.itemName, itemIdOrName.itemId)
      }
    });
    return res.status(200).json({
      success: true,
      ...result
    });
  } catch (err) {
    console.error("Vercel Shop Assistant chat error:", err);
    const status = typeof err?.statusCode === "number" ? err.statusCode : typeof err?.status === "number" ? err.status : 500;
    const message = status === 429 ? "AI assistant rate limit reached. Please wait a moment and try again." : status === 401 || status === 403 ? "AI assistant could not authenticate with Gemini API." : err?.message || "BurMeal Help encountered an error. Please try again.";
    return res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
}
export {
  handler as default
};
