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

// src/server/firestoreSync.ts
var app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
var serverDb = getFirestore(app);
function isFirestorePermissionError(err) {
  const code = typeof err?.code === "string" ? err.code : "";
  const msg = typeof err?.message === "string" ? err.message : "";
  return code === "permission-denied" || code.endsWith("/permission-denied") || msg.includes("Missing or insufficient permissions");
}
async function getMenuItemsByIdsFromFirestore(itemIds) {
  const uniqueIds = Array.from(
    new Set(itemIds.filter((id) => typeof id === "string" && id.trim().length > 0))
  ).slice(0, 100);
  const result = {};
  if (uniqueIds.length === 0) return result;
  await Promise.all(
    uniqueIds.map(async (id) => {
      try {
        const primarySnap = await getDoc(doc(serverDb, "menu_items", id));
        if (primarySnap.exists()) {
          result[id] = { id, ...primarySnap.data() };
          return;
        }
        const legacySnap = await getDoc(doc(serverDb, "items", id));
        if (legacySnap.exists()) {
          result[id] = { id, ...legacySnap.data() };
        }
      } catch (err) {
        if (!isFirestorePermissionError(err)) {
          console.warn("getMenuItemsByIdsFromFirestore error:", err);
        }
      }
    })
  );
  return result;
}
async function getMenuItemFromFirestore(itemId) {
  try {
    const snap = await getDoc(doc(serverDb, "menu_items", itemId));
    return snap.exists() ? snap.data() : null;
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn("getMenuItemFromFirestore error:", err);
    }
    return null;
  }
}
async function deleteMenuItemFromFirestore(itemId) {
  try {
    await Promise.all([
      deleteDoc(doc(serverDb, "menu_items", itemId)),
      deleteDoc(doc(serverDb, "items", itemId))
    ]);
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn("deleteMenuItemFromFirestore error:", err);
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
function shouldExecuteDelete(confirmed) {
  return confirmed === true;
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

// src/utils/weeklyMenuHelpers.ts
var WEEKLY_MENU_TTL_MS = 48 * 60 * 60 * 1e3;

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
        error: "Your sign-in session needs a quick refresh. Please sign out and sign in again to use the AI Shop Assistant."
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
function getServiceSupabase() {
  const supabaseUrl = normalizeSupabaseOriginUrl(
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  );
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim().replace(/^['"]|['"]$/g, "");
  if (!supabaseUrl || !serviceKey) return null;
  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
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

// src/server/vercel/confirm-delete.ts
async function handler(req, res) {
  if (!ensurePostJson(req, res)) return;
  try {
    const body = await readJsonBody(req);
    const { shopId, itemId, confirmed } = body || {};
    if (!shouldExecuteDelete(confirmed)) {
      return res.status(400).json({ error: "Explicit confirmation is required before deleting a menu item." });
    }
    const authResult = await verifyOwnedShopInFirestore(req, typeof shopId === "string" ? shopId : "");
    if (authResult.status !== 200) {
      return res.status(authResult.status).json({ error: authResult.error, code: authResult.code });
    }
    const cleanItemId = typeof itemId === "string" ? itemId.trim() : "";
    if (!cleanItemId) {
      return res.status(400).json({ error: "Menu item ID is required to confirm deletion." });
    }
    let existingItem = await getMenuItemFromFirestore(cleanItemId);
    if (!existingItem) {
      const fallbackMap = await getMenuItemsByIdsFromFirestore([cleanItemId]);
      existingItem = fallbackMap[cleanItemId] || null;
    }
    if (!existingItem || String(existingItem.shopId || existingItem.shop_id || "") !== authResult.shopSnapshot.id) {
      return res.status(404).json({ error: "Menu item not found inside your shop." });
    }
    await deleteMenuItemFromFirestore(cleanItemId);
    await adjustShopItemCountInFirestore(authResult.shopSnapshot.id, -1);
    const storagePath = typeof existingItem.imageStoragePath === "string" && existingItem.imageStoragePath.trim() ? extractDeletableSupabasePath(existingItem.imageStoragePath, SHOP_PROFILES_BUCKET) : typeof existingItem.image === "string" ? extractDeletableSupabasePath(existingItem.image, SHOP_PROFILES_BUCKET) : null;
    if (storagePath && storagePath.startsWith(`menu-items/${authResult.shopSnapshot.id}/`)) {
      const supabase = getServiceSupabase();
      if (supabase) {
        await supabase.storage.from(SHOP_PROFILES_BUCKET).remove([storagePath]).catch(() => {
        });
      }
    }
    const action = {
      id: `act_deleted_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: "ITEM_DELETED",
      summary: `Deleted "${existingItem.title || cleanItemId}" from your menu.`,
      item: {
        id: cleanItemId,
        title: String(existingItem.title || ""),
        category: String(existingItem.category || ""),
        price: Number(existingItem.price) || 0,
        menuType: String(existingItem.menuType || "PERMANENT"),
        image: String(existingItem.image || "")
      },
      resolution: "confirmed"
    };
    return res.status(200).json({
      success: true,
      deletedItemId: cleanItemId,
      action
    });
  } catch (err) {
    console.error("Vercel confirm-delete error:", err);
    return res.status(500).json({ error: "Failed to delete menu item." });
  }
}
export {
  handler as default
};
