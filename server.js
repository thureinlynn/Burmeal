// server.ts
import express from "express";
import { createServer as createViteServer } from "vite";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import path2 from "path";
import { createClient } from "@supabase/supabase-js";

// src/server/db.ts
import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
var DB_PATH = path.resolve(process.cwd(), "data", "burmeal.db");
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
var db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('CUSTOMER', 'SHOP_OWNER', 'ADMIN')),
      avatar_url TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS shops (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL,
      bio TEXT NOT NULL,
      cover_image TEXT NOT NULL,
      avatar_image TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('PENDING', 'APPROVED', 'REJECTED')),
      cuisine_type TEXT NOT NULL,
      location_area TEXT NOT NULL,
      address TEXT,
      city TEXT,
      region TEXT,
      country TEXT,
      profile_image_url TEXT,
      latitude REAL,
      longitude REAL,
      facebook_url TEXT,
      whatsapp_phone TEXT,
      viber_phone TEXT,
      line_id TEXT,
      phone_number TEXT,
      is_open INTEGER NOT NULL DEFAULT 1,
      is_premium INTEGER NOT NULL DEFAULT 0,
      operating_hours TEXT,
      service_badges TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY(owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      image TEXT NOT NULL,
      price REAL NOT NULL,
      category TEXT NOT NULL,
      menu_type TEXT NOT NULL CHECK(menu_type IN ('SPECIAL', 'WEEKLY', 'PERMANENT', 'GROCERY')),
      is_vegetarian INTEGER NOT NULL DEFAULT 0,
      is_halal INTEGER NOT NULL DEFAULT 0,
      special_date TEXT,
      available_days TEXT, -- JSON array of strings
      unit_label TEXT,
      stock_status TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY(shop_id) REFERENCES shops(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS follows (
      customer_id TEXT NOT NULL,
      shop_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (customer_id, shop_id),
      FOREIGN KEY(customer_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(shop_id) REFERENCES shops(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS saved_items (
      customer_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (customer_id, item_id),
      FOREIGN KEY(customer_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY(item_id) REFERENCES menu_items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS daily_special_posts (
      id TEXT PRIMARY KEY,
      shop_id TEXT NOT NULL,
      shop_name TEXT NOT NULL,
      shop_avatar_image TEXT,
      shop_country TEXT,
      shop_region TEXT,
      shop_city TEXT,
      title TEXT NOT NULL,
      post TEXT NOT NULL,
      image TEXT,
      image_storage_path TEXT,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY(shop_id) REFERENCES shops(id) ON DELETE CASCADE
    );
  `);
  try {
    const tableInfo = db.prepare("PRAGMA table_info(shops)").all();
    const columnNames = tableInfo.map((c) => c.name);
    if (!columnNames.includes("address")) {
      db.prepare("ALTER TABLE shops ADD COLUMN address TEXT").run();
    }
    if (!columnNames.includes("city")) {
      db.prepare("ALTER TABLE shops ADD COLUMN city TEXT").run();
    }
    if (!columnNames.includes("region")) {
      db.prepare("ALTER TABLE shops ADD COLUMN region TEXT").run();
    }
    if (!columnNames.includes("country")) {
      db.prepare("ALTER TABLE shops ADD COLUMN country TEXT").run();
    }
    if (!columnNames.includes("profile_image_url")) {
      db.prepare("ALTER TABLE shops ADD COLUMN profile_image_url TEXT").run();
    }
    if (!columnNames.includes("latitude")) {
      db.prepare("ALTER TABLE shops ADD COLUMN latitude REAL").run();
    }
    if (!columnNames.includes("longitude")) {
      db.prepare("ALTER TABLE shops ADD COLUMN longitude REAL").run();
    }
    if (!columnNames.includes("is_open")) {
      db.prepare("ALTER TABLE shops ADD COLUMN is_open INTEGER NOT NULL DEFAULT 1").run();
    }
    if (!columnNames.includes("operating_hours")) {
      db.prepare("ALTER TABLE shops ADD COLUMN operating_hours TEXT").run();
    }
    if (!columnNames.includes("is_premium")) {
      db.prepare("ALTER TABLE shops ADD COLUMN is_premium INTEGER NOT NULL DEFAULT 0").run();
    }
    if (!columnNames.includes("service_badges")) {
      db.prepare("ALTER TABLE shops ADD COLUMN service_badges TEXT").run();
    }
  } catch (migErr) {
    console.error("Migration error:", migErr);
  }
  try {
    const schemaRow = db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'menu_items'`).get();
    const menuItemCols = db.prepare("PRAGMA table_info(menu_items)").all().map((c) => c.name);
    const needsCheckUpgrade = Boolean(schemaRow?.sql && !schemaRow.sql.includes("'GROCERY'"));
    if (needsCheckUpgrade) {
      const hasUnitLabel = menuItemCols.includes("unit_label");
      const hasStockStatus = menuItemCols.includes("stock_status");
      db.pragma("foreign_keys = OFF");
      try {
        const migrateMenuItemsTx = db.transaction(() => {
          db.exec(`
            CREATE TABLE menu_items_new (
              id TEXT PRIMARY KEY,
              shop_id TEXT NOT NULL,
              title TEXT NOT NULL,
              description TEXT NOT NULL,
              image TEXT NOT NULL,
              price REAL NOT NULL,
              category TEXT NOT NULL,
              menu_type TEXT NOT NULL CHECK(menu_type IN ('SPECIAL', 'WEEKLY', 'PERMANENT', 'GROCERY')),
              is_vegetarian INTEGER NOT NULL DEFAULT 0,
              is_halal INTEGER NOT NULL DEFAULT 0,
              special_date TEXT,
              available_days TEXT,
              unit_label TEXT,
              stock_status TEXT,
              created_at TEXT NOT NULL,
              FOREIGN KEY(shop_id) REFERENCES shops(id) ON DELETE CASCADE
            );
          `);
          db.exec(`
            INSERT INTO menu_items_new (
              id, shop_id, title, description, image, price, category, menu_type,
              is_vegetarian, is_halal, special_date, available_days, unit_label, stock_status, created_at
            )
            SELECT
              id, shop_id, title, description, image, price, category, menu_type,
              is_vegetarian, is_halal, special_date, available_days,
              ${hasUnitLabel ? "unit_label" : "NULL"},
              ${hasStockStatus ? "stock_status" : "NULL"},
              created_at
            FROM menu_items;
          `);
          db.exec(`DROP TABLE menu_items;`);
          db.exec(`ALTER TABLE menu_items_new RENAME TO menu_items;`);
        });
        migrateMenuItemsTx();
      } finally {
        db.pragma("foreign_keys = ON");
      }
    } else {
      if (!menuItemCols.includes("unit_label")) {
        db.prepare("ALTER TABLE menu_items ADD COLUMN unit_label TEXT").run();
      }
      if (!menuItemCols.includes("stock_status")) {
        db.prepare("ALTER TABLE menu_items ADD COLUMN stock_status TEXT").run();
      }
    }
  } catch (menuMigErr) {
    console.error("menu_items migration error:", menuMigErr);
  }
  purgeMockSeedData();
}
function purgeMockSeedData() {
  try {
    const cleanTx = db.transaction(() => {
      db.prepare(`
        DELETE FROM saved_items
        WHERE customer_id IN ('usr_admin_01', 'usr_cust_01', 'usr_owner_01', 'usr_owner_02', 'usr_owner_03', 'usr_owner_04', 'usr_owner_05')
           OR customer_id LIKE 'usr_owner_r%'
           OR item_id IN ('item_10', 'item_11', 'item_12', 'item_13')
           OR item_id LIKE 'item_shop_%'
      `).run();
      db.prepare(`
        DELETE FROM follows
        WHERE customer_id IN ('usr_admin_01', 'usr_cust_01', 'usr_owner_01', 'usr_owner_02', 'usr_owner_03', 'usr_owner_04', 'usr_owner_05')
           OR customer_id LIKE 'usr_owner_r%'
           OR shop_id IN ('shop_01', 'shop_02', 'shop_03', 'shop_04', 'shop_05')
           OR shop_id LIKE 'shop_r%'
      `).run();
      db.prepare(`
        DELETE FROM menu_items
        WHERE id IN ('item_10', 'item_11', 'item_12', 'item_13')
           OR id LIKE 'item_shop_%'
           OR shop_id IN ('shop_01', 'shop_02', 'shop_03', 'shop_04', 'shop_05')
           OR shop_id LIKE 'shop_r%'
      `).run();
      db.prepare(`
        DELETE FROM shops
        WHERE id IN ('shop_01', 'shop_02', 'shop_03', 'shop_04', 'shop_05')
           OR id LIKE 'shop_r%'
      `).run();
      db.prepare(`
        DELETE FROM users
        WHERE id IN ('usr_admin_01', 'usr_cust_01', 'usr_owner_01', 'usr_owner_02', 'usr_owner_03', 'usr_owner_04', 'usr_owner_05')
           OR id LIKE 'usr_owner_r%'
      `).run();
    });
    cleanTx();
  } catch (err) {
    console.error("Failed to purge legacy mock seed rows:", err);
  }
}
function getExpiredDailySpecialPostsFromDb(nowIso) {
  try {
    return db.prepare(
      `SELECT id, image, image_storage_path FROM daily_special_posts WHERE expires_at <= ?`
    ).all(nowIso);
  } catch {
    return [];
  }
}
function deleteDailySpecialPostFromDb(id) {
  db.prepare(`DELETE FROM daily_special_posts WHERE id = ?`).run(id);
}

// src/server/firestoreSync.ts
import { initializeApp as initializeApp2, getApps as getApps2, getApp as getApp2 } from "firebase/app";
import { getFirestore as getFirestore2, doc as doc2, setDoc as setDoc2, deleteDoc as deleteDoc2 } from "firebase/firestore";

// src/firebase.ts
import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getAnalytics,
  isSupported as isAnalyticsSupported,
  logEvent as firebaseLogEvent,
  setAnalyticsCollectionEnabled,
  setUserId
} from "firebase/analytics";

// src/utils/cookieConsentHelpers.ts
var COOKIE_CONSENT_STORAGE_KEY = "burmeal_cookie_consent";
var COOKIE_CONSENT_VERSION = 1;
function parseCookieConsent(raw) {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || parsed.status !== "accepted" && parsed.status !== "essential_only") {
      return null;
    }
    return {
      status: parsed.status,
      essential: true,
      preferences: Boolean(parsed.preferences),
      analytics: Boolean(parsed.analytics),
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
      version: typeof parsed.version === "number" ? parsed.version : COOKIE_CONSENT_VERSION
    };
  } catch {
    return null;
  }
}
function getStoredCookieConsent(storage) {
  if (!storage) return null;
  try {
    return parseCookieConsent(storage.getItem(COOKIE_CONSENT_STORAGE_KEY));
  } catch {
    return null;
  }
}

// src/utils/analyticsHelpers.ts
function shouldEnableFirebaseAnalytics(consent) {
  return consent?.analytics !== false;
}

// src/firebase.ts
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider
} from "firebase/auth";
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  getDocs,
  onSnapshot,
  writeBatch,
  serverTimestamp
} from "firebase/firestore";
var firebaseConfig = {
  apiKey: "AIzaSyDWO3qOyvvUsQ4igX1RFpqYJwblHF5zfD0",
  authDomain: "burmeal-48966.firebaseapp.com",
  projectId: "burmeal-48966",
  storageBucket: "burmeal-48966.firebasestorage.app",
  messagingSenderId: "1034717391066",
  appId: "1:1034717391066:web:e8c51b067880ad41de9de3",
  measurementId: "G-K4824DNVJV"
};
var app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
var auth = getAuth(app);
var db2 = getFirestore(app);
var analytics = null;
var analyticsReady = typeof window !== "undefined" ? isAnalyticsSupported().then((supported) => {
  if (!supported) return null;
  const instance = getAnalytics(app);
  const consent = getStoredCookieConsent(window.localStorage);
  setAnalyticsCollectionEnabled(instance, shouldEnableFirebaseAnalytics(consent));
  analytics = instance;
  return instance;
}).catch(() => null) : Promise.resolve(null);
var googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
async function testFirestoreConnection() {
  try {
    await getDocFromServer(doc(db2, "system", "connection"));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.warn("Firebase client is offline. Verify network connection and project rules.");
    }
    return false;
  }
}
testFirestoreConnection();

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
function serializeShopServiceBadges(raw) {
  return JSON.stringify(normalizeShopServiceBadges(raw));
}

