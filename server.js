// server.ts
import express from "express";
import { createServer as createViteServer } from "vite";
import bcrypt from "bcryptjs";
import crypto2 from "crypto";
import fs2 from "fs";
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
      website TEXT,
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
      image_storage_path TEXT,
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
      expires_at TEXT,
      FOREIGN KEY(shop_id) REFERENCES shops(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS follows (
      customer_id TEXT NOT NULL,
      shop_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (customer_id, shop_id),
      FOREIGN KEY(customer_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS saved_items (
      customer_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (customer_id, item_id),
      FOREIGN KEY(customer_id) REFERENCES users(id) ON DELETE CASCADE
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

    CREATE INDEX IF NOT EXISTS idx_shops_status_open ON shops(status, is_open);
    CREATE INDEX IF NOT EXISTS idx_shops_country ON shops(country);
    CREATE INDEX IF NOT EXISTS idx_menu_items_shop_type ON menu_items(shop_id, menu_type);
    CREATE INDEX IF NOT EXISTS idx_menu_items_expires ON menu_items(expires_at);
    CREATE INDEX IF NOT EXISTS idx_follows_shop ON follows(shop_id);
    CREATE INDEX IF NOT EXISTS idx_follows_customer ON follows(customer_id);
    CREATE INDEX IF NOT EXISTS idx_saved_items_customer ON saved_items(customer_id);
    CREATE INDEX IF NOT EXISTS idx_daily_special_shop_expires ON daily_special_posts(shop_id, expires_at);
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
    if (!columnNames.includes("website")) {
      db.prepare("ALTER TABLE shops ADD COLUMN website TEXT").run();
    }
  } catch (migErr) {
    console.error("Migration error:", migErr);
  }
  try {
    const followFks = db.prepare("PRAGMA foreign_key_list(follows)").all();
    if (followFks.some((fk) => fk.table === "shops")) {
      db.pragma("foreign_keys = OFF");
      const tx = db.transaction(() => {
        db.exec(`
          CREATE TABLE follows_new (
            customer_id TEXT NOT NULL,
            shop_id TEXT NOT NULL,
            created_at TEXT NOT NULL,
            PRIMARY KEY (customer_id, shop_id),
            FOREIGN KEY(customer_id) REFERENCES users(id) ON DELETE CASCADE
          );
          INSERT OR IGNORE INTO follows_new (customer_id, shop_id, created_at)
          SELECT customer_id, shop_id, created_at FROM follows;
          DROP TABLE follows;
          ALTER TABLE follows_new RENAME TO follows;
          CREATE INDEX IF NOT EXISTS idx_follows_shop ON follows(shop_id);
          CREATE INDEX IF NOT EXISTS idx_follows_customer ON follows(customer_id);
        `);
      });
      tx();
      db.pragma("foreign_keys = ON");
    }
    const savedFks = db.prepare("PRAGMA foreign_key_list(saved_items)").all();
    if (savedFks.some((fk) => fk.table === "menu_items")) {
      db.pragma("foreign_keys = OFF");
      const tx = db.transaction(() => {
        db.exec(`
          CREATE TABLE saved_items_new (
            customer_id TEXT NOT NULL,
            item_id TEXT NOT NULL,
            created_at TEXT NOT NULL,
            PRIMARY KEY (customer_id, item_id),
            FOREIGN KEY(customer_id) REFERENCES users(id) ON DELETE CASCADE
          );
          INSERT OR IGNORE INTO saved_items_new (customer_id, item_id, created_at)
          SELECT customer_id, item_id, created_at FROM saved_items;
          DROP TABLE saved_items;
          ALTER TABLE saved_items_new RENAME TO saved_items;
          CREATE INDEX IF NOT EXISTS idx_saved_items_customer ON saved_items(customer_id);
        `);
      });
      tx();
      db.pragma("foreign_keys = ON");
    }
  } catch (fkMigErr) {
    db.pragma("foreign_keys = ON");
    console.error("Social FK migration error:", fkMigErr);
  }
  try {
    const schemaRow = db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'menu_items'`).get();
    const menuItemCols = db.prepare("PRAGMA table_info(menu_items)").all().map((c) => c.name);
    const needsCheckUpgrade = Boolean(schemaRow?.sql && !schemaRow.sql.includes("'GROCERY'"));
    if (needsCheckUpgrade) {
      const hasUnitLabel = menuItemCols.includes("unit_label");
      const hasStockStatus = menuItemCols.includes("stock_status");
      const hasImageStoragePath = menuItemCols.includes("image_storage_path");
      const hasExpiresAt = menuItemCols.includes("expires_at");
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
              image_storage_path TEXT,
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
              expires_at TEXT,
              FOREIGN KEY(shop_id) REFERENCES shops(id) ON DELETE CASCADE
            );
          `);
          db.exec(`
            INSERT INTO menu_items_new (
              id, shop_id, title, description, image, image_storage_path, price, category, menu_type,
              is_vegetarian, is_halal, special_date, available_days, unit_label, stock_status, created_at, expires_at
            )
            SELECT
              id, shop_id, title, description, image,
              ${hasImageStoragePath ? "image_storage_path" : "NULL"},
              price, category, menu_type,
              is_vegetarian, is_halal, special_date, available_days,
              ${hasUnitLabel ? "unit_label" : "NULL"},
              ${hasStockStatus ? "stock_status" : "NULL"},
              created_at,
              ${hasExpiresAt ? "expires_at" : "NULL"}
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
      if (!menuItemCols.includes("image_storage_path")) {
        db.prepare("ALTER TABLE menu_items ADD COLUMN image_storage_path TEXT").run();
      }
      if (!menuItemCols.includes("expires_at")) {
        db.prepare("ALTER TABLE menu_items ADD COLUMN expires_at TEXT").run();
      }
    }
    const legacyWeeklyRows = db.prepare(
      `SELECT id, created_at FROM menu_items WHERE menu_type = 'WEEKLY' AND (expires_at IS NULL OR expires_at = '')`
    ).all();
    if (legacyWeeklyRows.length > 0) {
      const updateExpiryStmt = db.prepare(`UPDATE menu_items SET expires_at = ? WHERE id = ?`);
      const backfillTx = db.transaction(() => {
        for (const row of legacyWeeklyRows) {
          const parsed = Date.parse(row.created_at);
          const baseMs = Number.isFinite(parsed) ? parsed : Date.now();
          const expIso = new Date(baseMs + 48 * 60 * 60 * 1e3).toISOString();
          updateExpiryStmt.run(expIso, row.id);
        }
      });
      backfillTx();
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
function getExpiredWeeklyMenuItemsFromDb(nowIso, cutoff48hIso) {
  try {
    return db.prepare(
      `SELECT id, image, image_storage_path
         FROM menu_items
         WHERE menu_type = 'WEEKLY'
           AND (
             (expires_at IS NOT NULL AND expires_at != '' AND expires_at <= ?)
             OR ((expires_at IS NULL OR expires_at = '') AND created_at <= ?)
           )`
    ).all(nowIso, cutoff48hIso);
  } catch {
    return [];
  }
}
function deleteMenuItemCascadeFromDb(id) {
  const tx = db.transaction(() => {
    db.prepare(`DELETE FROM saved_items WHERE item_id = ?`).run(id);
    db.prepare(`DELETE FROM menu_items WHERE id = ?`).run(id);
  });
  tx();
}
function isMediaTargetStillReferencedInDb(targetUrlOrPath) {
  if (!targetUrlOrPath) return false;
  try {
    const inMenu = db.prepare(
      `SELECT 1 FROM menu_items WHERE image = ? OR image_storage_path = ? LIMIT 1`
    ).get(targetUrlOrPath, targetUrlOrPath);
    if (inMenu) return true;
    const inSpecials = db.prepare(
      `SELECT 1 FROM daily_special_posts WHERE image = ? OR image_storage_path = ? LIMIT 1`
    ).get(targetUrlOrPath, targetUrlOrPath);
    if (inSpecials) return true;
    const inShops = db.prepare(
      `SELECT 1 FROM shops WHERE cover_image = ? OR avatar_image = ? OR profile_image_url = ? LIMIT 1`
    ).get(targetUrlOrPath, targetUrlOrPath, targetUrlOrPath);
    return Boolean(inShops);
  } catch {
    return false;
  }
}
function deleteShopAccountCascadeFromDb(params) {
  const cleanShopId = typeof params.shopId === "string" && params.shopId.trim() ? params.shopId.trim() : null;
  const cleanOwnerIds = Array.from(
    new Set(
      (params.ownerIds || []).filter((id) => typeof id === "string" && Boolean(id.trim())).map((id) => id.trim())
    )
  );
  const tx = db.transaction(() => {
    if (cleanShopId) {
      db.prepare(
        `DELETE FROM saved_items WHERE item_id IN (SELECT id FROM menu_items WHERE shop_id = ?)`
      ).run(cleanShopId);
      db.prepare(`DELETE FROM follows WHERE shop_id = ?`).run(cleanShopId);
      db.prepare(`DELETE FROM daily_special_posts WHERE shop_id = ?`).run(cleanShopId);
      db.prepare(`DELETE FROM menu_items WHERE shop_id = ?`).run(cleanShopId);
      db.prepare(`DELETE FROM shops WHERE id = ?`).run(cleanShopId);
    }
    if (params.deleteOwnerUser) {
      for (const ownerId of cleanOwnerIds) {
        const remainingShop = db.prepare(`SELECT id FROM shops WHERE owner_id = ? LIMIT 1`).get(ownerId);
        if (!remainingShop) {
          db.prepare(`DELETE FROM saved_items WHERE customer_id = ?`).run(ownerId);
          db.prepare(`DELETE FROM follows WHERE customer_id = ?`).run(ownerId);
          db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(ownerId);
          db.prepare(`DELETE FROM users WHERE id = ?`).run(ownerId);
        }
      }
    }
  });
  tx();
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
function serializeShopServiceBadges(raw) {
  return JSON.stringify(normalizeShopServiceBadges(raw));
}

// src/server/firestoreSync.ts
var app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
var serverDb = getFirestore(app);
function isFirestorePermissionError(err) {
  const code = typeof err?.code === "string" ? err.code : "";
  const msg = typeof err?.message === "string" ? err.message : "";
  return code === "permission-denied" || code.endsWith("/permission-denied") || msg.includes("Missing or insufficient permissions");
}
async function getShopsByIdsFromFirestore(shopIds) {
  const uniqueIds = Array.from(
    new Set(shopIds.filter((id) => typeof id === "string" && id.trim().length > 0))
  ).slice(0, 100);
  const result = {};
  if (uniqueIds.length === 0) return result;
  await Promise.all(
    uniqueIds.map(async (id) => {
      try {
        const snap = await getDoc(doc(serverDb, "shops", id));
        if (snap.exists()) {
          result[id] = { id, ...snap.data() };
        }
      } catch (err) {
        if (!isFirestorePermissionError(err)) {
          console.warn("getShopsByIdsFromFirestore error:", err);
        }
      }
    })
  );
  return result;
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
function extractIdList(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const val of raw) {
    if (typeof val === "string") {
      const clean = val.trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
      }
    }
  }
  return out;
}
async function getFollowedShopIdsFromFirestore(customerId, customerEmail) {
  const cleanEmail = customerEmail ? customerEmail.trim().toLowerCase() : "";
  if (!customerId && !cleanEmail) return [];
  try {
    const ids = /* @__PURE__ */ new Set();
    let anySucceeded = false;
    const [userSnap, accountSnap, emailUsersSnap] = await Promise.all([
      customerId ? getDoc(doc(serverDb, "users", customerId)).then((s) => {
        anySucceeded = true;
        return s;
      }).catch(() => null) : Promise.resolve(null),
      customerId ? getDoc(doc(serverDb, "accounts", customerId)).then((s) => {
        anySucceeded = true;
        return s;
      }).catch(() => null) : Promise.resolve(null),
      cleanEmail ? getDocs(query(collection(serverDb, "users"), where("email", "==", cleanEmail))).then((s) => {
        anySucceeded = true;
        return s;
      }).catch(() => null) : Promise.resolve(null)
    ]);
    if (userSnap?.exists() && Array.isArray(userSnap.data()?.followedShopIds)) {
      return extractIdList(userSnap.data()?.followedShopIds);
    }
    if (accountSnap?.exists()) {
      for (const id of extractIdList(accountSnap.data()?.followedShopIds)) ids.add(id);
    }
    if (emailUsersSnap) {
      emailUsersSnap.forEach((d) => {
        for (const id of extractIdList(d.data()?.followedShopIds)) ids.add(id);
      });
    }
    return anySucceeded ? Array.from(ids) : null;
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn("getFollowedShopIdsFromFirestore error:", err);
    }
    return null;
  }
}
async function getSavedItemIdsFromFirestore(customerId, customerEmail) {
  const cleanEmail = customerEmail ? customerEmail.trim().toLowerCase() : "";
  if (!customerId && !cleanEmail) return [];
  try {
    const ids = /* @__PURE__ */ new Set();
    let anySucceeded = false;
    const [userSnap, accountSnap, emailUsersSnap] = await Promise.all([
      customerId ? getDoc(doc(serverDb, "users", customerId)).then((s) => {
        anySucceeded = true;
        return s;
      }).catch(() => null) : Promise.resolve(null),
      customerId ? getDoc(doc(serverDb, "accounts", customerId)).then((s) => {
        anySucceeded = true;
        return s;
      }).catch(() => null) : Promise.resolve(null),
      cleanEmail ? getDocs(query(collection(serverDb, "users"), where("email", "==", cleanEmail))).then((s) => {
        anySucceeded = true;
        return s;
      }).catch(() => null) : Promise.resolve(null)
    ]);
    if (userSnap?.exists() && Array.isArray(userSnap.data()?.savedItemIds)) {
      return extractIdList(userSnap.data()?.savedItemIds);
    }
    if (accountSnap?.exists()) {
      for (const id of extractIdList(accountSnap.data()?.savedItemIds)) ids.add(id);
    }
    if (emailUsersSnap) {
      emailUsersSnap.forEach((d) => {
        for (const id of extractIdList(d.data()?.savedItemIds)) ids.add(id);
      });
    }
    return anySucceeded ? Array.from(ids) : null;
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn("getSavedItemIdsFromFirestore error:", err);
    }
    return null;
  }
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
async function deleteDailySpecialFromFirestore(postId) {
  try {
    await deleteDoc(doc(serverDb, "daily_special_posts", postId));
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn("deleteDailySpecialFromFirestore error:", err);
    }
  }
}
async function deleteShopCascadeFromFirestore(shopId, knownItemIds = [], knownSpecialIds = []) {
  if (!shopId) return;
  try {
    const [menuSnap, itemsSnap, specialsSnap, followsSnap] = await Promise.all([
      getDocs(query(collection(serverDb, "menu_items"), where("shopId", "==", shopId))).catch(() => null),
      getDocs(query(collection(serverDb, "items"), where("shopId", "==", shopId))).catch(() => null),
      getDocs(query(collection(serverDb, "daily_special_posts"), where("shopId", "==", shopId))).catch(() => null),
      getDocs(query(collection(serverDb, "follows"), where("shopId", "==", shopId))).catch(() => null)
    ]);
    const itemIds = new Set(knownItemIds);
    menuSnap?.forEach((d) => itemIds.add(d.id));
    itemsSnap?.forEach((d) => itemIds.add(d.id));
    const specialIds = new Set(knownSpecialIds);
    specialsSnap?.forEach((d) => specialIds.add(d.id));
    const ops = [
      deleteDoc(doc(serverDb, "shops", shopId)).catch(() => {
      })
    ];
    for (const itemId of itemIds) {
      ops.push(deleteDoc(doc(serverDb, "menu_items", itemId)).catch(() => {
      }));
      ops.push(deleteDoc(doc(serverDb, "items", itemId)).catch(() => {
      }));
    }
    for (const postId of specialIds) {
      ops.push(deleteDoc(doc(serverDb, "daily_special_posts", postId)).catch(() => {
      }));
    }
    followsSnap?.forEach((d) => {
      ops.push(deleteDoc(doc(serverDb, "follows", d.id)).catch(() => {
      }));
    });
    await Promise.all(ops);
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn("deleteShopCascadeFromFirestore error:", err);
    }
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
      setDoc(doc(serverDb, "users", user.id), payload, { merge: true }),
      setDoc(doc(serverDb, "accounts", user.id), payload, { merge: true }),
      setDoc(doc(serverDb, "user_accounts", user.id), payload, { merge: true })
    ]);
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn("syncUserToFirestore error:", err);
    }
  }
}
async function syncFollowToFirestore(customerId, shopId, isFollowed, customerEmail, countUpdate) {
  try {
    const followId = `${customerId}_${shopId}`;
    const ref = doc(serverDb, "follows", followId);
    const userRef = doc(serverDb, "users", customerId);
    const accountRef = doc(serverDb, "accounts", customerId);
    const followArrayOp = isFollowed ? arrayUnion(shopId) : arrayRemove(shopId);
    await Promise.all([
      setDoc(userRef, { followedShopIds: followArrayOp }, { merge: true }).catch(() => {
      }),
      setDoc(accountRef, { followedShopIds: followArrayOp }, { merge: true }).catch(() => {
      })
    ]);
    if (isFollowed) {
      await setDoc(ref, {
        id: followId,
        customerId,
        customerEmail: customerEmail ? customerEmail.trim().toLowerCase() : "",
        shopId,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      }).catch(() => {
      });
    } else {
      await deleteDoc(ref).catch(() => {
      });
    }
    if (countUpdate && countUpdate.delta !== 0) {
      const shopRef = doc(serverDb, "shops", shopId);
      const shopSnap = await getDoc(shopRef).catch(() => null);
      if (shopSnap?.exists()) {
        const currentFsCount = typeof shopSnap.data()?.followerCount === "number" ? Math.max(0, Math.floor(shopSnap.data().followerCount)) : 0;
        const nextCount = countUpdate.delta > 0 ? Math.max(countUpdate.sqliteFollowerCount ?? 0, currentFsCount + countUpdate.delta) : Math.max(0, currentFsCount + countUpdate.delta);
        await setDoc(shopRef, { followerCount: nextCount }, { merge: true }).catch(() => {
        });
      }
    }
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn("syncFollowToFirestore error:", err);
    }
  }
}
async function syncSavedItemToFirestore(customerId, itemId, isSaved, customerEmail, countUpdate) {
  try {
    const savedId = `${customerId}_${itemId}`;
    const ref = doc(serverDb, "saved_items", savedId);
    const userRef = doc(serverDb, "users", customerId);
    const accountRef = doc(serverDb, "accounts", customerId);
    const savedArrayOp = isSaved ? arrayUnion(itemId) : arrayRemove(itemId);
    await Promise.all([
      setDoc(userRef, { savedItemIds: savedArrayOp }, { merge: true }).catch(() => {
      }),
      setDoc(accountRef, { savedItemIds: savedArrayOp }, { merge: true }).catch(() => {
      })
    ]);
    if (isSaved) {
      await setDoc(ref, {
        id: savedId,
        customerId,
        customerEmail: customerEmail ? customerEmail.trim().toLowerCase() : "",
        itemId,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      }).catch(() => {
      });
    } else {
      await deleteDoc(ref).catch(() => {
      });
    }
    if (countUpdate && countUpdate.delta !== 0) {
      const menuItemRef = doc(serverDb, "menu_items", itemId);
      const legacyItemRef = doc(serverDb, "items", itemId);
      const [primarySnap, legacySnap] = await Promise.all([
        getDoc(menuItemRef).catch(() => null),
        getDoc(legacyItemRef).catch(() => null)
      ]);
      const activeSnap = primarySnap?.exists() ? primarySnap : legacySnap?.exists() ? legacySnap : null;
      if (activeSnap) {
        const currentFsCount = typeof activeSnap.data()?.saveCount === "number" ? Math.max(0, Math.floor(activeSnap.data().saveCount)) : 0;
        const nextCount = countUpdate.delta > 0 ? Math.max(countUpdate.sqliteSaveCount ?? 0, currentFsCount + countUpdate.delta) : Math.max(0, currentFsCount + countUpdate.delta);
        await Promise.all([
          primarySnap?.exists() ? setDoc(menuItemRef, { saveCount: nextCount }, { merge: true }).catch(() => {
          }) : Promise.resolve(),
          legacySnap?.exists() ? setDoc(legacyItemRef, { saveCount: nextCount }, { merge: true }).catch(() => {
          }) : Promise.resolve()
        ]);
      }
    }
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn("syncSavedItemToFirestore error:", err);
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
var ALLOWED_ASSISTANT_UPLOAD_MIME_TYPES = /* @__PURE__ */ new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif"
]);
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
function sanitizeAssistantUploadFilename(rawFilename, mimeType) {
  const extFromMime = mimeType === "image/png" ? ".png" : mimeType === "image/webp" ? ".webp" : mimeType === "image/gif" ? ".gif" : ".jpg";
  const base = typeof rawFilename === "string" ? rawFilename.trim() : "";
  const stripped = base.split(/[\\/]/).pop() || "dish";
  const extMatch = stripped.match(/\.([a-z0-9]{2,5})$/i);
  const rawExt = extMatch ? extMatch[1].toLowerCase() : "";
  const safeExt = /^(jpe?g|png|webp|gif)$/.test(rawExt) ? `.${rawExt === "jpeg" ? "jpg" : rawExt}` : extFromMime;
  const rawStem = extMatch ? stripped.slice(0, -extMatch[0].length) : stripped;
  const cleanStem = rawStem.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 56);
  return `${cleanStem || "dish"}${safeExt}`;
}
function buildAssistantMenuUploadPath(shopId, filename, timestampMs, mimeType) {
  const safeShopId = String(shopId || "shop").trim().replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);
  const safeName = sanitizeAssistantUploadFilename(filename, mimeType);
  return `menu-items/${safeShopId || "shop"}/${Math.floor(timestampMs)}-${safeName}`;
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
function shouldExecuteDelete(confirmed) {
  return confirmed === true;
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
async function verifyFirebaseIdToken(idToken, expectedProjectId = firebaseConfig.projectId) {
  const result = await verifyFirebaseIdTokenDetailed(idToken, expectedProjectId);
  return result.user;
}

// src/server/assistantUploadHelpers.ts
function parseAssistantBase64Image(input) {
  if (typeof input.dataBase64 !== "string" || !input.dataBase64.trim()) {
    return { ok: false, error: "Image file data is required." };
  }
  let rawData = input.dataBase64.trim();
  let detectedMime = typeof input.mimeType === "string" ? input.mimeType.trim().toLowerCase() : "";
  const dataUriMatch = rawData.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/is);
  if (dataUriMatch) {
    detectedMime = dataUriMatch[1].toLowerCase();
    rawData = dataUriMatch[2].trim();
  }
  if (detectedMime === "image/jpg") detectedMime = "image/jpeg";
  if (!ALLOWED_ASSISTANT_UPLOAD_MIME_TYPES.has(detectedMime)) {
    return {
      ok: false,
      error: "Only JPEG, PNG, WebP, or GIF image files are allowed."
    };
  }
  const normalizedB64 = rawData.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/=]+$/.test(normalizedB64)) {
    return { ok: false, error: "Invalid base64 image encoding." };
  }
  const buffer = Buffer.from(normalizedB64, "base64");
  if (buffer.length === 0) {
    return { ok: false, error: "Uploaded image file is empty." };
  }
  if (buffer.length > MAX_ASSISTANT_UPLOAD_BYTES) {
    return { ok: false, error: "Image must be 5 MB or smaller." };
  }
  const filename = sanitizeAssistantUploadFilename(input.filename, detectedMime);
  return { ok: true, buffer, mimeType: detectedMime, filename };
}

// src/server/publicHelpAssistant.ts
import { GoogleGenAI as GoogleGenAI2 } from "@google/genai";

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
    cachedClient = new GoogleGenAI2({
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

// src/utils/smartSearch.ts
var STOP_WORDS = /* @__PURE__ */ new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "of",
  "in",
  "on",
  "at",
  "to",
  "for",
  "with",
  "by",
  "from",
  "is",
  "are",
  "it",
  "this",
  "that",
  "near",
  "me"
]);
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
function tokenizeSearchText(input) {
  const norm = normalizeSearchText(input).replace(/["]/g, " ");
  if (!norm) return [];
  const rawParts = norm.split(/[\s\-_/]+/).filter(Boolean);
  const tokens = [];
  const seen = /* @__PURE__ */ new Set();
  const pushToken = (tok) => {
    if (!tok) return;
    if (!seen.has(tok)) {
      seen.add(tok);
      tokens.push(tok);
    }
  };
  for (const part of rawParts) {
    pushToken(part);
    const unitMatch = /^(\d+)([a-z]{1,4})$/i.exec(part);
    if (unitMatch) {
      pushToken(unitMatch[1]);
      if (unitMatch[2].length >= 2) pushToken(unitMatch[2]);
    }
  }
  return tokens;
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
function expandSynonymsForTerm(term, nextTerm, prevTerm) {
  const results = /* @__PURE__ */ new Set();
  const norm = normalizeSearchText(term);
  if (!norm) return [];
  const direct = SYNONYM_LOOKUP.get(norm);
  if (direct) direct.forEach((p) => results.add(p));
  const stemmed = stemWord(norm);
  const byStem = SYNONYM_LOOKUP.get(stemmed);
  if (byStem) byStem.forEach((p) => results.add(p));
  if (nextTerm) {
    const bigramNext = `${norm} ${normalizeSearchText(nextTerm)}`.trim();
    const byBigramNext = SYNONYM_LOOKUP.get(bigramNext);
    if (byBigramNext) byBigramNext.forEach((p) => results.add(p));
  }
  if (prevTerm) {
    const bigramPrev = `${normalizeSearchText(prevTerm)} ${norm}`.trim();
    const byBigramPrev = SYNONYM_LOOKUP.get(bigramPrev);
    if (byBigramPrev) byBigramPrev.forEach((p) => results.add(p));
  }
  return Array.from(results);
}
function damerauLevenshteinBounded(a, b, maxDist) {
  if (a === b) return 0;
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (lenA === 0) return lenB;
  if (lenB === 0) return lenA;
  const dp = Array.from({ length: lenA + 1 }, () => new Array(lenB + 1).fill(0));
  for (let i = 0; i <= lenA; i++) dp[i][0] = i;
  for (let j = 0; j <= lenB; j++) dp[0][j] = j;
  for (let i = 1; i <= lenA; i++) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= lenB; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }
  return dp[lenA][lenB];
}
function parseSearchQuery(rawQuery) {
  const raw = (rawQuery || "").trim();
  const exactPhrases = [];
  const negatedPhrases = [];
  const negatedTerms = [];
  let remainder = raw.replace(/-"([^"]+)"/g, (_, phrase) => {
    const norm = normalizeSearchText(phrase);
    if (norm) negatedPhrases.push(norm);
    return " ";
  });
  remainder = remainder.replace(/"([^"]+)"/g, (_, phrase) => {
    const norm = normalizeSearchText(phrase);
    if (norm) exactPhrases.push(norm);
    return " ";
  });
  const allTokens = [];
  for (const chunk of remainder.split(/\s+/)) {
    if (!chunk) continue;
    if (chunk.startsWith("-") && chunk.length > 1) {
      const negTokens = tokenizeSearchText(chunk.slice(1));
      negatedTerms.push(...negTokens);
    } else {
      allTokens.push(...tokenizeSearchText(chunk));
    }
  }
  const nonStopTerms = allTokens.filter((t) => !STOP_WORDS.has(t));
  const terms = nonStopTerms.length > 0 ? nonStopTerms : allTokens;
  return {
    raw,
    normalizedFull: normalizeSearchText(raw.replace(/["]/g, "")),
    exactPhrases,
    negatedTerms,
    negatedPhrases,
    terms
  };
}
function buildIndexedField(field, weight, rawText) {
  const normalizedText = normalizeSearchText(rawText);
  const tokens = tokenizeSearchText(normalizedText);
  const stems = tokens.map(stemWord);
  return {
    field,
    weight,
    rawText,
    normalizedText,
    tokens,
    stems
  };
}
function getStockHumanTerms(stockStatus) {
  if (stockStatus === "OUT_OF_STOCK") return "out of stock unavailable";
  if (stockStatus === "LOW_STOCK") return "low stock limited";
  if (stockStatus === "IN_STOCK") return "in stock available ready";
  return "";
}
function getMenuTypeHumanTerms(menuType) {
  if (menuType === "WEEKLY") return "weekly special rotating";
  if (menuType === "PERMANENT") return "regular permanent everyday menu";
  if (menuType === "GROCERY") return "grocery pantry mart packaged";
  if (menuType === "SPECIAL") return "today daily special";
  return "";
}
function formatServiceBadgesForSearch(badges) {
  if (!Array.isArray(badges) || badges.length === 0) return "";
  return badges.map((b) => {
    const spaced = String(b).replace(/_/g, " ").toLowerCase();
    if (b === "TAKE_OUT") return `${spaced} takeout pickup takeaway`;
    if (b === "PHYSICAL_SHOP") return `${spaced} dine in storefront`;
    if (b === "WOMEN_OPERATE") return `${spaced} women owned`;
    return spaced;
  }).join(" ");
}
function buildMenuItemFields(item, shop) {
  const dietaryTerms = [
    item.isVegetarian ? "vegetarian veg veggie vegan meatless \u101E\u1000\u103A\u101E\u1010\u103A\u101C\u103D\u1010\u103A" : "",
    item.isHalal ? "halal muslim friendly \u101F\u101C\u102C\u101C\u103A" : "",
    getMenuTypeHumanTerms(item.menuType),
    item.menuType === "GROCERY" ? getStockHumanTerms(item.stockStatus) : "",
    item.availableDays?.join(" ") || "",
    item.specialDate || "",
    shop?.cuisineType || "",
    formatServiceBadgesForSearch(shop?.serviceBadges)
  ].filter(Boolean).join(" ");
  const locationTerms = [
    item.shopCountry || item.country || shop?.country || "",
    item.shopRegion || shop?.region || "",
    item.shopCity || shop?.city || "",
    shop?.locationArea || "",
    shop?.address || ""
  ].filter(Boolean).join(" ");
  return [
    buildIndexedField("title", 4.8, item.title || ""),
    buildIndexedField("category", 2.4, item.category || ""),
    buildIndexedField("shopName", 2.4, item.shopName || shop?.name || ""),
    buildIndexedField("description", 2.2, item.description || ""),
    buildIndexedField("unitLabel", 2, item.unitLabel || ""),
    buildIndexedField("tags", 1.7, dietaryTerms),
    buildIndexedField("location", 1.5, locationTerms)
  ].filter((f) => f.normalizedText.length > 0);
}
function evaluateTermInField(queryTerm, queryStem, synonyms, field) {
  if (!queryTerm) return { strength: 0, exactHits: 0, isFuzzy: false };
  let exactHits = 0;
  let stemHits = 0;
  let prefixHits = 0;
  if (MYANMAR_CHAR_RE.test(queryTerm)) {
    if (field.normalizedText.includes(queryTerm)) {
      return { strength: 1, exactHits: 1, isFuzzy: false };
    }
  }
  for (let i = 0; i < field.tokens.length; i++) {
    const tok = field.tokens[i];
    const tokStem = field.stems[i];
    if (tok === queryTerm) {
      exactHits++;
    } else if (tokStem === queryStem && queryStem.length >= 3) {
      stemHits++;
    } else if (queryTerm.length >= 3 && (tok.startsWith(queryTerm) || tok.length >= 4 && queryTerm.startsWith(tok))) {
      prefixHits++;
    }
  }
  if (exactHits > 0) {
    return { strength: 1, exactHits, isFuzzy: false };
  }
  if (stemHits > 0) {
    return { strength: 0.92, exactHits: stemHits, isFuzzy: false };
  }
  if (prefixHits > 0) {
    return { strength: 0.84, exactHits: prefixHits, isFuzzy: false };
  }
  if (queryTerm.length >= 4 && field.normalizedText.includes(queryTerm)) {
    return { strength: 0.8, exactHits: 1, isFuzzy: false };
  }
  if (synonyms.length > 0) {
    for (const syn of synonyms) {
      if (!syn) continue;
      if (syn.includes(" ")) {
        if (field.normalizedText.includes(syn)) {
          return { strength: 0.74, exactHits: 1, isFuzzy: false };
        }
      } else {
        const synStem = stemWord(syn);
        if (MYANMAR_CHAR_RE.test(syn) && field.normalizedText.includes(syn)) {
          return { strength: 0.74, exactHits: 1, isFuzzy: false };
        }
        for (let i = 0; i < field.tokens.length; i++) {
          if (field.tokens[i] === syn || synStem.length >= 3 && field.stems[i] === synStem) {
            return { strength: 0.74, exactHits: 1, isFuzzy: false };
          }
        }
      }
    }
  }
  if (!MYANMAR_CHAR_RE.test(queryTerm) && queryTerm.length >= 4) {
    const maxDist = queryTerm.length >= 7 ? 2 : 1;
    let bestDist = maxDist + 1;
    for (const tok of field.tokens) {
      if (tok.length < 3 || MYANMAR_CHAR_RE.test(tok)) continue;
      const sharesLead = tok[0] === queryTerm[0] || tok.length > 1 && queryTerm.length > 1 && tok[0] === queryTerm[1] && tok[1] === queryTerm[0];
      if (!sharesLead && maxDist === 1) continue;
      const d = damerauLevenshteinBounded(queryTerm, tok, maxDist);
      if (d < bestDist) bestDist = d;
      if (bestDist === 1) break;
    }
    if (bestDist <= maxDist) {
      return {
        strength: bestDist === 1 ? 0.58 : 0.44,
        exactHits: 1,
        isFuzzy: true
      };
    }
  }
  return { strength: 0, exactHits: 0, isFuzzy: false };
}
function countProximityBonus(terms, field) {
  if (terms.length < 2 || field.tokens.length < 2) return 0;
  const positions = [];
  for (let i = 0; i < field.tokens.length; i++) {
    const tok = field.tokens[i];
    const tokStem = field.stems[i];
    for (let t = 0; t < terms.length; t++) {
      const qt = terms[t];
      const qStem = stemWord(qt);
      if (tok === qt || qStem.length >= 3 && tokStem === qStem || qt.length >= 3 && tok.startsWith(qt)) {
        positions.push({ pos: i, termIdx: t });
      }
    }
  }
  if (positions.length < 2) return 0;
  let minSpan = Infinity;
  for (let i = 0; i < positions.length - 1; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      if (positions[i].termIdx !== positions[j].termIdx) {
        const span = Math.abs(positions[j].pos - positions[i].pos);
        if (span < minSpan) minSpan = span;
      }
    }
  }
  if (minSpan === 1) return 4.5;
  if (minSpan <= 3) return 2.8;
  if (minSpan <= 6) return 1.5;
  return 0;
}
function buildDescriptionSnippet(description, terms) {
  if (!description || terms.length === 0) return void 0;
  const trimmed = description.trim();
  if (trimmed.length <= 140) return trimmed;
  const lower = trimmed.toLowerCase();
  let bestIdx = -1;
  for (const term of terms) {
    const idx = lower.indexOf(term.toLowerCase());
    if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
      bestIdx = idx;
    }
  }
  if (bestIdx === -1) {
    return `${trimmed.slice(0, 120).trimEnd()}\u2026`;
  }
  const start = Math.max(0, bestIdx - 38);
  const end = Math.min(trimmed.length, bestIdx + 92);
  const prefix = start > 0 ? "\u2026" : "";
  const suffix = end < trimmed.length ? "\u2026" : "";
  return `${prefix}${trimmed.slice(start, end).trim()}${suffix}`;
}
function evaluateDocumentList(docs, rawQuery) {
  const parsed = parseSearchQuery(rawQuery);
  if (!parsed.normalizedFull && parsed.exactPhrases.length === 0 && parsed.terms.length === 0 && parsed.negatedTerms.length === 0 && parsed.negatedPhrases.length === 0) {
    return docs.map((d) => ({
      item: d.item,
      score: 1,
      matchedFields: [],
      matchedTerms: []
    }));
  }
  const docCount = Math.max(docs.length, 1);
  const uniqueQueryStems = /* @__PURE__ */ new Map();
  const termDf = /* @__PURE__ */ new Map();
  for (let i = 0; i < parsed.terms.length; i++) {
    const term = parsed.terms[i];
    const nextTerm = i + 1 < parsed.terms.length ? parsed.terms[i + 1] : void 0;
    const prevTerm = i > 0 ? parsed.terms[i - 1] : void 0;
    uniqueQueryStems.set(term, expandSynonymsForTerm(term, nextTerm, prevTerm));
  }
  for (const term of parsed.terms) {
    const termStem = stemWord(term);
    let df = 0;
    for (const doc2 of docs) {
      const present = doc2.fields.some(
        (f) => f.tokens.some((tok, i) => tok === term || f.stems[i] === termStem || term.length >= 3 && tok.startsWith(term))
      );
      if (present) df++;
    }
    termDf.set(term, df);
  }
  const rawMatches = [];
  for (let origIndex = 0; origIndex < docs.length; origIndex++) {
    const doc2 = docs[origIndex];
    const combinedNormalized = doc2.fields.map((f) => f.normalizedText).join(" ");
    if (parsed.negatedPhrases.some((np) => combinedNormalized.includes(np))) {
      continue;
    }
    if (parsed.negatedTerms.some((nt) => {
      const nStem = stemWord(nt);
      return doc2.fields.some((f) => f.tokens.some((tok, i) => tok === nt || f.stems[i] === nStem));
    })) {
      continue;
    }
    let missingExactPhrase = false;
    let phraseBonus = 0;
    const matchedFieldsSet = /* @__PURE__ */ new Set();
    const matchedTermsSet = /* @__PURE__ */ new Set();
    for (const phrase of parsed.exactPhrases) {
      let foundPhrase = false;
      for (const field of doc2.fields) {
        if (field.normalizedText.includes(phrase)) {
          foundPhrase = true;
          matchedFieldsSet.add(field.field);
          matchedTermsSet.add(phrase);
          phraseBonus += field.weight * 4;
        }
      }
      if (!foundPhrase) {
        missingExactPhrase = true;
        break;
      }
    }
    if (missingExactPhrase) continue;
    if (parsed.terms.length === 0) {
      rawMatches.push({
        match: {
          item: doc2.item,
          score: 10 + phraseBonus,
          matchedFields: Array.from(matchedFieldsSet),
          matchedTerms: Array.from(matchedTermsSet),
          descriptionSnippet: matchedFieldsSet.has("description") && doc2.descriptionText ? buildDescriptionSnippet(doc2.descriptionText, parsed.exactPhrases) : void 0
        },
        coverageRatio: 1,
        hasNonFuzzyExactTerm: true,
        origIndex
      });
      continue;
    }
    let totalScore = phraseBonus;
    let matchedTermCount = 0;
    let hasNonFuzzyExactTerm = false;
    for (let ti = 0; ti < parsed.terms.length; ti++) {
      const qTerm = parsed.terms[ti];
      const qStem = stemWord(qTerm);
      const synonyms = uniqueQueryStems.get(qTerm) || [];
      const df = termDf.get(qTerm) || 0;
      const idf = Math.log(1 + (docCount - df + 0.5) / (df + 0.5)) + 0.6;
      let bestTermStrength = 0;
      let termScore = 0;
      let termIsNonFuzzy = false;
      for (const field of doc2.fields) {
        const evalRes = evaluateTermInField(qTerm, qStem, synonyms, field);
        if (evalRes.strength <= 0) continue;
        const avgLen = 8;
        const k1 = 1.2;
        const b = 0.45;
        const lenNorm = 1 - b + b * (Math.max(field.tokens.length, 1) / avgLen);
        const tfNorm = evalRes.exactHits * (k1 + 1) / (evalRes.exactHits + k1 * lenNorm);
        const contrib = field.weight * evalRes.strength * tfNorm * idf;
        termScore += contrib;
        matchedFieldsSet.add(field.field);
        if (evalRes.strength > bestTermStrength) bestTermStrength = evalRes.strength;
        if (!evalRes.isFuzzy) termIsNonFuzzy = true;
      }
      if (bestTermStrength > 0) {
        matchedTermCount++;
        matchedTermsSet.add(qTerm);
        totalScore += termScore;
        if (termIsNonFuzzy) hasNonFuzzyExactTerm = true;
      }
    }
    if (matchedTermCount === 0) continue;
    const queryBigramSynonyms = parsed.terms.length >= 2 ? SYNONYM_LOOKUP.get(parsed.terms.join(" ")) || [] : [];
    for (const field of doc2.fields) {
      if (parsed.normalizedFull.length >= 3) {
        if (field.normalizedText === parsed.normalizedFull) {
          totalScore += field.weight * 5;
        } else if (field.normalizedText.startsWith(parsed.normalizedFull)) {
          totalScore += field.weight * 3.2;
        } else if (field.normalizedText.includes(parsed.normalizedFull)) {
          totalScore += field.weight * 2.2;
        }
      }
      if (queryBigramSynonyms.some((syn) => field.normalizedText.includes(syn))) {
        totalScore += field.weight * 1.9;
        matchedFieldsSet.add(field.field);
      }
      totalScore += countProximityBonus(parsed.terms, field) * (field.weight >= 2.2 ? 1.2 : 0.7);
    }
    const coverageRatio = matchedTermCount / parsed.terms.length;
    totalScore *= 0.45 + coverageRatio * coverageRatio * 1.15;
    rawMatches.push({
      match: {
        item: doc2.item,
        score: Number(totalScore.toFixed(4)),
        matchedFields: Array.from(matchedFieldsSet),
        matchedTerms: Array.from(matchedTermsSet),
        descriptionSnippet: matchedFieldsSet.has("description") && doc2.descriptionText ? buildDescriptionSnippet(doc2.descriptionText, parsed.terms) : void 0
      },
      coverageRatio,
      hasNonFuzzyExactTerm,
      origIndex
    });
  }
  if (rawMatches.length === 0) return [];
  const fullCoverageMatches = rawMatches.filter((m) => m.coverageRatio >= 0.999);
  const selected = fullCoverageMatches.length > 0 ? fullCoverageMatches : parsed.terms.length >= 3 ? rawMatches.filter((m) => m.coverageRatio >= 0.6) : parsed.terms.length === 2 ? [] : rawMatches;
  const finalPool = (selected.length > 0 ? selected : []).filter(
    (m) => m.hasNonFuzzyExactTerm || m.match.score >= 1.2
  );
  finalPool.sort((a, b) => {
    const scoreDiff = b.match.score - a.match.score;
    if (Math.abs(scoreDiff) < 0.05) {
      return a.origIndex - b.origIndex;
    }
    return scoreDiff;
  });
  return finalPool.map((m) => m.match);
}
function searchMenuItems(items, query2, shopsLookup = []) {
  if (!query2 || !query2.trim()) {
    return items.map((item) => ({
      item,
      score: 1,
      matchedFields: [],
      matchedTerms: []
    }));
  }
  const shopMap = new Map(shopsLookup.map((s) => [s.id, s]));
  const docs = items.map((item) => ({
    item,
    fields: buildMenuItemFields(item, shopMap.get(item.shopId)),
    descriptionText: item.description
  }));
  return evaluateDocumentList(docs, query2);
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
function collectMenuItemMediaTargets(item) {
  if (!item) return [];
  const raw = [item.imageStoragePath, item.image_storage_path, item.image];
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  for (const val of raw) {
    if (typeof val !== "string") continue;
    const trimmed = val.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

// src/utils/shopAccountDeletionHelpers.ts
function collectDeletableShopMediaPaths(source, bucket = "shop-profiles") {
  const targetShopId = source.shop?.id || null;
  const rawCandidates = [];
  if (source.shop) {
    rawCandidates.push(
      source.shop.coverImage,
      source.shop.cover_image,
      source.shop.profileImageUrl,
      source.shop.profile_image_url,
      source.shop.avatarImage,
      source.shop.avatar_image
    );
  }
  for (const item of source.menuItems || []) {
    const itemShopId = item.shopId ?? item.shop_id ?? null;
    if (targetShopId && itemShopId && itemShopId !== targetShopId) continue;
    rawCandidates.push(item.imageStoragePath, item.image_storage_path, item.image);
  }
  for (const post of source.dailySpecialPosts || []) {
    const postShopId = post.shopId ?? post.shop_id ?? null;
    if (targetShopId && postShopId && postShopId !== targetShopId) continue;
    rawCandidates.push(post.imageStoragePath, post.image_storage_path, post.image);
  }
  const seen = /* @__PURE__ */ new Set();
  const paths = [];
  for (const candidate of rawCandidates) {
    const extracted = extractDeletableSupabasePath(candidate, bucket);
    if (extracted && !seen.has(extracted)) {
      seen.add(extracted);
      paths.push(extracted);
    }
  }
  return paths;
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

// src/utils/performanceHelpers.ts
var CLEANUP_MIN_INTERVAL_MS = 60 * 1e3;
function shouldRunThrottledTask(lastRunMs, nowMs = Date.now(), minIntervalMs = CLEANUP_MIN_INTERVAL_MS) {
  if (!Number.isFinite(lastRunMs) || lastRunMs <= 0) return true;
  if (!Number.isFinite(nowMs)) return false;
  return nowMs - lastRunMs >= Math.max(0, minIntervalMs);
}

// src/utils/seoMetaHelpers.ts
var CANONICAL_PUBLIC_ORIGIN = "https://burmeal.astronerd.me";
var SHARE_LOGO_PATH = "/assets/aistudio/BurMeal_logo_d7564f40.png";
var SAFE_HOST_RE = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/;
function readFirstHeaderValue(value) {
  if (Array.isArray(value)) {
    return (value[0] || "").split(",")[0].trim();
  }
  if (typeof value === "string") {
    return value.split(",")[0].trim();
  }
  return "";
}
function resolveRequestOrigin(headers, fallbackOrigin = CANONICAL_PUBLIC_ORIGIN) {
  if (!headers) return fallbackOrigin;
  const forwardedHost = readFirstHeaderValue(headers["x-forwarded-host"]);
  const directHost = readFirstHeaderValue(headers.host);
  const rawHost = forwardedHost || directHost;
  if (!rawHost || !SAFE_HOST_RE.test(rawHost)) {
    return fallbackOrigin;
  }
  const lowerHost = rawHost.toLowerCase();
  if (lowerHost === "burmeal.astronerd.me" || lowerHost === "www.burmeal.astronerd.me") {
    return CANONICAL_PUBLIC_ORIGIN;
  }
  const forwardedProto = readFirstHeaderValue(headers["x-forwarded-proto"]).toLowerCase();
  const isLocal = lowerHost.startsWith("localhost") || lowerHost.startsWith("127.0.0.1") || lowerHost.startsWith("0.0.0.0");
  const proto = forwardedProto === "http" || forwardedProto === "https" ? forwardedProto : isLocal ? "http" : "https";
  return `${proto}://${rawHost}`;
}
function rewriteHtmlShareMetaForOrigin(html, origin) {
  const cleanOrigin = (origin || "").replace(/\/+$/, "");
  if (!cleanOrigin || cleanOrigin === CANONICAL_PUBLIC_ORIGIN) {
    return html;
  }
  const targetShareLogo = `${cleanOrigin}${SHARE_LOGO_PATH}`;
  const canonicalShareLogo = `${CANONICAL_PUBLIC_ORIGIN}${SHARE_LOGO_PATH}`;
  return html.split(canonicalShareLogo).join(targetShareLogo).split(`content="${CANONICAL_PUBLIC_ORIGIN}/"`).join(`content="${cleanOrigin}/"`);
}

// server.ts
initDb();
var SUPABASE_URL = normalizeSupabaseOriginUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL) || "https://oiyejybkorjvxsispjkg.supabase.co";
var SUPABASE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_SC_QZXfTRt-ifQ1DCyT2TQ_hXsQe32t").trim().replace(/^['"]|['"]$/g, "");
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
async function removeUnreferencedServerSupabaseImages(urlsOrPaths) {
  const unreferenced = urlsOrPaths.filter((target) => {
    if (!target || typeof target !== "string") return false;
    const trimmed = target.trim();
    if (!trimmed) return false;
    if (isMediaTargetStillReferencedInDb(trimmed)) return false;
    const extracted = extractDeletableSupabasePath(trimmed, SHOP_PROFILES_BUCKET);
    if (extracted && isMediaTargetStillReferencedInDb(extracted)) return false;
    return true;
  });
  return removeServerSupabaseImages(unreferenced);
}
async function cleanupExpiredDailySpecials() {
  try {
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const expired = getExpiredDailySpecialPostsFromDb(nowIso);
    if (expired.length === 0) return;
    const paths = expired.flatMap((row) => [row.image_storage_path, row.image]);
    await Promise.all(
      expired.map(async (row) => {
        deleteDailySpecialPostFromDb(row.id);
        await deleteDailySpecialFromFirestore(row.id);
      })
    );
    await removeUnreferencedServerSupabaseImages(paths);
  } catch (err) {
    console.warn("cleanupExpiredDailySpecials notice:", err);
  }
}
var activeWeeklyCleanupPromise = null;
async function cleanupExpiredWeeklyMenuItems() {
  if (activeWeeklyCleanupPromise) return activeWeeklyCleanupPromise;
  activeWeeklyCleanupPromise = (async () => {
    try {
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const cutoff48hIso = new Date(nowMs - WEEKLY_MENU_TTL_MS).toISOString();
      const expired = getExpiredWeeklyMenuItemsFromDb(nowIso, cutoff48hIso);
      if (expired.length === 0) return;
      const mediaTargets = [];
      for (const row of expired) {
        deleteMenuItemCascadeFromDb(row.id);
        mediaTargets.push(...collectMenuItemMediaTargets(row));
      }
      await Promise.all([
        removeUnreferencedServerSupabaseImages(mediaTargets),
        ...expired.map((row) => deleteMenuItemFromFirestore(row.id))
      ]);
    } catch (err) {
      console.warn("cleanupExpiredWeeklyMenuItems notice:", err);
    } finally {
      activeWeeklyCleanupPromise = null;
    }
  })();
  return activeWeeklyCleanupPromise;
}
var lastDailyCleanupRunMs = 0;
var lastWeeklyCleanupRunMs = 0;
function triggerDailySpecialCleanupBackground(force = false) {
  const nowMs = Date.now();
  if (!force && !shouldRunThrottledTask(lastDailyCleanupRunMs, nowMs, CLEANUP_MIN_INTERVAL_MS)) {
    return;
  }
  lastDailyCleanupRunMs = nowMs;
  void cleanupExpiredDailySpecials();
}
function triggerWeeklyMenuCleanupBackground(force = false) {
  const nowMs = Date.now();
  if (!force && !shouldRunThrottledTask(lastWeeklyCleanupRunMs, nowMs, CLEANUP_MIN_INTERVAL_MS)) {
    return;
  }
  lastWeeklyCleanupRunMs = nowMs;
  void cleanupExpiredWeeklyMenuItems();
}
var app2 = express();
var PORT = 3e3;
app2.use(express.json({ limit: "10mb" }));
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
app2.post("/api/auth/register", (req, res) => {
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
    const userId = "usr_" + crypto2.randomUUID().slice(0, 8);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`;
    db.prepare(`
      INSERT INTO users (id, email, password_hash, name, role, avatar_url, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(userId, email, passwordHash, name, assignedRole, avatarUrl, now);
    let createdShopId = null;
    if (assignedRole === "SHOP_OWNER") {
      const { address, city, region, country } = req.body;
      createdShopId = "shop_" + crypto2.randomUUID().slice(0, 8);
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
    const token = "tok_" + crypto2.randomBytes(24).toString("hex");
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
app2.post("/api/auth/login", (req, res) => {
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
    const token = "tok_" + crypto2.randomBytes(24).toString("hex");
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
app2.post("/api/auth/firebase-login", (req, res) => {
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
      const dummyHash = bcrypt.hashSync(crypto2.randomBytes(16).toString("hex"), 10);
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
    const token = "tok_" + crypto2.randomBytes(24).toString("hex");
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
app2.post("/api/auth/firebase-sync", (req, res) => {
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
      const dummyHash = bcrypt.hashSync(crypto2.randomBytes(16).toString("hex"), 10);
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
      if (existingByEmail && existingByEmail.id !== incomingUser.id) {
        const oldUserId = existingByEmail.id;
        const emailCollision = cleanEmail ? db.prepare("SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ? AND id != ?").get(cleanEmail, oldUserId, incomingUser.id) : null;
        const nextEmail = !emailCollision && cleanEmail ? cleanEmail : existingByEmail.email;
        const nextRole = role === "SHOP_OWNER" || existingByEmail.role === "SHOP_OWNER" ? "SHOP_OWNER" : role;
        const migrateUserId = db.transaction(() => {
          db.pragma("foreign_keys = OFF");
          try {
            db.prepare(`
              UPDATE users
              SET id = ?, email = ?, name = ?, role = ?, avatar_url = ?
              WHERE id = ?
            `).run(
              incomingUser.id,
              nextEmail,
              cleanName || existingByEmail.name,
              nextRole,
              incomingUser.avatarUrl || existingByEmail.avatar_url,
              oldUserId
            );
            db.prepare("UPDATE sessions SET user_id = ? WHERE user_id = ?").run(incomingUser.id, oldUserId);
            db.prepare("UPDATE shops SET owner_id = ? WHERE owner_id = ?").run(incomingUser.id, oldUserId);
            db.prepare("UPDATE OR IGNORE follows SET customer_id = ? WHERE customer_id = ?").run(
              incomingUser.id,
              oldUserId
            );
            db.prepare("DELETE FROM follows WHERE customer_id = ?").run(oldUserId);
            db.prepare("UPDATE OR IGNORE saved_items SET customer_id = ? WHERE customer_id = ?").run(
              incomingUser.id,
              oldUserId
            );
            db.prepare("DELETE FROM saved_items WHERE customer_id = ?").run(oldUserId);
          } finally {
            db.pragma("foreign_keys = ON");
          }
        });
        migrateUserId();
        effectiveUserId = incomingUser.id;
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
            facebook_url, website, whatsapp_phone, viber_phone, line_id, phone_number, is_open, is_premium, operating_hours, service_badges, created_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
          incomingShop.website || "",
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
              latitude = ?, longitude = ?, facebook_url = ?, website = ?, whatsapp_phone = ?, viber_phone = ?,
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
          incomingShop.website !== void 0 ? incomingShop.website : existingShop.website,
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
    const token = "tok_" + crypto2.randomBytes(24).toString("hex");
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
app2.get("/api/auth/me", (req, res) => {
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
app2.post("/api/auth/logout", (req, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.substring(7);
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  }
  return res.json({ success: true });
});
app2.patch("/api/auth/profile", (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const rawName = typeof req.body?.name === "string" ? req.body.name : "";
    const trimmedName = rawName.trim().replace(/\s+/g, " ");
    if (!trimmedName) {
      return res.status(400).json({ error: "Display name cannot be empty." });
    }
    if (trimmedName.length < 2) {
      return res.status(400).json({ error: "Display name must be at least 2 characters." });
    }
    if (trimmedName.length > 60) {
      return res.status(400).json({ error: "Display name must be 60 characters or fewer." });
    }
    db.prepare("UPDATE users SET name = ? WHERE id = ?").run(trimmedName, user.id);
    const updatedUser = {
      ...user,
      name: trimmedName
    };
    syncUserToFirestore(updatedUser);
    return res.json({ success: true, user: updatedUser });
  } catch (err) {
    console.error("Update profile error:", err);
    return res.status(500).json({ error: "Server error while updating profile." });
  }
});
app2.post("/api/auth/change-password", (req, res) => {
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
app2.post("/api/auth/change-password", (req, res) => {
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
  "AU": "Australia",
  "AE": "UAE",
  "VN": "Vietnam"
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
    } else if (effectiveCountry.toLowerCase() === "uae" || effectiveCountry.toLowerCase() === "united arab emirates") {
      clause += ` AND LOWER(s.country) IN ('uae', 'united arab emirates', 'ae')`;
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
    else if (r === "AE-DXB") clause += ` AND (LOWER(s.region) LIKE '%dubai%' OR LOWER(s.city) LIKE '%dubai%' OR LOWER(s.location_area) LIKE '%deira%' OR LOWER(s.location_area) LIKE '%satwa%')`;
    else if (r === "AE-AUH") clause += ` AND (LOWER(s.region) LIKE '%abu dhabi%' OR LOWER(s.city) LIKE '%abu dhabi%' OR LOWER(s.location_area) LIKE '%mussafah%')`;
    else if (r === "AE-SHJ") clause += ` AND (LOWER(s.region) LIKE '%sharjah%' OR LOWER(s.city) LIKE '%sharjah%')`;
    else if (r === "AE-AJM") clause += ` AND (LOWER(s.region) LIKE '%ajman%' OR LOWER(s.city) LIKE '%ajman%')`;
    else if (r === "AE-AAN") clause += ` AND (LOWER(s.region) LIKE '%al ain%' OR LOWER(s.city) LIKE '%al ain%')`;
    else if (r === "VN-SGN") clause += ` AND (LOWER(s.region) LIKE '%ho chi minh%' OR LOWER(s.city) LIKE '%ho chi minh%' OR LOWER(s.city) LIKE '%saigon%' OR LOWER(s.location_area) LIKE '%thao dien%')`;
    else if (r === "VN-HAN") clause += ` AND (LOWER(s.region) LIKE '%hanoi%' OR LOWER(s.city) LIKE '%hanoi%' OR LOWER(s.location_area) LIKE '%old quarter%')`;
    else if (r === "VN-DAD") clause += ` AND (LOWER(s.region) LIKE '%da nang%' OR LOWER(s.city) LIKE '%da nang%' OR LOWER(s.city) LIKE '%hoi an%')`;
    else if (r === "VN-NHA") clause += ` AND (LOWER(s.region) LIKE '%nha trang%' OR LOWER(s.city) LIKE '%nha trang%')`;
    else if (r === "VN-HPH") clause += ` AND (LOWER(s.region) LIKE '%hai phong%' OR LOWER(s.city) LIKE '%hai phong%')`;
  }
  return clause;
}
function formatFirestoreShopForApi(fsShop, isFollowed, sqliteFollowerCount = 0) {
  const fsCount = typeof fsShop.followerCount === "number" && Number.isFinite(fsShop.followerCount) ? Math.max(0, Math.floor(fsShop.followerCount)) : 0;
  return {
    id: fsShop.id,
    ownerId: fsShop.ownerId || "",
    ownerEmail: fsShop.ownerEmail || void 0,
    name: fsShop.name || "Local Kitchen",
    bio: fsShop.bio || "",
    coverImage: fsShop.coverImage || "/src/assets/images/burmeal_hero_spread_1793906769541.jpg",
    avatarImage: fsShop.avatarImage || "",
    profileImageUrl: fsShop.profileImageUrl || void 0,
    status: fsShop.status || "APPROVED",
    cuisineType: fsShop.cuisineType || "Burmese Cuisine",
    locationArea: fsShop.locationArea || "",
    address: fsShop.address || "",
    city: fsShop.city || "",
    region: fsShop.region || "",
    country: fsShop.country || "",
    latitude: typeof fsShop.latitude === "number" ? fsShop.latitude : void 0,
    longitude: typeof fsShop.longitude === "number" ? fsShop.longitude : void 0,
    facebookUrl: fsShop.facebookUrl || "",
    website: fsShop.website || "",
    whatsappPhone: fsShop.whatsappPhone || "",
    viberPhone: fsShop.viberPhone || "",
    lineId: fsShop.lineId || "",
    phoneNumber: fsShop.phoneNumber || "",
    isOpen: fsShop.isOpen !== false,
    isPremium: Boolean(fsShop.isPremium),
    operatingHours: fsShop.operatingHours || "8:00 AM - 8:00 PM",
    serviceBadges: normalizeShopServiceBadges(fsShop.serviceBadges),
    createdAt: fsShop.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
    followerCount: Math.max(sqliteFollowerCount, fsCount),
    itemCount: typeof fsShop.itemCount === "number" ? fsShop.itemCount : 0,
    isFollowed
  };
}
app2.get("/api/shops", async (req, res) => {
  try {
    triggerWeeklyMenuCleanupBackground();
    const user = getAuthenticatedUser(req);
    const statusFilter = req.query.status;
    const countryFilter = req.query.country;
    const regionIdFilter = req.query.regionId;
    const followedOnlyFilter = req.query.followedOnly === "true";
    let userFollows = [];
    if (user) {
      const sqliteFollowRows = db.prepare("SELECT shop_id FROM follows WHERE customer_id = ?").all(user.id);
      const fsFollowIds = await getFollowedShopIdsFromFirestore(user.id, user.email).catch(() => null);
      userFollows = Array.from(
        /* @__PURE__ */ new Set([
          ...sqliteFollowRows.map((r) => r.shop_id).filter(Boolean),
          ...Array.isArray(fsFollowIds) ? fsFollowIds : []
        ])
      );
    }
    if (followedOnlyFilter && !user) {
      return res.json([]);
    }
    let query2 = `
      SELECT s.*, u.email as owner_email,
        (SELECT COUNT(*) FROM follows WHERE shop_id = s.id) as follower_count,
        (SELECT COUNT(*) FROM menu_items WHERE shop_id = s.id) as item_count
      FROM shops s
      LEFT JOIN users u ON s.owner_id = u.id
    `;
    const queryParams = [];
    if (statusFilter && user?.role === "ADMIN") {
      query2 += ` WHERE s.status = ?`;
      queryParams.push(statusFilter);
    } else if (user?.role === "ADMIN") {
      query2 += ` WHERE 1=1`;
    } else {
      query2 += ` WHERE s.status = 'APPROVED' AND (s.is_open IS NULL OR s.is_open = 1)`;
    }
    if (followedOnlyFilter && user) {
      if (userFollows.length === 0) {
        return res.json([]);
      }
      const placeholders = userFollows.map(() => "?").join(",");
      query2 += ` AND s.id IN (${placeholders})`;
      queryParams.push(...userFollows);
    } else {
      query2 += buildRegionSqlClause(regionIdFilter, countryFilter);
    }
    query2 += ` ORDER BY s.created_at DESC`;
    const shops = db.prepare(query2).all(...queryParams);
    const userFollowSet = new Set(userFollows);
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
      website: s.website,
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
      isFollowed: userFollowSet.has(s.id)
    }));
    if (followedOnlyFilter && user) {
      const existingShopIds = new Set(formatted.map((s) => s.id));
      const missingFollowedIds = userFollows.filter((id) => !existingShopIds.has(id));
      if (missingFollowedIds.length > 0) {
        const fsShopsMap = await getShopsByIdsFromFirestore(missingFollowedIds);
        for (const sId of missingFollowedIds) {
          const fsShop = fsShopsMap[sId];
          if (!fsShop) continue;
          const isApproved = !fsShop.status || fsShop.status === "APPROVED";
          const isOpen = fsShop.isOpen !== false;
          if ((!isApproved || !isOpen) && user.role !== "ADMIN") continue;
          const countRow = db.prepare("SELECT COUNT(DISTINCT customer_id) as cnt FROM follows WHERE shop_id = ?").get(sId);
          formatted.push(formatFirestoreShopForApi(fsShop, true, Number(countRow?.cnt) || 0));
        }
      }
    }
    return res.json(formatted);
  } catch (err) {
    console.error("Error fetching shops:", err);
    return res.status(500).json({ error: "Failed to fetch shops" });
  }
});
app2.get("/api/owner/shop", async (req, res) => {
  try {
    triggerWeeklyMenuCleanupBackground();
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
      website: shop.website,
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
app2.get("/api/shops/:id", async (req, res) => {
  try {
    triggerWeeklyMenuCleanupBackground();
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
      website: shop.website,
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
app2.put("/api/shops/:id", async (req, res) => {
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
      website,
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
          facebook_url = ?, website = ?, whatsapp_phone = ?, viber_phone = ?, line_id = ?, phone_number = ?,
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
      website !== void 0 ? website : shop.website,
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
var handleDeleteShopAccount = async (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: "Authentication required to delete a shop account." });
    }
    const shopId = (req.params.id || "").trim();
    if (!shopId) {
      return res.status(400).json({ error: "Shop ID is required." });
    }
    const shop = db.prepare(`
      SELECT s.*, u.email as owner_email
      FROM shops s
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE s.id = ?
    `).get(shopId);
    if (!shop) {
      if (user.role === "ADMIN") {
        return res.status(404).json({ error: "Shop not found." });
      }
      const otherOwnedShop = db.prepare("SELECT id FROM shops WHERE owner_id = ? AND id != ? LIMIT 1").get(user.id, shopId);
      if (otherOwnedShop) {
        return res.status(403).json({ error: "Not authorized to delete this shop account." });
      }
      if (user.role !== "SHOP_OWNER") {
        return res.status(403).json({ error: "Shop owner account required." });
      }
      deleteShopAccountCascadeFromDb({
        shopId: null,
        ownerIds: [user.id],
        deleteOwnerUser: req.body?.deleteAccount !== false
      });
      await deleteShopCascadeFromFirestore(shopId);
      return res.json({
        success: true,
        deletedShopId: shopId,
        deletedAccount: req.body?.deleteAccount !== false,
        deletedMenuItemIds: [],
        deletedDailySpecialIds: []
      });
    }
    const emailMatches = Boolean(shop.owner_email && user.email) && shop.owner_email.toLowerCase() === user.email.toLowerCase();
    if (shop.owner_id !== user.id && !emailMatches && user.role !== "ADMIN") {
      return res.status(403).json({ error: "Not authorized to delete this shop account." });
    }
    const shopMenuItems = db.prepare(`SELECT id, shop_id, image, image_storage_path FROM menu_items WHERE shop_id = ?`).all(shop.id);
    const shopSpecials = db.prepare(`SELECT id, shop_id, image, image_storage_path FROM daily_special_posts WHERE shop_id = ?`).all(shop.id);
    const shopMediaPaths = collectDeletableShopMediaPaths(
      {
        shop,
        menuItems: shopMenuItems,
        dailySpecialPosts: shopSpecials
      },
      SHOP_PROFILES_BUCKET
    );
    const isSelfDelete = shop.owner_id === user.id || emailMatches;
    const allowedOwnerPrefixes = Array.from(
      new Set([shop.id, shop.owner_id, ...isSelfDelete ? [user.id] : []].filter(Boolean))
    ).map((id) => String(id).replace(/[^a-zA-Z0-9_-]/g, "_"));
    const extraClientPaths = Array.isArray(req.body?.mediaPaths) ? req.body.mediaPaths.slice(0, 100).filter((entry) => typeof entry === "string").map((entry) => extractDeletableSupabasePath(entry, SHOP_PROFILES_BUCKET)).filter(
      (p) => Boolean(
        p && allowedOwnerPrefixes.some(
          (safeId) => p.startsWith(`public/${safeId}-`) || p.startsWith(`public/cover-${safeId}-`) || p.startsWith(`public/menu-item-${safeId}-`) || p.startsWith(`public/daily-special-${safeId}-`)
        )
      )
    ) : [];
    const mediaPathsToClean = Array.from(/* @__PURE__ */ new Set([...shopMediaPaths, ...extraClientPaths]));
    const deleteOwnerUser = req.body?.deleteAccount !== false && isSelfDelete;
    const ownerIds = isSelfDelete ? [shop.owner_id, user.id] : [shop.owner_id];
    deleteShopAccountCascadeFromDb({
      shopId: shop.id,
      ownerIds,
      deleteOwnerUser
    });
    const deletedMenuItemIds = shopMenuItems.map((m) => m.id);
    const deletedDailySpecialIds = shopSpecials.map((p) => p.id);
    await Promise.all([
      removeUnreferencedServerSupabaseImages(mediaPathsToClean),
      deleteShopCascadeFromFirestore(shop.id, deletedMenuItemIds, deletedDailySpecialIds)
    ]);
    return res.json({
      success: true,
      deletedShopId: shop.id,
      deletedAccount: deleteOwnerUser,
      deletedMenuItemIds,
      deletedDailySpecialIds
    });
  } catch (err) {
    console.error("Error deleting shop account:", err);
    return res.status(500).json({ error: "Failed to delete shop account." });
  }
};
app2.delete("/api/shops/:id", handleDeleteShopAccount);
app2.post("/api/shops/:id/delete", handleDeleteShopAccount);
app2.patch("/api/admin/shops/:id/status", (req, res) => {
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
app2.get("/api/menu-items", async (req, res) => {
  try {
    triggerWeeklyMenuCleanupBackground();
    const user = getAuthenticatedUser(req);
    const { shopId, menuType, category, isVegetarian, isHalal, query: query2, feedType, country, regionId } = req.query;
    let sql = `
      SELECT m.*, s.name as shop_name, s.status as shop_status,
             s.country as shop_country, s.region as shop_region, s.city as shop_city,
             s.location_area as shop_location_area, s.address as shop_address,
             s.cuisine_type as shop_cuisine_type, s.service_badges as shop_service_badges,
             s.whatsapp_phone, s.viber_phone, s.line_id, s.facebook_url, s.phone_number
      FROM menu_items m
      JOIN shops s ON m.shop_id = s.id
      WHERE 1=1
    `;
    const sqlParams = [];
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
      sql += ` AND m.shop_id = ?`;
      sqlParams.push(String(shopId));
    }
    if (!shopId && feedType !== "FOLLOWED") {
      sql += buildRegionSqlClause(regionId, country);
    }
    if (menuType && menuType !== "ALL") {
      sql += ` AND m.menu_type = ?`;
      sqlParams.push(String(menuType));
    } else if (menuType === "ALL") {
      sql += ` AND m.menu_type IN ('WEEKLY', 'PERMANENT', 'GROCERY')`;
    }
    if (category && category !== "ALL") {
      sql += ` AND m.category = ?`;
      sqlParams.push(String(category));
    }
    if (isVegetarian === "true") {
      sql += ` AND m.is_vegetarian = 1`;
    }
    if (isHalal === "true") {
      sql += ` AND m.is_halal = 1`;
    }
    const applySmartQuery = (rawRows, currentUserId) => {
      const formatted = formatMenuItems(rawRows, currentUserId);
      const qStr = typeof query2 === "string" ? query2.trim() : "";
      if (!qStr) return formatted;
      const syntheticShops = Array.from(
        new Map(
          rawRows.map((r) => [
            r.shop_id,
            {
              id: r.shop_id,
              ownerId: "",
              name: r.shop_name || "",
              bio: "",
              coverImage: "",
              avatarImage: "",
              status: r.shop_status || "APPROVED",
              cuisineType: r.shop_cuisine_type || "",
              locationArea: r.shop_location_area || "",
              address: r.shop_address || "",
              city: r.shop_city || "",
              region: r.shop_region || "",
              country: r.shop_country || "",
              serviceBadges: normalizeShopServiceBadges(r.shop_service_badges),
              createdAt: ""
            }
          ])
        ).values()
      );
      return searchMenuItems(formatted, qStr, syntheticShops).map((m) => m.item);
    };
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
      const placeholders = followRows.map(() => "?").join(",");
      const followedSql = sql + ` AND m.shop_id IN (${placeholders}) ORDER BY m.created_at DESC`;
      const items2 = db.prepare(followedSql).all(...sqlParams, ...followRows.map((r) => r.shop_id));
      return res.json({
        items: applySmartQuery(items2, user.id),
        feedSource: "FOLLOWED",
        followedCount
      });
    }
    sql += ` ORDER BY m.created_at DESC`;
    const items = db.prepare(sql).all(...sqlParams);
    return res.json({
      items: applySmartQuery(items, user?.id),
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
  const itemIds = Array.from(new Set(items.map((m) => m.id).filter(Boolean)));
  const saveCountMap = /* @__PURE__ */ new Map();
  if (itemIds.length > 0) {
    const placeholders = itemIds.map(() => "?").join(",");
    const countRows = db.prepare(
      `SELECT item_id, COUNT(DISTINCT customer_id) as cnt
         FROM saved_items
         WHERE item_id IN (${placeholders})
         GROUP BY item_id`
    ).all(...itemIds);
    for (const row of countRows) {
      saveCountMap.set(row.item_id, Math.max(0, Number(row.cnt) || 0));
    }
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
    imageStoragePath: m.image_storage_path || void 0,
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
    expiresAt: m.expires_at || (m.menu_type === "WEEKLY" ? computeWeeklyMenuExpiry(m.created_at) : void 0),
    contactLinks: {
      whatsappPhone: m.whatsapp_phone,
      viberPhone: m.viber_phone,
      lineId: m.line_id,
      facebookUrl: m.facebook_url,
      phoneNumber: m.phone_number
    },
    isSaved: savedIds.includes(m.id),
    saveCount: saveCountMap.get(m.id) ?? 0
  }));
}
app2.post("/api/menu-items", async (req, res) => {
  try {
    await cleanupExpiredWeeklyMenuItems();
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    const {
      id: requestedId,
      shopId,
      title,
      description,
      image,
      imageStoragePath,
      price,
      category,
      menuType,
      isVegetarian,
      isHalal,
      specialDate,
      availableDays,
      unitLabel,
      stockStatus,
      expiresAt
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
    const itemId = typeof requestedId === "string" && requestedId.trim() ? requestedId.trim() : "item_" + crypto2.randomUUID().slice(0, 8);
    if (isLimitedMenuType(menuType)) {
      const existingShopItems = db.prepare("SELECT id, menu_type as menuType, created_at as createdAt, expires_at as expiresAt FROM menu_items WHERE shop_id = ?").all(shopId);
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
    let resolvedImageStoragePath = typeof imageStoragePath === "string" && imageStoragePath.trim() ? imageStoragePath.trim() : extractDeletableSupabasePath(resolvedImage, SHOP_PROFILES_BUCKET) || null;
    if (typeof image === "string" && image.trim()) {
      const mirrored = await mirrorRemoteImageUrlToSupabase(image, "menu-item", shopId);
      if (mirrored?.publicUrl) {
        resolvedImage = mirrored.publicUrl;
        resolvedImageStoragePath = mirrored.storagePath;
      }
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const resolvedExpiresAt = menuType === "WEEKLY" ? typeof expiresAt === "string" && Number.isFinite(Date.parse(expiresAt)) ? new Date(Date.parse(expiresAt)).toISOString() : computeWeeklyMenuExpiry(now) : null;
    db.prepare(`
      INSERT OR REPLACE INTO menu_items (
        id, shop_id, title, description, image, image_storage_path, price, category, menu_type,
        is_vegetarian, is_halal, special_date, available_days, unit_label, stock_status, created_at, expires_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      itemId,
      shopId,
      title,
      description || "",
      resolvedImage,
      resolvedImageStoragePath,
      Number(price),
      category,
      menuType,
      isVegetarian ? 1 : 0,
      isHalal ? 1 : 0,
      specialDate || null,
      availableDays ? JSON.stringify(availableDays) : null,
      typeof unitLabel === "string" && unitLabel.trim() ? unitLabel.trim() : null,
      typeof stockStatus === "string" && stockStatus.trim() ? stockStatus.trim() : null,
      now,
      resolvedExpiresAt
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
app2.put("/api/menu-items/:id", async (req, res) => {
  try {
    await cleanupExpiredWeeklyMenuItems();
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
      imageStoragePath,
      price,
      category,
      menuType,
      isVegetarian,
      isHalal,
      specialDate,
      availableDays,
      unitLabel,
      stockStatus,
      expiresAt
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
        const existingShopItems = db.prepare("SELECT id, menu_type as menuType, created_at as createdAt, expires_at as expiresAt FROM menu_items WHERE shop_id = ?").all(targetShopId);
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
      let resolvedUpsertImagePath = typeof imageStoragePath === "string" && imageStoragePath.trim() ? imageStoragePath.trim() : extractDeletableSupabasePath(resolvedUpsertImage, SHOP_PROFILES_BUCKET) || null;
      if (typeof image === "string" && image.trim()) {
        const mirrored = await mirrorRemoteImageUrlToSupabase(image, "menu-item", targetShopId);
        if (mirrored?.publicUrl) {
          resolvedUpsertImage = mirrored.publicUrl;
          resolvedUpsertImagePath = mirrored.storagePath;
        }
      }
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const resolvedUpsertExpiry = resolvedMenuType === "WEEKLY" ? typeof expiresAt === "string" && Number.isFinite(Date.parse(expiresAt)) ? new Date(Date.parse(expiresAt)).toISOString() : computeWeeklyMenuExpiry(now) : null;
      db.prepare(`
        INSERT OR REPLACE INTO menu_items (
          id, shop_id, title, description, image, image_storage_path, price, category, menu_type,
          is_vegetarian, is_halal, special_date, available_days, unit_label, stock_status, created_at, expires_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        req.params.id,
        targetShopId,
        title || "Untitled Dish",
        description || "",
        resolvedUpsertImage,
        resolvedUpsertImagePath,
        Number(price) || 0,
        category || "Noodles & Broth",
        resolvedMenuType,
        isVegetarian ? 1 : 0,
        isHalal ? 1 : 0,
        specialDate || null,
        availableDays ? JSON.stringify(availableDays) : null,
        typeof unitLabel === "string" && unitLabel.trim() ? unitLabel.trim() : null,
        typeof stockStatus === "string" && stockStatus.trim() ? stockStatus.trim() : null,
        now,
        resolvedUpsertExpiry
      );
      const upsertedItem = db.prepare("SELECT * FROM menu_items WHERE id = ?").get(req.params.id);
      if (upsertedItem) syncMenuItemToFirestore(upsertedItem, shop2);
      return res.json({
        success: true,
        image: resolvedUpsertImage,
        imageStoragePath: resolvedUpsertImagePath || void 0,
        expiresAt: resolvedUpsertExpiry || void 0
      });
    }
    const emailMatches = Boolean(existing.owner_email && user.email) && existing.owner_email.toLowerCase() === user.email.toLowerCase();
    if (existing.owner_id !== user.id && !emailMatches && user.role !== "ADMIN") {
      return res.status(403).json({ error: "Unauthorized to edit this item." });
    }
    const targetMenuType = menuType !== void 0 ? menuType : existing.menu_type;
    if (isLimitedMenuType(targetMenuType)) {
      const existingShopItems = db.prepare("SELECT id, menu_type as menuType, created_at as createdAt, expires_at as expiresAt FROM menu_items WHERE shop_id = ?").all(existing.shop_id);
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
    let resolvedUpdateImagePath = imageStoragePath !== void 0 ? typeof imageStoragePath === "string" && imageStoragePath.trim() ? imageStoragePath.trim() : null : void 0;
    if (typeof image === "string" && image.trim()) {
      const mirrored = await mirrorRemoteImageUrlToSupabase(image, "menu-item", existing.shop_id);
      if (mirrored?.publicUrl) {
        resolvedUpdateImage = mirrored.publicUrl;
        resolvedUpdateImagePath = mirrored.storagePath;
      } else if (resolvedUpdateImagePath === void 0) {
        resolvedUpdateImagePath = extractDeletableSupabasePath(image, SHOP_PROFILES_BUCKET) || null;
      }
    } else if (image === "" && resolvedUpdateImagePath === void 0) {
      resolvedUpdateImagePath = null;
    }
    const resolvedExpiresAt = resolveMenuItemExpiryOnUpdate({
      existingMenuType: existing.menu_type,
      existingCreatedAt: existing.created_at,
      existingExpiresAt: existing.expires_at,
      nextMenuType: targetMenuType,
      requestedExpiresAt: expiresAt,
      nowIso: (/* @__PURE__ */ new Date()).toISOString()
    });
    db.prepare(`
      UPDATE menu_items
      SET title = ?, description = ?, image = ?, image_storage_path = ?, price = ?,
          category = ?, menu_type = ?, is_vegetarian = ?, is_halal = ?,
          special_date = ?, available_days = ?, unit_label = ?, stock_status = ?, expires_at = ?
      WHERE id = ?
    `).run(
      title !== void 0 ? title : existing.title,
      description !== void 0 ? description : existing.description,
      resolvedUpdateImage !== void 0 ? resolvedUpdateImage : existing.image,
      resolvedUpdateImagePath !== void 0 ? resolvedUpdateImagePath : existing.image_storage_path,
      price !== void 0 ? Number(price) : existing.price,
      category !== void 0 ? category : existing.category,
      targetMenuType,
      isVegetarian !== void 0 ? isVegetarian ? 1 : 0 : existing.is_vegetarian,
      isHalal !== void 0 ? isHalal ? 1 : 0 : existing.is_halal,
      specialDate !== void 0 ? specialDate : existing.special_date,
      availableDays !== void 0 ? JSON.stringify(availableDays) : existing.available_days,
      unitLabel !== void 0 ? typeof unitLabel === "string" && unitLabel.trim() ? unitLabel.trim() : null : existing.unit_label,
      stockStatus !== void 0 ? typeof stockStatus === "string" && stockStatus.trim() ? stockStatus.trim() : null : existing.stock_status,
      resolvedExpiresAt,
      req.params.id
    );
    const updatedItem = db.prepare("SELECT * FROM menu_items WHERE id = ?").get(req.params.id);
    const shop = db.prepare("SELECT * FROM shops WHERE id = ?").get(existing.shop_id);
    if (updatedItem) syncMenuItemToFirestore(updatedItem, shop);
    if (resolvedUpdateImage !== void 0 && existing.image && existing.image !== resolvedUpdateImage) {
      await removeUnreferencedServerSupabaseImages(collectMenuItemMediaTargets(existing));
    }
    return res.json({
      success: true,
      image: resolvedUpdateImage,
      imageStoragePath: resolvedUpdateImagePath !== void 0 ? resolvedUpdateImagePath || void 0 : existing.image_storage_path || void 0,
      expiresAt: resolvedExpiresAt || void 0
    });
  } catch (err) {
    console.error("Error updating menu item:", err);
    return res.status(500).json({ error: "Failed to update menu item" });
  }
});
app2.delete("/api/menu-items/:id", async (req, res) => {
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
    if (!existing) {
      await deleteMenuItemFromFirestore(req.params.id);
      return res.json({ success: true });
    }
    const emailMatches = Boolean(existing.owner_email && user.email) && existing.owner_email.toLowerCase() === user.email.toLowerCase();
    if (existing.owner_id !== user.id && !emailMatches && user.role !== "ADMIN") {
      return res.status(403).json({ error: "Unauthorized to delete this item." });
    }
    deleteMenuItemCascadeFromDb(req.params.id);
    await Promise.all([
      deleteMenuItemFromFirestore(req.params.id),
      removeUnreferencedServerSupabaseImages(collectMenuItemMediaTargets(existing))
    ]);
    return res.json({ success: true });
  } catch (err) {
    console.error("Error deleting menu item:", err);
    return res.status(500).json({ error: "Failed to delete menu item" });
  }
});
app2.post("/api/menu-items/purge-expired", async (req, res) => {
  try {
    await cleanupExpiredWeeklyMenuItems();
    const rawIds = Array.isArray(req.body?.ids) ? req.body.ids.filter((id) => typeof id === "string" && id.trim().length > 0).slice(0, 50) : [];
    if (rawIds.length === 0) {
      return res.json({ success: true, purged: 0 });
    }
    const nowMs = Date.now();
    const mediaTargets = [];
    let purgedCount = 0;
    for (const itemId of rawIds) {
      const dbRow = db.prepare(`SELECT * FROM menu_items WHERE id = ?`).get(itemId);
      if (dbRow) {
        const mapped = {
          menuType: dbRow.menu_type,
          createdAt: dbRow.created_at,
          expiresAt: dbRow.expires_at
        };
        if (isWeeklyMenuItemExpired(mapped, nowMs)) {
          deleteMenuItemCascadeFromDb(itemId);
          mediaTargets.push(...collectMenuItemMediaTargets(dbRow));
          await deleteMenuItemFromFirestore(itemId);
          purgedCount += 1;
        }
        continue;
      }
      const fsDoc = await getMenuItemFromFirestore(itemId);
      if (fsDoc && isWeeklyMenuItemExpired(fsDoc, nowMs)) {
        mediaTargets.push(...collectMenuItemMediaTargets(fsDoc));
        await deleteMenuItemFromFirestore(itemId);
        purgedCount += 1;
      }
    }
    if (mediaTargets.length > 0) {
      await removeUnreferencedServerSupabaseImages(mediaTargets);
    }
    return res.json({ success: true, purged: purgedCount });
  } catch (err) {
    console.error("Error purging expired weekly menu items:", err);
    return res.status(500).json({ error: "Failed to purge expired weekly menu items" });
  }
});
app2.post("/api/shops/:id/follow", async (req, res) => {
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
    const desiredState = typeof req.body?.desiredState === "boolean" ? req.body.desiredState : void 0;
    const skipFirestoreCounterSync = req.body?.skipFirestoreCounterSync === true;
    const existing = db.prepare("SELECT 1 FROM follows WHERE customer_id = ? AND shop_id = ?").get(user.id, shopId);
    const nextFollowed = desiredState !== void 0 ? desiredState : !existing;
    const didChange = !nextFollowed && Boolean(existing) || nextFollowed && !existing;
    if (!nextFollowed) {
      db.prepare("DELETE FROM follows WHERE customer_id = ? AND shop_id = ?").run(user.id, shopId);
    } else if (!existing) {
      db.prepare("INSERT INTO follows (customer_id, shop_id, created_at) VALUES (?, ?, ?)").run(
        user.id,
        shopId,
        (/* @__PURE__ */ new Date()).toISOString()
      );
    }
    const countRow = db.prepare("SELECT COUNT(DISTINCT customer_id) as cnt FROM follows WHERE shop_id = ?").get(shopId);
    const followerCount = Math.max(0, Number(countRow?.cnt) || 0);
    if (!skipFirestoreCounterSync) {
      await syncFollowToFirestore(
        user.id,
        shopId,
        nextFollowed,
        user.email,
        didChange ? { delta: nextFollowed ? 1 : -1, sqliteFollowerCount: followerCount } : void 0
      );
    }
    return res.json({ followed: nextFollowed, followerCount });
  } catch (err) {
    console.error("Error toggling follow:", err);
    return res.status(500).json({ error: "Failed to update follow state" });
  }
});
app2.post("/api/menu-items/:id/save", async (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Please log in to save items." });
    const itemId = req.params.id;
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
    const desiredState = typeof req.body?.desiredState === "boolean" ? req.body.desiredState : void 0;
    const skipFirestoreCounterSync = req.body?.skipFirestoreCounterSync === true;
    const existing = db.prepare("SELECT 1 FROM saved_items WHERE customer_id = ? AND item_id = ?").get(user.id, itemId);
    const nextSaved = desiredState !== void 0 ? desiredState : !existing;
    const didChange = !nextSaved && Boolean(existing) || nextSaved && !existing;
    if (!nextSaved) {
      db.prepare("DELETE FROM saved_items WHERE customer_id = ? AND item_id = ?").run(user.id, itemId);
    } else if (!existing) {
      db.prepare("INSERT INTO saved_items (customer_id, item_id, created_at) VALUES (?, ?, ?)").run(
        user.id,
        itemId,
        (/* @__PURE__ */ new Date()).toISOString()
      );
    }
    const countRow = db.prepare("SELECT COUNT(DISTINCT customer_id) as cnt FROM saved_items WHERE item_id = ?").get(itemId);
    const saveCount = Math.max(0, Number(countRow?.cnt) || 0);
    if (!skipFirestoreCounterSync) {
      await syncSavedItemToFirestore(
        user.id,
        itemId,
        nextSaved,
        user.email,
        didChange ? { delta: nextSaved ? 1 : -1, sqliteSaveCount: saveCount } : void 0
      );
    }
    return res.json({ saved: nextSaved, saveCount });
  } catch (err) {
    console.error("Error toggling save:", err);
    return res.status(500).json({ error: "Failed to save item" });
  }
});
app2.get("/api/saved-items", async (req, res) => {
  try {
    triggerWeeklyMenuCleanupBackground();
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Please log in to view saved items." });
    const sqliteSavedRows = db.prepare("SELECT item_id FROM saved_items WHERE customer_id = ? ORDER BY created_at DESC").all(user.id);
    const fsSavedIds = await getSavedItemIdsFromFirestore(user.id, user.email).catch(() => null);
    const orderedSavedIds = Array.from(
      /* @__PURE__ */ new Set([
        ...sqliteSavedRows.map((r) => r.item_id).filter(Boolean),
        ...Array.isArray(fsSavedIds) ? fsSavedIds : []
      ])
    );
    if (orderedSavedIds.length === 0) {
      return res.json([]);
    }
    const placeholders = orderedSavedIds.map(() => "?").join(",");
    const sqliteItems = db.prepare(`
      SELECT m.*, s.name as shop_name,
             s.country as shop_country, s.region as shop_region, s.city as shop_city,
             s.whatsapp_phone, s.viber_phone, s.line_id, s.facebook_url, s.phone_number
      FROM menu_items m
      JOIN shops s ON m.shop_id = s.id
      WHERE m.id IN (${placeholders}) AND (s.is_open IS NULL OR s.is_open = 1)
    `).all(...orderedSavedIds);
    const formattedById = /* @__PURE__ */ new Map();
    for (const item of formatMenuItems(sqliteItems, user.id)) {
      formattedById.set(item.id, item);
    }
    const missingIds = orderedSavedIds.filter((id) => !formattedById.has(id));
    if (missingIds.length > 0) {
      const fsItemsMap = await getMenuItemsByIdsFromFirestore(missingIds);
      const fsShopIds = Array.from(
        new Set(
          Object.values(fsItemsMap).map((it) => it?.shopId).filter((sId) => typeof sId === "string" && sId.trim().length > 0)
        )
      );
      const sqliteShopMap = /* @__PURE__ */ new Map();
      if (fsShopIds.length > 0) {
        const shopPlaceholders = fsShopIds.map(() => "?").join(",");
        const sqliteShops = db.prepare(`SELECT * FROM shops WHERE id IN (${shopPlaceholders})`).all(...fsShopIds);
        for (const s of sqliteShops) {
          sqliteShopMap.set(s.id, s);
        }
      }
      const missingShopIds = fsShopIds.filter((id) => !sqliteShopMap.has(id));
      const fsShopsMap = missingShopIds.length > 0 ? await getShopsByIdsFromFirestore(missingShopIds) : {};
      const missingPlaceholders = missingIds.map(() => "?").join(",");
      const countRows = db.prepare(
        `SELECT item_id, COUNT(DISTINCT customer_id) as cnt
           FROM saved_items
           WHERE item_id IN (${missingPlaceholders})
           GROUP BY item_id`
      ).all(...missingIds);
      const countMap = new Map(countRows.map((r) => [r.item_id, Math.max(0, Number(r.cnt) || 0)]));
      for (const itemId of missingIds) {
        const fsItem = fsItemsMap[itemId];
        if (!fsItem) continue;
        if (isWeeklyMenuItemExpired(fsItem)) continue;
        const sqliteShop = fsItem.shopId ? sqliteShopMap.get(fsItem.shopId) : null;
        const fsShop = fsItem.shopId ? fsShopsMap[fsItem.shopId] : null;
        const isOpen = sqliteShop ? sqliteShop.is_open === null || sqliteShop.is_open === void 0 || Boolean(sqliteShop.is_open) : fsShop ? fsShop.isOpen !== false : true;
        if (!isOpen) continue;
        const sqliteCount = countMap.get(itemId) ?? 0;
        const fsCount = typeof fsItem.saveCount === "number" && Number.isFinite(fsItem.saveCount) ? Math.max(0, Math.floor(fsItem.saveCount)) : 0;
        formattedById.set(itemId, {
          id: itemId,
          shopId: fsItem.shopId || "",
          shopName: fsItem.shopName || sqliteShop?.name || fsShop?.name || "Local Kitchen",
          shopCountry: fsItem.shopCountry || sqliteShop?.country || fsShop?.country,
          shopRegion: fsItem.shopRegion || sqliteShop?.region || fsShop?.region,
          shopCity: fsItem.shopCity || sqliteShop?.city || fsShop?.city,
          country: fsItem.country || fsItem.shopCountry || sqliteShop?.country || fsShop?.country,
          title: fsItem.title || "Untitled Dish",
          description: fsItem.description || "",
          image: fsItem.image || "",
          imageStoragePath: fsItem.imageStoragePath || void 0,
          price: Number(fsItem.price) || 0,
          category: fsItem.category || "Noodles & Broth",
          menuType: fsItem.menuType || "PERMANENT",
          isVegetarian: Boolean(fsItem.isVegetarian),
          isHalal: Boolean(fsItem.isHalal),
          specialDate: fsItem.specialDate || void 0,
          availableDays: fsItem.availableDays || void 0,
          unitLabel: fsItem.unitLabel || void 0,
          stockStatus: fsItem.stockStatus || void 0,
          createdAt: fsItem.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
          expiresAt: fsItem.expiresAt || void 0,
          contactLinks: sqliteShop ? {
            whatsappPhone: sqliteShop.whatsapp_phone,
            viberPhone: sqliteShop.viber_phone,
            lineId: sqliteShop.line_id,
            facebookUrl: sqliteShop.facebook_url,
            phoneNumber: sqliteShop.phone_number
          } : fsShop ? {
            whatsappPhone: fsShop.whatsappPhone,
            viberPhone: fsShop.viberPhone,
            lineId: fsShop.lineId,
            facebookUrl: fsShop.facebookUrl,
            phoneNumber: fsShop.phoneNumber
          } : void 0,
          isSaved: true,
          saveCount: Math.max(sqliteCount, fsCount)
        });
      }
    }
    const orderedResult = orderedSavedIds.map((id) => formattedById.get(id)).filter(Boolean);
    return res.json(orderedResult);
  } catch (err) {
    console.error("Error fetching saved items:", err);
    return res.status(500).json({ error: "Failed to fetch saved items" });
  }
});
app2.get("/api/user/social-ids", async (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    const followRows = db.prepare("SELECT shop_id FROM follows WHERE customer_id = ? ORDER BY created_at DESC").all(user.id);
    const savedRows = db.prepare("SELECT item_id FROM saved_items WHERE customer_id = ? ORDER BY created_at DESC").all(user.id);
    const [fsFollowIds, fsSavedIds] = await Promise.all([
      getFollowedShopIdsFromFirestore(user.id, user.email).catch(() => null),
      getSavedItemIdsFromFirestore(user.id, user.email).catch(() => null)
    ]);
    const followedShopIds = Array.from(
      /* @__PURE__ */ new Set([
        ...followRows.map((r) => r.shop_id).filter(Boolean),
        ...Array.isArray(fsFollowIds) ? fsFollowIds : []
      ])
    );
    const savedItemIds = Array.from(
      /* @__PURE__ */ new Set([
        ...savedRows.map((r) => r.item_id).filter(Boolean),
        ...Array.isArray(fsSavedIds) ? fsSavedIds : []
      ])
    );
    return res.json({
      followedShopIds,
      savedItemIds
    });
  } catch (err) {
    console.error("Error fetching social IDs:", err);
    return res.status(500).json({ error: "Failed to fetch user social IDs" });
  }
});
app2.post("/api/user/social-sync", async (req, res) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    const sanitizeIdList = (raw) => Array.isArray(raw) ? Array.from(
      new Set(
        raw.filter((id) => typeof id === "string" && id.trim().length > 0).map((id) => id.trim())
      )
    ).slice(0, 200) : [];
    const followedShopIds = sanitizeIdList(req.body?.followedShopIds);
    const savedItemIds = sanitizeIdList(req.body?.savedItemIds);
    const unfollowedSet = new Set(sanitizeIdList(req.body?.unfollowedShopIds));
    const unsavedSet = new Set(sanitizeIdList(req.body?.unsavedItemIds));
    const unfollowedShopIds = Array.from(unfollowedSet);
    const unsavedItemIds = Array.from(unsavedSet);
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
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const addedFollows = [];
    const removedFollows = [];
    const addedSaves = [];
    const removedSaves = [];
    const applySocialTx = db.transaction(() => {
      const insertFollowStmt = db.prepare(
        "INSERT OR IGNORE INTO follows (customer_id, shop_id, created_at) VALUES (?, ?, ?)"
      );
      const deleteFollowStmt = db.prepare(
        "DELETE FROM follows WHERE customer_id = ? AND shop_id = ?"
      );
      const insertSaveStmt = db.prepare(
        "INSERT OR IGNORE INTO saved_items (customer_id, item_id, created_at) VALUES (?, ?, ?)"
      );
      const deleteSaveStmt = db.prepare(
        "DELETE FROM saved_items WHERE customer_id = ? AND item_id = ?"
      );
      for (const sId of unfollowedShopIds) {
        if (deleteFollowStmt.run(user.id, sId).changes > 0) {
          removedFollows.push(sId);
        }
      }
      for (const sId of followedShopIds) {
        if (unfollowedSet.has(sId)) continue;
        if (insertFollowStmt.run(user.id, sId, now).changes > 0) {
          addedFollows.push(sId);
        }
      }
      for (const iId of unsavedItemIds) {
        if (deleteSaveStmt.run(user.id, iId).changes > 0) {
          removedSaves.push(iId);
        }
      }
      for (const iId of savedItemIds) {
        if (unsavedSet.has(iId)) continue;
        if (insertSaveStmt.run(user.id, iId, now).changes > 0) {
          addedSaves.push(iId);
        }
      }
    });
    applySocialTx();
    const updatedFollowRows = db.prepare("SELECT shop_id FROM follows WHERE customer_id = ? ORDER BY created_at DESC").all(user.id);
    const updatedSavedRows = db.prepare("SELECT item_id FROM saved_items WHERE customer_id = ? ORDER BY created_at DESC").all(user.id);
    for (const sId of addedFollows) {
      const countRow = db.prepare("SELECT COUNT(DISTINCT customer_id) as cnt FROM follows WHERE shop_id = ?").get(sId);
      void syncFollowToFirestore(user.id, sId, true, user.email, {
        delta: 1,
        sqliteFollowerCount: Math.max(0, Number(countRow?.cnt) || 0)
      });
    }
    for (const sId of removedFollows) {
      const countRow = db.prepare("SELECT COUNT(DISTINCT customer_id) as cnt FROM follows WHERE shop_id = ?").get(sId);
      void syncFollowToFirestore(user.id, sId, false, user.email, {
        delta: -1,
        sqliteFollowerCount: Math.max(0, Number(countRow?.cnt) || 0)
      });
    }
    for (const iId of addedSaves) {
      const countRow = db.prepare("SELECT COUNT(DISTINCT customer_id) as cnt FROM saved_items WHERE item_id = ?").get(iId);
      void syncSavedItemToFirestore(user.id, iId, true, user.email, {
        delta: 1,
        sqliteSaveCount: Math.max(0, Number(countRow?.cnt) || 0)
      });
    }
    for (const iId of removedSaves) {
      const countRow = db.prepare("SELECT COUNT(DISTINCT customer_id) as cnt FROM saved_items WHERE item_id = ?").get(iId);
      void syncSavedItemToFirestore(user.id, iId, false, user.email, {
        delta: -1,
        sqliteSaveCount: Math.max(0, Number(countRow?.cnt) || 0)
      });
    }
    return res.json({
      success: true,
      followedShopIds: updatedFollowRows.map((r) => r.shop_id).filter(Boolean),
      savedItemIds: updatedSavedRows.map((r) => r.item_id).filter(Boolean)
    });
  } catch (err) {
    console.error("Error syncing user social IDs:", err);
    return res.status(500).json({ error: "Failed to sync user social IDs" });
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
app2.get("/api/daily-specials", async (req, res) => {
  try {
    triggerDailySpecialCleanupBackground();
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
app2.post("/api/daily-specials", async (req, res) => {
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
    const postId = typeof requestedId === "string" && requestedId.trim() ? requestedId.trim() : `dsp_${Date.now()}_${crypto2.randomUUID().slice(0, 6)}`;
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
app2.patch("/api/daily-specials/:id", async (req, res) => {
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
app2.delete("/api/daily-specials/:id", async (req, res) => {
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
app2.post("/api/storage/cleanup", async (req, res) => {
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
app2.post("/api/storage/mirror-url", async (req, res) => {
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
var SHOP_FIELD_TO_SQL_COL = {
  name: "name",
  bio: "bio",
  operatingHours: "operating_hours",
  phoneNumber: "phone_number",
  isOpen: "is_open",
  address: "address",
  cuisineType: "cuisine_type",
  locationArea: "location_area",
  whatsappPhone: "whatsapp_phone",
  viberPhone: "viber_phone",
  lineId: "line_id",
  facebookUrl: "facebook_url",
  website: "website",
  city: "city",
  region: "region",
  country: "country"
};
function mapShopRowToAssistantSnapshot(row) {
  return {
    id: row.id,
    ownerId: row.owner_id || row.ownerId || "",
    ownerEmail: row.owner_email || row.ownerEmail || "",
    name: row.name || "",
    bio: row.bio || "",
    cuisineType: row.cuisine_type ?? row.cuisineType ?? "",
    locationArea: row.location_area ?? row.locationArea ?? "",
    address: row.address || "",
    city: row.city || "",
    region: row.region || "",
    country: row.country || "",
    phoneNumber: row.phone_number ?? row.phoneNumber ?? "",
    whatsappPhone: row.whatsapp_phone ?? row.whatsappPhone ?? "",
    viberPhone: row.viber_phone ?? row.viberPhone ?? "",
    lineId: row.line_id ?? row.lineId ?? "",
    facebookUrl: row.facebook_url ?? row.facebookUrl ?? "",
    website: row.website || "",
    operatingHours: row.operating_hours ?? row.operatingHours ?? "",
    isOpen: row.is_open !== void 0 ? Boolean(row.is_open) : row.isOpen !== void 0 ? Boolean(row.isOpen) : true,
    isPremium: Boolean(row.is_premium ?? row.isPremium),
    latitude: typeof row.latitude === "number" ? row.latitude : null,
    longitude: typeof row.longitude === "number" ? row.longitude : null,
    profileImageUrl: row.profile_image_url ?? row.profileImageUrl ?? "",
    avatarImage: row.avatar_image ?? row.avatarImage ?? "",
    coverImage: row.cover_image ?? row.coverImage ?? ""
  };
}
async function loadTrustedVisionImage(imageUrl) {
  if (!imageUrl) return void 0;
  const configuredSupabaseUrl = normalizeSupabaseOriginUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL) || "";
  if (!isTrustedSupabaseAssetUrl(imageUrl, configuredSupabaseUrl, SHOP_PROFILES_BUCKET)) {
    return void 0;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5e3);
  try {
    const resp = await fetch(imageUrl, { signal: controller.signal });
    if (!resp.ok) return void 0;
    const rawMime = (resp.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const mimeType = rawMime === "image/png" || rawMime === "image/jpeg" || rawMime === "image/webp" || rawMime === "image/gif" ? rawMime : "image/jpeg";
    const contentLength = Number(resp.headers.get("content-length") || "0");
    if (contentLength > 3 * 1024 * 1024) return void 0;
    const arrayBuf = await resp.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 3 * 1024 * 1024) return void 0;
    return {
      mimeType,
      dataBase64: Buffer.from(arrayBuf).toString("base64")
    };
  } catch {
    return void 0;
  } finally {
    clearTimeout(timeout);
  }
}
function mapMenuRowToAssistantSnapshot(row) {
  let parsedDays = null;
  if (Array.isArray(row.availableDays)) {
    parsedDays = row.availableDays.filter((d) => typeof d === "string");
  } else if (typeof row.available_days === "string" && row.available_days.trim()) {
    try {
      const candidate = JSON.parse(row.available_days);
      if (Array.isArray(candidate)) {
        parsedDays = candidate.filter((d) => typeof d === "string");
      }
    } catch {
      parsedDays = null;
    }
  }
  return {
    id: row.id,
    shopId: row.shop_id || row.shopId,
    title: row.title || "",
    category: row.category || "",
    description: row.description || "",
    price: Number(row.price) || 0,
    menuType: row.menu_type || row.menuType || "PERMANENT",
    availableDays: parsedDays,
    isHalal: Boolean(row.is_halal ?? row.isHalal),
    isVegetarian: Boolean(row.is_vegetarian ?? row.isVegetarian),
    image: row.image || "",
    imageStoragePath: row.image_storage_path ?? row.imageStoragePath ?? null,
    unitLabel: row.unit_label ?? row.unitLabel ?? null,
    stockStatus: row.stock_status ?? row.stockStatus ?? null,
    specialDate: row.special_date ?? row.specialDate ?? null,
    createdAt: row.created_at ?? row.createdAt,
    expiresAt: row.expires_at ?? row.expiresAt ?? null
  };
}
var cachedAssistantServiceSupabase = null;
var cachedAssistantServiceUrl = "";
var cachedAssistantServiceKey = "";
function getAssistantServiceSupabase() {
  const url = normalizeSupabaseOriginUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL);
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim().replace(/^['"]|['"]$/g, "");
  if (!url || !serviceRoleKey) {
    return null;
  }
  if (!cachedAssistantServiceSupabase || cachedAssistantServiceUrl !== url || cachedAssistantServiceKey !== serviceRoleKey) {
    cachedAssistantServiceSupabase = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    cachedAssistantServiceUrl = url;
    cachedAssistantServiceKey = serviceRoleKey;
  }
  return cachedAssistantServiceSupabase;
}
async function resolveAssistantCaller(req) {
  const authHeader = (req.headers.authorization || "").trim();
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!bearer) return null;
  if (looksLikeJwt(bearer)) {
    const verified = await verifyFirebaseIdToken(bearer);
    if (!verified) return null;
    const localUser = verified.email ? db.prepare("SELECT id, email, role FROM users WHERE LOWER(email) = LOWER(?)").get(verified.email) : void 0;
    return {
      id: verified.uid,
      email: verified.email || localUser?.email || "",
      role: localUser?.role || "CUSTOMER",
      authSource: "firebase"
    };
  }
  const sessionUser = getAuthenticatedUser(req);
  if (!sessionUser) return null;
  return {
    id: sessionUser.id,
    email: sessionUser.email || "",
    role: sessionUser.role || "CUSTOMER",
    authSource: "session"
  };
}
async function verifyOwnedShopForAssistant(req, requestedShopId) {
  const user = await resolveAssistantCaller(req);
  if (!user) {
    return { status: 401, error: "Authentication required to use BurMeal Help." };
  }
  const cleanShopId = (requestedShopId || "").trim();
  if (!cleanShopId) {
    return { status: 400, error: "Shop ID is required." };
  }
  let shopRow = db.prepare(
    `SELECT s.*, u.email as owner_email
       FROM shops s
       LEFT JOIN users u ON s.owner_id = u.id
       WHERE s.id = ?`
  ).get(cleanShopId);
  if (!shopRow) {
    const fsShop = await getShopByIdFromFirestore(cleanShopId);
    if (!fsShop) {
      return { status: 404, error: "Shop not found." };
    }
    const fsOwnerEmail = (fsShop.ownerEmail || "").trim().toLowerCase();
    const fsEmailMatches = Boolean(fsOwnerEmail && user.email) && fsOwnerEmail === user.email.toLowerCase();
    if (fsShop.ownerId !== user.id && !fsEmailMatches && user.role !== "ADMIN") {
      return { status: 403, error: "You are not authorized to manage this shop." };
    }
    db.prepare(
      `INSERT OR IGNORE INTO shops (
        id, owner_id, name, bio, cover_image, avatar_image, profile_image_url, status,
        cuisine_type, location_area, address, city, region, country,
        facebook_url, website, whatsapp_phone, viber_phone, line_id, phone_number,
        is_open, operating_hours, service_badges, is_premium, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      fsShop.id,
      fsShop.ownerId || user.id,
      fsShop.name || "My Shop",
      fsShop.bio || "",
      fsShop.coverImage || "",
      fsShop.avatarImage || "",
      fsShop.profileImageUrl || "",
      fsShop.status || "APPROVED",
      fsShop.cuisineType || "Burmese Cuisine",
      fsShop.locationArea || "",
      fsShop.address || "",
      fsShop.city || "",
      fsShop.region || "",
      fsShop.country || "",
      fsShop.facebookUrl || "",
      fsShop.website || "",
      fsShop.whatsappPhone || "",
      fsShop.viberPhone || "",
      fsShop.lineId || "",
      fsShop.phoneNumber || "",
      fsShop.isOpen !== false ? 1 : 0,
      fsShop.operatingHours || "8:00 AM - 8:00 PM",
      serializeShopServiceBadges(fsShop.serviceBadges),
      fsShop.isPremium ? 1 : 0,
      fsShop.createdAt || (/* @__PURE__ */ new Date()).toISOString()
    );
    shopRow = db.prepare(
      `SELECT s.*, u.email as owner_email
         FROM shops s
         LEFT JOIN users u ON s.owner_id = u.id
         WHERE s.id = ?`
    ).get(cleanShopId);
    if (!shopRow) {
      return { status: 500, error: "Unable to load shop profile." };
    }
  }
  const emailMatches = Boolean(shopRow.owner_email && user.email) && shopRow.owner_email.toLowerCase() === user.email.toLowerCase();
  if (shopRow.owner_id !== user.id && !emailMatches && user.role !== "ADMIN") {
    return { status: 403, error: "You are not authorized to manage this shop." };
  }
  return {
    status: 200,
    user,
    shopRow,
    shopSnapshot: mapShopRowToAssistantSnapshot(shopRow)
  };
}
function loadShopItemsForAssistant(shopId) {
  const rows = db.prepare(
    `SELECT id, shop_id, title, description, image, image_storage_path, price, category, menu_type,
              is_vegetarian, is_halal, special_date, available_days, unit_label, stock_status, created_at, expires_at
       FROM menu_items
       WHERE shop_id = ?
       ORDER BY created_at DESC`
  ).all(shopId);
  return rows.filter(
    (row) => !isWeeklyMenuItemExpired({
      menuType: row.menu_type,
      createdAt: row.created_at,
      expiresAt: row.expires_at
    })
  ).map(mapMenuRowToAssistantSnapshot);
}
app2.post("/api/assistant/upload", async (req, res) => {
  try {
    const { shopId, filename, mimeType, dataBase64, dataUrl } = req.body || {};
    const authResult = await verifyOwnedShopForAssistant(req, typeof shopId === "string" ? shopId : "");
    if (authResult.status !== 200) {
      return res.status(authResult.status).json({ error: authResult.error });
    }
    const parsed = parseAssistantBase64Image({
      dataBase64: dataBase64 ?? dataUrl,
      mimeType,
      filename
    });
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }
    const serviceSupabase = getAssistantServiceSupabase();
    if (!serviceSupabase) {
      return res.status(503).json({
        error: "Server-side Supabase upload is not configured yet. Please add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Settings > Secrets."
      });
    }
    const storagePath = buildAssistantMenuUploadPath(
      authResult.shopRow.id,
      parsed.filename,
      nextServerUploadTs(),
      parsed.mimeType
    );
    const { error: uploadError } = await serviceSupabase.storage.from(SHOP_PROFILES_BUCKET).upload(storagePath, parsed.buffer, {
      contentType: parsed.mimeType,
      upsert: false
    });
    if (uploadError) {
      console.error("Assistant Supabase upload error:", uploadError.message);
      return res.status(502).json({ error: `Failed to upload image: ${uploadError.message}` });
    }
    const { data: publicUrlData } = serviceSupabase.storage.from(SHOP_PROFILES_BUCKET).getPublicUrl(storagePath);
    return res.json({
      success: true,
      publicUrl: publicUrlData.publicUrl,
      imageUrl: publicUrlData.publicUrl,
      storagePath
    });
  } catch (err) {
    console.error("Assistant upload handler error:", err);
    return res.status(500).json({ error: "Failed to process image upload." });
  }
});
var handleAssistantChat = async (req, res) => {
  try {
    await cleanupExpiredWeeklyMenuItems();
    const { shopId, message, history, imageUrl, imageStoragePath, lang } = req.body || {};
    const authResult = await verifyOwnedShopForAssistant(req, typeof shopId === "string" ? shopId : "");
    if (authResult.status !== 200) {
      return res.status(authResult.status).json({ error: authResult.error });
    }
    const cleanMessage = typeof message === "string" ? message.trim() : "";
    const safeImageUrl = validateShopAssistantImageUrl(imageUrl);
    const safeStoragePath = typeof imageStoragePath === "string" && imageStoragePath.trim() ? extractDeletableSupabasePath(imageStoragePath.trim(), SHOP_PROFILES_BUCKET) || null : safeImageUrl ? extractDeletableSupabasePath(safeImageUrl, SHOP_PROFILES_BUCKET) || null : null;
    if (!cleanMessage && !safeImageUrl) {
      return res.status(400).json({ error: "Please enter a message or attach a dish image." });
    }
    let currentShopRow = authResult.shopRow;
    let currentShopSnapshot = authResult.shopSnapshot;
    const existingSqliteItems = loadShopItemsForAssistant(currentShopRow.id);
    if (existingSqliteItems.length === 0) {
      const fsItems = await getShopItemsFromFirestore(currentShopRow.id);
      for (const fi of fsItems) {
        if (fi?.id && fi?.title) {
          db.prepare(
            `INSERT OR IGNORE INTO menu_items (
              id, shop_id, title, description, image, image_storage_path, price, category, menu_type,
              is_vegetarian, is_halal, special_date, available_days, unit_label, stock_status, created_at, expires_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            fi.id,
            currentShopRow.id,
            fi.title,
            fi.description || "",
            fi.image || "",
            fi.imageStoragePath || null,
            Number(fi.price) || 0,
            fi.category || "Noodles & Broth",
            fi.menuType || "PERMANENT",
            fi.isVegetarian ? 1 : 0,
            fi.isHalal ? 1 : 0,
            fi.specialDate || null,
            Array.isArray(fi.availableDays) ? JSON.stringify(fi.availableDays) : null,
            fi.unitLabel || null,
            fi.stockStatus || null,
            fi.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
            fi.expiresAt || null
          );
        }
      }
    }
    const inlineImage = await loadTrustedVisionImage(safeImageUrl);
    const result = await runShopAssistantTurn({
      message: cleanMessage,
      history,
      imageUrl: safeImageUrl,
      inlineImage,
      lang: lang === "my" ? "my" : "en",
      executors: {
        getShop: () => currentShopSnapshot,
        getMenuItems: () => loadShopItemsForAssistant(currentShopRow.id),
        getShopInsights: () => {
          const items = loadShopItemsForAssistant(currentShopRow.id);
          const followerRow = db.prepare("SELECT COUNT(*) as cnt FROM follows WHERE shop_id = ?").get(currentShopRow.id);
          const specialRows = db.prepare("SELECT * FROM daily_special_posts WHERE shop_id = ?").all(currentShopRow.id);
          const activeSpecialCount = specialRows.map(formatDailySpecialPostRow).filter((p) => !isDailySpecialExpired(p)).length;
          return computeShopInsights(
            currentShopSnapshot,
            items,
            Number(followerRow?.cnt) || 0,
            activeSpecialCount
          );
        },
        updateShopInfo: async (updates) => {
          const assignments = [];
          const values = [];
          const applied = {};
          for (const [field, value] of Object.entries(updates)) {
            const sqlCol = SHOP_FIELD_TO_SQL_COL[field];
            if (!sqlCol) continue;
            assignments.push(`${sqlCol} = ?`);
            values.push(field === "isOpen" ? value ? 1 : 0 : value);
            applied[field] = value;
          }
          if (assignments.length > 0) {
            values.push(currentShopRow.id);
            db.prepare(`UPDATE shops SET ${assignments.join(", ")} WHERE id = ?`).run(...values);
            const refreshed = db.prepare(
              `SELECT s.*, u.email as owner_email
                 FROM shops s
                 LEFT JOIN users u ON s.owner_id = u.id
                 WHERE s.id = ?`
            ).get(currentShopRow.id);
            if (refreshed) {
              currentShopRow = refreshed;
              currentShopSnapshot = mapShopRowToAssistantSnapshot(refreshed);
              await syncShopToFirestore(refreshed);
            }
          }
          return { updatedFields: applied, shop: currentShopSnapshot };
        },
        addMenuItem: async (input) => {
          const itemId = `item_${Date.now()}_${crypto2.randomBytes(2).toString("hex")}`;
          if (isLimitedMenuType(input.menuType)) {
            const existingShopItems = db.prepare(
              "SELECT id, menu_type as menuType, created_at as createdAt, expires_at as expiresAt FROM menu_items WHERE shop_id = ?"
            ).all(currentShopRow.id);
            const limitCheck = validateMenuItemLimit(
              existingShopItems,
              input.menuType,
              itemId,
              Boolean(currentShopRow.is_premium)
            );
            if (!limitCheck.allowed) {
              return { ok: false, error: limitCheck.error || "Menu item limit reached for this menu type." };
            }
          }
          const rawImage = input.image || safeImageUrl || "";
          const finalImage = rawImage;
          const finalStoragePath = safeStoragePath && finalImage === safeImageUrl ? safeStoragePath : extractDeletableSupabasePath(finalImage, SHOP_PROFILES_BUCKET) || null;
          const now = (/* @__PURE__ */ new Date()).toISOString();
          const resolvedExpiresAt = input.menuType === "WEEKLY" ? computeWeeklyMenuExpiry(now) : null;
          db.prepare(
            `INSERT INTO menu_items (
              id, shop_id, title, description, image, image_storage_path, price, category, menu_type,
              is_vegetarian, is_halal, special_date, available_days, unit_label, stock_status, created_at, expires_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            itemId,
            currentShopRow.id,
            input.title,
            input.description || "",
            finalImage,
            finalStoragePath,
            Number(input.price),
            input.category,
            input.menuType,
            input.isVegetarian ? 1 : 0,
            input.isHalal ? 1 : 0,
            input.specialDate || null,
            input.availableDays && input.availableDays.length > 0 ? JSON.stringify(input.availableDays) : null,
            input.unitLabel || null,
            input.stockStatus || null,
            now,
            resolvedExpiresAt
          );
          const createdRow = db.prepare(
            `SELECT m.*, s.name as shop_name,
                      s.country as shop_country, s.region as shop_region, s.city as shop_city
               FROM menu_items m
               JOIN shops s ON m.shop_id = s.id
               WHERE m.id = ?`
          ).get(itemId);
          if (createdRow) {
            await syncMenuItemToFirestore(createdRow, currentShopRow);
          }
          await adjustShopItemCountInFirestore(currentShopRow.id, 1);
          return {
            ok: true,
            item: mapMenuRowToAssistantSnapshot(createdRow || {
              id: itemId,
              shop_id: currentShopRow.id,
              title: input.title,
              description: input.description,
              image: finalImage,
              image_storage_path: finalStoragePath,
              price: input.price,
              category: input.category,
              menu_type: input.menuType,
              is_vegetarian: input.isVegetarian ? 1 : 0,
              is_halal: input.isHalal ? 1 : 0,
              special_date: input.specialDate || null,
              available_days: input.availableDays ? JSON.stringify(input.availableDays) : null,
              unit_label: input.unitLabel || null,
              stock_status: input.stockStatus || null,
              created_at: now,
              expires_at: resolvedExpiresAt
            })
          };
        },
        updateMenuItem: async (itemIdOrName, updates) => {
          const shopItems = loadShopItemsForAssistant(currentShopRow.id);
          const matched = matchShopMenuItemByNameOrId(
            shopItems,
            itemIdOrName.itemName,
            itemIdOrName.itemId
          );
          if (!matched) {
            return {
              ok: false,
              error: "No matching menu item found in this shop. Please check the exact dish name."
            };
          }
          const existingRow = db.prepare("SELECT * FROM menu_items WHERE id = ? AND shop_id = ?").get(matched.id, currentShopRow.id);
          if (!existingRow) {
            return { ok: false, error: "Menu item not found for this shop." };
          }
          const nextMenuType = updates.menuType || existingRow.menu_type;
          if (nextMenuType !== existingRow.menu_type && isLimitedMenuType(nextMenuType)) {
            const existingShopItems = db.prepare(
              "SELECT id, menu_type as menuType, created_at as createdAt, expires_at as expiresAt FROM menu_items WHERE shop_id = ?"
            ).all(currentShopRow.id);
            const limitCheck = validateMenuItemLimit(
              existingShopItems,
              nextMenuType,
              existingRow.id,
              Boolean(currentShopRow.is_premium)
            );
            if (!limitCheck.allowed) {
              return { ok: false, error: limitCheck.error || "Menu item limit reached for that menu type." };
            }
          }
          const nextImage = typeof updates.image === "string" && updates.image.trim() ? updates.image.trim() : existingRow.image;
          const nextStoragePath = typeof updates.image === "string" && updates.image.trim() ? safeStoragePath && updates.image.trim() === safeImageUrl ? safeStoragePath : extractDeletableSupabasePath(nextImage, SHOP_PROFILES_BUCKET) || null : existingRow.image_storage_path;
          const resolvedExpiresAt = resolveMenuItemExpiryOnUpdate({
            existingMenuType: existingRow.menu_type,
            existingCreatedAt: existingRow.created_at,
            existingExpiresAt: existingRow.expires_at,
            nextMenuType
          });
          db.prepare(
            `UPDATE menu_items
             SET title = ?, description = ?, image = ?, image_storage_path = ?, price = ?,
                 category = ?, menu_type = ?, is_vegetarian = ?, is_halal = ?,
                 special_date = ?, available_days = ?, unit_label = ?, stock_status = ?, expires_at = ?
             WHERE id = ? AND shop_id = ?`
          ).run(
            typeof updates.title === "string" ? updates.title : existingRow.title,
            typeof updates.description === "string" ? updates.description : existingRow.description,
            nextImage,
            nextStoragePath,
            typeof updates.price === "number" ? updates.price : existingRow.price,
            typeof updates.category === "string" ? updates.category : existingRow.category,
            nextMenuType,
            typeof updates.isVegetarian === "boolean" ? updates.isVegetarian ? 1 : 0 : existingRow.is_vegetarian,
            typeof updates.isHalal === "boolean" ? updates.isHalal ? 1 : 0 : existingRow.is_halal,
            typeof updates.specialDate === "string" ? updates.specialDate : existingRow.special_date,
            Array.isArray(updates.availableDays) ? JSON.stringify(updates.availableDays) : existingRow.available_days,
            typeof updates.unitLabel === "string" ? updates.unitLabel : existingRow.unit_label,
            typeof updates.stockStatus === "string" ? updates.stockStatus : existingRow.stock_status,
            resolvedExpiresAt,
            existingRow.id,
            currentShopRow.id
          );
          const updatedRow = db.prepare(
            `SELECT m.*, s.name as shop_name,
                      s.country as shop_country, s.region as shop_region, s.city as shop_city
               FROM menu_items m
               JOIN shops s ON m.shop_id = s.id
               WHERE m.id = ? AND m.shop_id = ?`
          ).get(existingRow.id, currentShopRow.id);
          if (updatedRow) {
            await syncMenuItemToFirestore(updatedRow, currentShopRow);
          }
          return {
            ok: true,
            item: mapMenuRowToAssistantSnapshot(updatedRow || existingRow),
            updatedFields: updates
          };
        },
        bulkUpdateMenuItems: async (args) => {
          const allRows = db.prepare("SELECT * FROM menu_items WHERE shop_id = ? ORDER BY created_at DESC").all(currentShopRow.id);
          const activeRows = allRows.filter(
            (row) => !isWeeklyMenuItemExpired({
              menuType: row.menu_type,
              createdAt: row.created_at,
              expiresAt: row.expires_at
            })
          );
          let matchedRows = activeRows;
          if (args.itemIds && args.itemIds.length > 0) {
            const idSet = new Set(args.itemIds);
            matchedRows = matchedRows.filter((r) => idSet.has(r.id));
          }
          if (args.targetMenuType) {
            matchedRows = matchedRows.filter((r) => r.menu_type === args.targetMenuType);
          }
          if (args.targetCategory) {
            const catQ = args.targetCategory.toLowerCase();
            matchedRows = matchedRows.filter((r) => String(r.category || "").toLowerCase().includes(catQ));
          }
          matchedRows = matchedRows.slice(0, MAX_BULK_UPDATE_ITEMS);
          if (matchedRows.length === 0) {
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
          const updatedTitles = [];
          const updateStmt = db.prepare(
            `UPDATE menu_items
             SET price = ?, available_days = ?, stock_status = ?, is_halal = ?, is_vegetarian = ?
             WHERE id = ? AND shop_id = ?`
          );
          for (const row of matchedRows) {
            const nextPrice = args.percentDelta !== void 0 || args.fixedDelta !== void 0 ? computeBulkPriceValue(Number(row.price) || 0, args.percentDelta, args.fixedDelta) : Number(row.price) || 0;
            const nextDays = args.availableDays !== void 0 ? args.availableDays && args.availableDays.length > 0 ? JSON.stringify(args.availableDays) : null : row.available_days;
            const nextStock = args.stockStatus !== void 0 ? args.stockStatus : row.stock_status;
            const nextHalal = args.isHalal !== void 0 ? args.isHalal ? 1 : 0 : row.is_halal;
            const nextVeg = args.isVegetarian !== void 0 ? args.isVegetarian ? 1 : 0 : row.is_vegetarian;
            updateStmt.run(nextPrice, nextDays, nextStock, nextHalal, nextVeg, row.id, currentShopRow.id);
            const refreshed = db.prepare(
              `SELECT m.*, s.name as shop_name,
                        s.country as shop_country, s.region as shop_region, s.city as shop_city
                 FROM menu_items m
                 JOIN shops s ON m.shop_id = s.id
                 WHERE m.id = ? AND m.shop_id = ?`
            ).get(row.id, currentShopRow.id);
            if (refreshed) {
              await syncMenuItemToFirestore(refreshed, currentShopRow);
            }
            updatedTitles.push(String(row.title || row.id));
          }
          return {
            ok: true,
            updatedCount: updatedTitles.length,
            itemTitles: updatedTitles,
            changesDescription: changeParts.join(" \xB7 ") || "Updated items"
          };
        },
        createDailySpecialPost: async ({ title, post, image }) => {
          await cleanupExpiredDailySpecials();
          const validation = validateDailySpecialInput({ title, post });
          if (!validation.valid) {
            return { ok: false, error: validation.error || "Please provide a valid title and post message." };
          }
          const existingForShop = db.prepare("SELECT * FROM daily_special_posts WHERE shop_id = ?").all(currentShopRow.id);
          const activeForShop = existingForShop.map(formatDailySpecialPostRow).filter((p) => !isDailySpecialExpired(p));
          if (activeForShop.length >= 1) {
            return {
              ok: false,
              error: "You already have 1 active Daily Special post (48h limit). Delete or wait for it to expire before posting another."
            };
          }
          const postId = `dsp_${Date.now()}_${crypto2.randomUUID().slice(0, 6)}`;
          const createdAt = (/* @__PURE__ */ new Date()).toISOString();
          const expiresAt = computeDailySpecialExpiry(createdAt);
          const shopAvatar = currentShopRow.profile_image_url || currentShopRow.avatar_image || "";
          const nextImage = image || safeImageUrl || "";
          const nextStoragePath = nextImage && nextImage === safeImageUrl && safeStoragePath ? safeStoragePath : nextImage ? extractDeletableSupabasePath(nextImage, SHOP_PROFILES_BUCKET) || "" : "";
          db.prepare(
            `INSERT INTO daily_special_posts (
              id, shop_id, shop_name, shop_avatar_image, shop_country, shop_region, shop_city,
              title, post, image, image_storage_path, created_at, expires_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            postId,
            currentShopRow.id,
            currentShopRow.name,
            shopAvatar,
            currentShopRow.country || "",
            currentShopRow.region || "",
            currentShopRow.city || "",
            title.trim(),
            post.trim(),
            nextImage,
            nextStoragePath,
            createdAt,
            expiresAt
          );
          const createdRow = db.prepare("SELECT * FROM daily_special_posts WHERE id = ?").get(postId);
          const formatted = formatDailySpecialPostRow(createdRow);
          await syncDailySpecialToFirestore(formatted);
          return {
            ok: true,
            specialPost: {
              id: formatted.id,
              title: formatted.title,
              post: formatted.post,
              image: formatted.image || "",
              expiresAt: formatted.expiresAt
            }
          };
        },
        findMenuItemForDelete: (itemIdOrName) => {
          const shopItems = loadShopItemsForAssistant(currentShopRow.id);
          const matched = matchShopMenuItemByNameOrId(
            shopItems,
            itemIdOrName.itemName,
            itemIdOrName.itemId
          );
          return matched ? matched : null;
        }
      }
    });
    return res.json({
      success: true,
      ...result
    });
  } catch (err) {
    console.error("BurMeal Help (Shop) chat error:", err);
    const status = typeof err?.statusCode === "number" ? err.statusCode : typeof err?.status === "number" ? err.status : 500;
    const message = status === 429 ? "BurMeal Help rate limit reached. Please wait a moment and try again." : status === 401 || status === 403 ? "BurMeal Help could not authenticate with Gemini API." : err?.message || "BurMeal Help encountered an error. Please try again.";
    return res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
};
app2.post("/api/assistant/chat", handleAssistantChat);
app2.post("/api/shop-assistant/chat", handleAssistantChat);
var handleAssistantConfirmDelete = async (req, res) => {
  try {
    const { shopId, itemId, confirmed } = req.body || {};
    if (!shouldExecuteDelete(confirmed)) {
      return res.status(400).json({ error: "Explicit confirmation is required before deleting a menu item." });
    }
    const authResult = await verifyOwnedShopForAssistant(req, typeof shopId === "string" ? shopId : "");
    if (authResult.status !== 200) {
      return res.status(authResult.status).json({ error: authResult.error });
    }
    const cleanItemId = typeof itemId === "string" ? itemId.trim() : "";
    if (!cleanItemId) {
      return res.status(400).json({ error: "Menu item ID is required to confirm deletion." });
    }
    const existingRow = db.prepare("SELECT * FROM menu_items WHERE id = ? AND shop_id = ?").get(cleanItemId, authResult.shopRow.id);
    if (!existingRow) {
      return res.status(404).json({ error: "Menu item not found inside your shop." });
    }
    const mediaTargets = collectMenuItemMediaTargets(existingRow);
    deleteMenuItemCascadeFromDb(existingRow.id);
    await deleteMenuItemFromFirestore(existingRow.id);
    await adjustShopItemCountInFirestore(authResult.shopRow.id, -1);
    if (mediaTargets.length > 0) {
      void removeUnreferencedServerSupabaseImages(mediaTargets);
    }
    const action = {
      id: `act_deleted_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: "ITEM_DELETED",
      summary: `Deleted "${existingRow.title}" from your menu.`,
      item: {
        id: existingRow.id,
        title: existingRow.title,
        category: existingRow.category,
        price: Number(existingRow.price) || 0,
        menuType: existingRow.menu_type,
        image: existingRow.image || ""
      },
      resolution: "confirmed"
    };
    return res.json({
      success: true,
      deletedItemId: existingRow.id,
      action
    });
  } catch (err) {
    console.error("BurMeal Help (Shop) confirm-delete error:", err);
    return res.status(500).json({ error: "Failed to delete menu item." });
  }
};
app2.post("/api/assistant/confirm-delete", handleAssistantConfirmDelete);
app2.post("/api/shop-assistant/confirm-delete", handleAssistantConfirmDelete);
var publicHelpRateLimiter = createSlidingWindowRateLimiter(
  PUBLIC_HELP_RATE_LIMIT_MAX,
  PUBLIC_HELP_RATE_LIMIT_WINDOW_MS
);
function loadPublicCatalogForHelp() {
  const shopRows = db.prepare(
    `SELECT s.id, s.name, s.bio, s.cuisine_type, s.location_area, s.city, s.region, s.country,
              s.is_open, s.operating_hours, s.profile_image_url, s.avatar_image, s.service_badges,
              s.whatsapp_phone, s.viber_phone, s.line_id, s.facebook_url, s.phone_number,
              (SELECT COUNT(*) FROM menu_items m WHERE m.shop_id = s.id) as item_count
       FROM shops s
       WHERE s.status = 'APPROVED'
       ORDER BY s.is_open DESC, s.created_at DESC
       LIMIT 150`
  ).all();
  const shopMetaMap = /* @__PURE__ */ new Map();
  const shops = shopRows.map((s) => {
    const serviceBadges = normalizeShopServiceBadges(s.service_badges);
    const contactLinks = {
      whatsappPhone: s.whatsapp_phone || void 0,
      viberPhone: s.viber_phone || void 0,
      lineId: s.line_id || void 0,
      facebookUrl: s.facebook_url || void 0,
      phoneNumber: s.phone_number || void 0
    };
    shopMetaMap.set(s.id, { serviceBadges, contactLinks });
    return {
      id: s.id,
      name: s.name || "",
      bio: (s.bio || "").slice(0, 180),
      cuisineType: s.cuisine_type || "Burmese Cuisine",
      locationArea: s.location_area || "",
      city: s.city || "",
      region: s.region || "",
      country: s.country || "",
      isOpen: Boolean(s.is_open),
      operatingHours: s.operating_hours || "",
      avatarImage: s.profile_image_url || s.avatar_image || "",
      itemCount: Number(s.item_count) || 0,
      serviceBadges,
      contactLinks
    };
  });
  const dishRows = db.prepare(
    `SELECT m.id, m.shop_id, m.title, m.description, m.category, m.menu_type, m.price,
              m.image, m.is_halal, m.is_vegetarian, m.stock_status, m.available_days,
              m.special_date, m.unit_label, m.created_at, m.expires_at,
              s.name as shop_name, s.city, s.region, s.country
       FROM menu_items m
       JOIN shops s ON m.shop_id = s.id
       WHERE s.status = 'APPROVED'
       ORDER BY m.created_at DESC
       LIMIT 300`
  ).all();
  const dishes = dishRows.filter(
    (r) => !isWeeklyMenuItemExpired({
      menuType: r.menu_type,
      createdAt: r.created_at,
      expiresAt: r.expires_at
    })
  ).map((r) => {
    let availableDays = null;
    if (typeof r.available_days === "string" && r.available_days.trim()) {
      try {
        const parsed = JSON.parse(r.available_days);
        if (Array.isArray(parsed)) availableDays = parsed.filter((d) => typeof d === "string");
      } catch {
        availableDays = null;
      }
    }
    const meta = shopMetaMap.get(r.shop_id);
    return {
      id: r.id,
      shopId: r.shop_id,
      shopName: r.shop_name || "",
      title: r.title || "",
      description: (r.description || "").slice(0, 180),
      category: r.category || "",
      menuType: r.menu_type,
      price: Number(r.price) || 0,
      image: r.image || "",
      isHalal: Boolean(r.is_halal),
      isVegetarian: Boolean(r.is_vegetarian),
      city: r.city || "",
      region: r.region || "",
      country: r.country || "",
      stockStatus: r.stock_status || null,
      availableDays,
      specialDate: r.special_date || null,
      unitLabel: r.unit_label || null,
      serviceBadges: meta?.serviceBadges || [],
      contactLinks: meta?.contactLinks
    };
  });
  const specialRows = db.prepare("SELECT * FROM daily_special_posts LIMIT 100").all();
  const activeDailySpecials = specialRows.map(formatDailySpecialPostRow).filter((p) => !isDailySpecialExpired(p)).length;
  return { dishes, shops, activeDailySpecials };
}
app2.post("/api/assistant/help", async (req, res) => {
  try {
    const clientIp = (typeof req.headers["x-forwarded-for"] === "string" ? req.headers["x-forwarded-for"].split(",")[0].trim() : "") || req.ip || req.socket?.remoteAddress || "unknown";
    const limit = publicHelpRateLimiter.check(clientIp);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSeconds));
      return res.status(429).json({
        error: `Too many questions sent too quickly. Please wait ${limit.retryAfterSeconds} seconds and try again.`,
        code: "RATE_LIMITED"
      });
    }
    const { message, history } = req.body || {};
    let cachedCatalog = null;
    const getCatalog = () => {
      if (!cachedCatalog) cachedCatalog = loadPublicCatalogForHelp();
      return cachedCatalog;
    };
    const result = await runPublicHelpTurn({
      message,
      history,
      executors: {
        searchDishes: (filters) => filterAndRankPublicDishes(getCatalog().dishes, filters, 6),
        searchShops: (filters) => filterAndRankPublicShops(getCatalog().shops, filters, 5),
        getOverview: () => {
          const cat = getCatalog();
          const locationCounts = /* @__PURE__ */ new Map();
          for (const s of cat.shops) {
            const label = [s.city, s.country].filter(Boolean).join(", ");
            if (label) locationCounts.set(label, (locationCounts.get(label) || 0) + 1);
          }
          const topLocations = Array.from(locationCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label]) => label);
          return {
            totalShops: cat.shops.length,
            openShops: cat.shops.filter((s) => s.isOpen).length,
            totalItems: cat.dishes.length,
            activeDailySpecials: cat.activeDailySpecials,
            topLocations
          };
        }
      }
    });
    return res.json({
      success: true,
      reply: result.reply,
      suggestions: result.suggestions
    });
  } catch (err) {
    console.error("Public Help Assistant error:", err);
    const status = typeof err?.statusCode === "number" ? err.statusCode : typeof err?.status === "number" ? err.status : 500;
    const safeStatus = status >= 400 && status < 600 ? status : 500;
    const code = typeof err?.code === "string" && err.code ? err.code : safeStatus === 429 ? "RATE_LIMITED" : safeStatus === 400 ? "INVALID_REQUEST" : safeStatus === 503 ? "AI_UNAVAILABLE" : "HELP_ERROR";
    const message = safeStatus === 429 ? "Help assistant is busy right now. Please wait a moment and try again." : safeStatus === 503 ? "Live AI help is temporarily unavailable. Please try again shortly." : err?.message || "Unable to answer right now. Please try again shortly.";
    return res.status(safeStatus).json({ error: message, code });
  }
});
app2.post("/api/admin/seed", (req, res) => {
  const user = getAuthenticatedUser(req);
  if (!user || user.role !== "ADMIN") {
    return res.status(403).json({ error: "Admin only" });
  }
  return res.json({ success: true, message: "Live database active (mock seeding disabled)." });
});
app2.get("/robots.txt", (_req, res) => {
  res.type("text/plain");
  res.send(
    `User-agent: *
Allow: /
Disallow: /settings
Disallow: /saved
Disallow: /following
Disallow: /profile

Sitemap: https://burmeal.astronerd.me/sitemap.xml
`
  );
});
app2.get("/sitemap.xml", (_req, res) => {
  res.type("application/xml");
  res.sendFile(path2.resolve(process.cwd(), "public", "sitemap.xml"));
});
async function startServer() {
  const isProduction = process.env.NODE_ENV === "production";
  if (!isProduction) {
    const vitePromise = createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa"
    });
    vitePromise.catch((err) => {
      console.error("Failed to initialize Vite dev middleware:", err);
      process.exit(1);
    });
    app2.use(async (req, res, next) => {
      if (req.method !== "GET" || req.path.startsWith("/api") || req.path.startsWith("/@") || req.path.startsWith("/src/") || req.path.startsWith("/node_modules/") || req.path.startsWith("/assets/") || /\.[a-z0-9]{1,12}$/i.test(req.path)) {
        return next();
      }
      try {
        const vite = await vitePromise;
        const indexPath = path2.resolve(process.cwd(), "index.html");
        const rawHtml = fs2.readFileSync(indexPath, "utf-8");
        const requestOrigin = resolveRequestOrigin(req.headers);
        const withOriginMeta = rewriteHtmlShareMetaForOrigin(rawHtml, requestOrigin);
        const transformed = await vite.transformIndexHtml(req.originalUrl, withOriginMeta);
        return res.status(200).set({ "Content-Type": "text/html" }).end(transformed);
      } catch (err) {
        return next(err);
      }
    });
    app2.use((req, res, next) => {
      vitePromise.then((vite) => vite.middlewares(req, res, next)).catch(next);
    });
  } else {
    const distDir = path2.resolve(process.cwd(), "dist");
    const distIndexHtml = fs2.readFileSync(path2.join(distDir, "index.html"), "utf-8");
    app2.use(express.static(distDir, { index: false }));
    app2.get("*", (req, res) => {
      const requestOrigin = resolveRequestOrigin(req.headers);
      const html = rewriteHtmlShareMetaForOrigin(distIndexHtml, requestOrigin);
      res.status(200).set({ "Content-Type": "text/html" }).send(html);
    });
  }
  app2.listen(PORT, "0.0.0.0", () => {
    console.log(`BurMeal server running on http://0.0.0.0:${PORT}`);
    setTimeout(() => {
      triggerDailySpecialCleanupBackground(true);
      triggerWeeklyMenuCleanupBackground(true);
    }, 5e3);
    setInterval(() => {
      triggerDailySpecialCleanupBackground(true);
      triggerWeeklyMenuCleanupBackground(true);
    }, 5 * 60 * 1e3);
  });
}
startServer();
