import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DB_PATH = path.resolve(process.cwd(), 'data', 'burmeal.db');

// Ensure data folder exists
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new Database(DB_PATH);

// Enable foreign keys
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Initialize schema
export function initDb() {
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

  // Safe migration for newly added columns if table pre-existed
  try {
    const tableInfo = db.prepare('PRAGMA table_info(shops)').all() as any[];
    const columnNames = tableInfo.map((c) => c.name);
    if (!columnNames.includes('address')) {
      db.prepare('ALTER TABLE shops ADD COLUMN address TEXT').run();
    }
    if (!columnNames.includes('city')) {
      db.prepare('ALTER TABLE shops ADD COLUMN city TEXT').run();
    }
    if (!columnNames.includes('region')) {
      db.prepare('ALTER TABLE shops ADD COLUMN region TEXT').run();
    }
    if (!columnNames.includes('country')) {
      db.prepare('ALTER TABLE shops ADD COLUMN country TEXT').run();
    }
    if (!columnNames.includes('profile_image_url')) {
      db.prepare('ALTER TABLE shops ADD COLUMN profile_image_url TEXT').run();
    }
    if (!columnNames.includes('latitude')) {
      db.prepare('ALTER TABLE shops ADD COLUMN latitude REAL').run();
    }
    if (!columnNames.includes('longitude')) {
      db.prepare('ALTER TABLE shops ADD COLUMN longitude REAL').run();
    }
    if (!columnNames.includes('is_open')) {
      db.prepare('ALTER TABLE shops ADD COLUMN is_open INTEGER NOT NULL DEFAULT 1').run();
    }
    if (!columnNames.includes('operating_hours')) {
      db.prepare('ALTER TABLE shops ADD COLUMN operating_hours TEXT').run();
    }
    if (!columnNames.includes('is_premium')) {
      db.prepare('ALTER TABLE shops ADD COLUMN is_premium INTEGER NOT NULL DEFAULT 0').run();
    }
    if (!columnNames.includes('service_badges')) {
      db.prepare('ALTER TABLE shops ADD COLUMN service_badges TEXT').run();
    }
    if (!columnNames.includes('website')) {
      db.prepare('ALTER TABLE shops ADD COLUMN website TEXT').run();
    }
  } catch (migErr) {
    console.error('Migration error:', migErr);
  }

  // Safe migration: allow follows/saved_items to reference Firestore-only shop_id / item_id
  try {
    const followFks = db.prepare('PRAGMA foreign_key_list(follows)').all() as Array<{ table?: string }>;
    if (followFks.some((fk) => fk.table === 'shops')) {
      db.pragma('foreign_keys = OFF');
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
      db.pragma('foreign_keys = ON');
    }

    const savedFks = db.prepare('PRAGMA foreign_key_list(saved_items)').all() as Array<{ table?: string }>;
    if (savedFks.some((fk) => fk.table === 'menu_items')) {
      db.pragma('foreign_keys = OFF');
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
      db.pragma('foreign_keys = ON');
    }
  } catch (fkMigErr) {
    db.pragma('foreign_keys = ON');
    console.error('Social FK migration error:', fkMigErr);
  }

  // Safe migration for menu_items: expand CHECK(menu_type IN (... 'GROCERY')) & add unit_label / stock_status
  try {
    const schemaRow = db
      .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'menu_items'`)
      .get() as { sql?: string } | undefined;
    const menuItemCols = (db.prepare('PRAGMA table_info(menu_items)').all() as any[]).map((c) => c.name);
    const needsCheckUpgrade = Boolean(schemaRow?.sql && !schemaRow.sql.includes("'GROCERY'"));

    if (needsCheckUpgrade) {
      const hasUnitLabel = menuItemCols.includes('unit_label');
      const hasStockStatus = menuItemCols.includes('stock_status');
      const hasImageStoragePath = menuItemCols.includes('image_storage_path');
      const hasExpiresAt = menuItemCols.includes('expires_at');
      db.pragma('foreign_keys = OFF');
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
              ${hasImageStoragePath ? 'image_storage_path' : 'NULL'},
              price, category, menu_type,
              is_vegetarian, is_halal, special_date, available_days,
              ${hasUnitLabel ? 'unit_label' : 'NULL'},
              ${hasStockStatus ? 'stock_status' : 'NULL'},
              created_at,
              ${hasExpiresAt ? 'expires_at' : 'NULL'}
            FROM menu_items;
          `);
          db.exec(`DROP TABLE menu_items;`);
          db.exec(`ALTER TABLE menu_items_new RENAME TO menu_items;`);
        });
        migrateMenuItemsTx();
      } finally {
        db.pragma('foreign_keys = ON');
      }
    } else {
      if (!menuItemCols.includes('unit_label')) {
        db.prepare('ALTER TABLE menu_items ADD COLUMN unit_label TEXT').run();
      }
      if (!menuItemCols.includes('stock_status')) {
        db.prepare('ALTER TABLE menu_items ADD COLUMN stock_status TEXT').run();
      }
      if (!menuItemCols.includes('image_storage_path')) {
        db.prepare('ALTER TABLE menu_items ADD COLUMN image_storage_path TEXT').run();
      }
      if (!menuItemCols.includes('expires_at')) {
        db.prepare('ALTER TABLE menu_items ADD COLUMN expires_at TEXT').run();
      }
    }

    // Backfill expires_at for legacy WEEKLY menu items that lack it
    const legacyWeeklyRows = db
      .prepare(
        `SELECT id, created_at FROM menu_items WHERE menu_type = 'WEEKLY' AND (expires_at IS NULL OR expires_at = '')`
      )
      .all() as Array<{ id: string; created_at: string }>;
    if (legacyWeeklyRows.length > 0) {
      const updateExpiryStmt = db.prepare(`UPDATE menu_items SET expires_at = ? WHERE id = ?`);
      const backfillTx = db.transaction(() => {
        for (const row of legacyWeeklyRows) {
          const parsed = Date.parse(row.created_at);
          const baseMs = Number.isFinite(parsed) ? parsed : Date.now();
          const expIso = new Date(baseMs + 48 * 60 * 60 * 1000).toISOString();
          updateExpiryStmt.run(expIso, row.id);
        }
      });
      backfillTx();
    }
  } catch (menuMigErr) {
    console.error('menu_items migration error:', menuMigErr);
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
    console.error('Failed to purge legacy mock seed rows:', err);
  }
}