// src/server/firestoreSync.ts
var app2 = getApps2().length > 0 ? getApp2() : initializeApp2(firebaseConfig);
var serverDb = getFirestore2(app2);
async function syncShopToFirestore(shop) {
  try {
    const ref = doc2(serverDb, "shops", shop.id);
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
    await setDoc2(ref, payload, { merge: true });
  } catch (err) {
    console.warn("syncShopToFirestore error:", err);
  }
}
async function syncMenuItemToFirestore(item, shop) {
  try {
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
      price: Number(item.price) || 0,
      category: item.category || "Noodles & Broth",
      menuType: item.menuType || item.menu_type || "PERMANENT",
      isVegetarian: Boolean(item.isVegetarian ?? item.is_vegetarian),
      isHalal: Boolean(item.isHalal ?? item.is_halal),
      specialDate: item.specialDate || item.special_date || null,
      availableDays: item.availableDays || (item.available_days ? JSON.parse(item.available_days) : null),
      unitLabel: item.unitLabel || item.unit_label || null,
      stockStatus: item.stockStatus || item.stock_status || null,
      createdAt: item.createdAt || item.created_at || (/* @__PURE__ */ new Date()).toISOString()
    };
    await Promise.all([
      setDoc2(doc2(serverDb, "menu_items", item.id), payload, { merge: true }),
      setDoc2(doc2(serverDb, "items", item.id), payload, { merge: true })
    ]);
  } catch (err) {
    console.warn("syncMenuItemToFirestore error:", err);
  }
}
async function deleteMenuItemFromFirestore(itemId) {
  try {
    await Promise.all([
      deleteDoc2(doc2(serverDb, "menu_items", itemId)),
      deleteDoc2(doc2(serverDb, "items", itemId))
    ]);
  } catch (err) {
    console.warn("deleteMenuItemFromFirestore error:", err);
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
    await setDoc2(doc2(serverDb, "daily_special_posts", post.id), payload, { merge: true });
  } catch (err) {
    console.warn("syncDailySpecialToFirestore error:", err);
  }
}
async function deleteDailySpecialFromFirestore(postId) {
  try {
    await deleteDoc2(doc2(serverDb, "daily_special_posts", postId));
  } catch (err) {
    console.warn("deleteDailySpecialFromFirestore error:", err);
  }
}
async function syncUserToFirestore(user) {
  try {
    const payload = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      avatarUrl: user.avatarUrl || user.avatar_url || "",
      createdAt: user.createdAt || user.created_at || (/* @__PURE__ */ new Date()).toISOString()
    };
    await Promise.all([
      setDoc2(doc2(serverDb, "users", user.id), payload, { merge: true }),
      setDoc2(doc2(serverDb, "accounts", user.id), payload, { merge: true }),
      setDoc2(doc2(serverDb, "user_accounts", user.id), payload, { merge: true })
    ]);
  } catch (err) {
    console.warn("syncUserToFirestore error:", err);
  }
}
async function syncFollowToFirestore(customerId, shopId, isFollowed, customerEmail) {
  try {
    const followId = `${customerId}_${shopId}`;
    const ref = doc2(serverDb, "follows", followId);
    if (isFollowed) {
      await setDoc2(ref, {
        id: followId,
        customerId,
        customerEmail: customerEmail ? customerEmail.trim().toLowerCase() : "",
        shopId,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    } else {
      await deleteDoc2(ref);
    }
  } catch (err) {
    console.warn("syncFollowToFirestore error:", err);
  }
}
async function syncSavedItemToFirestore(customerId, itemId, isSaved, customerEmail) {
  try {
    const savedId = `${customerId}_${itemId}`;
    const ref = doc2(serverDb, "saved_items", savedId);
    if (isSaved) {
      await setDoc2(ref, {
        id: savedId,
        customerId,
        customerEmail: customerEmail ? customerEmail.trim().toLowerCase() : "",
        itemId,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      });
    } else {
      await deleteDoc2(ref);
    }
  } catch (err) {
    console.warn("syncSavedItemToFirestore error:", err);
  }
}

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
function extractSupabaseStoragePath(url, bucket = "shop-profiles") {
  const clean = normalizeExternalImageUrl(url);
  if (!clean || !clean.includes("/storage/v1/object/public/")) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = clean.indexOf(marker);
  if (idx === -1) return null;
  const rawPath = clean.slice(idx + marker.length).split("?")[0].trim();
  if (!rawPath || rawPath.startsWith("regional-covers/")) {
    return null;
  }
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return rawPath;
  }
}
function extractDeletableSupabasePath(urlOrPath, bucket = "shop-profiles") {
  if (!urlOrPath || typeof urlOrPath !== "string") return null;
  const fromUrl = extractSupabaseStoragePath(urlOrPath, bucket);
  if (fromUrl) return fromUrl;
  const trimmed = urlOrPath.trim().split("?")[0];
  if (trimmed.startsWith("public/") && !trimmed.startsWith("public/regional-covers/") && trimmed.length > "public/".length) {
    return trimmed;
  }
  return null;
}
function isSupabaseStorageUrl(url, bucket = "shop-profiles") {
  const clean = normalizeExternalImageUrl(url);
  if (!clean) return false;
  return clean.includes(`/storage/v1/object/public/${bucket}/`);
}
function isPublicHttpUrl(url) {
  const clean = normalizeExternalImageUrl(url);
  return /^https?:\/\//i.test(clean);
}
var MIME_TO_EXT = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif"
};
var EXT_TO_MIME = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif"
};
var ALLOWED_EXTS = /* @__PURE__ */ new Set(["jpg", "jpeg", "png", "webp", "gif", "avif"]);
function sanitizeFileExtension(fileName, mimeType) {
  if (mimeType && MIME_TO_EXT[mimeType.toLowerCase()]) {
    return MIME_TO_EXT[mimeType.toLowerCase()];
  }
  const parts = fileName.split(".");
  if (parts.length > 1) {
    const ext = parts[parts.length - 1].toLowerCase().replace(/[^a-z0-9]/g, "");
    if (ALLOWED_EXTS.has(ext)) {
      return ext === "jpeg" ? "jpg" : ext;
    }
  }
  return "png";
}
function resolveImageMimeType(fileName, mimeType) {
  const cleanMime = (mimeType || "").trim().toLowerCase();
  if (cleanMime && cleanMime.startsWith("image/")) {
    return cleanMime === "image/jpg" ? "image/jpeg" : cleanMime;
  }
  const ext = sanitizeFileExtension(fileName, cleanMime);
  return EXT_TO_MIME[ext] || "image/png";
}
function buildSupabaseProfilePath(uid, fileName, timestamp = Date.now(), mimeType) {
  const safeUid = (uid || "shop").replace(/[^a-zA-Z0-9_-]/g, "_");
  const ext = sanitizeFileExtension(fileName, mimeType);
  return `public/${safeUid}-${timestamp}.${ext}`;
}
function buildSupabaseCoverPath(shopOrOwnerId, fileName, timestamp = Date.now(), mimeType) {
  const safeId = (shopOrOwnerId || "shop").replace(/[^a-zA-Z0-9_-]/g, "_");
  const ext = sanitizeFileExtension(fileName, mimeType);
  return `public/cover-${safeId}-${timestamp}.${ext}`;
}
var MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024;
var MAX_MENU_ITEM_IMAGE_BYTES = Math.round(1.5 * 1024 * 1024);
function buildSupabaseMenuItemPath(shopOrOwnerId, fileName, timestamp = Date.now(), mimeType) {
  const safeId = (shopOrOwnerId || "shop").replace(/[^a-zA-Z0-9_-]/g, "_");
  const ext = sanitizeFileExtension(fileName, mimeType);
  return `public/menu-item-${safeId}-${timestamp}.${ext}`;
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
function buildSupabaseDailySpecialPath(shopOrOwnerId, fileName, timestamp = Date.now(), mimeType) {
  const safeId = (shopOrOwnerId || "shop").replace(/[^a-zA-Z0-9_-]/g, "_");
  const ext = sanitizeFileExtension(fileName, mimeType);
  return `public/daily-special-${safeId}-${timestamp}.${ext}`;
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
function countMenuItemsByType(items, targetMenuType, excludeItemId) {
  return items.reduce((count, item) => {
    if (!item) return count;
    if (excludeItemId && item.id === excludeItemId) return count;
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

// server.ts
initDb();
var SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "https://oiyejybkorjvxsispjkg.supabase.co").trim();
var SUPABASE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_SC_QZXfTRt-ifQ1DCyT2TQ_hXsQe32t").trim();
var SHOP_PROFILES_BUCKET = "shop-profiles";
var serverSupabase = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;
var lastServerUploadTs = 0;
function nextServerUploadTs() {
  const now = Date.now();
  lastServerUploadTs = now > lastServerUploadTs ? now : lastServerUploadTs + 1;
  return lastServerUploadTs;
}
function isUnsafeMirrorHost(hostname) {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!lower) return true;
  if (lower === "localhost" || lower.endsWith(".local") || lower.endsWith(".internal") || lower.endsWith(".localhost")) {
    return true;
  }
  if (lower === "::1" || lower.startsWith("fe80:") || lower.startsWith("fc") || lower.startsWith("fd")) {
    return true;
  }
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (a === 0 || a === 10 || a === 127 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168 || a === 100 && b >= 64 && b <= 127) {
      return true;
    }
  }
  return false;
}
async function mirrorRemoteImageUrlToSupabase(rawUrl, kind, scopeId) {
  if (!serverSupabase) return null;
  const cleanUrl = normalizeExternalImageUrl(rawUrl);
  if (!cleanUrl || !isPublicHttpUrl(cleanUrl)) return null;
  if (isSupabaseStorageUrl(cleanUrl, SHOP_PROFILES_BUCKET)) return null;
  if (cleanUrl.includes("api.dicebear.com")) return null;
  let parsed;
  try {
    parsed = new URL(cleanUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:" || isUnsafeMirrorHost(parsed.hostname)) {
    return null;
  }
  try {
    const response = await fetch(cleanUrl, {
      redirect: "follow",
      signal: AbortSignal.timeout(5e3),
      headers: {
        "User-Agent": "BurMealImageSync/1.0",
        Accept: "image/*,*/*;q=0.8"
      }
    });
    if (!response.ok) return null;
    if (response.url) {
      try {
        const finalUrl = new URL(response.url);
        if (isUnsafeMirrorHost(finalUrl.hostname)) return null;
      } catch {
        return null;
      }
    }
    const rawMime = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (rawMime && !rawMime.startsWith("image/")) {
      return null;
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    const maxBytes = kind === "menu-item" ? 1.5 * 1024 * 1024 : 5 * 1024 * 1024;
    if (buffer.byteLength <= 0 || buffer.byteLength > 5 * 1024 * 1024 || kind === "menu-item" && buffer.byteLength > maxBytes) {
      return null;
    }
    const urlFileName = path2.basename(parsed.pathname || "") || "image.jpg";
    const contentType = resolveImageMimeType(urlFileName, rawMime || "image/jpeg");
    const ts = nextServerUploadTs();
    const storagePath = kind === "profile" ? buildSupabaseProfilePath(scopeId, urlFileName, ts, contentType) : kind === "cover" ? buildSupabaseCoverPath(scopeId, urlFileName, ts, contentType) : kind === "daily-special" ? buildSupabaseDailySpecialPath(scopeId, urlFileName, ts, contentType) : buildSupabaseMenuItemPath(scopeId, urlFileName, ts, contentType);
    const { error: uploadError } = await serverSupabase.storage.from(SHOP_PROFILES_BUCKET).upload(storagePath, buffer, {
      cacheControl: "3600",
      upsert: false,
      contentType
    });
    if (uploadError) {
      console.warn("Server Supabase mirror upload notice:", uploadError.message);
      return null;
    }
    const { data } = serverSupabase.storage.from(SHOP_PROFILES_BUCKET).getPublicUrl(storagePath);
    if (!data?.publicUrl) return null;
    return { publicUrl: data.publicUrl, storagePath };
  } catch {
    return null;
  }
}
async function removeServerSupabaseImages(urlsOrPaths) {
  if (!serverSupabase) return 0;
  const paths = Array.from(
    new Set(
      urlsOrPaths.map((v) => extractDeletableSupabasePath(v, SHOP_PROFILES_BUCKET)).filter((p) => Boolean(p))
    )
  );
  if (paths.length === 0) return 0;
  try {
    const { data, error } = await serverSupabase.storage.from(SHOP_PROFILES_BUCKET).remove(paths);
    if (error) {
      console.warn("Server Supabase storage cleanup notice:", error.message);
      return 0;
    }
    return Array.isArray(data) ? data.length : 0;
  } catch (err) {
    console.warn("Server Supabase storage cleanup notice:", err);
    return 0;
  }
}
async function cleanupExpiredDailySpecials() {
  try {
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const expired = getExpiredDailySpecialPostsFromDb(nowIso);
    if (expired.length === 0) return;
    const paths = expired.flatMap((row) => [row.image_storage_path, row.image]);
    await removeServerSupabaseImages(paths);
    await Promise.all(
      expired.map(async (row) => {
        deleteDailySpecialPostFromDb(row.id);
        await deleteDailySpecialFromFirestore(row.id);
      })
    );
  } catch (err) {
    console.warn("cleanupExpiredDailySpecials notice:", err);
  }
}
cleanupExpiredDailySpecials();
setInterval(() => {
  cleanupExpiredDailySpecials();
}, 15 * 60 * 1e3);
var app3 = express();
var PORT = 3e3;
app3.use(express.json({ limit: "10mb" }));
function getAuthenticatedUser(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.substring(7);
  const session = db.prepare(`
    SELECT s.token, u.id, u.email, u.name, u.role, u.avatar_url, s.expires_at
    FROM sessions s
    JOIN users u ON s.user_id = u.id
    WHERE s.token = ?
  `).get(token);
  if (!session) return null;
  if (new Date(session.expires_at) < /* @__PURE__ */ new Date()) {
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
    return null;
  }
  return {
    id: session.id,
    email: session.email,
    name: session.name,
    role: session.role,
    avatarUrl: session.avatar_url
  };
}
app3.post("/api/auth/register", (req, res) => {
  try {
    const { email, password, name, role, shopName, cuisineType, locationArea } = req.body;
    if (!email || !password || !name) {
      return res.status(400).json({ error: "Email, password, and name are required." });
    }
    const assignedRole = role === "SHOP_OWNER" ? "SHOP_OWNER" : "CUSTOMER";
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (existing) {
      return res.status(400).json({ error: "An account with this email already exists." });
    }
    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(password, salt);
    const userId = "usr_" + crypto.randomUUID().slice(0, 8);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`;
    db.prepare(`
      INSERT INTO users (id, email, password_hash, name, role, avatar_url, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(userId, email, passwordHash, name, assignedRole, avatarUrl, now);
    let createdShopId = null;
    if (assignedRole === "SHOP_OWNER") {
      const { address, city, region, country } = req.body;
      createdShopId = "shop_" + crypto.randomUUID().slice(0, 8);
      db.prepare(`
        INSERT INTO shops (id, owner_id, name, bio, cover_image, avatar_image, status, cuisine_type, location_area, address, city, region, country, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        createdShopId,
        userId,
        shopName || `${name}'s Kitchen`,
        "Welcome to our kitchen! We specialize in traditional family recipes and daily specials.",
        "/src/assets/images/burmeal_hero_spread_1793906769541.jpg",
        avatarUrl,
        "APPROVED",
        // Available immediately for real users
        cuisineType || "Burmese Cuisine",
        locationArea || (city ? `${city}, ${country || "Myanmar"}` : "Downtown Heritage District"),
        address || "Main Road",
        city || "Yangon",
        region || "Yangon Region",
        country || "Myanmar",
        now
      );
    }
    const token = "tok_" + crypto.randomBytes(24).toString("hex");
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1e3).toISOString();
    db.prepare(`
      INSERT INTO sessions (token, user_id, expires_at)
      VALUES (?, ?, ?)
    `).run(token, userId, expiresAt);
    syncUserToFirestore({
      id: userId,
      email,
      name,
      role: assignedRole,
      avatarUrl,
      createdAt: now
    });
    if (createdShopId) {
      const shopRow = db.prepare("SELECT * FROM shops WHERE id = ?").get(createdShopId);
      if (shopRow) syncShopToFirestore(shopRow);
    }
    return res.json({
      user: {
        id: userId,
        email,
        name,
        role: assignedRole,
        avatarUrl
      },
      shopId: createdShopId,
      token
    });
  } catch (err) {
    console.error("Registration error:", err);
    return res.status(500).json({ error: "Server error during registration." });
  }
});
app3.post("/api/auth/login", (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password required." });
    }
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
    const matches = bcrypt.compareSync(password, user.password_hash);
    if (!matches) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
    let shopId = null;
    if (user.role === "SHOP_OWNER") {
      const shop = db.prepare("SELECT id FROM shops WHERE owner_id = ?").get(user.id);
      if (shop) shopId = shop.id;
    }
    const token = "tok_" + crypto.randomBytes(24).toString("hex");
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1e3).toISOString();
    db.prepare(`
      INSERT INTO sessions (token, user_id, expires_at)
      VALUES (?, ?, ?)
    `).run(token, user.id, expiresAt);
    syncUserToFirestore({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      avatarUrl: user.avatar_url,
      createdAt: user.created_at
    });
    return res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        avatarUrl: user.avatar_url
      },
      shopId,
      token
    });
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ error: "Server error during login." });
  }
});
app3.post("/api/auth/firebase-login", (req, res) => {
  try {
    const { uid, email, name, avatarUrl, provider } = req.body;
    if (!uid) {
      return res.status(400).json({ error: "Firebase UID required" });
    }
    let user = db.prepare('SELECT * FROM users WHERE id = ? OR (email = ? AND email != "")').get(uid, email || "");
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (!user) {
      const cleanEmail = email || `${uid}@customer.burmeal.com`;
      const cleanName = name || "Google Customer";
      const dummyHash = bcrypt.hashSync(crypto.randomBytes(16).toString("hex"), 10);
      db.prepare(`
        INSERT INTO users (id, email, password_hash, name, role, avatar_url, created_at)
        VALUES (?, ?, ?, ?, 'CUSTOMER', ?, ?)
      `).run(uid, cleanEmail, dummyHash, cleanName, avatarUrl || null, now);
      user = {
        id: uid,
        email: cleanEmail,
        name: cleanName,
        role: "CUSTOMER",
        avatar_url: avatarUrl
      };
    }
    const token = "tok_" + crypto.randomBytes(24).toString("hex");
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1e3).toISOString();
    db.prepare(`
      INSERT INTO sessions (token, user_id, expires_at)
      VALUES (?, ?, ?)
    `).run(token, user.id, expiresAt);
    syncUserToFirestore({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      avatarUrl: user.avatar_url
    });
    let shopId = null;
    if (user.role === "SHOP_OWNER") {
      const shop = db.prepare("SELECT id FROM shops WHERE owner_id = ?").get(user.id);
      if (shop) shopId = shop.id;
    }
    return res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        avatarUrl: user.avatar_url
      },
      token,
      shopId
    });
  } catch (err) {
    console.error("Firebase login error:", err);
    return res.status(500).json({ error: "Failed to process Firebase login" });
  }
});
app3.post("/api/auth/firebase-sync", (req, res) => {
  try {
    const { user: incomingUser, shop: incomingShop } = req.body;
    if (!incomingUser?.id) {
      return res.status(400).json({ error: "User ID required" });
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const cleanEmail = (incomingUser.email || `${incomingUser.id}@user.burmeal.com`).trim();
    const cleanName = (incomingUser.name || cleanEmail.split("@")[0] || "User").trim();
    const role = incomingUser.role === "SHOP_OWNER" ? "SHOP_OWNER" : incomingUser.role === "ADMIN" ? "ADMIN" : "CUSTOMER";
    const existingById = db.prepare("SELECT * FROM users WHERE id = ?").get(incomingUser.id);
    const existingByEmail = !existingById ? db.prepare("SELECT * FROM users WHERE LOWER(email) = LOWER(?)").get(cleanEmail) : null;
    const existing = existingById || existingByEmail;
    let effectiveUserId = incomingUser.id;
    if (!existing) {
      const dummyHash = bcrypt.hashSync(crypto.randomBytes(16).toString("hex"), 10);
      db.prepare(`
        INSERT INTO users (id, email, password_hash, name, role, avatar_url, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        incomingUser.id,
        cleanEmail,
        dummyHash,
        cleanName,
        role,
        incomingUser.avatarUrl || null,
        incomingUser.createdAt || now
      );
    } else {
      effectiveUserId = existing.id;
      const emailCollision = cleanEmail ? db.prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?").get(cleanEmail, effectiveUserId) : null;
      const nextEmail = !emailCollision && cleanEmail ? cleanEmail : existing.email;
      db.prepare(`
        UPDATE users SET email = ?, name = ?, role = ?, avatar_url = ?
        WHERE id = ?
      `).run(
        nextEmail,
        cleanName || existing.name,
        role === "SHOP_OWNER" || existing.role === "SHOP_OWNER" ? "SHOP_OWNER" : role,
        incomingUser.avatarUrl || existing.avatar_url,
        effectiveUserId
      );
    }
    let syncedShopId = null;
    if (incomingShop && incomingShop.id) {
      const existingShop = db.prepare("SELECT * FROM shops WHERE id = ?").get(incomingShop.id);
      const lat = typeof incomingShop.latitude === "number" && Number.isFinite(incomingShop.latitude) ? incomingShop.latitude : null;
      const lng = typeof incomingShop.longitude === "number" && Number.isFinite(incomingShop.longitude) ? incomingShop.longitude : null;
      const isOpenInt = incomingShop.isOpen === false ? 0 : 1;
      const isPremiumInt = incomingShop.isPremium ? 1 : 0;
      if (!existingShop) {
        db.prepare(`
          INSERT INTO shops (
            id, owner_id, name, bio, cover_image, avatar_image, profile_image_url, status,
            cuisine_type, location_area, address, city, region, country, latitude, longitude,
            facebook_url, whatsapp_phone, viber_phone, line_id, phone_number, is_open, is_premium, operating_hours, service_badges, created_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          incomingShop.id,
          effectiveUserId,
          incomingShop.name || `${cleanName}'s Kitchen`,
          incomingShop.bio || "",
          incomingShop.coverImage || "/src/assets/images/burmeal_hero_spread_1793906769541.jpg",
          incomingShop.avatarImage || "",
          incomingShop.profileImageUrl || "",
          incomingShop.status || "APPROVED",
          incomingShop.cuisineType || "Burmese Cuisine",
          incomingShop.locationArea || "Downtown",
          incomingShop.address || "",
          incomingShop.city || "Yangon",
          incomingShop.region || "Yangon Region",
          incomingShop.country || "Myanmar",
          lat,
          lng,
          incomingShop.facebookUrl || "",
          incomingShop.whatsappPhone || "",
          incomingShop.viberPhone || "",
          incomingShop.lineId || "",
          incomingShop.phoneNumber || "",
          isOpenInt,
          isPremiumInt,
          incomingShop.operatingHours || "8:00 AM - 8:00 PM",
          serializeShopServiceBadges(incomingShop.serviceBadges),
          incomingShop.createdAt || now
        );
      } else {
        db.prepare(`
          UPDATE shops
          SET owner_id = ?, name = ?, bio = ?, cover_image = ?, avatar_image = ?, profile_image_url = ?,
              status = ?, cuisine_type = ?, location_area = ?, address = ?, city = ?, region = ?, country = ?,
              latitude = ?, longitude = ?, facebook_url = ?, whatsapp_phone = ?, viber_phone = ?,
              line_id = ?, phone_number = ?, is_open = ?, is_premium = ?, operating_hours = ?, service_badges = ?
          WHERE id = ?
        `).run(
          effectiveUserId,
          incomingShop.name || existingShop.name,
          incomingShop.bio !== void 0 ? incomingShop.bio : existingShop.bio,
          incomingShop.coverImage !== void 0 ? incomingShop.coverImage : existingShop.cover_image,
          incomingShop.avatarImage !== void 0 ? incomingShop.avatarImage : existingShop.avatar_image,
          incomingShop.profileImageUrl !== void 0 ? incomingShop.profileImageUrl : existingShop.profile_image_url,
          incomingShop.status || existingShop.status,
          incomingShop.cuisineType || existingShop.cuisine_type,
          incomingShop.locationArea !== void 0 ? incomingShop.locationArea : existingShop.location_area,
          incomingShop.address !== void 0 ? incomingShop.address : existingShop.address,
          incomingShop.city !== void 0 ? incomingShop.city : existingShop.city,
          incomingShop.region !== void 0 ? incomingShop.region : existingShop.region,
          incomingShop.country !== void 0 ? incomingShop.country : existingShop.country,
          lat !== null ? lat : existingShop.latitude,
          lng !== null ? lng : existingShop.longitude,
          incomingShop.facebookUrl !== void 0 ? incomingShop.facebookUrl : existingShop.facebook_url,
          incomingShop.whatsappPhone !== void 0 ? incomingShop.whatsappPhone : existingShop.whatsapp_phone,
          incomingShop.viberPhone !== void 0 ? incomingShop.viberPhone : existingShop.viber_phone,
          incomingShop.lineId !== void 0 ? incomingShop.lineId : existingShop.line_id,
          incomingShop.phoneNumber !== void 0 ? incomingShop.phoneNumber : existingShop.phone_number,
          incomingShop.isOpen !== void 0 ? isOpenInt : existingShop.is_open,
          incomingShop.isPremium !== void 0 ? isPremiumInt : existingShop.is_premium ?? 0,
          incomingShop.operatingHours !== void 0 ? incomingShop.operatingHours : existingShop.operating_hours,
          incomingShop.serviceBadges !== void 0 ? serializeShopServiceBadges(incomingShop.serviceBadges) : existingShop.service_badges ?? "[]",
          incomingShop.id
        );
      }
      syncedShopId = incomingShop.id;
    } else if (role === "SHOP_OWNER") {
      const shop = db.prepare("SELECT id FROM shops WHERE owner_id = ?").get(effectiveUserId);
      if (shop) syncedShopId = shop.id;
    }
    const token = "tok_" + crypto.randomBytes(24).toString("hex");
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1e3).toISOString();
    db.prepare(`
      INSERT INTO sessions (token, user_id, expires_at)
      VALUES (?, ?, ?)
    `).run(token, effectiveUserId, expiresAt);
    return res.json({
      success: true,
      token,
      shopId: syncedShopId
    });
  } catch (err) {
    console.error("Firebase sync error:", err);
    return res.status(500).json({ error: "Failed to sync Firebase account" });
  }
});
app3.get("/api/auth/me", (req, res) => {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  let shopId = null;
  if (user.role === "SHOP_OWNER") {
    const shop = db.prepare("SELECT id FROM shops WHERE owner_id = ?").get(user.id);
    if (shop) shopId = shop.id;
  }
  return res.json({ user, shopId });
});
app3.post("/api/auth/logout", (req, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.substring(7);
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  }
  return res.json({ success: true });
});
app3.post("/api/auth/change-password", (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith("Bearer ") ? authHeader.substring(7) : null;
    if (!token) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: "Current and new passwords are required." });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: "New password must be at least 6 characters." });
    }
    const session = db.prepare('SELECT user_id FROM sessions WHERE token = ? AND expires_at > datetime("now")').get(token);
    if (!session) {
      return res.status(401).json({ error: "Invalid or expired session." });
    }
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(session.user_id);
    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }
    const matches = bcrypt.compareSync(currentPassword, user.password_hash);
    if (!matches) {
      return res.status(401).json({ error: "Current password is incorrect." });
    }
    const salt = bcrypt.genSaltSync(10);
    const newHash = bcrypt.hashSync(newPassword, salt);
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(newHash, user.id);
    return res.json({ success: true });
  } catch (err) {
    console.error("Change password error:", err);
    return res.status(500).json({ error: "Server error during password update." });
  }
});
app3.post("/api/auth/change-password", (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith("Bearer ") ? authHeader.substring(7) : null;
    if (!token) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: "Current and new passwords are required." });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: "New password must be at least 6 characters." });
    }
    const session = db.prepare('SELECT user_id FROM sessions WHERE token = ? AND expires_at > datetime("now")').get(token);
    if (!session) {
      return res.status(401).json({ error: "Invalid or expired session." });
    }
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(session.user_id);
    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }
    const matches = bcrypt.compareSync(currentPassword, user.password_hash);
    if (!matches) {
      return res.status(401).json({ error: "Current password is incorrect." });
    }
    const salt = bcrypt.genSaltSync(10);
    const newHash = bcrypt.hashSync(newPassword, salt);
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(newHash, user.id);
    return res.json({ success: true });
  } catch (err) {
    console.error("Change password error:", err);
    return res.status(500).json({ error: "Server error during password update." });
  }
});
var REGION_PREFIX_TO_COUNTRY = {
  "MM": "Myanmar",
  "TH": "Thailand",
  "SG": "Singapore",
  "MY": "Malaysia",
  "JP": "Japan",
  "US": "United States",
  "EU": "European Union",
  "GB": "United Kingdom",
  "KR": "South Korea",
  "AU": "Australia"
};
function getCountryFromRegionId(regionId) {
  if (!regionId) return void 0;
  const prefix = regionId.split("-")[0]?.toUpperCase();
  return REGION_PREFIX_TO_COUNTRY[prefix];
}
function buildRegionSqlClause(regionId, country) {
  let effectiveCountry = country;
  if (!effectiveCountry && regionId) {
    effectiveCountry = getCountryFromRegionId(regionId);
  }
  let clause = "";
  if (effectiveCountry) {
    if (effectiveCountry.toLowerCase() === "european union") {
      clause += ` AND (LOWER(s.country) IN ('european union', 'germany', 'france', 'netherlands', 'italy', 'spain', 'sweden', 'belgium', 'europe'))`;
    } else {
      const cleanCountry = effectiveCountry.replace(/'/g, "''");
      clause += ` AND LOWER(s.country) = LOWER('${cleanCountry}')`;
    }
  }
  if (regionId && !regionId.endsWith("-ALL")) {
    const r = regionId.toUpperCase();
    if (r === "MM-YGN") clause += ` AND (LOWER(s.region) LIKE '%yangon%' OR LOWER(s.city) LIKE '%yangon%')`;
    else if (r === "MM-MDY") clause += ` AND (LOWER(s.region) LIKE '%mandalay%' OR LOWER(s.city) LIKE '%mandalay%')`;
    else if (r === "MM-SHN") clause += ` AND (LOWER(s.region) LIKE '%shan%' OR LOWER(s.city) LIKE '%taunggyi%' OR LOWER(s.city) LIKE '%nyaungshwe%' OR LOWER(s.location_area) LIKE '%inle%')`;
    else if (r === "MM-BGO") clause += ` AND (LOWER(s.region) LIKE '%bago%' OR LOWER(s.city) LIKE '%bago%')`;
    else if (r === "MM-AYY") clause += ` AND (LOWER(s.region) LIKE '%ayeyarwady%' OR LOWER(s.city) LIKE '%pathein%')`;
    else if (r === "MM-MON") clause += ` AND (LOWER(s.region) LIKE '%mon%' OR LOWER(s.city) LIKE '%mawlamyine%')`;
    else if (r === "MM-KRN") clause += ` AND (LOWER(s.region) LIKE '%kayin%' OR LOWER(s.city) LIKE '%hpa-an%')`;
    else if (r === "TH-BKK") clause += ` AND (LOWER(s.region) LIKE '%bangkok%' OR LOWER(s.city) LIKE '%bangkok%')`;
    else if (r === "TH-CNX") clause += ` AND (LOWER(s.region) LIKE '%chiang mai%' OR LOWER(s.city) LIKE '%chiang mai%')`;
    else if (r === "TH-MSOT") clause += ` AND (LOWER(s.region) LIKE '%mae sot%' OR LOWER(s.city) LIKE '%mae sot%')`;
    else if (r === "US-SF") clause += ` AND (LOWER(s.city) LIKE '%san francisco%' OR LOWER(s.city) LIKE '%oakland%' OR LOWER(s.city) LIKE '%fremont%' OR LOWER(s.city) LIKE '%berkeley%' OR LOWER(s.city) LIKE '%san jose%')`;
    else if (r === "US-LA") clause += ` AND (LOWER(s.city) LIKE '%los angeles%' OR LOWER(s.location_area) LIKE '%alhambra%' OR LOWER(s.location_area) LIKE '%silver lake%')`;
    else if (r === "US-NYC") clause += ` AND (LOWER(s.city) LIKE '%new york%' OR LOWER(s.location_area) LIKE '%queens%' OR LOWER(s.location_area) LIKE '%elmhurst%' OR LOWER(s.location_area) LIKE '%brooklyn%')`;
    else if (r === "US-FW") clause += ` AND (LOWER(s.city) LIKE '%fort wayne%' OR LOWER(s.city) LIKE '%indianapolis%' OR LOWER(s.region) LIKE '%indiana%' OR LOWER(s.location_area) LIKE '%fort wayne%')`;
    else if (r === "EU-DE") clause += ` AND (LOWER(s.country) = 'germany' OR LOWER(s.city) LIKE '%berlin%' OR LOWER(s.city) LIKE '%munich%')`;
    else if (r === "EU-FR") clause += ` AND (LOWER(s.country) = 'france' OR LOWER(s.city) LIKE '%paris%')`;
    else if (r === "EU-NL") clause += ` AND (LOWER(s.country) = 'netherlands' OR LOWER(s.city) LIKE '%amsterdam%')`;
    else if (r === "GB-LDN") clause += ` AND (LOWER(s.city) LIKE '%london%' OR LOWER(s.location_area) LIKE '%soho%' OR LOWER(s.location_area) LIKE '%camden%')`;
    else if (r === "GB-MAN") clause += ` AND (LOWER(s.city) LIKE '%manchester%')`;
    else if (r === "JP-TYO") clause += ` AND (LOWER(s.city) LIKE '%tokyo%' OR LOWER(s.location_area) LIKE '%takadanobaba%' OR LOWER(s.location_area) LIKE '%shinjuku%')`;
    else if (r === "AU-SYD") clause += ` AND (LOWER(s.city) LIKE '%sydney%' OR LOWER(s.location_area) LIKE '%cabramatta%')`;
    else if (r === "AU-MEL") clause += ` AND (LOWER(s.city) LIKE '%melbourne%' OR LOWER(s.location_area) LIKE '%richmond%')`;
    else if (r === "KR-SEL") clause += ` AND (LOWER(s.city) LIKE '%seoul%' OR LOWER(s.location_area) LIKE '%itaewon%' OR LOWER(s.location_area) LIKE '%hongdae%')`;
    else if (r === "KR-INC") clause += ` AND (LOWER(s.city) LIKE '%incheon%' OR LOWER(s.location_area) LIKE '%bupyeong%')`;
  }
  return clause;
}
app3.get("/api/shops", (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    const statusFilter = req.query.status;
    const countryFilter = req.query.country;
    const regionIdFilter = req.query.regionId;
    let query2 = `
      SELECT s.*, u.email as owner_email,
        (SELECT COUNT(*) FROM follows WHERE shop_id = s.id) as follower_count,
        (SELECT COUNT(*) FROM menu_items WHERE shop_id = s.id) as item_count
      FROM shops s
      LEFT JOIN users u ON s.owner_id = u.id
    `;
    if (statusFilter && user?.role === "ADMIN") {
      query2 += ` WHERE s.status = '${statusFilter}'`;
    } else if (user?.role === "ADMIN") {
      query2 += ` WHERE 1=1`;
    } else {
      query2 += ` WHERE s.status = 'APPROVED' AND (s.is_open IS NULL OR s.is_open = 1)`;
    }
    const followedOnlyFilter = req.query.followedOnly === "true";
    if (followedOnlyFilter && user) {
      query2 += ` AND s.id IN (SELECT shop_id FROM follows WHERE customer_id = '${user.id}')`;
    } else {
      query2 += buildRegionSqlClause(regionIdFilter, countryFilter);
    }
    query2 += ` ORDER BY s.created_at DESC`;
    const shops = db.prepare(query2).all();
    let userFollows = [];
    if (user) {
      const rows = db.prepare("SELECT shop_id FROM follows WHERE customer_id = ?").all(user.id);
      userFollows = rows.map((r) => r.shop_id);
    }
    const formatted = shops.map((s) => ({
      id: s.id,
      ownerId: s.owner_id,
      ownerEmail: s.owner_email,
      name: s.name,
      bio: s.bio,
      coverImage: s.cover_image,
      avatarImage: s.avatar_image,
      profileImageUrl: s.profile_image_url || void 0,
      status: s.status,
      cuisineType: s.cuisine_type,
      locationArea: s.location_area,
      address: s.address,
      city: s.city,
      region: s.region,
      country: s.country,
      latitude: typeof s.latitude === "number" ? s.latitude : void 0,
      longitude: typeof s.longitude === "number" ? s.longitude : void 0,
      facebookUrl: s.facebook_url,
      whatsappPhone: s.whatsapp_phone,
      viberPhone: s.viber_phone,
      lineId: s.line_id,
      phoneNumber: s.phone_number,
      isOpen: s.is_open === null || s.is_open === void 0 ? true : Boolean(s.is_open),
      isPremium: Boolean(s.is_premium),
      operatingHours: s.operating_hours || "8:00 AM - 8:00 PM",
      serviceBadges: normalizeShopServiceBadges(s.service_badges),
      createdAt: s.created_at,
      followerCount: s.follower_count,
      itemCount: s.item_count,
      isFollowed: userFollows.includes(s.id)
    }));
    return res.json(formatted);
  } catch (err) {
    console.error("Error fetching shops:", err);
    return res.status(500).json({ error: "Failed to fetch shops" });
  }
});
app3.get("/api/owner/shop", (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    const shop = db.prepare(`
      SELECT s.*, u.email as owner_email,
        (SELECT COUNT(*) FROM follows WHERE shop_id = s.id) as follower_count,
        (SELECT COUNT(*) FROM menu_items WHERE shop_id = s.id) as item_count
      FROM shops s
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE s.owner_id = ? OR (u.email IS NOT NULL AND LOWER(u.email) = LOWER(?))
      LIMIT 1
    `).get(user.id, user.email || "");
    if (!shop) {
      return res.status(404).json({ error: "Shop not found" });
    }
    return res.json({
      id: shop.id,
      ownerId: shop.owner_id,
      ownerEmail: shop.owner_email,
      name: shop.name,
      bio: shop.bio,
      coverImage: shop.cover_image,
      avatarImage: shop.avatar_image,
      profileImageUrl: shop.profile_image_url || void 0,
      status: shop.status,
      cuisineType: shop.cuisine_type,
      locationArea: shop.location_area,
      address: shop.address,
      city: shop.city,
      region: shop.region,
      country: shop.country,
      latitude: typeof shop.latitude === "number" ? shop.latitude : void 0,
      longitude: typeof shop.longitude === "number" ? shop.longitude : void 0,
      facebookUrl: shop.facebook_url,
      whatsappPhone: shop.whatsapp_phone,
      viberPhone: shop.viber_phone,
      lineId: shop.line_id,
      phoneNumber: shop.phone_number,
      isOpen: shop.is_open === null || shop.is_open === void 0 ? true : Boolean(shop.is_open),
      isPremium: Boolean(shop.is_premium),
      operatingHours: shop.operating_hours || "8:00 AM - 8:00 PM",
      serviceBadges: normalizeShopServiceBadges(shop.service_badges),
      createdAt: shop.created_at,
      followerCount: shop.follower_count,
      itemCount: shop.item_count,
      isFollowed: false
    });
  } catch (err) {
    console.error("Error fetching owner shop:", err);
    return res.status(500).json({ error: "Failed to fetch owner shop" });
  }
});
app3.get("/api/shops/:id", (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    const shop = db.prepare(`
      SELECT s.*, u.email as owner_email,
        (SELECT COUNT(*) FROM follows WHERE shop_id = s.id) as follower_count,
        (SELECT COUNT(*) FROM menu_items WHERE shop_id = s.id) as item_count
      FROM shops s
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE s.id = ?
    `).get(req.params.id);
    if (!shop) {
      return res.status(404).json({ error: "Shop not found" });
    }
    const emailMatches = Boolean(shop.owner_email && user?.email) && shop.owner_email.toLowerCase() === user.email.toLowerCase();
    const isOwnerOrAdmin = Boolean(
      user && (shop.owner_id === user.id || emailMatches || user.role === "ADMIN")
    );
    const isOpenFlag = shop.is_open === null || shop.is_open === void 0 ? true : Boolean(shop.is_open);
    if ((!isOpenFlag || shop.status !== "APPROVED") && !isOwnerOrAdmin) {
      return res.status(404).json({ error: "Shop is currently closed or unavailable" });
    }
    let isFollowed = false;
    if (user) {
      const follow = db.prepare("SELECT 1 FROM follows WHERE customer_id = ? AND shop_id = ?").get(user.id, shop.id);
      isFollowed = !!follow;
    }
    return res.json({
      id: shop.id,
      ownerId: shop.owner_id,
      ownerEmail: shop.owner_email,
      name: shop.name,
      bio: shop.bio,
      coverImage: shop.cover_image,
      avatarImage: shop.avatar_image,
      profileImageUrl: shop.profile_image_url || void 0,
      status: shop.status,
      cuisineType: shop.cuisine_type,
      locationArea: shop.location_area,
      address: shop.address,
      city: shop.city,
      region: shop.region,
      country: shop.country,
      latitude: typeof shop.latitude === "number" ? shop.latitude : void 0,
      longitude: typeof shop.longitude === "number" ? shop.longitude : void 0,
      facebookUrl: shop.facebook_url,
      whatsappPhone: shop.whatsapp_phone,
      viberPhone: shop.viber_phone,
      lineId: shop.line_id,
      phoneNumber: shop.phone_number,
      isOpen: shop.is_open === null || shop.is_open === void 0 ? true : Boolean(shop.is_open),
      isPremium: Boolean(shop.is_premium),
      operatingHours: shop.operating_hours || "8:00 AM - 8:00 PM",
      serviceBadges: normalizeShopServiceBadges(shop.service_badges),
      createdAt: shop.created_at,
      followerCount: shop.follower_count,
      itemCount: shop.item_count,
      isFollowed
    });
  } catch (err) {
    console.error("Error fetching shop:", err);
    return res.status(500).json({ error: "Failed to fetch shop details" });
  }
});
app3.put("/api/shops/:id", async (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    const shop = db.prepare(`
      SELECT s.*, u.email as owner_email
      FROM shops s
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE s.id = ?
    `).get(req.params.id);
    if (!shop) return res.status(404).json({ error: "Shop not found" });
    const emailMatches = Boolean(shop.owner_email && user.email) && shop.owner_email.toLowerCase() === user.email.toLowerCase();
    if (shop.owner_id !== user.id && !emailMatches && user.role !== "ADMIN") {
      return res.status(403).json({ error: "Not authorized to edit this shop" });
    }
    const {
      name,
      bio,
      coverImage,
      avatarImage,
      profileImageUrl,
      cuisineType,
      locationArea,
      address,
      city,
      region,
      country,
      latitude,
      longitude,
      facebookUrl,
      whatsappPhone,
      viberPhone,
      lineId,
      phoneNumber,
      isOpen,
      operatingHours,
      serviceBadges,
      isPremium
    } = req.body;
    const nextLat = latitude === null ? null : typeof latitude === "number" && Number.isFinite(latitude) ? latitude : shop.latitude;
    const nextLng = longitude === null ? null : typeof longitude === "number" && Number.isFinite(longitude) ? longitude : shop.longitude;
    let resolvedCoverImage = coverImage;
    if (typeof coverImage === "string" && coverImage.trim()) {
      const mirroredCover = await mirrorRemoteImageUrlToSupabase(coverImage, "cover", shop.id);
      if (mirroredCover?.publicUrl) {
        resolvedCoverImage = mirroredCover.publicUrl;
      }
    }
    let resolvedProfileImageUrl = profileImageUrl;
    let resolvedAvatarImage = avatarImage;
    const rawProfileCandidate = typeof profileImageUrl === "string" && profileImageUrl.trim() ? profileImageUrl : typeof avatarImage === "string" && avatarImage.trim() ? avatarImage : "";
    if (rawProfileCandidate) {
      const mirroredProfile = await mirrorRemoteImageUrlToSupabase(
        rawProfileCandidate,
        "profile",
        shop.owner_id || shop.id
      );
      if (mirroredProfile?.publicUrl) {
        if (profileImageUrl !== void 0) resolvedProfileImageUrl = mirroredProfile.publicUrl;
        if (avatarImage !== void 0) resolvedAvatarImage = mirroredProfile.publicUrl;
      }
    }
    db.prepare(`
      UPDATE shops
      SET name = ?, bio = ?, cover_image = ?, avatar_image = ?, profile_image_url = ?,
          cuisine_type = ?, location_area = ?, address = ?, city = ?, region = ?, country = ?,
          latitude = ?, longitude = ?,
          facebook_url = ?, whatsapp_phone = ?, viber_phone = ?, line_id = ?, phone_number = ?,
          is_open = ?, operating_hours = ?, service_badges = ?, is_premium = ?
      WHERE id = ?
    `).run(
      name || shop.name,
      bio !== void 0 ? bio : shop.bio,
      resolvedCoverImage !== void 0 ? resolvedCoverImage : shop.cover_image,
      resolvedAvatarImage !== void 0 ? resolvedAvatarImage : shop.avatar_image,
      resolvedProfileImageUrl !== void 0 ? resolvedProfileImageUrl : shop.profile_image_url,
      cuisineType || shop.cuisine_type,
      locationArea !== void 0 ? locationArea : shop.location_area,
      address !== void 0 ? address : shop.address,
      city !== void 0 ? city : shop.city,
      region !== void 0 ? region : shop.region,
      country !== void 0 ? country : shop.country,
      nextLat,
      nextLng,
      facebookUrl !== void 0 ? facebookUrl : shop.facebook_url,
      whatsappPhone !== void 0 ? whatsappPhone : shop.whatsapp_phone,
      viberPhone !== void 0 ? viberPhone : shop.viber_phone,
      lineId !== void 0 ? lineId : shop.line_id,
      phoneNumber !== void 0 ? phoneNumber : shop.phone_number,
      isOpen !== void 0 ? isOpen ? 1 : 0 : shop.is_open,
      operatingHours !== void 0 ? operatingHours : shop.operating_hours,
      serviceBadges !== void 0 ? serializeShopServiceBadges(serviceBadges) : shop.service_badges ?? "[]",
      isPremium !== void 0 ? isPremium ? 1 : 0 : shop.is_premium ?? 0,
      req.params.id
    );
    const updatedShop = db.prepare(`
      SELECT s.*, u.email as owner_email
      FROM shops s
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE s.id = ?
    `).get(req.params.id);
    if (updatedShop) await syncShopToFirestore(updatedShop);
    const imagesToRemove = [];
    if (resolvedCoverImage !== void 0 && shop.cover_image && shop.cover_image !== resolvedCoverImage) {
      imagesToRemove.push(shop.cover_image);
    }
    if (resolvedProfileImageUrl !== void 0 && shop.profile_image_url && shop.profile_image_url !== resolvedProfileImageUrl && shop.profile_image_url !== resolvedAvatarImage) {
      imagesToRemove.push(shop.profile_image_url);
    }
    if (resolvedAvatarImage !== void 0 && shop.avatar_image && shop.avatar_image !== resolvedAvatarImage && shop.avatar_image !== resolvedProfileImageUrl) {
      imagesToRemove.push(shop.avatar_image);
    }
    if (imagesToRemove.length > 0) {
      void removeServerSupabaseImages(imagesToRemove);
    }
    return res.json({
      success: true,
      message: "Shop profile updated successfully.",
      coverImage: resolvedCoverImage,
      profileImageUrl: resolvedProfileImageUrl,
      avatarImage: resolvedAvatarImage
    });
  } catch (err) {
    console.error("Error updating shop:", err);
    return res.status(500).json({ error: "Failed to update shop profile." });
  }
});
app3.patch("/api/admin/shops/:id/status", (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user || user.role !== "ADMIN") {
      return res.status(403).json({ error: "Admin access required." });
    }
    const { status } = req.body;
    if (!["APPROVED", "REJECTED", "PENDING"].includes(status)) {
      return res.status(400).json({ error: "Invalid status value." });
    }
    db.prepare("UPDATE shops SET status = ? WHERE id = ?").run(status, req.params.id);
    const updatedShop = db.prepare("SELECT * FROM shops WHERE id = ?").get(req.params.id);
    if (updatedShop) syncShopToFirestore(updatedShop);
    return res.json({ success: true, status });
  } catch (err) {
    console.error("Admin status update error:", err);
    return res.status(500).json({ error: "Failed to update shop status." });
  }
});
app3.get("/api/menu-items", (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    const { shopId, menuType, category, isVegetarian, isHalal, query: query2, feedType, country, regionId } = req.query;
    let sql = `
      SELECT m.*, s.name as shop_name, s.status as shop_status,
             s.country as shop_country, s.region as shop_region, s.city as shop_city,
             s.whatsapp_phone, s.viber_phone, s.line_id, s.facebook_url, s.phone_number
      FROM menu_items m
      JOIN shops s ON m.shop_id = s.id
      WHERE 1=1
    `;
    let isViewingOwnShop = false;
    if (shopId && user) {
      const ownShop = db.prepare(`
        SELECT s.owner_id, u.email as owner_email
        FROM shops s
        LEFT JOIN users u ON s.owner_id = u.id
        WHERE s.id = ?
      `).get(String(shopId));
      if (ownShop && (ownShop.owner_id === user.id || ownShop.owner_email && user.email && ownShop.owner_email.toLowerCase() === user.email.toLowerCase())) {
        isViewingOwnShop = true;
      }
    }
    if (user?.role !== "ADMIN" && !isViewingOwnShop) {
      sql += ` AND (s.is_open IS NULL OR s.is_open = 1)`;
      if (!shopId) {
        sql += ` AND s.status = 'APPROVED'`;
      }
    }
    if (shopId) {
      sql += ` AND m.shop_id = '${shopId}'`;
    }
    if (!shopId && feedType !== "FOLLOWED") {
      sql += buildRegionSqlClause(regionId, country);
    }
    if (menuType && menuType !== "ALL") {
      sql += ` AND m.menu_type = '${menuType}'`;
    } else if (menuType === "ALL") {
      sql += ` AND m.menu_type IN ('WEEKLY', 'PERMANENT', 'GROCERY')`;
    }
    if (category && category !== "ALL") {
      sql += ` AND m.category = '${category}'`;
    }
    if (isVegetarian === "true") {
      sql += ` AND m.is_vegetarian = 1`;
    }
    if (isHalal === "true") {
      sql += ` AND m.is_halal = 1`;
    }
    if (query2) {
      const cleanQ = query2.replace(/'/g, "''");
      sql += ` AND (m.title LIKE '%${cleanQ}%' OR m.description LIKE '%${cleanQ}%' OR s.name LIKE '%${cleanQ}%' OR m.category LIKE '%${cleanQ}%' OR m.unit_label LIKE '%${cleanQ}%')`;
    }
    if (feedType === "FOLLOWED") {
      if (!user) {
        return res.json({
          items: [],
          feedSource: "FOLLOWED",
          followedCount: 0
        });
      }
      const followRows = db.prepare("SELECT shop_id FROM follows WHERE customer_id = ?").all(user.id);
      const followedCount = followRows.length;
      if (followedCount === 0) {
        return res.json({
          items: [],
          feedSource: "FOLLOWED",
          followedCount: 0
        });
      }
      const followedShopIds = followRows.map((r) => `'${r.shop_id}'`).join(",");
      const followedSql = sql + ` AND m.shop_id IN (${followedShopIds}) ORDER BY m.created_at DESC`;
      const items2 = db.prepare(followedSql).all();
      return res.json({
        items: formatMenuItems(items2, user.id),
        feedSource: "FOLLOWED",
        followedCount
      });
    }
    sql += ` ORDER BY m.created_at DESC`;
    const items = db.prepare(sql).all();
    return res.json({
      items: formatMenuItems(items, user?.id),
      feedSource: "DISCOVER",
      followedCount: 0
    });
  } catch (err) {
    console.error("Error fetching menu items:", err);
    return res.status(500).json({ error: "Failed to fetch menu items" });
  }
});
function formatMenuItems(items, userId) {
  let savedIds = [];
  if (userId) {
    const rows = db.prepare("SELECT item_id FROM saved_items WHERE customer_id = ?").all(userId);
    savedIds = rows.map((r) => r.item_id);
  }
  return items.map((m) => ({
    id: m.id,
    shopId: m.shop_id,
    shopName: m.shop_name,
    shopCountry: m.shop_country,
    shopRegion: m.shop_region,
    shopCity: m.shop_city,
    country: m.shop_country,
    title: m.title,
    description: m.description,
    image: m.image,
    price: m.price,
    category: m.category,
    menuType: m.menu_type,
    isVegetarian: Boolean(m.is_vegetarian),
    isHalal: Boolean(m.is_halal),
    specialDate: m.special_date,
    availableDays: m.available_days ? JSON.parse(m.available_days) : null,
    unitLabel: m.unit_label || void 0,
    stockStatus: m.stock_status || void 0,
    createdAt: m.created_at,
    contactLinks: {
      whatsappPhone: m.whatsapp_phone,
      viberPhone: m.viber_phone,
      lineId: m.line_id,
      facebookUrl: m.facebook_url,
      phoneNumber: m.phone_number
    },
    isSaved: savedIds.includes(m.id)
  }));
}
app3.post("/api/menu-items", async (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    const {
      id: requestedId,
      shopId,
      title,
      description,
      image,
      price,
      category,
      menuType,
      isVegetarian,
      isHalal,
      specialDate,
      availableDays,
      unitLabel,
      stockStatus
    } = req.body;
    if (!shopId || !title || price === void 0 || !category || !menuType) {
      return res.status(400).json({ error: "Required fields missing." });
    }
    const shop = db.prepare(`
      SELECT s.*, u.email as owner_email
      FROM shops s
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE s.id = ?
    `).get(shopId);
    if (!shop) return res.status(404).json({ error: "Shop not found" });
    const emailMatches = Boolean(shop.owner_email && user.email) && shop.owner_email.toLowerCase() === user.email.toLowerCase();
    if (shop.owner_id !== user.id && !emailMatches && user.role !== "ADMIN") {
      return res.status(403).json({ error: "Unauthorized to add items to this shop." });
    }
    const itemId = typeof requestedId === "string" && requestedId.trim() ? requestedId.trim() : "item_" + crypto.randomUUID().slice(0, 8);
    if (isLimitedMenuType(menuType)) {
      const existingShopItems = db.prepare("SELECT id, menu_type as menuType FROM menu_items WHERE shop_id = ?").all(shopId);
      const limitCheck = validateMenuItemLimit(existingShopItems, menuType, itemId, Boolean(shop.is_premium));
      if (!limitCheck.allowed) {
        return res.status(409).json({
          error: limitCheck.error,
          code: "MENU_ITEM_LIMIT_REACHED",
          menuType,
          limit: limitCheck.maxLimit,
          currentCount: limitCheck.currentCount
        });
      }
    }
    let resolvedImage = image || "/src/assets/images/burmeal_mohinga_dish_1793906770254.jpg";
    if (typeof image === "string" && image.trim()) {
      const mirrored = await mirrorRemoteImageUrlToSupabase(image, "menu-item", shopId);
      if (mirrored?.publicUrl) {
        resolvedImage = mirrored.publicUrl;
      }
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.prepare(`
      INSERT OR REPLACE INTO menu_items (id, shop_id, title, description, image, price, category, menu_type, is_vegetarian, is_halal, special_date, available_days, unit_label, stock_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      itemId,
      shopId,
      title,
      description || "",
      resolvedImage,
      Number(price),
      category,
      menuType,
      isVegetarian ? 1 : 0,
      isHalal ? 1 : 0,
      specialDate || null,
      availableDays ? JSON.stringify(availableDays) : null,
      typeof unitLabel === "string" && unitLabel.trim() ? unitLabel.trim() : null,
      typeof stockStatus === "string" && stockStatus.trim() ? stockStatus.trim() : null,
      now
    );
    const createdJoined = db.prepare(`
      SELECT m.*, s.name as shop_name,
             s.country as shop_country, s.region as shop_region, s.city as shop_city,
             s.whatsapp_phone, s.viber_phone, s.line_id, s.facebook_url, s.phone_number
      FROM menu_items m
      JOIN shops s ON m.shop_id = s.id
      WHERE m.id = ?
    `).get(itemId);
    if (createdJoined) syncMenuItemToFirestore(createdJoined, shop);
    const formattedItem = createdJoined ? formatMenuItems([createdJoined], user.id)[0] : { id: itemId };
    return res.json({ success: true, id: itemId, itemId, item: formattedItem });
  } catch (err) {
    console.error("Error creating menu item:", err);
    return res.status(500).json({ error: "Failed to create menu item" });
  }
});
app3.put("/api/menu-items/:id", async (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    const existing = db.prepare(`
      SELECT m.*, s.owner_id, s.is_premium, u.email as owner_email
      FROM menu_items m
      JOIN shops s ON m.shop_id = s.id
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE m.id = ?
    `).get(req.params.id);
    const {
      shopId: requestedShopId,
      title,
      description,
      image,
      price,
      category,
      menuType,
      isVegetarian,
      isHalal,
      specialDate,
      availableDays,
      unitLabel,
      stockStatus
    } = req.body;
    if (!existing) {
      const targetShopId = typeof requestedShopId === "string" && requestedShopId.trim() ? requestedShopId.trim() : db.prepare("SELECT id FROM shops WHERE owner_id = ? LIMIT 1").get(user.id)?.id;
      if (!targetShopId) {
        return res.status(404).json({ error: "Shop not found for menu item" });
      }
      const shop2 = db.prepare(`
        SELECT s.*, u.email as owner_email
        FROM shops s
        LEFT JOIN users u ON s.owner_id = u.id
        WHERE s.id = ?
      `).get(targetShopId);
      if (!shop2) return res.status(404).json({ error: "Shop not found" });
      const shopEmailMatches = Boolean(shop2.owner_email && user.email) && shop2.owner_email.toLowerCase() === user.email.toLowerCase();
      if (shop2.owner_id !== user.id && !shopEmailMatches && user.role !== "ADMIN") {
        return res.status(403).json({ error: "Unauthorized to edit this item." });
      }
      const resolvedMenuType = menuType || "WEEKLY";
      if (isLimitedMenuType(resolvedMenuType)) {
        const existingShopItems = db.prepare("SELECT id, menu_type as menuType FROM menu_items WHERE shop_id = ?").all(targetShopId);
        const limitCheck = validateMenuItemLimit(existingShopItems, resolvedMenuType, req.params.id, Boolean(shop2.is_premium));
        if (!limitCheck.allowed) {
          return res.status(409).json({
            error: limitCheck.error,
            code: "MENU_ITEM_LIMIT_REACHED",
            menuType: resolvedMenuType,
            limit: limitCheck.maxLimit,
            currentCount: limitCheck.currentCount
          });
        }
      }
      let resolvedUpsertImage = image || "/src/assets/images/burmeal_mohinga_dish_1793906770254.jpg";
      if (typeof image === "string" && image.trim()) {
        const mirrored = await mirrorRemoteImageUrlToSupabase(image, "menu-item", targetShopId);
        if (mirrored?.publicUrl) {
          resolvedUpsertImage = mirrored.publicUrl;
        }
      }
      const now = (/* @__PURE__ */ new Date()).toISOString();
      db.prepare(`
        INSERT OR REPLACE INTO menu_items (id, shop_id, title, description, image, price, category, menu_type, is_vegetarian, is_halal, special_date, available_days, unit_label, stock_status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        req.params.id,
        targetShopId,
        title || "Untitled Dish",
        description || "",
        resolvedUpsertImage,
        Number(price) || 0,
        category || "Noodles & Broth",
        resolvedMenuType,
        isVegetarian ? 1 : 0,
        isHalal ? 1 : 0,
        specialDate || null,
        availableDays ? JSON.stringify(availableDays) : null,
        typeof unitLabel === "string" && unitLabel.trim() ? unitLabel.trim() : null,
        typeof stockStatus === "string" && stockStatus.trim() ? stockStatus.trim() : null,
        now
      );
      const upsertedItem = db.prepare("SELECT * FROM menu_items WHERE id = ?").get(req.params.id);
      if (upsertedItem) syncMenuItemToFirestore(upsertedItem, shop2);
      return res.json({ success: true, image: resolvedUpsertImage });
    }
    const emailMatches = Boolean(existing.owner_email && user.email) && existing.owner_email.toLowerCase() === user.email.toLowerCase();
    if (existing.owner_id !== user.id && !emailMatches && user.role !== "ADMIN") {
      return res.status(403).json({ error: "Unauthorized to edit this item." });
    }
    const targetMenuType = menuType !== void 0 ? menuType : existing.menu_type;
    if (isLimitedMenuType(targetMenuType)) {
      const existingShopItems = db.prepare("SELECT id, menu_type as menuType FROM menu_items WHERE shop_id = ?").all(existing.shop_id);
      const limitCheck = validateMenuItemLimit(existingShopItems, targetMenuType, existing.id, Boolean(existing.is_premium));
      if (!limitCheck.allowed) {
        return res.status(409).json({
          error: limitCheck.error,
          code: "MENU_ITEM_LIMIT_REACHED",
          menuType: targetMenuType,
          limit: limitCheck.maxLimit,
          currentCount: limitCheck.currentCount
        });
      }
    }
    let resolvedUpdateImage = image;
    if (typeof image === "string" && image.trim()) {
      const mirrored = await mirrorRemoteImageUrlToSupabase(image, "menu-item", existing.shop_id);
      if (mirrored?.publicUrl) {
        resolvedUpdateImage = mirrored.publicUrl;
      }
    }
    db.prepare(`
      UPDATE menu_items
      SET title = ?, description = ?, image = ?, price = ?,
          category = ?, menu_type = ?, is_vegetarian = ?, is_halal = ?,
          special_date = ?, available_days = ?, unit_label = ?, stock_status = ?
      WHERE id = ?
    `).run(
      title !== void 0 ? title : existing.title,
      description !== void 0 ? description : existing.description,
      resolvedUpdateImage !== void 0 ? resolvedUpdateImage : existing.image,
      price !== void 0 ? Number(price) : existing.price,
      category !== void 0 ? category : existing.category,
      menuType !== void 0 ? menuType : existing.menu_type,
      isVegetarian !== void 0 ? isVegetarian ? 1 : 0 : existing.is_vegetarian,
      isHalal !== void 0 ? isHalal ? 1 : 0 : existing.is_halal,
      specialDate !== void 0 ? specialDate : existing.special_date,
      availableDays !== void 0 ? JSON.stringify(availableDays) : existing.available_days,
      unitLabel !== void 0 ? typeof unitLabel === "string" && unitLabel.trim() ? unitLabel.trim() : null : existing.unit_label,
      stockStatus !== void 0 ? typeof stockStatus === "string" && stockStatus.trim() ? stockStatus.trim() : null : existing.stock_status,
      req.params.id
    );
    const updatedItem = db.prepare("SELECT * FROM menu_items WHERE id = ?").get(req.params.id);
    const shop = db.prepare("SELECT * FROM shops WHERE id = ?").get(existing.shop_id);
    if (updatedItem) syncMenuItemToFirestore(updatedItem, shop);
    if (resolvedUpdateImage !== void 0 && existing.image && existing.image !== resolvedUpdateImage) {
      void removeServerSupabaseImages([existing.image]);
    }
    return res.json({ success: true, image: resolvedUpdateImage });
  } catch (err) {
    console.error("Error updating menu item:", err);
    return res.status(500).json({ error: "Failed to update menu item" });
  }
});
app3.delete("/api/menu-items/:id", (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    const existing = db.prepare(`
      SELECT m.*, s.owner_id, u.email as owner_email
      FROM menu_items m
      JOIN shops s ON m.shop_id = s.id
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE m.id = ?
    `).get(req.params.id);
    if (!existing) return res.status(404).json({ error: "Menu item not found" });
    const emailMatches = Boolean(existing.owner_email && user.email) && existing.owner_email.toLowerCase() === user.email.toLowerCase();
    if (existing.owner_id !== user.id && !emailMatches && user.role !== "ADMIN") {
      return res.status(403).json({ error: "Unauthorized to delete this item." });
    }
    db.prepare("DELETE FROM menu_items WHERE id = ?").run(req.params.id);
    deleteMenuItemFromFirestore(req.params.id);
    if (existing.image) {
      void removeServerSupabaseImages([existing.image]);
    }
    return res.json({ success: true });
  } catch (err) {
    console.error("Error deleting menu item:", err);
    return res.status(500).json({ error: "Failed to delete menu item" });
  }
});
app3.post("/api/shops/:id/follow", (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Please log in to follow shops." });
    const shopId = req.params.id;
    const existingUser = db.prepare("SELECT 1 FROM users WHERE id = ?").get(user.id);
    if (!existingUser) {
      db.prepare(`
        INSERT OR IGNORE INTO users (id, email, password_hash, name, role, avatar_url, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        user.id,
        user.email || "user@burmeal.app",
        "$2b$10$dummyhashforfirebaseuserauthsincenosqlitepasswordwasprovided",
        user.name || "User",
        user.role || "CUSTOMER",
        user.avatarUrl || "",
        (/* @__PURE__ */ new Date()).toISOString()
      );
    }
    const existingShop = db.prepare("SELECT 1 FROM shops WHERE id = ?").get(shopId);
    if (!existingShop) {
      db.prepare(`
        INSERT OR IGNORE INTO shops (id, owner_id, name, bio, cover_image, avatar_image, status, cuisine_type, location_area, is_open, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        shopId,
        "usr_placeholder",
        "Shop " + shopId,
        "Local food shop",
        "https://images.unsplash.com/photo-1543353071-10c8ba85a904?auto=format&fit=crop&w=800&q=80",
        "https://api.dicebear.com/7.x/avataaars/svg?seed=" + shopId,
        "APPROVED",
        "Burmese",
        "Yangon",
        1,
        (/* @__PURE__ */ new Date()).toISOString()
      );
    }
    const desiredState = typeof req.body?.desiredState === "boolean" ? req.body.desiredState : void 0;
    const existing = db.prepare("SELECT 1 FROM follows WHERE customer_id = ? AND shop_id = ?").get(user.id, shopId);
    const nextFollowed = desiredState !== void 0 ? desiredState : !existing;
    if (!nextFollowed) {
      db.prepare("DELETE FROM follows WHERE customer_id = ? AND shop_id = ?").run(user.id, shopId);
      syncFollowToFirestore(user.id, shopId, false, user.email);
      return res.json({ followed: false });
    } else {
      if (!existing) {
        db.prepare("INSERT INTO follows (customer_id, shop_id, created_at) VALUES (?, ?, ?)").run(user.id, shopId, (/* @__PURE__ */ new Date()).toISOString());
      }
      syncFollowToFirestore(user.id, shopId, true, user.email);
      return res.json({ followed: true });
    }
  } catch (err) {
    console.error("Error toggling follow:", err);
    return res.status(500).json({ error: "Failed to update follow state" });
  }
});
app3.post("/api/menu-items/:id/save", (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Please log in to save items." });
    const itemId = req.params.id;
    const desiredState = typeof req.body?.desiredState === "boolean" ? req.body.desiredState : void 0;
    const existing = db.prepare("SELECT 1 FROM saved_items WHERE customer_id = ? AND item_id = ?").get(user.id, itemId);
    const nextSaved = desiredState !== void 0 ? desiredState : !existing;
    if (!nextSaved) {
      db.prepare("DELETE FROM saved_items WHERE customer_id = ? AND item_id = ?").run(user.id, itemId);
      syncSavedItemToFirestore(user.id, itemId, false, user.email);
      return res.json({ saved: false });
    } else {
      if (!existing) {
        db.prepare("INSERT INTO saved_items (customer_id, item_id, created_at) VALUES (?, ?, ?)").run(user.id, itemId, (/* @__PURE__ */ new Date()).toISOString());
      }
      syncSavedItemToFirestore(user.id, itemId, true, user.email);
      return res.json({ saved: true });
    }
  } catch (err) {
    console.error("Error toggling save:", err);
    return res.status(500).json({ error: "Failed to save item" });
  }
});
app3.get("/api/saved-items", (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Please log in to view saved items." });
    const items = db.prepare(`
      SELECT m.*, s.name as shop_name,
             s.country as shop_country, s.region as shop_region, s.city as shop_city,
             s.whatsapp_phone, s.viber_phone, s.line_id, s.facebook_url, s.phone_number
      FROM saved_items si
      JOIN menu_items m ON si.item_id = m.id
      JOIN shops s ON m.shop_id = s.id
      WHERE si.customer_id = ? AND (s.is_open IS NULL OR s.is_open = 1)
      ORDER BY si.created_at DESC
    `).all(user.id);
    return res.json(formatMenuItems(items, user.id));
  } catch (err) {
    console.error("Error fetching saved items:", err);
    return res.status(500).json({ error: "Failed to fetch saved items" });
  }
});
function formatDailySpecialPostRow(row) {
  return {
    id: row.id,
    shopId: row.shop_id,
    shopName: row.shop_name || row.joined_shop_name || "Local Kitchen",
    shopAvatarImage: row.shop_avatar_image || row.joined_profile_image_url || row.joined_avatar_image || void 0,
    shopCountry: row.shop_country || row.joined_country || void 0,
    shopRegion: row.shop_region || row.joined_region || void 0,
    shopCity: row.shop_city || row.joined_city || void 0,
    title: row.title,
    post: row.post,
    image: row.image || void 0,
    imageStoragePath: row.image_storage_path || void 0,
    createdAt: row.created_at,
    expiresAt: row.expires_at
  };
}
app3.get("/api/daily-specials", async (req, res) => {
  try {
    await cleanupExpiredDailySpecials();
    const user = getAuthenticatedUser(req);
    const { shopId, query: searchQ, feedType, country, regionId } = req.query;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    let sql = `
      SELECT d.*,
             s.name as joined_shop_name,
             s.avatar_image as joined_avatar_image,
             s.profile_image_url as joined_profile_image_url,
             s.country as joined_country,
             s.region as joined_region,
             s.city as joined_city,
             s.status as shop_status
      FROM daily_special_posts d
      JOIN shops s ON d.shop_id = s.id
      WHERE d.expires_at > ?
    `;
    const params = [nowIso];
    let isViewingOwnShop = false;
    if (shopId && user) {
      const ownShop = db.prepare(`
        SELECT s.owner_id, u.email as owner_email
        FROM shops s
        LEFT JOIN users u ON s.owner_id = u.id
        WHERE s.id = ?
      `).get(String(shopId));
      if (ownShop && (ownShop.owner_id === user.id || ownShop.owner_email && user.email && ownShop.owner_email.toLowerCase() === user.email.toLowerCase())) {
        isViewingOwnShop = true;
      }
    }
    if (user?.role !== "ADMIN" && !isViewingOwnShop) {
      sql += ` AND (s.is_open IS NULL OR s.is_open = 1)`;
      if (!shopId) {
        sql += ` AND s.status = 'APPROVED'`;
      }
    }
    if (shopId) {
      sql += ` AND d.shop_id = ?`;
      params.push(String(shopId));
    } else if (feedType === "FOLLOWED") {
      if (!user) {
        return res.json({ posts: [] });
      }
      const followRows = db.prepare("SELECT shop_id FROM follows WHERE customer_id = ?").all(user.id);
      if (followRows.length === 0) {
        return res.json({ posts: [] });
      }
      const placeholders = followRows.map(() => "?").join(",");
      sql += ` AND d.shop_id IN (${placeholders})`;
      for (const fr of followRows) params.push(fr.shop_id);
    } else {
      sql += buildRegionSqlClause(regionId, country);
    }
    if (searchQ && String(searchQ).trim()) {
      const like = `%${String(searchQ).trim()}%`;
      sql += ` AND (d.title LIKE ? OR d.post LIKE ? OR s.name LIKE ?)`;
      params.push(like, like, like);
    }
    sql += ` ORDER BY d.created_at DESC`;
    const rows = db.prepare(sql).all(...params);
    const activePosts = rows.map(formatDailySpecialPostRow).filter((p) => !isDailySpecialExpired(p));
    return res.json({ posts: activePosts });
  } catch (err) {
    console.error("Error fetching daily special posts:", err);
    return res.status(500).json({ error: "Failed to fetch daily special posts" });
  }
});
app3.post("/api/daily-specials", async (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    const { id: requestedId, shopId, title, post, image, imageStoragePath } = req.body;
    const validation = validateDailySpecialInput({ title, post });
    if (!shopId || !validation.valid) {
      return res.status(400).json({ error: validation.error || "Required fields missing." });
    }
    const shop = db.prepare(
      `
      SELECT s.*, u.email as owner_email
      FROM shops s
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE s.id = ?
    `
    ).get(shopId);
    if (!shop) return res.status(404).json({ error: "Shop not found" });
    const emailMatches = Boolean(shop.owner_email && user.email) && shop.owner_email.toLowerCase() === user.email.toLowerCase();
    if (shop.owner_id !== user.id && !emailMatches && user.role !== "ADMIN") {
      return res.status(403).json({ error: "Unauthorized to post daily specials for this shop." });
    }
    await cleanupExpiredDailySpecials();
    const existingForShop = db.prepare("SELECT * FROM daily_special_posts WHERE shop_id = ?").all(shop.id);
    const activeForShop = existingForShop.map(formatDailySpecialPostRow).filter((p) => !isDailySpecialExpired(p));
    if (activeForShop.length >= 1) {
      return res.status(409).json({
        error: "Only 1 active Daily Special post is allowed at a time. Wait 48 hours for it to expire or delete the current post first."
      });
    }
    const postId = typeof requestedId === "string" && requestedId.trim() ? requestedId.trim() : `dsp_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
    const createdAt = (/* @__PURE__ */ new Date()).toISOString();
    const expiresAt = computeDailySpecialExpiry(createdAt);
    const shopAvatar = shop.profile_image_url || shop.avatar_image || "";
    let nextSpecialImage = image ? normalizeExternalImageUrl(String(image)) : "";
    let nextSpecialStoragePath = imageStoragePath ? String(imageStoragePath).trim() : "";
    if (nextSpecialImage && isPublicHttpUrl(nextSpecialImage) && !isSupabaseStorageUrl(nextSpecialImage, SHOP_PROFILES_BUCKET)) {
      const mirrored = await mirrorRemoteImageUrlToSupabase(nextSpecialImage, "daily-special", shop.id);
      if (mirrored) {
        nextSpecialImage = mirrored.publicUrl;
        nextSpecialStoragePath = mirrored.storagePath;
      }
    }
    db.prepare(
      `
      INSERT OR REPLACE INTO daily_special_posts (
        id, shop_id, shop_name, shop_avatar_image, shop_country, shop_region, shop_city,
        title, post, image, image_storage_path, created_at, expires_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
    ).run(
      postId,
      shop.id,
      shop.name,
      shopAvatar,
      shop.country || "",
      shop.region || "",
      shop.city || "",
      String(title).trim(),
      String(post).trim(),
      nextSpecialImage,
      nextSpecialStoragePath,
      createdAt,
      expiresAt
    );
    const createdRow = db.prepare("SELECT * FROM daily_special_posts WHERE id = ?").get(postId);
    const formatted = formatDailySpecialPostRow(createdRow);
    await syncDailySpecialToFirestore(formatted);
    return res.json({ success: true, id: postId, post: formatted });
  } catch (err) {
    console.error("Error creating daily special post:", err);
    return res.status(500).json({ error: "Failed to publish daily special post" });
  }
});
app3.patch("/api/daily-specials/:id", async (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    const existing = db.prepare(
      `
      SELECT d.*, s.owner_id, u.email as owner_email
      FROM daily_special_posts d
      JOIN shops s ON d.shop_id = s.id
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE d.id = ?
    `
    ).get(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: "Daily special post not found" });
    }
    const emailMatches = Boolean(existing.owner_email && user.email) && existing.owner_email.toLowerCase() === user.email.toLowerCase();
    if (existing.owner_id !== user.id && !emailMatches && user.role !== "ADMIN") {
      return res.status(403).json({ error: "Unauthorized to edit this daily special post." });
    }
    const { title, post, image, imageStoragePath } = req.body;
    const validation = validateDailySpecialInput({ title, post });
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error || "Required fields missing." });
    }
    let nextImage = image !== void 0 ? image ? normalizeExternalImageUrl(String(image)) : "" : existing.image || "";
    let nextStoragePath = imageStoragePath !== void 0 ? imageStoragePath ? String(imageStoragePath).trim() : "" : existing.image_storage_path || "";
    if (nextImage && isPublicHttpUrl(nextImage) && !isSupabaseStorageUrl(nextImage, SHOP_PROFILES_BUCKET)) {
      const mirrored = await mirrorRemoteImageUrlToSupabase(
        nextImage,
        "daily-special",
        existing.shop_id
      );
      if (mirrored) {
        nextImage = mirrored.publicUrl;
        nextStoragePath = mirrored.storagePath;
      }
    }
    const imagesToRemove = [];
    if (existing.image_storage_path && existing.image_storage_path !== nextStoragePath && existing.image_storage_path !== nextImage) {
      imagesToRemove.push(existing.image_storage_path);
    }
    if (existing.image && existing.image !== nextImage && existing.image !== nextStoragePath) {
      imagesToRemove.push(existing.image);
    }
    if (imagesToRemove.length > 0) {
      await removeServerSupabaseImages(imagesToRemove);
    }
    db.prepare(
      `
      UPDATE daily_special_posts
      SET title = ?, post = ?, image = ?, image_storage_path = ?
      WHERE id = ?
    `
    ).run(String(title).trim(), String(post).trim(), nextImage, nextStoragePath, req.params.id);
    const updatedRow = db.prepare("SELECT * FROM daily_special_posts WHERE id = ?").get(req.params.id);
    const formatted = formatDailySpecialPostRow(updatedRow);
    await syncDailySpecialToFirestore(formatted);
    return res.json({ success: true, id: req.params.id, post: formatted });
  } catch (err) {
    console.error("Error updating daily special post:", err);
    return res.status(500).json({ error: "Failed to update daily special post" });
  }
});
app3.delete("/api/daily-specials/:id", async (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    const existing = db.prepare(
      `
      SELECT d.*, s.owner_id, u.email as owner_email
      FROM daily_special_posts d
      JOIN shops s ON d.shop_id = s.id
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE d.id = ?
    `
    ).get(req.params.id);
    if (!existing) {
      await deleteDailySpecialFromFirestore(req.params.id);
      return res.json({ success: true });
    }
    const emailMatches = Boolean(existing.owner_email && user.email) && existing.owner_email.toLowerCase() === user.email.toLowerCase();
    if (existing.owner_id !== user.id && !emailMatches && user.role !== "ADMIN") {
      return res.status(403).json({ error: "Unauthorized to delete this daily special post." });
    }
    await removeServerSupabaseImages([existing.image_storage_path, existing.image]);
    deleteDailySpecialPostFromDb(req.params.id);
    await deleteDailySpecialFromFirestore(req.params.id);
    return res.json({ success: true });
  } catch (err) {
    console.error("Error deleting daily special post:", err);
    return res.status(500).json({ error: "Failed to delete daily special post" });
  }
});
app3.post("/api/storage/cleanup", async (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    if (user.role !== "SHOP_OWNER" && user.role !== "ADMIN") {
      return res.status(403).json({ error: "Shop owner or admin access required." });
    }
    const rawPaths = Array.isArray(req.body?.paths) ? req.body.paths.slice(0, 20) : [];
    const candidatePaths = rawPaths.filter((entry) => typeof entry === "string").map((entry) => extractDeletableSupabasePath(entry, SHOP_PROFILES_BUCKET)).filter((p) => Boolean(p));
    let allowedPaths = candidatePaths;
    if (user.role !== "ADMIN") {
      const ownedShops = db.prepare(
        `SELECT s.id FROM shops s
           LEFT JOIN users u ON s.owner_id = u.id
           WHERE s.owner_id = ? OR LOWER(u.email) = LOWER(?)`
      ).all(user.id, user.email || "");
      const ownerIds = Array.from(new Set([user.id, ...ownedShops.map((s) => s.id)].filter(Boolean))).map((id) => id.replace(/[^a-zA-Z0-9_-]/g, "_"));
      allowedPaths = candidatePaths.filter(
        (p) => ownerIds.some(
          (safeId) => p.startsWith(`public/${safeId}-`) || p.startsWith(`public/cover-${safeId}-`) || p.startsWith(`public/menu-item-${safeId}-`) || p.startsWith(`public/daily-special-${safeId}-`)
        )
      );
    }
    const removed = await removeServerSupabaseImages(allowedPaths);
    return res.json({ success: true, removed });
  } catch (err) {
    console.error("Storage cleanup error:", err);
    return res.status(500).json({ error: "Failed to clean up storage objects." });
  }
});
app3.post("/api/storage/mirror-url", async (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    if (user.role !== "SHOP_OWNER" && user.role !== "ADMIN") {
      return res.status(403).json({ error: "Shop owner or admin access required." });
    }
    const rawUrl = typeof req.body?.url === "string" ? req.body.url : "";
    const kind = req.body?.kind === "profile" || req.body?.kind === "cover" || req.body?.kind === "daily-special" ? req.body.kind : "menu-item";
    const requestedScopeId = typeof req.body?.scopeId === "string" ? req.body.scopeId.trim() : "";
    let safeScopeId = user.id;
    if (requestedScopeId) {
      if (user.role === "ADMIN" || requestedScopeId === user.id) {
        safeScopeId = requestedScopeId;
      } else {
        const ownedShop = db.prepare(
          `SELECT s.id FROM shops s
             LEFT JOIN users u ON s.owner_id = u.id
             WHERE s.id = ? AND (s.owner_id = ? OR LOWER(u.email) = LOWER(?))`
        ).get(requestedScopeId, user.id, user.email || "");
        if (!ownedShop) {
          return res.status(403).json({ error: "Not authorized to upload for this shop." });
        }
        safeScopeId = ownedShop.id;
      }
    }
    const cleanUrl = normalizeExternalImageUrl(rawUrl);
    if (!cleanUrl) {
      return res.status(400).json({ error: "Valid image URL required." });
    }
    if (isSupabaseStorageUrl(cleanUrl, SHOP_PROFILES_BUCKET)) {
      return res.json({
        success: true,
        publicUrl: cleanUrl,
        storagePath: extractDeletableSupabasePath(cleanUrl, SHOP_PROFILES_BUCKET),
        mirrored: false
      });
    }
    const mirrored = await mirrorRemoteImageUrlToSupabase(cleanUrl, kind, safeScopeId);
    if (!mirrored) {
      return res.json({ success: true, publicUrl: cleanUrl, mirrored: false });
    }
    return res.json({
      success: true,
      publicUrl: mirrored.publicUrl,
      storagePath: mirrored.storagePath,
      mirrored: true
    });
  } catch (err) {
    console.error("Storage mirror error:", err);
    return res.status(500).json({ error: "Failed to mirror external image to Supabase." });
  }
});
app3.post("/api/admin/seed", (req, res) => {
  const user = getAuthenticatedUser(req);
  if (!user || user.role !== "ADMIN") {
    return res.status(403).json({ error: "Admin only" });
  }
  return res.json({ success: true, message: "Live database active (mock seeding disabled)." });
});
app3.get("/robots.txt", (_req, res) => {
  res.type("text/plain");
  res.send(`User-agent: *
Allow: /

Sitemap: https://burmeal.astronerd.me/sitemap.xml
`);
});
app3.get("/sitemap.xml", (_req, res) => {
  res.type("application/xml");
  res.sendFile(path2.resolve(process.cwd(), "public", "sitemap.xml"));
});
async function startServer() {
  const isProduction = process.env.NODE_ENV === "production";
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa"
    });
    app3.use(vite.middlewares);
  } else {
    app3.use(express.static(path2.resolve(process.cwd(), "dist")));
    app3.get("*", (_req, res) => {
      res.sendFile(path2.resolve(process.cwd(), "dist", "index.html"));
    });
  }
  app3.listen(PORT, "0.0.0.0", () => {
    console.log(`BurMeal server running on http://0.0.0.0:${PORT}`);
  });
}
startServer();