export function getExpiredDailySpecialPostsFromDb(nowIso: string): Array<{
  id: string;
  image: string | null;
  image_storage_path: string | null;
}> {
  try {
    return db
      .prepare(
        `SELECT id, image, image_storage_path FROM daily_special_posts WHERE expires_at <= ?`
      )
      .all(nowIso) as Array<{
      id: string;
      image: string | null;
      image_storage_path: string | null;
    }>;
  } catch {
    return [];
  }
}

export function deleteDailySpecialPostFromDb(id: string): void {
  db.prepare(`DELETE FROM daily_special_posts WHERE id = ?`).run(id);
}

export function getExpiredWeeklyMenuItemsFromDb(
  nowIso: string,
  cutoff48hIso: string
): Array<{
  id: string;
  image: string | null;
  image_storage_path: string | null;
}> {
  try {
    return db
      .prepare(
        `SELECT id, image, image_storage_path
         FROM menu_items
         WHERE menu_type = 'WEEKLY'
           AND (
             (expires_at IS NOT NULL AND expires_at != '' AND expires_at <= ?)
             OR ((expires_at IS NULL OR expires_at = '') AND created_at <= ?)
           )`
      )
      .all(nowIso, cutoff48hIso) as Array<{
      id: string;
      image: string | null;
      image_storage_path: string | null;
    }>;
  } catch {
    return [];
  }
}

export function deleteMenuItemCascadeFromDb(id: string): void {
  const tx = db.transaction(() => {
    db.prepare(`DELETE FROM saved_items WHERE item_id = ?`).run(id);
    db.prepare(`DELETE FROM menu_items WHERE id = ?`).run(id);
  });
  tx();
}

export function isMediaTargetStillReferencedInDb(targetUrlOrPath: string): boolean {
  if (!targetUrlOrPath) return false;
  try {
    const inMenu = db
      .prepare(
        `SELECT 1 FROM menu_items WHERE image = ? OR image_storage_path = ? LIMIT 1`
      )
      .get(targetUrlOrPath, targetUrlOrPath);
    if (inMenu) return true;
    const inSpecials = db
      .prepare(
        `SELECT 1 FROM daily_special_posts WHERE image = ? OR image_storage_path = ? LIMIT 1`
      )
      .get(targetUrlOrPath, targetUrlOrPath);
    if (inSpecials) return true;
    const inShops = db
      .prepare(
        `SELECT 1 FROM shops WHERE cover_image = ? OR avatar_image = ? OR profile_image_url = ? LIMIT 1`
      )
      .get(targetUrlOrPath, targetUrlOrPath, targetUrlOrPath);
    return Boolean(inShops);
  } catch {
    return false;
  }
}

export function deleteShopAccountCascadeFromDb(params: {
  shopId?: string | null;
  ownerIds?: Array<string | null | undefined>;
  deleteOwnerUser?: boolean;
}): void {
  const cleanShopId = typeof params.shopId === 'string' && params.shopId.trim() ? params.shopId.trim() : null;
  const cleanOwnerIds = Array.from(
    new Set(
      (params.ownerIds || [])
        .filter((id): id is string => typeof id === 'string' && Boolean(id.trim()))
        .map((id) => id.trim())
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
        const remainingShop = db
          .prepare(`SELECT id FROM shops WHERE owner_id = ? LIMIT 1`)
          .get(ownerId) as { id: string } | undefined;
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


