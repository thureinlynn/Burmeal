import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import {
  db,
  initDb,
  getExpiredDailySpecialPostsFromDb,
  deleteDailySpecialPostFromDb,
  getExpiredWeeklyMenuItemsFromDb,
  deleteMenuItemCascadeFromDb,
  deleteShopAccountCascadeFromDb,
  isMediaTargetStillReferencedInDb,
} from './src/server/db.js';
import {
  syncShopToFirestore,
  syncMenuItemToFirestore,
  getMenuItemFromFirestore,
  getMenuItemsByIdsFromFirestore,
  getShopsByIdsFromFirestore,
  getFollowedShopIdsFromFirestore,
  getSavedItemIdsFromFirestore,
  deleteMenuItemFromFirestore,
  syncDailySpecialToFirestore,
  deleteDailySpecialFromFirestore,
  deleteShopCascadeFromFirestore,
  syncUserToFirestore,
  syncFollowToFirestore,
  syncSavedItemToFirestore,
  adjustShopItemCountInFirestore,
  getShopByIdFromFirestore,
  getShopItemsFromFirestore,
} from './src/server/firestoreSync.js';
import {
  AssistantMenuItemSnapshot,
  AssistantShopSnapshot,
  InlineVisionImage,
  runShopAssistantTurn,
} from './src/server/shopAssistant.js';
import {
  AssistantActionCard,
  MAX_BULK_UPDATE_ITEMS,
  computeBulkPriceValue,
  computeShopInsights,
  isTrustedSupabaseAssetUrl,
  matchShopMenuItemByNameOrId,
  shouldExecuteDelete,
  validateShopAssistantImageUrl,
} from './src/utils/shopAssistantHelpers.js';
import {
  looksLikeJwt,
  verifyFirebaseIdToken,
} from './src/server/firebaseAuthVerify.js';
import {
  buildAssistantMenuUploadPath,
  normalizeSupabaseOriginUrl,
  parseAssistantBase64Image,
} from './src/server/assistantUploadHelpers.js';
import { runPublicHelpTurn } from './src/server/publicHelpAssistant.js';
import {
  PUBLIC_HELP_RATE_LIMIT_MAX,
  PUBLIC_HELP_RATE_LIMIT_WINDOW_MS,
  PublicDishSuggestion,
  PublicShopSuggestion,
  createSlidingWindowRateLimiter,
  filterAndRankPublicDishes,
  filterAndRankPublicShops,
} from './src/utils/publicHelpHelpers.js';
import {
  buildSupabaseDailySpecialPath,
  computeDailySpecialExpiry,
  isDailySpecialExpired,
  validateDailySpecialInput,
} from './src/utils/dailySpecialHelpers.js';
import {
  WEEKLY_MENU_TTL_MS,
  collectMenuItemMediaTargets,
  computeWeeklyMenuExpiry,
  isWeeklyMenuItemExpired,
  resolveMenuItemExpiryOnUpdate,
} from './src/utils/weeklyMenuHelpers.js';
import {
  buildSupabaseCoverPath,
  buildSupabaseMenuItemPath,
  buildSupabaseProfilePath,
  extractDeletableSupabasePath,
  isPublicHttpUrl,
  isSupabaseStorageUrl,
  normalizeExternalImageUrl,
  resolveImageMimeType,
} from './src/utils/shopLocationHelpers.js';
import { collectDeletableShopMediaPaths } from './src/utils/shopAccountDeletionHelpers.js';
import {
  isLimitedMenuType,
  validateMenuItemLimit,
} from './src/utils/menuLimitHelpers.js';
import {
  normalizeShopServiceBadges,
  serializeShopServiceBadges,
} from './src/utils/shopServiceBadges.js';
import { searchMenuItems } from './src/utils/smartSearch.js';
import { CLEANUP_MIN_INTERVAL_MS, shouldRunThrottledTask } from './src/utils/performanceHelpers.js';
import { resolveRequestOrigin, rewriteHtmlShareMetaForOrigin } from './src/utils/seoMetaHelpers.js';

initDb();

const SUPABASE_URL =
  normalizeSupabaseOriginUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL) ||
  'https://oiyejybkorjvxsispjkg.supabase.co';
const SUPABASE_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_SC_QZXfTRt-ifQ1DCyT2TQ_hXsQe32t'
)
  .trim()
  .replace(/^['"]|['"]$/g, '');
const SHOP_PROFILES_BUCKET = 'shop-profiles';

const serverSupabase =
  SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

let lastServerUploadTs = 0;
function nextServerUploadTs(): number {
  const now = Date.now();
  lastServerUploadTs = now > lastServerUploadTs ? now : lastServerUploadTs + 1;
  return lastServerUploadTs;
}

function isUnsafeMirrorHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.localhost')
  ) {
    return true;
  }
  if (lower === '::1' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
    return true;
  }
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }
  return false;
}

async function mirrorRemoteImageUrlToSupabase(
  rawUrl: string | null | undefined,
  kind: 'menu-item' | 'profile' | 'cover' | 'daily-special',
  scopeId: string
): Promise<{ publicUrl: string; storagePath: string } | null> {
  if (!serverSupabase) return null;
  const cleanUrl = normalizeExternalImageUrl(rawUrl);
  if (!cleanUrl || !isPublicHttpUrl(cleanUrl)) return null;
  if (isSupabaseStorageUrl(cleanUrl, SHOP_PROFILES_BUCKET)) return null;
  if (cleanUrl.includes('api.dicebear.com')) return null;

  let parsed: URL;
  try {
    parsed = new URL(cleanUrl);
  } catch {
    return null;
  }
  if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || isUnsafeMirrorHost(parsed.hostname)) {
    return null;
  }

  try {
    const response = await fetch(cleanUrl, {
      redirect: 'follow',
      signal: AbortSignal.timeout(5000),
      headers: {
        'User-Agent': 'BurMealImageSync/1.0',
        Accept: 'image/*,*/*;q=0.8',
      },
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

    const rawMime = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (rawMime && !rawMime.startsWith('image/')) {
      return null;
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    const maxBytes = kind === 'menu-item' ? 1.5 * 1024 * 1024 : 5 * 1024 * 1024;
    if (buffer.byteLength <= 0 || buffer.byteLength > 5 * 1024 * 1024 || (kind === 'menu-item' && buffer.byteLength > maxBytes)) {
      return null;
    }

    const urlFileName = path.basename(parsed.pathname || '') || 'image.jpg';
    const contentType = resolveImageMimeType(urlFileName, rawMime || 'image/jpeg');
    const ts = nextServerUploadTs();
    const storagePath =
      kind === 'profile'
        ? buildSupabaseProfilePath(scopeId, urlFileName, ts, contentType)
        : kind === 'cover'
        ? buildSupabaseCoverPath(scopeId, urlFileName, ts, contentType)
        : kind === 'daily-special'
        ? buildSupabaseDailySpecialPath(scopeId, urlFileName, ts, contentType)
        : buildSupabaseMenuItemPath(scopeId, urlFileName, ts, contentType);

    const { error: uploadError } = await serverSupabase.storage
      .from(SHOP_PROFILES_BUCKET)
      .upload(storagePath, buffer, {
        cacheControl: '3600',
        upsert: false,
        contentType,
      });
    if (uploadError) {
      console.warn('Server Supabase mirror upload notice:', uploadError.message);
      return null;
    }

    const { data } = serverSupabase.storage.from(SHOP_PROFILES_BUCKET).getPublicUrl(storagePath);
    if (!data?.publicUrl) return null;
    return { publicUrl: data.publicUrl, storagePath };
  } catch {
    return null;
  }
}

async function removeServerSupabaseImages(urlsOrPaths: Array<string | null | undefined>): Promise<number> {
  if (!serverSupabase) return 0;
  const paths = Array.from(
    new Set(
      urlsOrPaths
        .map((v) => extractDeletableSupabasePath(v, SHOP_PROFILES_BUCKET))
        .filter((p): p is string => Boolean(p))
    )
  );
  if (paths.length === 0) return 0;
  try {
    const { data, error } = await serverSupabase.storage.from(SHOP_PROFILES_BUCKET).remove(paths);
    if (error) {
      console.warn('Server Supabase storage cleanup notice:', error.message);
      return 0;
    }
    return Array.isArray(data) ? data.length : 0;
  } catch (err) {
    console.warn('Server Supabase storage cleanup notice:', err);
    return 0;
  }
}

async function removeUnreferencedServerSupabaseImages(
  urlsOrPaths: Array<string | null | undefined>
): Promise<number> {
  const unreferenced = urlsOrPaths.filter((target): target is string => {
    if (!target || typeof target !== 'string') return false;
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
    const nowIso = new Date().toISOString();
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
    console.warn('cleanupExpiredDailySpecials notice:', err);
  }
}

let activeWeeklyCleanupPromise: Promise<void> | null = null;
async function cleanupExpiredWeeklyMenuItems() {
  if (activeWeeklyCleanupPromise) return activeWeeklyCleanupPromise;
  activeWeeklyCleanupPromise = (async () => {
    try {
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const cutoff48hIso = new Date(nowMs - WEEKLY_MENU_TTL_MS).toISOString();
      const expired = getExpiredWeeklyMenuItemsFromDb(nowIso, cutoff48hIso);
      if (expired.length === 0) return;

      const mediaTargets: string[] = [];
      for (const row of expired) {
        deleteMenuItemCascadeFromDb(row.id);
        mediaTargets.push(...collectMenuItemMediaTargets(row));
      }

      await Promise.all([
        removeUnreferencedServerSupabaseImages(mediaTargets),
        ...expired.map((row) => deleteMenuItemFromFirestore(row.id)),
      ]);
    } catch (err) {
      console.warn('cleanupExpiredWeeklyMenuItems notice:', err);
    } finally {
      activeWeeklyCleanupPromise = null;
    }
  })();
  return activeWeeklyCleanupPromise;
}

let lastDailyCleanupRunMs = 0;
let lastWeeklyCleanupRunMs = 0;

function triggerDailySpecialCleanupBackground(force = false): void {
  const nowMs = Date.now();
  if (!force && !shouldRunThrottledTask(lastDailyCleanupRunMs, nowMs, CLEANUP_MIN_INTERVAL_MS)) {
    return;
  }
  lastDailyCleanupRunMs = nowMs;
  void cleanupExpiredDailySpecials();
}

function triggerWeeklyMenuCleanupBackground(force = false): void {
  const nowMs = Date.now();
  if (!force && !shouldRunThrottledTask(lastWeeklyCleanupRunMs, nowMs, CLEANUP_MIN_INTERVAL_MS)) {
    return;
  }
  lastWeeklyCleanupRunMs = nowMs;
  void cleanupExpiredWeeklyMenuItems();
}

// Initial cleanup is scheduled after HTTP server startup so port 3000 binds immediately.

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

// Helper to authenticate request token
function getAuthenticatedUser(req: Request) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.substring(7);
  const session = db.prepare(`
    SELECT s.token, u.id, u.email, u.name, u.role, u.avatar_url, s.expires_at
    FROM sessions s
    JOIN users u ON s.user_id = u.id
    WHERE s.token = ?
  `).get(token) as any;

  if (!session) return null;
  if (new Date(session.expires_at) < new Date()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  return {
    id: session.id,
    email: session.email,
    name: session.name,
    role: session.role,
    avatarUrl: session.avatar_url,
  };
}

// ---------------- API ROUTES ----------------

// 1. Auth: Sign Up
app.post('/api/auth/register', (req: Request, res: Response) => {
  try {
    const { email, password, name, role, shopName, cuisineType, locationArea } = req.body;
    if (!email || !password || !name) {
      return res.status(400).json({ error: 'Email, password, and name are required.' });
    }

    const assignedRole = role === 'SHOP_OWNER' ? 'SHOP_OWNER' : 'CUSTOMER';

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(400).json({ error: 'An account with this email already exists.' });
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(password, salt);
    const userId = 'usr_' + crypto.randomUUID().slice(0, 8);
    const now = new Date().toISOString();
    const avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`;

    db.prepare(`
      INSERT INTO users (id, email, password_hash, name, role, avatar_url, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(userId, email, passwordHash, name, assignedRole, avatarUrl, now);

    // If registering as a Shop Owner, create initial shop profile
    let createdShopId: string | null = null;
    if (assignedRole === 'SHOP_OWNER') {
      const { address, city, region, country } = req.body;
      createdShopId = 'shop_' + crypto.randomUUID().slice(0, 8);
      db.prepare(`
        INSERT INTO shops (id, owner_id, name, bio, cover_image, avatar_image, status, cuisine_type, location_area, address, city, region, country, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        createdShopId,
        userId,
        shopName || `${name}'s Kitchen`,
        'Welcome to our kitchen! We specialize in traditional family recipes and daily specials.',
        '/src/assets/images/burmeal_hero_spread_1793906769541.jpg',
        avatarUrl,
        'APPROVED', // Available immediately for real users
        cuisineType || 'Burmese Cuisine',
        locationArea || (city ? `${city}, ${country || 'Myanmar'}` : 'Downtown Heritage District'),
        address || 'Main Road',
        city || 'Yangon',
        region || 'Yangon Region',
        country || 'Myanmar',
        now
      );
    }

    // Create session token
    const token = 'tok_' + crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(); // 30 days
    db.prepare(`
      INSERT INTO sessions (token, user_id, expires_at)
      VALUES (?, ?, ?)
    `).run(token, userId, expiresAt);

    // Sync newly registered user to Firestore
    syncUserToFirestore({
      id: userId,
      email,
      name,
      role: assignedRole,
      avatarUrl,
      createdAt: now,
    });

    if (createdShopId) {
      const shopRow = db.prepare('SELECT * FROM shops WHERE id = ?').get(createdShopId);
      if (shopRow) syncShopToFirestore(shopRow);
    }

    return res.json({
      user: {
        id: userId,
        email,
        name,
        role: assignedRole,
        avatarUrl,
      },
      shopId: createdShopId,
      token,
    });
  } catch (err: any) {
    console.error('Registration error:', err);
    return res.status(500).json({ error: 'Server error during registration.' });
  }
});

// 2. Auth: Sign In
app.post('/api/auth/login', (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required.' });
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as any;
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const matches = bcrypt.compareSync(password, user.password_hash);
    if (!matches) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // Check if shop owner has shop
    let shopId: string | null = null;
    if (user.role === 'SHOP_OWNER') {
      const shop = db.prepare('SELECT id FROM shops WHERE owner_id = ?').get(user.id) as any;
      if (shop) shopId = shop.id;
    }

    const token = 'tok_' + crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare(`
      INSERT INTO sessions (token, user_id, expires_at)
      VALUES (?, ?, ?)
    `).run(token, user.id, expiresAt);

    // Sync logged in user profile to Firestore
    syncUserToFirestore({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      avatarUrl: user.avatar_url,
      createdAt: user.created_at,
    });

    return res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        avatarUrl: user.avatar_url,
      },
      shopId,
      token,
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Server error during login.' });
  }
});

// 2b. Auth: Firebase Login (Google for User/Customer only)
app.post('/api/auth/firebase-login', (req: Request, res: Response) => {
  try {
    const { uid, email, name, avatarUrl, provider } = req.body;
    if (!uid) {
      return res.status(400).json({ error: 'Firebase UID required' });
    }

    // Check if user already exists
    let user = db.prepare('SELECT * FROM users WHERE id = ? OR (email = ? AND email != "")').get(uid, email || '') as any;
    const now = new Date().toISOString();

    if (!user) {
      // Create user with strict CUSTOMER role (not Shop)
      const cleanEmail = email || `${uid}@customer.burmeal.com`;
      const cleanName = name || 'Google Customer';
      const dummyHash = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 10);
      db.prepare(`
        INSERT INTO users (id, email, password_hash, name, role, avatar_url, created_at)
        VALUES (?, ?, ?, ?, 'CUSTOMER', ?, ?)
      `).run(uid, cleanEmail, dummyHash, cleanName, avatarUrl || null, now);

      user = {
        id: uid,
        email: cleanEmail,
        name: cleanName,
        role: 'CUSTOMER',
        avatar_url: avatarUrl,
      };
    }

    const token = 'tok_' + crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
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
    });

    let shopId: string | null = null;
    if (user.role === 'SHOP_OWNER') {
      const shop = db.prepare('SELECT id FROM shops WHERE owner_id = ?').get(user.id) as any;
      if (shop) shopId = shop.id;
    }

    return res.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        avatarUrl: user.avatar_url,
      },
      token,
      shopId,
    });
  } catch (err) {
    console.error('Firebase login error:', err);
    return res.status(500).json({ error: 'Failed to process Firebase login' });
  }
});

// 2c. Auth: Sync Firebase User & Shop Owner Profile to SQLite session
app.post('/api/auth/firebase-sync', (req: Request, res: Response) => {
  try {
    const { user: incomingUser, shop: incomingShop } = req.body;
    if (!incomingUser?.id) {
      return res.status(400).json({ error: 'User ID required' });
    }

    const now = new Date().toISOString();
    const cleanEmail = (incomingUser.email || `${incomingUser.id}@user.burmeal.com`).trim();
    const cleanName = (incomingUser.name || cleanEmail.split('@')[0] || 'User').trim();
    const role = incomingUser.role === 'SHOP_OWNER' ? 'SHOP_OWNER' : incomingUser.role === 'ADMIN' ? 'ADMIN' : 'CUSTOMER';

    const existingById = db.prepare('SELECT * FROM users WHERE id = ?').get(incomingUser.id) as any;
    const existingByEmail = !existingById
      ? (db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(cleanEmail) as any)
      : null;
    const existing = existingById || existingByEmail;

    let effectiveUserId = incomingUser.id;
    if (!existing) {
      const dummyHash = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 10);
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
        const emailCollision = cleanEmail
          ? (db
              .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ? AND id != ?')
              .get(cleanEmail, oldUserId, incomingUser.id) as any)
          : null;
        const nextEmail = !emailCollision && cleanEmail ? cleanEmail : existingByEmail.email;
        const nextRole =
          role === 'SHOP_OWNER' || existingByEmail.role === 'SHOP_OWNER' ? 'SHOP_OWNER' : role;
        const migrateUserId = db.transaction(() => {
          db.pragma('foreign_keys = OFF');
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
            db.prepare('UPDATE sessions SET user_id = ? WHERE user_id = ?').run(incomingUser.id, oldUserId);
            db.prepare('UPDATE shops SET owner_id = ? WHERE owner_id = ?').run(incomingUser.id, oldUserId);
            db.prepare('UPDATE OR IGNORE follows SET customer_id = ? WHERE customer_id = ?').run(
              incomingUser.id,
              oldUserId
            );
            db.prepare('DELETE FROM follows WHERE customer_id = ?').run(oldUserId);
            db.prepare('UPDATE OR IGNORE saved_items SET customer_id = ? WHERE customer_id = ?').run(
              incomingUser.id,
              oldUserId
            );
            db.prepare('DELETE FROM saved_items WHERE customer_id = ?').run(oldUserId);
          } finally {
            db.pragma('foreign_keys = ON');
          }
        });
        migrateUserId();
        effectiveUserId = incomingUser.id;
      } else {
        effectiveUserId = existing.id;
        const emailCollision = cleanEmail
          ? (db
              .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?')
              .get(cleanEmail, effectiveUserId) as any)
          : null;
        const nextEmail = !emailCollision && cleanEmail ? cleanEmail : existing.email;
        db.prepare(`
          UPDATE users SET email = ?, name = ?, role = ?, avatar_url = ?
          WHERE id = ?
        `).run(
          nextEmail,
          cleanName || existing.name,
          role === 'SHOP_OWNER' || existing.role === 'SHOP_OWNER' ? 'SHOP_OWNER' : role,
          incomingUser.avatarUrl || existing.avatar_url,
          effectiveUserId
        );
      }
    }

    let syncedShopId: string | null = null;
    if (incomingShop && incomingShop.id) {
      const existingShop = db.prepare('SELECT * FROM shops WHERE id = ?').get(incomingShop.id) as any;
      const lat = typeof incomingShop.latitude === 'number' && Number.isFinite(incomingShop.latitude) ? incomingShop.latitude : null;
      const lng = typeof incomingShop.longitude === 'number' && Number.isFinite(incomingShop.longitude) ? incomingShop.longitude : null;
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
          incomingShop.bio || '',
          incomingShop.coverImage || '/src/assets/images/burmeal_hero_spread_1793906769541.jpg',
          incomingShop.avatarImage || '',
          incomingShop.profileImageUrl || '',
          incomingShop.status || 'APPROVED',
          incomingShop.cuisineType || 'Burmese Cuisine',
          incomingShop.locationArea || 'Downtown',
          incomingShop.address || '',
          incomingShop.city || 'Yangon',
          incomingShop.region || 'Yangon Region',
          incomingShop.country || 'Myanmar',
          lat,
          lng,
          incomingShop.facebookUrl || '',
          incomingShop.website || '',
          incomingShop.whatsappPhone || '',
          incomingShop.viberPhone || '',
          incomingShop.lineId || '',
          incomingShop.phoneNumber || '',
          isOpenInt,
          isPremiumInt,
          incomingShop.operatingHours || '8:00 AM - 8:00 PM',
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
          incomingShop.bio !== undefined ? incomingShop.bio : existingShop.bio,
          incomingShop.coverImage !== undefined ? incomingShop.coverImage : existingShop.cover_image,
          incomingShop.avatarImage !== undefined ? incomingShop.avatarImage : existingShop.avatar_image,
          incomingShop.profileImageUrl !== undefined ? incomingShop.profileImageUrl : existingShop.profile_image_url,
          incomingShop.status || existingShop.status,
          incomingShop.cuisineType || existingShop.cuisine_type,
          incomingShop.locationArea !== undefined ? incomingShop.locationArea : existingShop.location_area,
          incomingShop.address !== undefined ? incomingShop.address : existingShop.address,
          incomingShop.city !== undefined ? incomingShop.city : existingShop.city,
          incomingShop.region !== undefined ? incomingShop.region : existingShop.region,
          incomingShop.country !== undefined ? incomingShop.country : existingShop.country,
          lat !== null ? lat : existingShop.latitude,
          lng !== null ? lng : existingShop.longitude,
          incomingShop.facebookUrl !== undefined ? incomingShop.facebookUrl : existingShop.facebook_url,
          incomingShop.website !== undefined ? incomingShop.website : existingShop.website,
          incomingShop.whatsappPhone !== undefined ? incomingShop.whatsappPhone : existingShop.whatsapp_phone,
          incomingShop.viberPhone !== undefined ? incomingShop.viberPhone : existingShop.viber_phone,
          incomingShop.lineId !== undefined ? incomingShop.lineId : existingShop.line_id,
          incomingShop.phoneNumber !== undefined ? incomingShop.phoneNumber : existingShop.phone_number,
          incomingShop.isOpen !== undefined ? isOpenInt : existingShop.is_open,
          incomingShop.isPremium !== undefined ? isPremiumInt : (existingShop.is_premium ?? 0),
          incomingShop.operatingHours !== undefined ? incomingShop.operatingHours : existingShop.operating_hours,
          incomingShop.serviceBadges !== undefined
            ? serializeShopServiceBadges(incomingShop.serviceBadges)
            : (existingShop.service_badges ?? '[]'),
          incomingShop.id
        );
      }
      syncedShopId = incomingShop.id;
    } else if (role === 'SHOP_OWNER') {
      const shop = db.prepare('SELECT id FROM shops WHERE owner_id = ?').get(effectiveUserId) as any;
      if (shop) syncedShopId = shop.id;
    }

    const token = 'tok_' + crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare(`
      INSERT INTO sessions (token, user_id, expires_at)
      VALUES (?, ?, ?)
    `).run(token, effectiveUserId, expiresAt);

    return res.json({
      success: true,
      token,
      shopId: syncedShopId,
    });
  } catch (err) {
    console.error('Firebase sync error:', err);
    return res.status(500).json({ error: 'Failed to sync Firebase account' });
  }
});

// 3. Auth: Current Session
app.get('/api/auth/me', (req: Request, res: Response) => {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  let shopId: string | null = null;
  if (user.role === 'SHOP_OWNER') {
    const shop = db.prepare('SELECT id FROM shops WHERE owner_id = ?').get(user.id) as any;
    if (shop) shopId = shop.id;
  }

  return res.json({ user, shopId });
});

// 4. Auth: Sign Out
app.post('/api/auth/logout', (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  return res.json({ success: true });
});

// 4b. Auth: Update User Profile Display Name
app.patch('/api/auth/profile', (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const rawName = typeof req.body?.name === 'string' ? req.body.name : '';
    const trimmedName = rawName.trim().replace(/\s+/g, ' ');
    if (!trimmedName) {
      return res.status(400).json({ error: 'Display name cannot be empty.' });
    }
    if (trimmedName.length < 2) {
      return res.status(400).json({ error: 'Display name must be at least 2 characters.' });
    }
    if (trimmedName.length > 60) {
      return res.status(400).json({ error: 'Display name must be 60 characters or fewer.' });
    }

    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(trimmedName, user.id);

    const updatedUser = {
      ...user,
      name: trimmedName,
    };

    syncUserToFirestore(updatedUser);

    return res.json({ success: true, user: updatedUser });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Server error while updating profile.' });
  }
});

// 5. Auth: Change Password
app.post('/api/auth/change-password', (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;
    if (!token) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new passwords are required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    const session = db.prepare('SELECT user_id FROM sessions WHERE token = ? AND expires_at > datetime("now")').get(token) as any;
    if (!session) {
      return res.status(401).json({ error: 'Invalid or expired session.' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id) as any;
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const matches = bcrypt.compareSync(currentPassword, user.password_hash);
    if (!matches) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const salt = bcrypt.genSaltSync(10);
    const newHash = bcrypt.hashSync(newPassword, salt);

    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, user.id);

    return res.json({ success: true });
  } catch (err) {
    console.error('Change password error:', err);
    return res.status(500).json({ error: 'Server error during password update.' });
  }
});

// 5. Auth: Change Password
app.post('/api/auth/change-password', (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;
    if (!token) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new passwords are required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }

    const session = db.prepare('SELECT user_id FROM sessions WHERE token = ? AND expires_at > datetime("now")').get(token) as any;
    if (!session) {
      return res.status(401).json({ error: 'Invalid or expired session.' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id) as any;
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const matches = bcrypt.compareSync(currentPassword, user.password_hash);
    if (!matches) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const salt = bcrypt.genSaltSync(10);
    const newHash = bcrypt.hashSync(newPassword, salt);

    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, user.id);

    return res.json({ success: true });
  } catch (err) {
    console.error('Change password error:', err);
    return res.status(500).json({ error: 'Server error during password update.' });
  }
});

const REGION_PREFIX_TO_COUNTRY: Record<string, string> = {
  'MM': 'Myanmar',
  'TH': 'Thailand',
  'SG': 'Singapore',
  'MY': 'Malaysia',
  'JP': 'Japan',
  'US': 'United States',
  'EU': 'European Union',
  'GB': 'United Kingdom',
  'KR': 'South Korea',
  'AU': 'Australia',
  'AE': 'UAE',
  'VN': 'Vietnam',
};

function getCountryFromRegionId(regionId?: string): string | undefined {
  if (!regionId) return undefined;
  const prefix = regionId.split('-')[0]?.toUpperCase();
  return REGION_PREFIX_TO_COUNTRY[prefix];
}

function buildRegionSqlClause(regionId?: string, country?: string): string {
  let effectiveCountry = country;
  if (!effectiveCountry && regionId) {
    effectiveCountry = getCountryFromRegionId(regionId);
  }

  let clause = '';
  if (effectiveCountry) {
    if (effectiveCountry.toLowerCase() === 'european union') {
      clause += ` AND (LOWER(s.country) IN ('european union', 'germany', 'france', 'netherlands', 'italy', 'spain', 'sweden', 'belgium', 'europe'))`;
    } else if (
      effectiveCountry.toLowerCase() === 'uae' ||
      effectiveCountry.toLowerCase() === 'united arab emirates'
    ) {
      clause += ` AND LOWER(s.country) IN ('uae', 'united arab emirates', 'ae')`;
    } else {
      const cleanCountry = effectiveCountry.replace(/'/g, "''");
      clause += ` AND LOWER(s.country) = LOWER('${cleanCountry}')`;
    }
  }

  if (regionId && !regionId.endsWith('-ALL')) {
    const r = regionId.toUpperCase();
    if (r === 'MM-YGN') clause += ` AND (LOWER(s.region) LIKE '%yangon%' OR LOWER(s.city) LIKE '%yangon%')`;
    else if (r === 'MM-MDY') clause += ` AND (LOWER(s.region) LIKE '%mandalay%' OR LOWER(s.city) LIKE '%mandalay%')`;
    else if (r === 'MM-SHN') clause += ` AND (LOWER(s.region) LIKE '%shan%' OR LOWER(s.city) LIKE '%taunggyi%' OR LOWER(s.city) LIKE '%nyaungshwe%' OR LOWER(s.location_area) LIKE '%inle%')`;
    else if (r === 'MM-BGO') clause += ` AND (LOWER(s.region) LIKE '%bago%' OR LOWER(s.city) LIKE '%bago%')`;
    else if (r === 'MM-AYY') clause += ` AND (LOWER(s.region) LIKE '%ayeyarwady%' OR LOWER(s.city) LIKE '%pathein%')`;
    else if (r === 'MM-MON') clause += ` AND (LOWER(s.region) LIKE '%mon%' OR LOWER(s.city) LIKE '%mawlamyine%')`;
    else if (r === 'MM-KRN') clause += ` AND (LOWER(s.region) LIKE '%kayin%' OR LOWER(s.city) LIKE '%hpa-an%')`;
    else if (r === 'TH-BKK') clause += ` AND (LOWER(s.region) LIKE '%bangkok%' OR LOWER(s.city) LIKE '%bangkok%')`;
    else if (r === 'TH-CNX') clause += ` AND (LOWER(s.region) LIKE '%chiang mai%' OR LOWER(s.city) LIKE '%chiang mai%')`;
    else if (r === 'TH-MSOT') clause += ` AND (LOWER(s.region) LIKE '%mae sot%' OR LOWER(s.city) LIKE '%mae sot%')`;
    else if (r === 'US-SF') clause += ` AND (LOWER(s.city) LIKE '%san francisco%' OR LOWER(s.city) LIKE '%oakland%' OR LOWER(s.city) LIKE '%fremont%' OR LOWER(s.city) LIKE '%berkeley%' OR LOWER(s.city) LIKE '%san jose%')`;
    else if (r === 'US-LA') clause += ` AND (LOWER(s.city) LIKE '%los angeles%' OR LOWER(s.location_area) LIKE '%alhambra%' OR LOWER(s.location_area) LIKE '%silver lake%')`;
    else if (r === 'US-NYC') clause += ` AND (LOWER(s.city) LIKE '%new york%' OR LOWER(s.location_area) LIKE '%queens%' OR LOWER(s.location_area) LIKE '%elmhurst%' OR LOWER(s.location_area) LIKE '%brooklyn%')`;
    else if (r === 'US-FW') clause += ` AND (LOWER(s.city) LIKE '%fort wayne%' OR LOWER(s.city) LIKE '%indianapolis%' OR LOWER(s.region) LIKE '%indiana%' OR LOWER(s.location_area) LIKE '%fort wayne%')`;
    else if (r === 'EU-DE') clause += ` AND (LOWER(s.country) = 'germany' OR LOWER(s.city) LIKE '%berlin%' OR LOWER(s.city) LIKE '%munich%')`;
    else if (r === 'EU-FR') clause += ` AND (LOWER(s.country) = 'france' OR LOWER(s.city) LIKE '%paris%')`;
    else if (r === 'EU-NL') clause += ` AND (LOWER(s.country) = 'netherlands' OR LOWER(s.city) LIKE '%amsterdam%')`;
    else if (r === 'GB-LDN') clause += ` AND (LOWER(s.city) LIKE '%london%' OR LOWER(s.location_area) LIKE '%soho%' OR LOWER(s.location_area) LIKE '%camden%')`;
    else if (r === 'GB-MAN') clause += ` AND (LOWER(s.city) LIKE '%manchester%')`;
    else if (r === 'JP-TYO') clause += ` AND (LOWER(s.city) LIKE '%tokyo%' OR LOWER(s.location_area) LIKE '%takadanobaba%' OR LOWER(s.location_area) LIKE '%shinjuku%')`;
    else if (r === 'AU-SYD') clause += ` AND (LOWER(s.city) LIKE '%sydney%' OR LOWER(s.location_area) LIKE '%cabramatta%')`;
    else if (r === 'AU-MEL') clause += ` AND (LOWER(s.city) LIKE '%melbourne%' OR LOWER(s.location_area) LIKE '%richmond%')`;
    else if (r === 'KR-SEL') clause += ` AND (LOWER(s.city) LIKE '%seoul%' OR LOWER(s.location_area) LIKE '%itaewon%' OR LOWER(s.location_area) LIKE '%hongdae%')`;
    else if (r === 'KR-INC') clause += ` AND (LOWER(s.city) LIKE '%incheon%' OR LOWER(s.location_area) LIKE '%bupyeong%')`;
    else if (r === 'AE-DXB') clause += ` AND (LOWER(s.region) LIKE '%dubai%' OR LOWER(s.city) LIKE '%dubai%' OR LOWER(s.location_area) LIKE '%deira%' OR LOWER(s.location_area) LIKE '%satwa%')`;
    else if (r === 'AE-AUH') clause += ` AND (LOWER(s.region) LIKE '%abu dhabi%' OR LOWER(s.city) LIKE '%abu dhabi%' OR LOWER(s.location_area) LIKE '%mussafah%')`;
    else if (r === 'AE-SHJ') clause += ` AND (LOWER(s.region) LIKE '%sharjah%' OR LOWER(s.city) LIKE '%sharjah%')`;
    else if (r === 'AE-AJM') clause += ` AND (LOWER(s.region) LIKE '%ajman%' OR LOWER(s.city) LIKE '%ajman%')`;
    else if (r === 'AE-AAN') clause += ` AND (LOWER(s.region) LIKE '%al ain%' OR LOWER(s.city) LIKE '%al ain%')`;
    else if (r === 'VN-SGN') clause += ` AND (LOWER(s.region) LIKE '%ho chi minh%' OR LOWER(s.city) LIKE '%ho chi minh%' OR LOWER(s.city) LIKE '%saigon%' OR LOWER(s.location_area) LIKE '%thao dien%')`;
    else if (r === 'VN-HAN') clause += ` AND (LOWER(s.region) LIKE '%hanoi%' OR LOWER(s.city) LIKE '%hanoi%' OR LOWER(s.location_area) LIKE '%old quarter%')`;
    else if (r === 'VN-DAD') clause += ` AND (LOWER(s.region) LIKE '%da nang%' OR LOWER(s.city) LIKE '%da nang%' OR LOWER(s.city) LIKE '%hoi an%')`;
    else if (r === 'VN-NHA') clause += ` AND (LOWER(s.region) LIKE '%nha trang%' OR LOWER(s.city) LIKE '%nha trang%')`;
    else if (r === 'VN-HPH') clause += ` AND (LOWER(s.region) LIKE '%hai phong%' OR LOWER(s.city) LIKE '%hai phong%')`;
  }
  return clause;
}

function formatFirestoreShopForApi(fsShop: any, isFollowed: boolean, sqliteFollowerCount = 0) {
  const fsCount =
    typeof fsShop.followerCount === 'number' && Number.isFinite(fsShop.followerCount)
      ? Math.max(0, Math.floor(fsShop.followerCount))
      : 0;
  return {
    id: fsShop.id,
    ownerId: fsShop.ownerId || '',
    ownerEmail: fsShop.ownerEmail || undefined,
    name: fsShop.name || 'Local Kitchen',
    bio: fsShop.bio || '',
    coverImage: fsShop.coverImage || '/src/assets/images/burmeal_hero_spread_1793906769541.jpg',
    avatarImage: fsShop.avatarImage || '',
    profileImageUrl: fsShop.profileImageUrl || undefined,
    status: fsShop.status || 'APPROVED',
    cuisineType: fsShop.cuisineType || 'Burmese Cuisine',
    locationArea: fsShop.locationArea || '',
    address: fsShop.address || '',
    city: fsShop.city || '',
    region: fsShop.region || '',
    country: fsShop.country || '',
    latitude: typeof fsShop.latitude === 'number' ? fsShop.latitude : undefined,
    longitude: typeof fsShop.longitude === 'number' ? fsShop.longitude : undefined,
    facebookUrl: fsShop.facebookUrl || '',
    website: fsShop.website || '',
    whatsappPhone: fsShop.whatsappPhone || '',
    viberPhone: fsShop.viberPhone || '',
    lineId: fsShop.lineId || '',
    phoneNumber: fsShop.phoneNumber || '',
    isOpen: fsShop.isOpen !== false,
    isPremium: Boolean(fsShop.isPremium),
    operatingHours: fsShop.operatingHours || '8:00 AM - 8:00 PM',
    serviceBadges: normalizeShopServiceBadges(fsShop.serviceBadges),
    createdAt: fsShop.createdAt || new Date().toISOString(),
    followerCount: Math.max(sqliteFollowerCount, fsCount),
    itemCount: typeof fsShop.itemCount === 'number' ? fsShop.itemCount : 0,
    isFollowed,
  };
}

// 5. Shops: List Approved Shops (with follow stats)
app.get('/api/shops', async (req: Request, res: Response) => {
  try {
    triggerWeeklyMenuCleanupBackground();
    const user = getAuthenticatedUser(req);
    const statusFilter = req.query.status as string;
    const countryFilter = req.query.country as string;
    const regionIdFilter = req.query.regionId as string;
    const followedOnlyFilter = req.query.followedOnly === 'true';

    let userFollows: string[] = [];
    if (user) {
      const sqliteFollowRows = db
        .prepare('SELECT shop_id FROM follows WHERE customer_id = ?')
        .all(user.id) as Array<{ shop_id: string }>;
      const fsFollowIds = await getFollowedShopIdsFromFirestore(user.id, user.email).catch(() => null);
      userFollows = Array.from(
        new Set([
          ...sqliteFollowRows.map((r) => r.shop_id).filter(Boolean),
          ...(Array.isArray(fsFollowIds) ? fsFollowIds : []),
        ])
      );
    }

    if (followedOnlyFilter && !user) {
      return res.json([]);
    }

    let query = `
      SELECT s.*, u.email as owner_email,
        (SELECT COUNT(*) FROM follows WHERE shop_id = s.id) as follower_count,
        (SELECT COUNT(*) FROM menu_items WHERE shop_id = s.id) as item_count
      FROM shops s
      LEFT JOIN users u ON s.owner_id = u.id
    `;
    const queryParams: any[] = [];

    // Only admins can see non-approved shops, and public endpoints hide shops toggled closed (is_open = 0)
    if (statusFilter && user?.role === 'ADMIN') {
      query += ` WHERE s.status = ?`;
      queryParams.push(statusFilter);
    } else if (user?.role === 'ADMIN') {
      query += ` WHERE 1=1`;
    } else {
      query += ` WHERE s.status = 'APPROVED' AND (s.is_open IS NULL OR s.is_open = 1)`;
    }

    if (followedOnlyFilter && user) {
      if (userFollows.length === 0) {
        return res.json([]);
      }
      const placeholders = userFollows.map(() => '?').join(',');
      query += ` AND s.id IN (${placeholders})`;
      queryParams.push(...userFollows);
    } else {
      query += buildRegionSqlClause(regionIdFilter, countryFilter);
    }
    query += ` ORDER BY s.created_at DESC`;

    const shops = db.prepare(query).all(...queryParams) as any[];
    const userFollowSet = new Set(userFollows);

    const formatted = shops.map((s) => ({
      id: s.id,
      ownerId: s.owner_id,
      ownerEmail: s.owner_email,
      name: s.name,
      bio: s.bio,
      coverImage: s.cover_image,
      avatarImage: s.avatar_image,
      profileImageUrl: s.profile_image_url || undefined,
      status: s.status,
      cuisineType: s.cuisine_type,
      locationArea: s.location_area,
      address: s.address,
      city: s.city,
      region: s.region,
      country: s.country,
      latitude: typeof s.latitude === 'number' ? s.latitude : undefined,
      longitude: typeof s.longitude === 'number' ? s.longitude : undefined,
      facebookUrl: s.facebook_url,
      website: s.website,
      whatsappPhone: s.whatsapp_phone,
      viberPhone: s.viber_phone,
      lineId: s.line_id,
      phoneNumber: s.phone_number,
      isOpen: s.is_open === null || s.is_open === undefined ? true : Boolean(s.is_open),
      isPremium: Boolean(s.is_premium),
      operatingHours: s.operating_hours || '8:00 AM - 8:00 PM',
      serviceBadges: normalizeShopServiceBadges(s.service_badges),
      createdAt: s.created_at,
      followerCount: s.follower_count,
      itemCount: s.item_count,
      isFollowed: userFollowSet.has(s.id),
    }));

    if (followedOnlyFilter && user) {
      const existingShopIds = new Set(formatted.map((s) => s.id));
      const missingFollowedIds = userFollows.filter((id) => !existingShopIds.has(id));
      if (missingFollowedIds.length > 0) {
        const fsShopsMap = await getShopsByIdsFromFirestore(missingFollowedIds);
        for (const sId of missingFollowedIds) {
          const fsShop = fsShopsMap[sId];
          if (!fsShop) continue;
          const isApproved = !fsShop.status || fsShop.status === 'APPROVED';
          const isOpen = fsShop.isOpen !== false;
          if ((!isApproved || !isOpen) && user.role !== 'ADMIN') continue;
          const countRow = db
            .prepare('SELECT COUNT(DISTINCT customer_id) as cnt FROM follows WHERE shop_id = ?')
            .get(sId) as { cnt: number } | undefined;
          formatted.push(formatFirestoreShopForApi(fsShop, true, Number(countRow?.cnt) || 0));
        }
      }
    }

    return res.json(formatted);
  } catch (err) {
    console.error('Error fetching shops:', err);
    return res.status(500).json({ error: 'Failed to fetch shops' });
  }
});

// 5b. Owner's Own Shop (including when closed)
app.get('/api/owner/shop', async (req: Request, res: Response) => {
  try {
    triggerWeeklyMenuCleanupBackground();
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const shop = db.prepare(`
      SELECT s.*, u.email as owner_email,
        (SELECT COUNT(*) FROM follows WHERE shop_id = s.id) as follower_count,
        (SELECT COUNT(*) FROM menu_items WHERE shop_id = s.id) as item_count
      FROM shops s
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE s.owner_id = ? OR (u.email IS NOT NULL AND LOWER(u.email) = LOWER(?))
      LIMIT 1
    `).get(user.id, user.email || '') as any;

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    return res.json({
      id: shop.id,
      ownerId: shop.owner_id,
      ownerEmail: shop.owner_email,
      name: shop.name,
      bio: shop.bio,
      coverImage: shop.cover_image,
      avatarImage: shop.avatar_image,
      profileImageUrl: shop.profile_image_url || undefined,
      status: shop.status,
      cuisineType: shop.cuisine_type,
      locationArea: shop.location_area,
      address: shop.address,
      city: shop.city,
      region: shop.region,
      country: shop.country,
      latitude: typeof shop.latitude === 'number' ? shop.latitude : undefined,
      longitude: typeof shop.longitude === 'number' ? shop.longitude : undefined,
      facebookUrl: shop.facebook_url,
      website: shop.website,
      whatsappPhone: shop.whatsapp_phone,
      viberPhone: shop.viber_phone,
      lineId: shop.line_id,
      phoneNumber: shop.phone_number,
      isOpen: shop.is_open === null || shop.is_open === undefined ? true : Boolean(shop.is_open),
      isPremium: Boolean(shop.is_premium),
      operatingHours: shop.operating_hours || '8:00 AM - 8:00 PM',
      serviceBadges: normalizeShopServiceBadges(shop.service_badges),
      createdAt: shop.created_at,
      followerCount: shop.follower_count,
      itemCount: shop.item_count,
      isFollowed: false,
    });
  } catch (err) {
    console.error('Error fetching owner shop:', err);
    return res.status(500).json({ error: 'Failed to fetch owner shop' });
  }
});

// 6. Shop Detail
app.get('/api/shops/:id', async (req: Request, res: Response) => {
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
    `).get(req.params.id) as any;

    if (!shop) {
      return res.status(404).json({ error: 'Shop not found' });
    }

    const emailMatches =
      Boolean(shop.owner_email && user?.email) &&
      shop.owner_email.toLowerCase() === user!.email!.toLowerCase();
    const isOwnerOrAdmin = Boolean(
      user && (shop.owner_id === user.id || emailMatches || user.role === 'ADMIN')
    );
    const isOpenFlag = shop.is_open === null || shop.is_open === undefined ? true : Boolean(shop.is_open);

    if ((!isOpenFlag || shop.status !== 'APPROVED') && !isOwnerOrAdmin) {
      return res.status(404).json({ error: 'Shop is currently closed or unavailable' });
    }

    let isFollowed = false;
    if (user) {
      const follow = db.prepare('SELECT 1 FROM follows WHERE customer_id = ? AND shop_id = ?').get(user.id, shop.id);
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
      profileImageUrl: shop.profile_image_url || undefined,
      status: shop.status,
      cuisineType: shop.cuisine_type,
      locationArea: shop.location_area,
      address: shop.address,
      city: shop.city,
      region: shop.region,
      country: shop.country,
      latitude: typeof shop.latitude === 'number' ? shop.latitude : undefined,
      longitude: typeof shop.longitude === 'number' ? shop.longitude : undefined,
      facebookUrl: shop.facebook_url,
      website: shop.website,
      whatsappPhone: shop.whatsapp_phone,
      viberPhone: shop.viber_phone,
      lineId: shop.line_id,
      phoneNumber: shop.phone_number,
      isOpen: shop.is_open === null || shop.is_open === undefined ? true : Boolean(shop.is_open),
      isPremium: Boolean(shop.is_premium),
      operatingHours: shop.operating_hours || '8:00 AM - 8:00 PM',
      serviceBadges: normalizeShopServiceBadges(shop.service_badges),
      createdAt: shop.created_at,
      followerCount: shop.follower_count,
      itemCount: shop.item_count,
      isFollowed,
    });
  } catch (err) {
    console.error('Error fetching shop:', err);
    return res.status(500).json({ error: 'Failed to fetch shop details' });
  }
});

// 7. Update Shop Profile (Shop Owner only)
app.put('/api/shops/:id', async (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const shop = db.prepare(`
      SELECT s.*, u.email as owner_email
      FROM shops s
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE s.id = ?
    `).get(req.params.id) as any;
    if (!shop) return res.status(404).json({ error: 'Shop not found' });

    const emailMatches =
      Boolean(shop.owner_email && user.email) &&
      shop.owner_email.toLowerCase() === user.email.toLowerCase();

    if (shop.owner_id !== user.id && !emailMatches && user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Not authorized to edit this shop' });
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
      isPremium,
    } = req.body;

    const nextLat =
      latitude === null
        ? null
        : typeof latitude === 'number' && Number.isFinite(latitude)
        ? latitude
        : shop.latitude;
    const nextLng =
      longitude === null
        ? null
        : typeof longitude === 'number' && Number.isFinite(longitude)
        ? longitude
        : shop.longitude;

    let resolvedCoverImage = coverImage;
    if (typeof coverImage === 'string' && coverImage.trim()) {
      const mirroredCover = await mirrorRemoteImageUrlToSupabase(coverImage, 'cover', shop.id);
      if (mirroredCover?.publicUrl) {
        resolvedCoverImage = mirroredCover.publicUrl;
      }
    }

    let resolvedProfileImageUrl = profileImageUrl;
    let resolvedAvatarImage = avatarImage;
    const rawProfileCandidate =
      typeof profileImageUrl === 'string' && profileImageUrl.trim()
        ? profileImageUrl
        : typeof avatarImage === 'string' && avatarImage.trim()
        ? avatarImage
        : '';
    if (rawProfileCandidate) {
      const mirroredProfile = await mirrorRemoteImageUrlToSupabase(
        rawProfileCandidate,
        'profile',
        shop.owner_id || shop.id
      );
      if (mirroredProfile?.publicUrl) {
        if (profileImageUrl !== undefined) resolvedProfileImageUrl = mirroredProfile.publicUrl;
        if (avatarImage !== undefined) resolvedAvatarImage = mirroredProfile.publicUrl;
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
      bio !== undefined ? bio : shop.bio,
      resolvedCoverImage !== undefined ? resolvedCoverImage : shop.cover_image,
      resolvedAvatarImage !== undefined ? resolvedAvatarImage : shop.avatar_image,
      resolvedProfileImageUrl !== undefined ? resolvedProfileImageUrl : shop.profile_image_url,
      cuisineType || shop.cuisine_type,
      locationArea !== undefined ? locationArea : shop.location_area,
      address !== undefined ? address : shop.address,
      city !== undefined ? city : shop.city,
      region !== undefined ? region : shop.region,
      country !== undefined ? country : shop.country,
      nextLat,
      nextLng,
      facebookUrl !== undefined ? facebookUrl : shop.facebook_url,
      website !== undefined ? website : shop.website,
      whatsappPhone !== undefined ? whatsappPhone : shop.whatsapp_phone,
      viberPhone !== undefined ? viberPhone : shop.viber_phone,
      lineId !== undefined ? lineId : shop.line_id,
      phoneNumber !== undefined ? phoneNumber : shop.phone_number,
      isOpen !== undefined ? (isOpen ? 1 : 0) : shop.is_open,
      operatingHours !== undefined ? operatingHours : shop.operating_hours,
      serviceBadges !== undefined
        ? serializeShopServiceBadges(serviceBadges)
        : (shop.service_badges ?? '[]'),
      isPremium !== undefined ? (isPremium ? 1 : 0) : (shop.is_premium ?? 0),
      req.params.id
    );

    const updatedShop = db.prepare(`
      SELECT s.*, u.email as owner_email
      FROM shops s
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE s.id = ?
    `).get(req.params.id);
    if (updatedShop) await syncShopToFirestore(updatedShop);

    const imagesToRemove: string[] = [];
    if (
      resolvedCoverImage !== undefined &&
      shop.cover_image &&
      shop.cover_image !== resolvedCoverImage
    ) {
      imagesToRemove.push(shop.cover_image);
    }
    if (
      resolvedProfileImageUrl !== undefined &&
      shop.profile_image_url &&
      shop.profile_image_url !== resolvedProfileImageUrl &&
      shop.profile_image_url !== resolvedAvatarImage
    ) {
      imagesToRemove.push(shop.profile_image_url);
    }
    if (
      resolvedAvatarImage !== undefined &&
      shop.avatar_image &&
      shop.avatar_image !== resolvedAvatarImage &&
      shop.avatar_image !== resolvedProfileImageUrl
    ) {
      imagesToRemove.push(shop.avatar_image);
    }
    if (imagesToRemove.length > 0) {
      void removeServerSupabaseImages(imagesToRemove);
    }

    return res.json({
      success: true,
      message: 'Shop profile updated successfully.',
      coverImage: resolvedCoverImage,
      profileImageUrl: resolvedProfileImageUrl,
      avatarImage: resolvedAvatarImage,
    });
  } catch (err) {
    console.error('Error updating shop:', err);
    return res.status(500).json({ error: 'Failed to update shop profile.' });
  }
});

// 7b. Delete Shop & Shop Owner Account (Shop Owner or Admin)
const handleDeleteShopAccount = async (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required to delete a shop account.' });
    }

    const shopId = (req.params.id || '').trim();
    if (!shopId) {
      return res.status(400).json({ error: 'Shop ID is required.' });
    }

    const shop = db.prepare(`
      SELECT s.*, u.email as owner_email
      FROM shops s
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE s.id = ?
    `).get(shopId) as any;

    if (!shop) {
      if (user.role === 'ADMIN') {
        return res.status(404).json({ error: 'Shop not found.' });
      }
      const otherOwnedShop = db
        .prepare('SELECT id FROM shops WHERE owner_id = ? AND id != ? LIMIT 1')
        .get(user.id, shopId) as { id: string } | undefined;
      if (otherOwnedShop) {
        return res.status(403).json({ error: 'Not authorized to delete this shop account.' });
      }
      if (user.role !== 'SHOP_OWNER') {
        return res.status(403).json({ error: 'Shop owner account required.' });
      }

      deleteShopAccountCascadeFromDb({
        shopId: null,
        ownerIds: [user.id],
        deleteOwnerUser: req.body?.deleteAccount !== false,
      });
      await deleteShopCascadeFromFirestore(shopId);

      return res.json({
        success: true,
        deletedShopId: shopId,
        deletedAccount: req.body?.deleteAccount !== false,
        deletedMenuItemIds: [],
        deletedDailySpecialIds: [],
      });
    }

    const emailMatches =
      Boolean(shop.owner_email && user.email) &&
      shop.owner_email.toLowerCase() === user.email.toLowerCase();

    if (shop.owner_id !== user.id && !emailMatches && user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Not authorized to delete this shop account.' });
    }

    const shopMenuItems = db
      .prepare(`SELECT id, shop_id, image, image_storage_path FROM menu_items WHERE shop_id = ?`)
      .all(shop.id) as Array<{
        id: string;
        shop_id: string;
        image: string | null;
        image_storage_path: string | null;
      }>;
    const shopSpecials = db
      .prepare(`SELECT id, shop_id, image, image_storage_path FROM daily_special_posts WHERE shop_id = ?`)
      .all(shop.id) as Array<{
        id: string;
        shop_id: string;
        image: string | null;
        image_storage_path: string | null;
      }>;

    const shopMediaPaths = collectDeletableShopMediaPaths(
      {
        shop,
        menuItems: shopMenuItems,
        dailySpecialPosts: shopSpecials,
      },
      SHOP_PROFILES_BUCKET
    );

    const isSelfDelete = shop.owner_id === user.id || emailMatches;
    const allowedOwnerPrefixes = Array.from(
      new Set([shop.id, shop.owner_id, ...(isSelfDelete ? [user.id] : [])].filter(Boolean))
    ).map((id) => String(id).replace(/[^a-zA-Z0-9_-]/g, '_'));

    const extraClientPaths = Array.isArray(req.body?.mediaPaths)
      ? req.body.mediaPaths
          .slice(0, 100)
          .filter((entry: unknown): entry is string => typeof entry === 'string')
          .map((entry: string) => extractDeletableSupabasePath(entry, SHOP_PROFILES_BUCKET))
          .filter((p: string | null): p is string =>
            Boolean(
              p &&
                allowedOwnerPrefixes.some(
                  (safeId) =>
                    p.startsWith(`public/${safeId}-`) ||
                    p.startsWith(`public/cover-${safeId}-`) ||
                    p.startsWith(`public/menu-item-${safeId}-`) ||
                    p.startsWith(`public/daily-special-${safeId}-`)
                )
            )
          )
      : [];

    const mediaPathsToClean = Array.from(new Set([...shopMediaPaths, ...extraClientPaths]));
    const deleteOwnerUser = req.body?.deleteAccount !== false && isSelfDelete;
    const ownerIds = isSelfDelete ? [shop.owner_id, user.id] : [shop.owner_id];

    deleteShopAccountCascadeFromDb({
      shopId: shop.id,
      ownerIds,
      deleteOwnerUser,
    });

    const deletedMenuItemIds = shopMenuItems.map((m) => m.id);
    const deletedDailySpecialIds = shopSpecials.map((p) => p.id);

    await Promise.all([
      removeUnreferencedServerSupabaseImages(mediaPathsToClean),
      deleteShopCascadeFromFirestore(shop.id, deletedMenuItemIds, deletedDailySpecialIds),
    ]);

    return res.json({
      success: true,
      deletedShopId: shop.id,
      deletedAccount: deleteOwnerUser,
      deletedMenuItemIds,
      deletedDailySpecialIds,
    });
  } catch (err) {
    console.error('Error deleting shop account:', err);
    return res.status(500).json({ error: 'Failed to delete shop account.' });
  }
};

app.delete('/api/shops/:id', handleDeleteShopAccount);
app.post('/api/shops/:id/delete', handleDeleteShopAccount);

// 8. Admin: Approve or Reject Shop
app.patch('/api/admin/shops/:id/status', (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user || user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Admin access required.' });
    }

    const { status } = req.body;
    if (!['APPROVED', 'REJECTED', 'PENDING'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status value.' });
    }

    db.prepare('UPDATE shops SET status = ? WHERE id = ?').run(status, req.params.id);

    const updatedShop = db.prepare('SELECT * FROM shops WHERE id = ?').get(req.params.id);
    if (updatedShop) syncShopToFirestore(updatedShop);

    return res.json({ success: true, status });
  } catch (err) {
    console.error('Admin status update error:', err);
    return res.status(500).json({ error: 'Failed to update shop status.' });
  }
});

// 9. Menu Items: List with Filtering
app.get('/api/menu-items', async (req: Request, res: Response) => {
  try {
    triggerWeeklyMenuCleanupBackground();
    const user = getAuthenticatedUser(req);
    const { shopId, menuType, category, isVegetarian, isHalal, query, feedType, country, regionId } = req.query;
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
    const sqlParams: any[] = [];

    let isViewingOwnShop = false;
    if (shopId && user) {
      const ownShop = db.prepare(`
        SELECT s.owner_id, u.email as owner_email
        FROM shops s
        LEFT JOIN users u ON s.owner_id = u.id
        WHERE s.id = ?
      `).get(String(shopId)) as any;
      if (
        ownShop &&
        (ownShop.owner_id === user.id ||
          (ownShop.owner_email && user.email && ownShop.owner_email.toLowerCase() === user.email.toLowerCase()))
      ) {
        isViewingOwnShop = true;
      }
    }

    // Only approved and currently open shops are visible in public/customer feeds unless admin or owner viewing own shop
    if (user?.role !== 'ADMIN' && !isViewingOwnShop) {
      sql += ` AND (s.is_open IS NULL OR s.is_open = 1)`;
      if (!shopId) {
        sql += ` AND s.status = 'APPROVED'`;
      }
    }

    if (shopId) {
      sql += ` AND m.shop_id = ?`;
      sqlParams.push(String(shopId));
    }

    if (!shopId && feedType !== 'FOLLOWED') {
      sql += buildRegionSqlClause(regionId as string | undefined, country as string | undefined);
    }

    if (menuType && menuType !== 'ALL') {
      sql += ` AND m.menu_type = ?`;
      sqlParams.push(String(menuType));
    } else if (menuType === 'ALL') {
      sql += ` AND m.menu_type IN ('WEEKLY', 'PERMANENT', 'GROCERY')`;
    }

    if (category && category !== 'ALL') {
      sql += ` AND m.category = ?`;
      sqlParams.push(String(category));
    }

    if (isVegetarian === 'true') {
      sql += ` AND m.is_vegetarian = 1`;
    }

    if (isHalal === 'true') {
      sql += ` AND m.is_halal = 1`;
    }

    const applySmartQuery = (rawRows: any[], currentUserId?: string) => {
      const formatted = formatMenuItems(rawRows, currentUserId);
      const qStr = typeof query === 'string' ? query.trim() : '';
      if (!qStr) return formatted;

      const syntheticShops = Array.from(
        new Map(
          rawRows.map((r) => [
            r.shop_id,
            {
              id: r.shop_id,
              ownerId: '',
              name: r.shop_name || '',
              bio: '',
              coverImage: '',
              avatarImage: '',
              status: r.shop_status || 'APPROVED',
              cuisineType: r.shop_cuisine_type || '',
              locationArea: r.shop_location_area || '',
              address: r.shop_address || '',
              city: r.shop_city || '',
              region: r.shop_region || '',
              country: r.shop_country || '',
              serviceBadges: normalizeShopServiceBadges(r.shop_service_badges),
              createdAt: '',
            },
          ])
        ).values()
      ) as any[];

      return searchMenuItems(formatted as any[], qStr, syntheticShops).map((m) => m.item);
    };

    // REQUIREMENT 2: Strict "Follow" Tab Feed Logic
    if (feedType === 'FOLLOWED') {
      if (!user) {
        return res.json({
          items: [],
          feedSource: 'FOLLOWED',
          followedCount: 0,
        });
      }

      const followRows = db.prepare('SELECT shop_id FROM follows WHERE customer_id = ?').all(user.id) as any[];
      const followedCount = followRows.length;

      if (followedCount === 0) {
        return res.json({
          items: [],
          feedSource: 'FOLLOWED',
          followedCount: 0,
        });
      }

      const placeholders = followRows.map(() => '?').join(',');
      const followedSql = sql + ` AND m.shop_id IN (${placeholders}) ORDER BY m.created_at DESC`;
      const items = db.prepare(followedSql).all(...sqlParams, ...followRows.map((r) => r.shop_id)) as any[];

      return res.json({
        items: applySmartQuery(items, user.id),
        feedSource: 'FOLLOWED',
        followedCount,
      });
    }

    // Standard Discover Feed
    sql += ` ORDER BY m.created_at DESC`;
    const items = db.prepare(sql).all(...sqlParams) as any[];

    return res.json({
      items: applySmartQuery(items, user?.id),
      feedSource: 'DISCOVER',
      followedCount: 0,
    });
  } catch (err) {
    console.error('Error fetching menu items:', err);
    return res.status(500).json({ error: 'Failed to fetch menu items' });
  }
});

function formatMenuItems(items: any[], userId?: string) {
  let savedIds: string[] = [];
  if (userId) {
    const rows = db.prepare('SELECT item_id FROM saved_items WHERE customer_id = ?').all(userId) as any[];
    savedIds = rows.map((r) => r.item_id);
  }

  const itemIds = Array.from(new Set(items.map((m) => m.id).filter(Boolean)));
  const saveCountMap = new Map<string, number>();
  if (itemIds.length > 0) {
    const placeholders = itemIds.map(() => '?').join(',');
    const countRows = db
      .prepare(
        `SELECT item_id, COUNT(DISTINCT customer_id) as cnt
         FROM saved_items
         WHERE item_id IN (${placeholders})
         GROUP BY item_id`
      )
      .all(...itemIds) as Array<{ item_id: string; cnt: number }>;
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
    imageStoragePath: m.image_storage_path || undefined,
    price: m.price,
    category: m.category,
    menuType: m.menu_type,
    isVegetarian: Boolean(m.is_vegetarian),
    isHalal: Boolean(m.is_halal),
    specialDate: m.special_date,
    availableDays: m.available_days ? JSON.parse(m.available_days) : null,
    unitLabel: m.unit_label || undefined,
    stockStatus: m.stock_status || undefined,
    createdAt: m.created_at,
    expiresAt:
      m.expires_at ||
      (m.menu_type === 'WEEKLY' ? computeWeeklyMenuExpiry(m.created_at) : undefined),
    contactLinks: {
      whatsappPhone: m.whatsapp_phone,
      viberPhone: m.viber_phone,
      lineId: m.line_id,
      facebookUrl: m.facebook_url,
      phoneNumber: m.phone_number,
    },
    isSaved: savedIds.includes(m.id),
    saveCount: saveCountMap.get(m.id) ?? 0,
  }));
}

// 10. Menu Item: Create (Shop Owner)
app.post('/api/menu-items', async (req: Request, res: Response) => {
  try {
    await cleanupExpiredWeeklyMenuItems();
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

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
      expiresAt,
    } = req.body;

    if (!shopId || !title || price === undefined || !category || !menuType) {
      return res.status(400).json({ error: 'Required fields missing.' });
    }

    const shop = db.prepare(`
      SELECT s.*, u.email as owner_email
      FROM shops s
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE s.id = ?
    `).get(shopId) as any;
    if (!shop) return res.status(404).json({ error: 'Shop not found' });

    const emailMatches =
      Boolean(shop.owner_email && user.email) &&
      shop.owner_email.toLowerCase() === user.email.toLowerCase();

    if (shop.owner_id !== user.id && !emailMatches && user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Unauthorized to add items to this shop.' });
    }

    const itemId =
      typeof requestedId === 'string' && requestedId.trim()
        ? requestedId.trim()
        : 'item_' + crypto.randomUUID().slice(0, 8);

    if (isLimitedMenuType(menuType)) {
      const existingShopItems = db
        .prepare('SELECT id, menu_type as menuType, created_at as createdAt, expires_at as expiresAt FROM menu_items WHERE shop_id = ?')
        .all(shopId) as Array<{
        id: string;
        menuType: 'WEEKLY' | 'PERMANENT' | 'SPECIAL' | 'GROCERY';
        createdAt?: string;
        expiresAt?: string;
      }>;
      const limitCheck = validateMenuItemLimit(existingShopItems, menuType, itemId, Boolean(shop.is_premium));
      if (!limitCheck.allowed) {
        return res.status(409).json({
          error: limitCheck.error,
          code: 'MENU_ITEM_LIMIT_REACHED',
          menuType,
          limit: limitCheck.maxLimit,
          currentCount: limitCheck.currentCount,
        });
      }
    }

    let resolvedImage = image || '/src/assets/images/burmeal_mohinga_dish_1793906770254.jpg';
    let resolvedImageStoragePath: string | null =
      typeof imageStoragePath === 'string' && imageStoragePath.trim()
        ? imageStoragePath.trim()
        : extractDeletableSupabasePath(resolvedImage, SHOP_PROFILES_BUCKET) || null;
    if (typeof image === 'string' && image.trim()) {
      const mirrored = await mirrorRemoteImageUrlToSupabase(image, 'menu-item', shopId);
      if (mirrored?.publicUrl) {
        resolvedImage = mirrored.publicUrl;
        resolvedImageStoragePath = mirrored.storagePath;
      }
    }

    const now = new Date().toISOString();
    const resolvedExpiresAt =
      menuType === 'WEEKLY'
        ? typeof expiresAt === 'string' && Number.isFinite(Date.parse(expiresAt))
          ? new Date(Date.parse(expiresAt)).toISOString()
          : computeWeeklyMenuExpiry(now)
        : null;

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
      description || '',
      resolvedImage,
      resolvedImageStoragePath,
      Number(price),
      category,
      menuType,
      isVegetarian ? 1 : 0,
      isHalal ? 1 : 0,
      specialDate || null,
      availableDays ? JSON.stringify(availableDays) : null,
      typeof unitLabel === 'string' && unitLabel.trim() ? unitLabel.trim() : null,
      typeof stockStatus === 'string' && stockStatus.trim() ? stockStatus.trim() : null,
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
    console.error('Error creating menu item:', err);
    return res.status(500).json({ error: 'Failed to create menu item' });
  }
});

// 11. Menu Item: Update
app.put('/api/menu-items/:id', async (req: Request, res: Response) => {
  try {
    await cleanupExpiredWeeklyMenuItems();
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const existing = db.prepare(`
      SELECT m.*, s.owner_id, s.is_premium, u.email as owner_email
      FROM menu_items m
      JOIN shops s ON m.shop_id = s.id
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE m.id = ?
    `).get(req.params.id) as any;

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
      expiresAt,
    } = req.body;

    if (!existing) {
      const targetShopId =
        typeof requestedShopId === 'string' && requestedShopId.trim()
          ? requestedShopId.trim()
          : (db.prepare('SELECT id FROM shops WHERE owner_id = ? LIMIT 1').get(user.id) as any)?.id;
      if (!targetShopId) {
        return res.status(404).json({ error: 'Shop not found for menu item' });
      }
      const shop = db.prepare(`
        SELECT s.*, u.email as owner_email
        FROM shops s
        LEFT JOIN users u ON s.owner_id = u.id
        WHERE s.id = ?
      `).get(targetShopId) as any;
      if (!shop) return res.status(404).json({ error: 'Shop not found' });

      const shopEmailMatches =
        Boolean(shop.owner_email && user.email) &&
        shop.owner_email.toLowerCase() === user.email.toLowerCase();
      if (shop.owner_id !== user.id && !shopEmailMatches && user.role !== 'ADMIN') {
        return res.status(403).json({ error: 'Unauthorized to edit this item.' });
      }

      const resolvedMenuType = menuType || 'WEEKLY';
      if (isLimitedMenuType(resolvedMenuType)) {
        const existingShopItems = db
          .prepare('SELECT id, menu_type as menuType, created_at as createdAt, expires_at as expiresAt FROM menu_items WHERE shop_id = ?')
          .all(targetShopId) as Array<{
          id: string;
          menuType: 'WEEKLY' | 'PERMANENT' | 'SPECIAL' | 'GROCERY';
          createdAt?: string;
          expiresAt?: string;
        }>;
        const limitCheck = validateMenuItemLimit(existingShopItems, resolvedMenuType, req.params.id, Boolean(shop.is_premium));
        if (!limitCheck.allowed) {
          return res.status(409).json({
            error: limitCheck.error,
            code: 'MENU_ITEM_LIMIT_REACHED',
            menuType: resolvedMenuType,
            limit: limitCheck.maxLimit,
            currentCount: limitCheck.currentCount,
          });
        }
      }

      let resolvedUpsertImage = image || '/src/assets/images/burmeal_mohinga_dish_1793906770254.jpg';
      let resolvedUpsertImagePath: string | null =
        typeof imageStoragePath === 'string' && imageStoragePath.trim()
          ? imageStoragePath.trim()
          : extractDeletableSupabasePath(resolvedUpsertImage, SHOP_PROFILES_BUCKET) || null;
      if (typeof image === 'string' && image.trim()) {
        const mirrored = await mirrorRemoteImageUrlToSupabase(image, 'menu-item', targetShopId);
        if (mirrored?.publicUrl) {
          resolvedUpsertImage = mirrored.publicUrl;
          resolvedUpsertImagePath = mirrored.storagePath;
        }
      }

      const now = new Date().toISOString();
      const resolvedUpsertExpiry =
        resolvedMenuType === 'WEEKLY'
          ? typeof expiresAt === 'string' && Number.isFinite(Date.parse(expiresAt))
            ? new Date(Date.parse(expiresAt)).toISOString()
            : computeWeeklyMenuExpiry(now)
          : null;

      db.prepare(`
        INSERT OR REPLACE INTO menu_items (
          id, shop_id, title, description, image, image_storage_path, price, category, menu_type,
          is_vegetarian, is_halal, special_date, available_days, unit_label, stock_status, created_at, expires_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        req.params.id,
        targetShopId,
        title || 'Untitled Dish',
        description || '',
        resolvedUpsertImage,
        resolvedUpsertImagePath,
        Number(price) || 0,
        category || 'Noodles & Broth',
        resolvedMenuType,
        isVegetarian ? 1 : 0,
        isHalal ? 1 : 0,
        specialDate || null,
        availableDays ? JSON.stringify(availableDays) : null,
        typeof unitLabel === 'string' && unitLabel.trim() ? unitLabel.trim() : null,
        typeof stockStatus === 'string' && stockStatus.trim() ? stockStatus.trim() : null,
        now,
        resolvedUpsertExpiry
      );

      const upsertedItem = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(req.params.id);
      if (upsertedItem) syncMenuItemToFirestore(upsertedItem, shop);
      return res.json({
        success: true,
        image: resolvedUpsertImage,
        imageStoragePath: resolvedUpsertImagePath || undefined,
        expiresAt: resolvedUpsertExpiry || undefined,
      });
    }

    const emailMatches =
      Boolean(existing.owner_email && user.email) &&
      existing.owner_email.toLowerCase() === user.email.toLowerCase();

    if (existing.owner_id !== user.id && !emailMatches && user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Unauthorized to edit this item.' });
    }

    const targetMenuType = menuType !== undefined ? menuType : existing.menu_type;
    if (isLimitedMenuType(targetMenuType)) {
      const existingShopItems = db
        .prepare('SELECT id, menu_type as menuType, created_at as createdAt, expires_at as expiresAt FROM menu_items WHERE shop_id = ?')
        .all(existing.shop_id) as Array<{
        id: string;
        menuType: 'WEEKLY' | 'PERMANENT' | 'SPECIAL' | 'GROCERY';
        createdAt?: string;
        expiresAt?: string;
      }>;
      const limitCheck = validateMenuItemLimit(existingShopItems, targetMenuType, existing.id, Boolean(existing.is_premium));
      if (!limitCheck.allowed) {
        return res.status(409).json({
          error: limitCheck.error,
          code: 'MENU_ITEM_LIMIT_REACHED',
          menuType: targetMenuType,
          limit: limitCheck.maxLimit,
          currentCount: limitCheck.currentCount,
        });
      }
    }

    let resolvedUpdateImage = image;
    let resolvedUpdateImagePath: string | null | undefined =
      imageStoragePath !== undefined
        ? typeof imageStoragePath === 'string' && imageStoragePath.trim()
          ? imageStoragePath.trim()
          : null
        : undefined;
    if (typeof image === 'string' && image.trim()) {
      const mirrored = await mirrorRemoteImageUrlToSupabase(image, 'menu-item', existing.shop_id);
      if (mirrored?.publicUrl) {
        resolvedUpdateImage = mirrored.publicUrl;
        resolvedUpdateImagePath = mirrored.storagePath;
      } else if (resolvedUpdateImagePath === undefined) {
        resolvedUpdateImagePath = extractDeletableSupabasePath(image, SHOP_PROFILES_BUCKET) || null;
      }
    } else if (image === '' && resolvedUpdateImagePath === undefined) {
      resolvedUpdateImagePath = null;
    }

    const resolvedExpiresAt = resolveMenuItemExpiryOnUpdate({
      existingMenuType: existing.menu_type,
      existingCreatedAt: existing.created_at,
      existingExpiresAt: existing.expires_at,
      nextMenuType: targetMenuType,
      requestedExpiresAt: expiresAt,
      nowIso: new Date().toISOString(),
    });

    db.prepare(`
      UPDATE menu_items
      SET title = ?, description = ?, image = ?, image_storage_path = ?, price = ?,
          category = ?, menu_type = ?, is_vegetarian = ?, is_halal = ?,
          special_date = ?, available_days = ?, unit_label = ?, stock_status = ?, expires_at = ?
      WHERE id = ?
    `).run(
      title !== undefined ? title : existing.title,
      description !== undefined ? description : existing.description,
      resolvedUpdateImage !== undefined ? resolvedUpdateImage : existing.image,
      resolvedUpdateImagePath !== undefined ? resolvedUpdateImagePath : existing.image_storage_path,
      price !== undefined ? Number(price) : existing.price,
      category !== undefined ? category : existing.category,
      targetMenuType,
      isVegetarian !== undefined ? (isVegetarian ? 1 : 0) : existing.is_vegetarian,
      isHalal !== undefined ? (isHalal ? 1 : 0) : existing.is_halal,
      specialDate !== undefined ? specialDate : existing.special_date,
      availableDays !== undefined ? JSON.stringify(availableDays) : existing.available_days,
      unitLabel !== undefined ? (typeof unitLabel === 'string' && unitLabel.trim() ? unitLabel.trim() : null) : existing.unit_label,
      stockStatus !== undefined ? (typeof stockStatus === 'string' && stockStatus.trim() ? stockStatus.trim() : null) : existing.stock_status,
      resolvedExpiresAt,
      req.params.id
    );

    const updatedItem = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(req.params.id);
    const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(existing.shop_id);
    if (updatedItem) syncMenuItemToFirestore(updatedItem, shop);

    if (resolvedUpdateImage !== undefined && existing.image && existing.image !== resolvedUpdateImage) {
      await removeUnreferencedServerSupabaseImages(collectMenuItemMediaTargets(existing));
    }

    return res.json({
      success: true,
      image: resolvedUpdateImage,
      imageStoragePath:
        resolvedUpdateImagePath !== undefined
          ? resolvedUpdateImagePath || undefined
          : existing.image_storage_path || undefined,
      expiresAt: resolvedExpiresAt || undefined,
    });
  } catch (err) {
    console.error('Error updating menu item:', err);
    return res.status(500).json({ error: 'Failed to update menu item' });
  }
});

// 12. Menu Item: Delete
app.delete('/api/menu-items/:id', async (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const existing = db.prepare(`
      SELECT m.*, s.owner_id, u.email as owner_email
      FROM menu_items m
      JOIN shops s ON m.shop_id = s.id
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE m.id = ?
    `).get(req.params.id) as any;

    if (!existing) {
      await deleteMenuItemFromFirestore(req.params.id);
      return res.json({ success: true });
    }
    const emailMatches =
      Boolean(existing.owner_email && user.email) &&
      existing.owner_email.toLowerCase() === user.email.toLowerCase();

    if (existing.owner_id !== user.id && !emailMatches && user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Unauthorized to delete this item.' });
    }

    deleteMenuItemCascadeFromDb(req.params.id);
    await Promise.all([
      deleteMenuItemFromFirestore(req.params.id),
      removeUnreferencedServerSupabaseImages(collectMenuItemMediaTargets(existing)),
    ]);

    return res.json({ success: true });
  } catch (err) {
    console.error('Error deleting menu item:', err);
    return res.status(500).json({ error: 'Failed to delete menu item' });
  }
});

// 12b. Menu Item: Purge Expired Weekly Items & Their Media (authoritatively verified against DB/Firestore)
app.post('/api/menu-items/purge-expired', async (req: Request, res: Response) => {
  try {
    await cleanupExpiredWeeklyMenuItems();
    const rawIds = Array.isArray(req.body?.ids)
      ? req.body.ids.filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, 50)
      : [];

    if (rawIds.length === 0) {
      return res.json({ success: true, purged: 0 });
    }

    const nowMs = Date.now();
    const mediaTargets: string[] = [];
    let purgedCount = 0;

    for (const itemId of rawIds) {
      const dbRow = db.prepare(`SELECT * FROM menu_items WHERE id = ?`).get(itemId) as any;
      if (dbRow) {
        const mapped = {
          menuType: dbRow.menu_type,
          createdAt: dbRow.created_at,
          expiresAt: dbRow.expires_at,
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
    console.error('Error purging expired weekly menu items:', err);
    return res.status(500).json({ error: 'Failed to purge expired weekly menu items' });
  }
});

// 13. Follow / Unfollow Shop
app.post('/api/shops/:id/follow', async (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Please log in to follow shops.' });

    const shopId = req.params.id;

    // Ensure user exists in SQLite users table
    const existingUser = db.prepare('SELECT 1 FROM users WHERE id = ?').get(user.id);
    if (!existingUser) {
      db.prepare(`
        INSERT OR IGNORE INTO users (id, email, password_hash, name, role, avatar_url, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        user.id,
        user.email || 'user@burmeal.app',
        '$2b$10$dummyhashforfirebaseuserauthsincenosqlitepasswordwasprovided',
        user.name || 'User',
        user.role || 'CUSTOMER',
        user.avatarUrl || '',
        new Date().toISOString()
      );
    }

    const desiredState = typeof req.body?.desiredState === 'boolean' ? req.body.desiredState : undefined;
    const skipFirestoreCounterSync = req.body?.skipFirestoreCounterSync === true;
    const existing = db.prepare('SELECT 1 FROM follows WHERE customer_id = ? AND shop_id = ?').get(user.id, shopId);
    const nextFollowed = desiredState !== undefined ? desiredState : !existing;
    const didChange = (!nextFollowed && Boolean(existing)) || (nextFollowed && !existing);

    if (!nextFollowed) {
      db.prepare('DELETE FROM follows WHERE customer_id = ? AND shop_id = ?').run(user.id, shopId);
    } else if (!existing) {
      db.prepare('INSERT INTO follows (customer_id, shop_id, created_at) VALUES (?, ?, ?)').run(
        user.id,
        shopId,
        new Date().toISOString()
      );
    }

    const countRow = db
      .prepare('SELECT COUNT(DISTINCT customer_id) as cnt FROM follows WHERE shop_id = ?')
      .get(shopId) as { cnt: number } | undefined;
    const followerCount = Math.max(0, Number(countRow?.cnt) || 0);

    if (!skipFirestoreCounterSync) {
      await syncFollowToFirestore(
        user.id,
        shopId,
        nextFollowed,
        user.email,
        didChange ? { delta: nextFollowed ? 1 : -1, sqliteFollowerCount: followerCount } : undefined
      );
    }

    return res.json({ followed: nextFollowed, followerCount });
  } catch (err) {
    console.error('Error toggling follow:', err);
    return res.status(500).json({ error: 'Failed to update follow state' });
  }
});

// 14. Bookmark / Save Menu Item
app.post('/api/menu-items/:id/save', async (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Please log in to save items.' });

    const itemId = req.params.id;
    const existingUser = db.prepare('SELECT 1 FROM users WHERE id = ?').get(user.id);
    if (!existingUser) {
      db.prepare(`
        INSERT OR IGNORE INTO users (id, email, password_hash, name, role, avatar_url, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        user.id,
        user.email || 'user@burmeal.app',
        '$2b$10$dummyhashforfirebaseuserauthsincenosqlitepasswordwasprovided',
        user.name || 'User',
        user.role || 'CUSTOMER',
        user.avatarUrl || '',
        new Date().toISOString()
      );
    }

    const desiredState = typeof req.body?.desiredState === 'boolean' ? req.body.desiredState : undefined;
    const skipFirestoreCounterSync = req.body?.skipFirestoreCounterSync === true;
    const existing = db.prepare('SELECT 1 FROM saved_items WHERE customer_id = ? AND item_id = ?').get(user.id, itemId);
    const nextSaved = desiredState !== undefined ? desiredState : !existing;
    const didChange = (!nextSaved && Boolean(existing)) || (nextSaved && !existing);

    if (!nextSaved) {
      db.prepare('DELETE FROM saved_items WHERE customer_id = ? AND item_id = ?').run(user.id, itemId);
    } else if (!existing) {
      db.prepare('INSERT INTO saved_items (customer_id, item_id, created_at) VALUES (?, ?, ?)').run(
        user.id,
        itemId,
        new Date().toISOString()
      );
    }

    const countRow = db
      .prepare('SELECT COUNT(DISTINCT customer_id) as cnt FROM saved_items WHERE item_id = ?')
      .get(itemId) as { cnt: number } | undefined;
    const saveCount = Math.max(0, Number(countRow?.cnt) || 0);

    if (!skipFirestoreCounterSync) {
      await syncSavedItemToFirestore(
        user.id,
        itemId,
        nextSaved,
        user.email,
        didChange ? { delta: nextSaved ? 1 : -1, sqliteSaveCount: saveCount } : undefined
      );
    }

    return res.json({ saved: nextSaved, saveCount });
  } catch (err) {
    console.error('Error toggling save:', err);
    return res.status(500).json({ error: 'Failed to save item' });
  }
});

// 15. Saved Items List for Customer (merges SQLite + Firestore-origin dishes)
app.get('/api/saved-items', async (req: Request, res: Response) => {
  try {
    triggerWeeklyMenuCleanupBackground();
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Please log in to view saved items.' });

    const sqliteSavedRows = db
      .prepare('SELECT item_id FROM saved_items WHERE customer_id = ? ORDER BY created_at DESC')
      .all(user.id) as Array<{ item_id: string }>;
    const fsSavedIds = await getSavedItemIdsFromFirestore(user.id, user.email).catch(() => null);
    const orderedSavedIds = Array.from(
      new Set([
        ...sqliteSavedRows.map((r) => r.item_id).filter(Boolean),
        ...(Array.isArray(fsSavedIds) ? fsSavedIds : []),
      ])
    );

    if (orderedSavedIds.length === 0) {
      return res.json([]);
    }

    const placeholders = orderedSavedIds.map(() => '?').join(',');
    const sqliteItems = db.prepare(`
      SELECT m.*, s.name as shop_name,
             s.country as shop_country, s.region as shop_region, s.city as shop_city,
             s.whatsapp_phone, s.viber_phone, s.line_id, s.facebook_url, s.phone_number
      FROM menu_items m
      JOIN shops s ON m.shop_id = s.id
      WHERE m.id IN (${placeholders}) AND (s.is_open IS NULL OR s.is_open = 1)
    `).all(...orderedSavedIds) as any[];

    const formattedById = new Map<string, any>();
    for (const item of formatMenuItems(sqliteItems, user.id)) {
      formattedById.set(item.id, item);
    }

    const missingIds = orderedSavedIds.filter((id) => !formattedById.has(id));
    if (missingIds.length > 0) {
      const fsItemsMap = await getMenuItemsByIdsFromFirestore(missingIds);
      const fsShopIds = Array.from(
        new Set(
          Object.values(fsItemsMap)
            .map((it: any) => it?.shopId)
            .filter((sId): sId is string => typeof sId === 'string' && sId.trim().length > 0)
        )
      );

      const sqliteShopMap = new Map<string, any>();
      if (fsShopIds.length > 0) {
        const shopPlaceholders = fsShopIds.map(() => '?').join(',');
        const sqliteShops = db
          .prepare(`SELECT * FROM shops WHERE id IN (${shopPlaceholders})`)
          .all(...fsShopIds) as any[];
        for (const s of sqliteShops) {
          sqliteShopMap.set(s.id, s);
        }
      }
      const missingShopIds = fsShopIds.filter((id) => !sqliteShopMap.has(id));
      const fsShopsMap =
        missingShopIds.length > 0 ? await getShopsByIdsFromFirestore(missingShopIds) : {};

      const missingPlaceholders = missingIds.map(() => '?').join(',');
      const countRows = db
        .prepare(
          `SELECT item_id, COUNT(DISTINCT customer_id) as cnt
           FROM saved_items
           WHERE item_id IN (${missingPlaceholders})
           GROUP BY item_id`
        )
        .all(...missingIds) as Array<{ item_id: string; cnt: number }>;
      const countMap = new Map(countRows.map((r) => [r.item_id, Math.max(0, Number(r.cnt) || 0)]));

      for (const itemId of missingIds) {
        const fsItem = fsItemsMap[itemId];
        if (!fsItem) continue;
        if (isWeeklyMenuItemExpired(fsItem)) continue;

        const sqliteShop = fsItem.shopId ? sqliteShopMap.get(fsItem.shopId) : null;
        const fsShop = fsItem.shopId ? fsShopsMap[fsItem.shopId] : null;
        const isOpen = sqliteShop
          ? sqliteShop.is_open === null || sqliteShop.is_open === undefined || Boolean(sqliteShop.is_open)
          : fsShop
          ? fsShop.isOpen !== false
          : true;
        if (!isOpen) continue;

        const sqliteCount = countMap.get(itemId) ?? 0;
        const fsCount =
          typeof fsItem.saveCount === 'number' && Number.isFinite(fsItem.saveCount)
            ? Math.max(0, Math.floor(fsItem.saveCount))
            : 0;

        formattedById.set(itemId, {
          id: itemId,
          shopId: fsItem.shopId || '',
          shopName: fsItem.shopName || sqliteShop?.name || fsShop?.name || 'Local Kitchen',
          shopCountry: fsItem.shopCountry || sqliteShop?.country || fsShop?.country,
          shopRegion: fsItem.shopRegion || sqliteShop?.region || fsShop?.region,
          shopCity: fsItem.shopCity || sqliteShop?.city || fsShop?.city,
          country: fsItem.country || fsItem.shopCountry || sqliteShop?.country || fsShop?.country,
          title: fsItem.title || 'Untitled Dish',
          description: fsItem.description || '',
          image: fsItem.image || '',
          imageStoragePath: fsItem.imageStoragePath || undefined,
          price: Number(fsItem.price) || 0,
          category: fsItem.category || 'Noodles & Broth',
          menuType: fsItem.menuType || 'PERMANENT',
          isVegetarian: Boolean(fsItem.isVegetarian),
          isHalal: Boolean(fsItem.isHalal),
          specialDate: fsItem.specialDate || undefined,
          availableDays: fsItem.availableDays || undefined,
          unitLabel: fsItem.unitLabel || undefined,
          stockStatus: fsItem.stockStatus || undefined,
          createdAt: fsItem.createdAt || new Date().toISOString(),
          expiresAt: fsItem.expiresAt || undefined,
          contactLinks: sqliteShop
            ? {
                whatsappPhone: sqliteShop.whatsapp_phone,
                viberPhone: sqliteShop.viber_phone,
                lineId: sqliteShop.line_id,
                facebookUrl: sqliteShop.facebook_url,
                phoneNumber: sqliteShop.phone_number,
              }
            : fsShop
            ? {
                whatsappPhone: fsShop.whatsappPhone,
                viberPhone: fsShop.viberPhone,
                lineId: fsShop.lineId,
                facebookUrl: fsShop.facebookUrl,
                phoneNumber: fsShop.phoneNumber,
              }
            : undefined,
          isSaved: true,
          saveCount: Math.max(sqliteCount, fsCount),
        });
      }
    }

    const orderedResult = orderedSavedIds
      .map((id) => formattedById.get(id))
      .filter(Boolean);
    return res.json(orderedResult);
  } catch (err) {
    console.error('Error fetching saved items:', err);
    return res.status(500).json({ error: 'Failed to fetch saved items' });
  }
});

// 15b. Raw Followed Shop IDs & Saved Item IDs (works for both SQLite and Firestore-origin IDs)
app.get('/api/user/social-ids', async (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const followRows = db
      .prepare('SELECT shop_id FROM follows WHERE customer_id = ? ORDER BY created_at DESC')
      .all(user.id) as Array<{ shop_id: string }>;
    const savedRows = db
      .prepare('SELECT item_id FROM saved_items WHERE customer_id = ? ORDER BY created_at DESC')
      .all(user.id) as Array<{ item_id: string }>;

    const [fsFollowIds, fsSavedIds] = await Promise.all([
      getFollowedShopIdsFromFirestore(user.id, user.email).catch(() => null),
      getSavedItemIdsFromFirestore(user.id, user.email).catch(() => null),
    ]);

    const followedShopIds = Array.from(
      new Set([
        ...followRows.map((r) => r.shop_id).filter(Boolean),
        ...(Array.isArray(fsFollowIds) ? fsFollowIds : []),
      ])
    );
    const savedItemIds = Array.from(
      new Set([
        ...savedRows.map((r) => r.item_id).filter(Boolean),
        ...(Array.isArray(fsSavedIds) ? fsSavedIds : []),
      ])
    );

    return res.json({
      followedShopIds,
      savedItemIds,
    });
  } catch (err) {
    console.error('Error fetching social IDs:', err);
    return res.status(500).json({ error: 'Failed to fetch user social IDs' });
  }
});

// 15c. Reconcile / Persist Followed Shop IDs & Saved Item IDs into SQLite & Firestore
app.post('/api/user/social-sync', async (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const sanitizeIdList = (raw: unknown): string[] =>
      Array.isArray(raw)
        ? Array.from(
            new Set(
              raw
                .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
                .map((id) => id.trim())
            )
          ).slice(0, 200)
        : [];

    const followedShopIds = sanitizeIdList(req.body?.followedShopIds);
    const savedItemIds = sanitizeIdList(req.body?.savedItemIds);
    const unfollowedSet = new Set(sanitizeIdList(req.body?.unfollowedShopIds));
    const unsavedSet = new Set(sanitizeIdList(req.body?.unsavedItemIds));
    const unfollowedShopIds = Array.from(unfollowedSet);
    const unsavedItemIds = Array.from(unsavedSet);

    const existingUser = db.prepare('SELECT 1 FROM users WHERE id = ?').get(user.id);
    if (!existingUser) {
      db.prepare(`
        INSERT OR IGNORE INTO users (id, email, password_hash, name, role, avatar_url, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        user.id,
        user.email || 'user@burmeal.app',
        '$2b$10$dummyhashforfirebaseuserauthsincenosqlitepasswordwasprovided',
        user.name || 'User',
        user.role || 'CUSTOMER',
        user.avatarUrl || '',
        new Date().toISOString()
      );
    }

    const now = new Date().toISOString();
    const addedFollows: string[] = [];
    const removedFollows: string[] = [];
    const addedSaves: string[] = [];
    const removedSaves: string[] = [];

    const applySocialTx = db.transaction(() => {
      const insertFollowStmt = db.prepare(
        'INSERT OR IGNORE INTO follows (customer_id, shop_id, created_at) VALUES (?, ?, ?)'
      );
      const deleteFollowStmt = db.prepare(
        'DELETE FROM follows WHERE customer_id = ? AND shop_id = ?'
      );
      const insertSaveStmt = db.prepare(
        'INSERT OR IGNORE INTO saved_items (customer_id, item_id, created_at) VALUES (?, ?, ?)'
      );
      const deleteSaveStmt = db.prepare(
        'DELETE FROM saved_items WHERE customer_id = ? AND item_id = ?'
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

    const updatedFollowRows = db
      .prepare('SELECT shop_id FROM follows WHERE customer_id = ? ORDER BY created_at DESC')
      .all(user.id) as Array<{ shop_id: string }>;
    const updatedSavedRows = db
      .prepare('SELECT item_id FROM saved_items WHERE customer_id = ? ORDER BY created_at DESC')
      .all(user.id) as Array<{ item_id: string }>;

    for (const sId of addedFollows) {
      const countRow = db
        .prepare('SELECT COUNT(DISTINCT customer_id) as cnt FROM follows WHERE shop_id = ?')
        .get(sId) as { cnt: number } | undefined;
      void syncFollowToFirestore(user.id, sId, true, user.email, {
        delta: 1,
        sqliteFollowerCount: Math.max(0, Number(countRow?.cnt) || 0),
      });
    }
    for (const sId of removedFollows) {
      const countRow = db
        .prepare('SELECT COUNT(DISTINCT customer_id) as cnt FROM follows WHERE shop_id = ?')
        .get(sId) as { cnt: number } | undefined;
      void syncFollowToFirestore(user.id, sId, false, user.email, {
        delta: -1,
        sqliteFollowerCount: Math.max(0, Number(countRow?.cnt) || 0),
      });
    }
    for (const iId of addedSaves) {
      const countRow = db
        .prepare('SELECT COUNT(DISTINCT customer_id) as cnt FROM saved_items WHERE item_id = ?')
        .get(iId) as { cnt: number } | undefined;
      void syncSavedItemToFirestore(user.id, iId, true, user.email, {
        delta: 1,
        sqliteSaveCount: Math.max(0, Number(countRow?.cnt) || 0),
      });
    }
    for (const iId of removedSaves) {
      const countRow = db
        .prepare('SELECT COUNT(DISTINCT customer_id) as cnt FROM saved_items WHERE item_id = ?')
        .get(iId) as { cnt: number } | undefined;
      void syncSavedItemToFirestore(user.id, iId, false, user.email, {
        delta: -1,
        sqliteSaveCount: Math.max(0, Number(countRow?.cnt) || 0),
      });
    }

    return res.json({
      success: true,
      followedShopIds: updatedFollowRows.map((r) => r.shop_id).filter(Boolean),
      savedItemIds: updatedSavedRows.map((r) => r.item_id).filter(Boolean),
    });
  } catch (err) {
    console.error('Error syncing user social IDs:', err);
    return res.status(500).json({ error: 'Failed to sync user social IDs' });
  }
});

// 16. Daily Special Posts (Facebook-style feed with 48h automatic expiration)
function formatDailySpecialPostRow(row: any) {
  return {
    id: row.id,
    shopId: row.shop_id,
    shopName: row.shop_name || row.joined_shop_name || 'Local Kitchen',
    shopAvatarImage:
      row.shop_avatar_image || row.joined_profile_image_url || row.joined_avatar_image || undefined,
    shopCountry: row.shop_country || row.joined_country || undefined,
    shopRegion: row.shop_region || row.joined_region || undefined,
    shopCity: row.shop_city || row.joined_city || undefined,
    title: row.title,
    post: row.post,
    image: row.image || undefined,
    imageStoragePath: row.image_storage_path || undefined,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

app.get('/api/daily-specials', async (req: Request, res: Response) => {
  try {
    triggerDailySpecialCleanupBackground();
    const user = getAuthenticatedUser(req);
    const { shopId, query: searchQ, feedType, country, regionId } = req.query;
    const nowIso = new Date().toISOString();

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
    const params: any[] = [nowIso];

    let isViewingOwnShop = false;
    if (shopId && user) {
      const ownShop = db.prepare(`
        SELECT s.owner_id, u.email as owner_email
        FROM shops s
        LEFT JOIN users u ON s.owner_id = u.id
        WHERE s.id = ?
      `).get(String(shopId)) as any;
      if (
        ownShop &&
        (ownShop.owner_id === user.id ||
          (ownShop.owner_email && user.email && ownShop.owner_email.toLowerCase() === user.email.toLowerCase()))
      ) {
        isViewingOwnShop = true;
      }
    }

    if (user?.role !== 'ADMIN' && !isViewingOwnShop) {
      sql += ` AND (s.is_open IS NULL OR s.is_open = 1)`;
      if (!shopId) {
        sql += ` AND s.status = 'APPROVED'`;
      }
    }

    if (shopId) {
      sql += ` AND d.shop_id = ?`;
      params.push(String(shopId));
    } else if (feedType === 'FOLLOWED') {
      if (!user) {
        return res.json({ posts: [] });
      }
      const followRows = db
        .prepare('SELECT shop_id FROM follows WHERE customer_id = ?')
        .all(user.id) as any[];
      if (followRows.length === 0) {
        return res.json({ posts: [] });
      }
      const placeholders = followRows.map(() => '?').join(',');
      sql += ` AND d.shop_id IN (${placeholders})`;
      for (const fr of followRows) params.push(fr.shop_id);
    } else {
      sql += buildRegionSqlClause(regionId as string | undefined, country as string | undefined);
    }

    if (searchQ && String(searchQ).trim()) {
      const like = `%${String(searchQ).trim()}%`;
      sql += ` AND (d.title LIKE ? OR d.post LIKE ? OR s.name LIKE ?)`;
      params.push(like, like, like);
    }

    sql += ` ORDER BY d.created_at DESC`;

    const rows = db.prepare(sql).all(...params) as any[];
    const activePosts = rows
      .map(formatDailySpecialPostRow)
      .filter((p) => !isDailySpecialExpired(p));

    return res.json({ posts: activePosts });
  } catch (err) {
    console.error('Error fetching daily special posts:', err);
    return res.status(500).json({ error: 'Failed to fetch daily special posts' });
  }
});

app.post('/api/daily-specials', async (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const { id: requestedId, shopId, title, post, image, imageStoragePath } = req.body;
    const validation = validateDailySpecialInput({ title, post });
    if (!shopId || !validation.valid) {
      return res.status(400).json({ error: validation.error || 'Required fields missing.' });
    }

    const shop = db
      .prepare(
        `
      SELECT s.*, u.email as owner_email
      FROM shops s
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE s.id = ?
    `
      )
      .get(shopId) as any;
    if (!shop) return res.status(404).json({ error: 'Shop not found' });

    const emailMatches =
      Boolean(shop.owner_email && user.email) &&
      shop.owner_email.toLowerCase() === user.email.toLowerCase();
    if (shop.owner_id !== user.id && !emailMatches && user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Unauthorized to post daily specials for this shop.' });
    }

    await cleanupExpiredDailySpecials();
    const existingForShop = db
      .prepare('SELECT * FROM daily_special_posts WHERE shop_id = ?')
      .all(shop.id) as any[];
    const activeForShop = existingForShop
      .map(formatDailySpecialPostRow)
      .filter((p) => !isDailySpecialExpired(p));
    if (activeForShop.length >= 1) {
      return res.status(409).json({
        error:
          'Only 1 active Daily Special post is allowed at a time. Wait 48 hours for it to expire or delete the current post first.',
      });
    }

    const postId =
      typeof requestedId === 'string' && requestedId.trim()
        ? requestedId.trim()
        : `dsp_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
    const createdAt = new Date().toISOString();
    const expiresAt = computeDailySpecialExpiry(createdAt);
    const shopAvatar = shop.profile_image_url || shop.avatar_image || '';

    let nextSpecialImage = image ? normalizeExternalImageUrl(String(image)) : '';
    let nextSpecialStoragePath = imageStoragePath ? String(imageStoragePath).trim() : '';
    if (
      nextSpecialImage &&
      isPublicHttpUrl(nextSpecialImage) &&
      !isSupabaseStorageUrl(nextSpecialImage, SHOP_PROFILES_BUCKET)
    ) {
      const mirrored = await mirrorRemoteImageUrlToSupabase(nextSpecialImage, 'daily-special', shop.id);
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
      shop.country || '',
      shop.region || '',
      shop.city || '',
      String(title).trim(),
      String(post).trim(),
      nextSpecialImage,
      nextSpecialStoragePath,
      createdAt,
      expiresAt
    );

    const createdRow = db
      .prepare('SELECT * FROM daily_special_posts WHERE id = ?')
      .get(postId) as any;
    const formatted = formatDailySpecialPostRow(createdRow);
    await syncDailySpecialToFirestore(formatted);

    return res.json({ success: true, id: postId, post: formatted });
  } catch (err) {
    console.error('Error creating daily special post:', err);
    return res.status(500).json({ error: 'Failed to publish daily special post' });
  }
});

app.patch('/api/daily-specials/:id', async (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const existing = db
      .prepare(
        `
      SELECT d.*, s.owner_id, u.email as owner_email
      FROM daily_special_posts d
      JOIN shops s ON d.shop_id = s.id
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE d.id = ?
    `
      )
      .get(req.params.id) as any;

    if (!existing) {
      return res.status(404).json({ error: 'Daily special post not found' });
    }

    const emailMatches =
      Boolean(existing.owner_email && user.email) &&
      existing.owner_email.toLowerCase() === user.email.toLowerCase();
    if (existing.owner_id !== user.id && !emailMatches && user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Unauthorized to edit this daily special post.' });
    }

    const { title, post, image, imageStoragePath } = req.body;
    const validation = validateDailySpecialInput({ title, post });
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error || 'Required fields missing.' });
    }

    let nextImage =
      image !== undefined ? (image ? normalizeExternalImageUrl(String(image)) : '') : existing.image || '';
    let nextStoragePath =
      imageStoragePath !== undefined
        ? imageStoragePath
          ? String(imageStoragePath).trim()
          : ''
        : existing.image_storage_path || '';

    if (
      nextImage &&
      isPublicHttpUrl(nextImage) &&
      !isSupabaseStorageUrl(nextImage, SHOP_PROFILES_BUCKET)
    ) {
      const mirrored = await mirrorRemoteImageUrlToSupabase(
        nextImage,
        'daily-special',
        existing.shop_id
      );
      if (mirrored) {
        nextImage = mirrored.publicUrl;
        nextStoragePath = mirrored.storagePath;
      }
    }

    const imagesToRemove: string[] = [];
    if (
      existing.image_storage_path &&
      existing.image_storage_path !== nextStoragePath &&
      existing.image_storage_path !== nextImage
    ) {
      imagesToRemove.push(existing.image_storage_path);
    }
    if (
      existing.image &&
      existing.image !== nextImage &&
      existing.image !== nextStoragePath
    ) {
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

    const updatedRow = db
      .prepare('SELECT * FROM daily_special_posts WHERE id = ?')
      .get(req.params.id) as any;
    const formatted = formatDailySpecialPostRow(updatedRow);
    await syncDailySpecialToFirestore(formatted);

    return res.json({ success: true, id: req.params.id, post: formatted });
  } catch (err) {
    console.error('Error updating daily special post:', err);
    return res.status(500).json({ error: 'Failed to update daily special post' });
  }
});

app.delete('/api/daily-specials/:id', async (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const existing = db
      .prepare(
        `
      SELECT d.*, s.owner_id, u.email as owner_email
      FROM daily_special_posts d
      JOIN shops s ON d.shop_id = s.id
      LEFT JOIN users u ON s.owner_id = u.id
      WHERE d.id = ?
    `
      )
      .get(req.params.id) as any;

    if (!existing) {
      await deleteDailySpecialFromFirestore(req.params.id);
      return res.json({ success: true });
    }

    const emailMatches =
      Boolean(existing.owner_email && user.email) &&
      existing.owner_email.toLowerCase() === user.email.toLowerCase();
    if (existing.owner_id !== user.id && !emailMatches && user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Unauthorized to delete this daily special post.' });
    }

    await removeServerSupabaseImages([existing.image_storage_path, existing.image]);
    deleteDailySpecialPostFromDb(req.params.id);
    await deleteDailySpecialFromFirestore(req.params.id);

    return res.json({ success: true });
  } catch (err) {
    console.error('Error deleting daily special post:', err);
    return res.status(500).json({ error: 'Failed to delete daily special post' });
  }
});

app.post('/api/storage/cleanup', async (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    if (user.role !== 'SHOP_OWNER' && user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Shop owner or admin access required.' });
    }

    const rawPaths = Array.isArray(req.body?.paths) ? req.body.paths.slice(0, 20) : [];
    const candidatePaths: string[] = rawPaths
      .filter((entry: unknown): entry is string => typeof entry === 'string')
      .map((entry: string) => extractDeletableSupabasePath(entry, SHOP_PROFILES_BUCKET))
      .filter((p: string | null): p is string => Boolean(p));

    let allowedPaths: string[] = candidatePaths;
    if (user.role !== 'ADMIN') {
      const ownedShops = db
        .prepare(
          `SELECT s.id FROM shops s
           LEFT JOIN users u ON s.owner_id = u.id
           WHERE s.owner_id = ? OR LOWER(u.email) = LOWER(?)`
        )
        .all(user.id, user.email || '') as Array<{ id: string }>;
      const ownerIds = Array.from(new Set([user.id, ...ownedShops.map((s) => s.id)].filter(Boolean)))
        .map((id) => id.replace(/[^a-zA-Z0-9_-]/g, '_'));
      allowedPaths = candidatePaths.filter((p: string) =>
        ownerIds.some(
          (safeId) =>
            p.startsWith(`public/${safeId}-`) ||
            p.startsWith(`public/cover-${safeId}-`) ||
            p.startsWith(`public/menu-item-${safeId}-`) ||
            p.startsWith(`public/daily-special-${safeId}-`)
        )
      );
    }

    const removed = await removeServerSupabaseImages(allowedPaths);
    return res.json({ success: true, removed });
  } catch (err) {
    console.error('Storage cleanup error:', err);
    return res.status(500).json({ error: 'Failed to clean up storage objects.' });
  }
});

app.post('/api/storage/mirror-url', async (req: Request, res: Response) => {
  try {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    if (user.role !== 'SHOP_OWNER' && user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Shop owner or admin access required.' });
    }

    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const kind =
      req.body?.kind === 'profile' ||
      req.body?.kind === 'cover' ||
      req.body?.kind === 'daily-special'
        ? req.body.kind
        : 'menu-item';
    const requestedScopeId = typeof req.body?.scopeId === 'string' ? req.body.scopeId.trim() : '';

    let safeScopeId = user.id;
    if (requestedScopeId) {
      if (user.role === 'ADMIN' || requestedScopeId === user.id) {
        safeScopeId = requestedScopeId;
      } else {
        const ownedShop = db
          .prepare(
            `SELECT s.id FROM shops s
             LEFT JOIN users u ON s.owner_id = u.id
             WHERE s.id = ? AND (s.owner_id = ? OR LOWER(u.email) = LOWER(?))`
          )
          .get(requestedScopeId, user.id, user.email || '') as { id: string } | undefined;
        if (!ownedShop) {
          return res.status(403).json({ error: 'Not authorized to upload for this shop.' });
        }
        safeScopeId = ownedShop.id;
      }
    }

    const cleanUrl = normalizeExternalImageUrl(rawUrl);
    if (!cleanUrl) {
      return res.status(400).json({ error: 'Valid image URL required.' });
    }
    if (isSupabaseStorageUrl(cleanUrl, SHOP_PROFILES_BUCKET)) {
      return res.json({
        success: true,
        publicUrl: cleanUrl,
        storagePath: extractDeletableSupabasePath(cleanUrl, SHOP_PROFILES_BUCKET),
        mirrored: false,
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
      mirrored: true,
    });
  } catch (err) {
    console.error('Storage mirror error:', err);
    return res.status(500).json({ error: 'Failed to mirror external image to Supabase.' });
  }
});

// 14b. AI Shop Assistant (Strictly scoped to authenticated shop owner)
const SHOP_FIELD_TO_SQL_COL: Record<string, string> = {
  name: 'name',
  bio: 'bio',
  operatingHours: 'operating_hours',
  phoneNumber: 'phone_number',
  isOpen: 'is_open',
  address: 'address',
  cuisineType: 'cuisine_type',
  locationArea: 'location_area',
  whatsappPhone: 'whatsapp_phone',
  viberPhone: 'viber_phone',
  lineId: 'line_id',
  facebookUrl: 'facebook_url',
  website: 'website',
  city: 'city',
  region: 'region',
  country: 'country',
};

function mapShopRowToAssistantSnapshot(row: any): AssistantShopSnapshot {
  return {
    id: row.id,
    ownerId: row.owner_id || row.ownerId || '',
    ownerEmail: row.owner_email || row.ownerEmail || '',
    name: row.name || '',
    bio: row.bio || '',
    cuisineType: row.cuisine_type ?? row.cuisineType ?? '',
    locationArea: row.location_area ?? row.locationArea ?? '',
    address: row.address || '',
    city: row.city || '',
    region: row.region || '',
    country: row.country || '',
    phoneNumber: row.phone_number ?? row.phoneNumber ?? '',
    whatsappPhone: row.whatsapp_phone ?? row.whatsappPhone ?? '',
    viberPhone: row.viber_phone ?? row.viberPhone ?? '',
    lineId: row.line_id ?? row.lineId ?? '',
    facebookUrl: row.facebook_url ?? row.facebookUrl ?? '',
    website: row.website || '',
    operatingHours: row.operating_hours ?? row.operatingHours ?? '',
    isOpen: row.is_open !== undefined ? Boolean(row.is_open) : row.isOpen !== undefined ? Boolean(row.isOpen) : true,
    isPremium: Boolean(row.is_premium ?? row.isPremium),
    latitude: typeof row.latitude === 'number' ? row.latitude : null,
    longitude: typeof row.longitude === 'number' ? row.longitude : null,
    profileImageUrl: row.profile_image_url ?? row.profileImageUrl ?? '',
    avatarImage: row.avatar_image ?? row.avatarImage ?? '',
    coverImage: row.cover_image ?? row.coverImage ?? '',
  };
}

async function loadTrustedVisionImage(imageUrl: string | undefined): Promise<InlineVisionImage | undefined> {
  if (!imageUrl) return undefined;
  const configuredSupabaseUrl =
    normalizeSupabaseOriginUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL) || '';
  if (!isTrustedSupabaseAssetUrl(imageUrl, configuredSupabaseUrl, SHOP_PROFILES_BUCKET)) {
    return undefined;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(imageUrl, { signal: controller.signal });
    if (!resp.ok) return undefined;
    const rawMime = (resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const mimeType =
      rawMime === 'image/png' || rawMime === 'image/jpeg' || rawMime === 'image/webp' || rawMime === 'image/gif'
        ? rawMime
        : 'image/jpeg';
    const contentLength = Number(resp.headers.get('content-length') || '0');
    if (contentLength > 3 * 1024 * 1024) return undefined;
    const arrayBuf = await resp.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 3 * 1024 * 1024) return undefined;
    return {
      mimeType,
      dataBase64: Buffer.from(arrayBuf).toString('base64'),
    };
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeout);
  }
}

function mapMenuRowToAssistantSnapshot(row: any): AssistantMenuItemSnapshot {
  let parsedDays: string[] | null = null;
  if (Array.isArray(row.availableDays)) {
    parsedDays = row.availableDays.filter((d: unknown) => typeof d === 'string');
  } else if (typeof row.available_days === 'string' && row.available_days.trim()) {
    try {
      const candidate = JSON.parse(row.available_days);
      if (Array.isArray(candidate)) {
        parsedDays = candidate.filter((d: unknown) => typeof d === 'string');
      }
    } catch {
      parsedDays = null;
    }
  }
  return {
    id: row.id,
    shopId: row.shop_id || row.shopId,
    title: row.title || '',
    category: row.category || '',
    description: row.description || '',
    price: Number(row.price) || 0,
    menuType: (row.menu_type || row.menuType || 'PERMANENT') as AssistantMenuItemSnapshot['menuType'],
    availableDays: parsedDays,
    isHalal: Boolean(row.is_halal ?? row.isHalal),
    isVegetarian: Boolean(row.is_vegetarian ?? row.isVegetarian),
    image: row.image || '',
    imageStoragePath: row.image_storage_path ?? row.imageStoragePath ?? null,
    unitLabel: row.unit_label ?? row.unitLabel ?? null,
    stockStatus: row.stock_status ?? row.stockStatus ?? null,
    specialDate: row.special_date ?? row.specialDate ?? null,
    createdAt: row.created_at ?? row.createdAt,
    expiresAt: row.expires_at ?? row.expiresAt ?? null,
  };
}

interface AssistantAuthCaller {
  id: string;
  email: string;
  role: string;
  authSource: 'firebase' | 'session';
}

let cachedAssistantServiceSupabase: ReturnType<typeof createClient> | null = null;
let cachedAssistantServiceUrl = '';
let cachedAssistantServiceKey = '';

function getAssistantServiceSupabase() {
  const url = normalizeSupabaseOriginUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL);
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim().replace(/^['"]|['"]$/g, '');
  if (!url || !serviceRoleKey) {
    return null;
  }
  if (
    !cachedAssistantServiceSupabase ||
    cachedAssistantServiceUrl !== url ||
    cachedAssistantServiceKey !== serviceRoleKey
  ) {
    cachedAssistantServiceSupabase = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    cachedAssistantServiceUrl = url;
    cachedAssistantServiceKey = serviceRoleKey;
  }
  return cachedAssistantServiceSupabase;
}

async function resolveAssistantCaller(req: Request): Promise<AssistantAuthCaller | null> {
  const authHeader = (req.headers.authorization || '').trim();
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!bearer) return null;

  // 1. Prefer cryptographic Firebase Auth ID token verification when client sends a JWT
  if (looksLikeJwt(bearer)) {
    const verified = await verifyFirebaseIdToken(bearer);
    if (!verified) return null;
    const localUser = verified.email
      ? (db.prepare('SELECT id, email, role FROM users WHERE LOWER(email) = LOWER(?)').get(verified.email) as
          | { id: string; email: string; role: string }
          | undefined)
      : undefined;
    return {
      id: verified.uid,
      email: verified.email || localUser?.email || '',
      role: localUser?.role || 'CUSTOMER',
      authSource: 'firebase',
    };
  }

  // 2. Fallback to existing server-issued bearer session tokens (tok_...)
  const sessionUser = getAuthenticatedUser(req);
  if (!sessionUser) return null;
  return {
    id: sessionUser.id,
    email: sessionUser.email || '',
    role: sessionUser.role || 'CUSTOMER',
    authSource: 'session',
  };
}

async function verifyOwnedShopForAssistant(req: Request, requestedShopId: string) {
  const user = await resolveAssistantCaller(req);
  if (!user) {
    return { status: 401 as const, error: 'Authentication required to use BurMeal Help.' };
  }
  const cleanShopId = (requestedShopId || '').trim();
  if (!cleanShopId) {
    return { status: 400 as const, error: 'Shop ID is required.' };
  }

  let shopRow = db
    .prepare(
      `SELECT s.*, u.email as owner_email
       FROM shops s
       LEFT JOIN users u ON s.owner_id = u.id
       WHERE s.id = ?`
    )
    .get(cleanShopId) as any;

  if (!shopRow) {
    const fsShop = await getShopByIdFromFirestore(cleanShopId);
    if (!fsShop) {
      return { status: 404 as const, error: 'Shop not found.' };
    }
    const fsOwnerEmail = (fsShop.ownerEmail || '').trim().toLowerCase();
    const fsEmailMatches = Boolean(fsOwnerEmail && user.email) && fsOwnerEmail === user.email.toLowerCase();
    if (fsShop.ownerId !== user.id && !fsEmailMatches && user.role !== 'ADMIN') {
      return { status: 403 as const, error: 'You are not authorized to manage this shop.' };
    }
    // Mirror verified Firestore shop into SQLite so assistant edits stay consistent across stores.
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
      fsShop.name || 'My Shop',
      fsShop.bio || '',
      fsShop.coverImage || '',
      fsShop.avatarImage || '',
      fsShop.profileImageUrl || '',
      fsShop.status || 'APPROVED',
      fsShop.cuisineType || 'Burmese Cuisine',
      fsShop.locationArea || '',
      fsShop.address || '',
      fsShop.city || '',
      fsShop.region || '',
      fsShop.country || '',
      fsShop.facebookUrl || '',
      fsShop.website || '',
      fsShop.whatsappPhone || '',
      fsShop.viberPhone || '',
      fsShop.lineId || '',
      fsShop.phoneNumber || '',
      fsShop.isOpen !== false ? 1 : 0,
      fsShop.operatingHours || '8:00 AM - 8:00 PM',
      serializeShopServiceBadges(fsShop.serviceBadges),
      fsShop.isPremium ? 1 : 0,
      fsShop.createdAt || new Date().toISOString()
    );
    shopRow = db
      .prepare(
        `SELECT s.*, u.email as owner_email
         FROM shops s
         LEFT JOIN users u ON s.owner_id = u.id
         WHERE s.id = ?`
      )
      .get(cleanShopId) as any;
    if (!shopRow) {
      return { status: 500 as const, error: 'Unable to load shop profile.' };
    }
  }

  const emailMatches =
    Boolean(shopRow.owner_email && user.email) &&
    shopRow.owner_email.toLowerCase() === user.email.toLowerCase();

  if (shopRow.owner_id !== user.id && !emailMatches && user.role !== 'ADMIN') {
    return { status: 403 as const, error: 'You are not authorized to manage this shop.' };
  }

  return {
    status: 200 as const,
    user,
    shopRow,
    shopSnapshot: mapShopRowToAssistantSnapshot(shopRow),
  };
}

function loadShopItemsForAssistant(shopId: string): AssistantMenuItemSnapshot[] {
  const rows = db
    .prepare(
      `SELECT id, shop_id, title, description, image, image_storage_path, price, category, menu_type,
              is_vegetarian, is_halal, special_date, available_days, unit_label, stock_status, created_at, expires_at
       FROM menu_items
       WHERE shop_id = ?
       ORDER BY created_at DESC`
    )
    .all(shopId) as any[];
  return rows
    .filter(
      (row) =>
        !isWeeklyMenuItemExpired({
          menuType: row.menu_type,
          createdAt: row.created_at,
          expiresAt: row.expires_at,
        })
    )
    .map(mapMenuRowToAssistantSnapshot);
}

app.post('/api/assistant/upload', async (req: Request, res: Response) => {
  try {
    const { shopId, filename, mimeType, dataBase64, dataUrl } = req.body || {};
    const authResult = await verifyOwnedShopForAssistant(req, typeof shopId === 'string' ? shopId : '');
    if (authResult.status !== 200) {
      return res.status(authResult.status).json({ error: authResult.error });
    }

    const parsed = parseAssistantBase64Image({
      dataBase64: dataBase64 ?? dataUrl,
      mimeType,
      filename,
    });
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const serviceSupabase = getAssistantServiceSupabase();
    if (!serviceSupabase) {
      return res.status(503).json({
        error:
          'Server-side Supabase upload is not configured yet. Please add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Settings > Secrets.',
      });
    }

    const storagePath = buildAssistantMenuUploadPath(
      authResult.shopRow.id,
      parsed.filename,
      nextServerUploadTs(),
      parsed.mimeType
    );

    const { error: uploadError } = await serviceSupabase.storage
      .from(SHOP_PROFILES_BUCKET)
      .upload(storagePath, parsed.buffer, {
        contentType: parsed.mimeType,
        upsert: false,
      });

    if (uploadError) {
      console.error('Assistant Supabase upload error:', uploadError.message);
      return res.status(502).json({ error: `Failed to upload image: ${uploadError.message}` });
    }

    const { data: publicUrlData } = serviceSupabase.storage
      .from(SHOP_PROFILES_BUCKET)
      .getPublicUrl(storagePath);

    return res.json({
      success: true,
      publicUrl: publicUrlData.publicUrl,
      imageUrl: publicUrlData.publicUrl,
      storagePath,
    });
  } catch (err) {
    console.error('Assistant upload handler error:', err);
    return res.status(500).json({ error: 'Failed to process image upload.' });
  }
});

const handleAssistantChat = async (req: Request, res: Response) => {
  try {
    await cleanupExpiredWeeklyMenuItems();
    const { shopId, message, history, imageUrl, imageStoragePath, lang } = req.body || {};

    const authResult = await verifyOwnedShopForAssistant(req, typeof shopId === 'string' ? shopId : '');
    if (authResult.status !== 200) {
      return res.status(authResult.status).json({ error: authResult.error });
    }

    const cleanMessage = typeof message === 'string' ? message.trim() : '';
    const safeImageUrl = validateShopAssistantImageUrl(imageUrl);
    const safeStoragePath =
      typeof imageStoragePath === 'string' && imageStoragePath.trim()
        ? extractDeletableSupabasePath(imageStoragePath.trim(), SHOP_PROFILES_BUCKET) || null
        : safeImageUrl
        ? extractDeletableSupabasePath(safeImageUrl, SHOP_PROFILES_BUCKET) || null
        : null;

    if (!cleanMessage && !safeImageUrl) {
      return res.status(400).json({ error: 'Please enter a message or attach a dish image.' });
    }

    let currentShopRow = authResult.shopRow;
    let currentShopSnapshot = authResult.shopSnapshot;

    // Seed any Firestore-only items for this owned shop into SQLite so menu lookup matches live dashboard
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
            fi.description || '',
            fi.image || '',
            fi.imageStoragePath || null,
            Number(fi.price) || 0,
            fi.category || 'Noodles & Broth',
            fi.menuType || 'PERMANENT',
            fi.isVegetarian ? 1 : 0,
            fi.isHalal ? 1 : 0,
            fi.specialDate || null,
            Array.isArray(fi.availableDays) ? JSON.stringify(fi.availableDays) : null,
            fi.unitLabel || null,
            fi.stockStatus || null,
            fi.createdAt || new Date().toISOString(),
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
      lang: lang === 'my' ? 'my' : 'en',
      executors: {
        getShop: () => currentShopSnapshot,
        getMenuItems: () => loadShopItemsForAssistant(currentShopRow.id),
        getShopInsights: () => {
          const items = loadShopItemsForAssistant(currentShopRow.id);
          const followerRow = db
            .prepare('SELECT COUNT(*) as cnt FROM follows WHERE shop_id = ?')
            .get(currentShopRow.id) as { cnt?: number } | undefined;
          const specialRows = db
            .prepare('SELECT * FROM daily_special_posts WHERE shop_id = ?')
            .all(currentShopRow.id) as any[];
          const activeSpecialCount = specialRows
            .map(formatDailySpecialPostRow)
            .filter((p) => !isDailySpecialExpired(p)).length;
          return computeShopInsights(
            currentShopSnapshot,
            items,
            Number(followerRow?.cnt) || 0,
            activeSpecialCount
          );
        },
        updateShopInfo: async (updates) => {
          const assignments: string[] = [];
          const values: unknown[] = [];
          const applied: Record<string, unknown> = {};

          for (const [field, value] of Object.entries(updates)) {
            const sqlCol = SHOP_FIELD_TO_SQL_COL[field];
            if (!sqlCol) continue;
            assignments.push(`${sqlCol} = ?`);
            values.push(field === 'isOpen' ? (value ? 1 : 0) : value);
            applied[field] = value;
          }

          if (assignments.length > 0) {
            values.push(currentShopRow.id);
            db.prepare(`UPDATE shops SET ${assignments.join(', ')} WHERE id = ?`).run(...values);
            const refreshed = db
              .prepare(
                `SELECT s.*, u.email as owner_email
                 FROM shops s
                 LEFT JOIN users u ON s.owner_id = u.id
                 WHERE s.id = ?`
              )
              .get(currentShopRow.id) as any;
            if (refreshed) {
              currentShopRow = refreshed;
              currentShopSnapshot = mapShopRowToAssistantSnapshot(refreshed);
              await syncShopToFirestore(refreshed);
            }
          }

          return { updatedFields: applied, shop: currentShopSnapshot };
        },
        addMenuItem: async (input) => {
          const itemId = `item_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
          if (isLimitedMenuType(input.menuType)) {
            const existingShopItems = db
              .prepare(
                'SELECT id, menu_type as menuType, created_at as createdAt, expires_at as expiresAt FROM menu_items WHERE shop_id = ?'
              )
              .all(currentShopRow.id) as Array<{
              id: string;
              menuType: 'WEEKLY' | 'PERMANENT' | 'SPECIAL' | 'GROCERY';
              createdAt?: string;
              expiresAt?: string;
            }>;
            const limitCheck = validateMenuItemLimit(
              existingShopItems,
              input.menuType,
              itemId,
              Boolean(currentShopRow.is_premium)
            );
            if (!limitCheck.allowed) {
              return { ok: false, error: limitCheck.error || 'Menu item limit reached for this menu type.' };
            }
          }

          const rawImage = input.image || safeImageUrl || '';
          const finalImage = rawImage;
          const finalStoragePath =
            safeStoragePath && finalImage === safeImageUrl
              ? safeStoragePath
              : extractDeletableSupabasePath(finalImage, SHOP_PROFILES_BUCKET) || null;

          const now = new Date().toISOString();
          const resolvedExpiresAt =
            input.menuType === 'WEEKLY' ? computeWeeklyMenuExpiry(now) : null;

          db.prepare(
            `INSERT INTO menu_items (
              id, shop_id, title, description, image, image_storage_path, price, category, menu_type,
              is_vegetarian, is_halal, special_date, available_days, unit_label, stock_status, created_at, expires_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            itemId,
            currentShopRow.id,
            input.title,
            input.description || '',
            finalImage,
            finalStoragePath,
            Number(input.price),
            input.category,
            input.menuType,
            input.isVegetarian ? 1 : 0,
            input.isHalal ? 1 : 0,
            input.specialDate || null,
            input.availableDays && input.availableDays.length > 0
              ? JSON.stringify(input.availableDays)
              : null,
            input.unitLabel || null,
            input.stockStatus || null,
            now,
            resolvedExpiresAt
          );

          const createdRow = db
            .prepare(
              `SELECT m.*, s.name as shop_name,
                      s.country as shop_country, s.region as shop_region, s.city as shop_city
               FROM menu_items m
               JOIN shops s ON m.shop_id = s.id
               WHERE m.id = ?`
            )
            .get(itemId) as any;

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
              expires_at: resolvedExpiresAt,
            }),
          };
        },
        updateMenuItem: async (itemIdOrName, updates) => {
          const shopItems = loadShopItemsForAssistant(currentShopRow.id);
          const matched = matchShopMenuItemByNameOrId(
            shopItems as any,
            itemIdOrName.itemName,
            itemIdOrName.itemId
          );
          if (!matched) {
            return {
              ok: false,
              error: 'No matching menu item found in this shop. Please check the exact dish name.',
            };
          }

          const existingRow = db
            .prepare('SELECT * FROM menu_items WHERE id = ? AND shop_id = ?')
            .get(matched.id, currentShopRow.id) as any;
          if (!existingRow) {
            return { ok: false, error: 'Menu item not found for this shop.' };
          }

          const nextMenuType = (updates.menuType as string | undefined) || existingRow.menu_type;
          if (nextMenuType !== existingRow.menu_type && isLimitedMenuType(nextMenuType as any)) {
            const existingShopItems = db
              .prepare(
                'SELECT id, menu_type as menuType, created_at as createdAt, expires_at as expiresAt FROM menu_items WHERE shop_id = ?'
              )
              .all(currentShopRow.id) as Array<{
              id: string;
              menuType: 'WEEKLY' | 'PERMANENT' | 'SPECIAL' | 'GROCERY';
              createdAt?: string;
              expiresAt?: string;
            }>;
            const limitCheck = validateMenuItemLimit(
              existingShopItems,
              nextMenuType as any,
              existingRow.id,
              Boolean(currentShopRow.is_premium)
            );
            if (!limitCheck.allowed) {
              return { ok: false, error: limitCheck.error || 'Menu item limit reached for that menu type.' };
            }
          }

          const nextImage =
            typeof updates.image === 'string' && updates.image.trim()
              ? updates.image.trim()
              : existingRow.image;
          const nextStoragePath =
            typeof updates.image === 'string' && updates.image.trim()
              ? safeStoragePath && updates.image.trim() === safeImageUrl
                ? safeStoragePath
                : extractDeletableSupabasePath(nextImage, SHOP_PROFILES_BUCKET) || null
              : existingRow.image_storage_path;

          const resolvedExpiresAt = resolveMenuItemExpiryOnUpdate({
            existingMenuType: existingRow.menu_type,
            existingCreatedAt: existingRow.created_at,
            existingExpiresAt: existingRow.expires_at,
            nextMenuType,
          });

          db.prepare(
            `UPDATE menu_items
             SET title = ?, description = ?, image = ?, image_storage_path = ?, price = ?,
                 category = ?, menu_type = ?, is_vegetarian = ?, is_halal = ?,
                 special_date = ?, available_days = ?, unit_label = ?, stock_status = ?, expires_at = ?
             WHERE id = ? AND shop_id = ?`
          ).run(
            typeof updates.title === 'string' ? updates.title : existingRow.title,
            typeof updates.description === 'string' ? updates.description : existingRow.description,
            nextImage,
            nextStoragePath,
            typeof updates.price === 'number' ? updates.price : existingRow.price,
            typeof updates.category === 'string' ? updates.category : existingRow.category,
            nextMenuType,
            typeof updates.isVegetarian === 'boolean'
              ? updates.isVegetarian
                ? 1
                : 0
              : existingRow.is_vegetarian,
            typeof updates.isHalal === 'boolean'
              ? updates.isHalal
                ? 1
                : 0
              : existingRow.is_halal,
            typeof updates.specialDate === 'string' ? updates.specialDate : existingRow.special_date,
            Array.isArray(updates.availableDays)
              ? JSON.stringify(updates.availableDays)
              : existingRow.available_days,
            typeof updates.unitLabel === 'string' ? updates.unitLabel : existingRow.unit_label,
            typeof updates.stockStatus === 'string' ? updates.stockStatus : existingRow.stock_status,
            resolvedExpiresAt,
            existingRow.id,
            currentShopRow.id
          );

          const updatedRow = db
            .prepare(
              `SELECT m.*, s.name as shop_name,
                      s.country as shop_country, s.region as shop_region, s.city as shop_city
               FROM menu_items m
               JOIN shops s ON m.shop_id = s.id
               WHERE m.id = ? AND m.shop_id = ?`
            )
            .get(existingRow.id, currentShopRow.id) as any;

          if (updatedRow) {
            await syncMenuItemToFirestore(updatedRow, currentShopRow);
          }

          return {
            ok: true,
            item: mapMenuRowToAssistantSnapshot(updatedRow || existingRow),
            updatedFields: updates,
          };
        },
        bulkUpdateMenuItems: async (args) => {
          const allRows = db
            .prepare('SELECT * FROM menu_items WHERE shop_id = ? ORDER BY created_at DESC')
            .all(currentShopRow.id) as any[];
          const activeRows = allRows.filter(
            (row) =>
              !isWeeklyMenuItemExpired({
                menuType: row.menu_type,
                createdAt: row.created_at,
                expiresAt: row.expires_at,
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
            matchedRows = matchedRows.filter((r) => String(r.category || '').toLowerCase().includes(catQ));
          }
          matchedRows = matchedRows.slice(0, MAX_BULK_UPDATE_ITEMS);

          if (matchedRows.length === 0) {
            return { ok: false, error: 'No matching menu items found in your shop for that filter.' };
          }

          const changeParts: string[] = [];
          if (args.percentDelta !== undefined) {
            changeParts.push(`Price ${args.percentDelta > 0 ? '+' : ''}${args.percentDelta}%`);
          }
          if (args.fixedDelta !== undefined) {
            changeParts.push(`Price ${args.fixedDelta > 0 ? '+' : ''}${args.fixedDelta}`);
          }
          if (args.availableDays !== undefined) {
            changeParts.push(
              args.availableDays && args.availableDays.length > 0
                ? `Days: ${args.availableDays.join(', ')}`
                : 'Cleared scheduled days'
            );
          }
          if (args.stockStatus !== undefined) changeParts.push(`Stock: ${args.stockStatus}`);
          if (args.isHalal !== undefined) changeParts.push(args.isHalal ? 'Halal: Yes' : 'Halal: No');
          if (args.isVegetarian !== undefined) {
            changeParts.push(args.isVegetarian ? 'Vegetarian: Yes' : 'Vegetarian: No');
          }

          const updatedTitles: string[] = [];
          const updateStmt = db.prepare(
            `UPDATE menu_items
             SET price = ?, available_days = ?, stock_status = ?, is_halal = ?, is_vegetarian = ?
             WHERE id = ? AND shop_id = ?`
          );

          for (const row of matchedRows) {
            const nextPrice =
              args.percentDelta !== undefined || args.fixedDelta !== undefined
                ? computeBulkPriceValue(Number(row.price) || 0, args.percentDelta, args.fixedDelta)
                : Number(row.price) || 0;
            const nextDays =
              args.availableDays !== undefined
                ? args.availableDays && args.availableDays.length > 0
                  ? JSON.stringify(args.availableDays)
                  : null
                : row.available_days;
            const nextStock = args.stockStatus !== undefined ? args.stockStatus : row.stock_status;
            const nextHalal = args.isHalal !== undefined ? (args.isHalal ? 1 : 0) : row.is_halal;
            const nextVeg =
              args.isVegetarian !== undefined ? (args.isVegetarian ? 1 : 0) : row.is_vegetarian;

            updateStmt.run(nextPrice, nextDays, nextStock, nextHalal, nextVeg, row.id, currentShopRow.id);
            const refreshed = db
              .prepare(
                `SELECT m.*, s.name as shop_name,
                        s.country as shop_country, s.region as shop_region, s.city as shop_city
                 FROM menu_items m
                 JOIN shops s ON m.shop_id = s.id
                 WHERE m.id = ? AND m.shop_id = ?`
              )
              .get(row.id, currentShopRow.id) as any;
            if (refreshed) {
              await syncMenuItemToFirestore(refreshed, currentShopRow);
            }
            updatedTitles.push(String(row.title || row.id));
          }

          return {
            ok: true,
            updatedCount: updatedTitles.length,
            itemTitles: updatedTitles,
            changesDescription: changeParts.join(' · ') || 'Updated items',
          };
        },
        createDailySpecialPost: async ({ title, post, image }) => {
          await cleanupExpiredDailySpecials();
          const validation = validateDailySpecialInput({ title, post });
          if (!validation.valid) {
            return { ok: false, error: validation.error || 'Please provide a valid title and post message.' };
          }
          const existingForShop = db
            .prepare('SELECT * FROM daily_special_posts WHERE shop_id = ?')
            .all(currentShopRow.id) as any[];
          const activeForShop = existingForShop
            .map(formatDailySpecialPostRow)
            .filter((p) => !isDailySpecialExpired(p));
          if (activeForShop.length >= 1) {
            return {
              ok: false,
              error:
                'You already have 1 active Daily Special post (48h limit). Delete or wait for it to expire before posting another.',
            };
          }

          const postId = `dsp_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
          const createdAt = new Date().toISOString();
          const expiresAt = computeDailySpecialExpiry(createdAt);
          const shopAvatar = currentShopRow.profile_image_url || currentShopRow.avatar_image || '';
          const nextImage = image || safeImageUrl || '';
          const nextStoragePath =
            nextImage && nextImage === safeImageUrl && safeStoragePath
              ? safeStoragePath
              : nextImage
              ? extractDeletableSupabasePath(nextImage, SHOP_PROFILES_BUCKET) || ''
              : '';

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
            currentShopRow.country || '',
            currentShopRow.region || '',
            currentShopRow.city || '',
            title.trim(),
            post.trim(),
            nextImage,
            nextStoragePath,
            createdAt,
            expiresAt
          );

          const createdRow = db
            .prepare('SELECT * FROM daily_special_posts WHERE id = ?')
            .get(postId) as any;
          const formatted = formatDailySpecialPostRow(createdRow);
          await syncDailySpecialToFirestore(formatted);
          return {
            ok: true,
            specialPost: {
              id: formatted.id,
              title: formatted.title,
              post: formatted.post,
              image: formatted.image || '',
              expiresAt: formatted.expiresAt,
            },
          };
        },
        findMenuItemForDelete: (itemIdOrName) => {
          const shopItems = loadShopItemsForAssistant(currentShopRow.id);
          const matched = matchShopMenuItemByNameOrId(
            shopItems as any,
            itemIdOrName.itemName,
            itemIdOrName.itemId
          );
          return matched ? (matched as unknown as AssistantMenuItemSnapshot) : null;
        },
      },
    });

    return res.json({
      success: true,
      ...result,
    });
  } catch (err: any) {
    console.error('BurMeal Help (Shop) chat error:', err);
    const status =
      typeof err?.statusCode === 'number'
        ? err.statusCode
        : typeof err?.status === 'number'
        ? err.status
        : 500;
    const message =
      status === 429
        ? 'BurMeal Help rate limit reached. Please wait a moment and try again.'
        : status === 401 || status === 403
        ? 'BurMeal Help could not authenticate with Gemini API.'
        : err?.message || 'BurMeal Help encountered an error. Please try again.';
    return res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
};

app.post('/api/assistant/chat', handleAssistantChat);
app.post('/api/shop-assistant/chat', handleAssistantChat);

const handleAssistantConfirmDelete = async (req: Request, res: Response) => {
  try {
    const { shopId, itemId, confirmed } = req.body || {};
    if (!shouldExecuteDelete(confirmed)) {
      return res.status(400).json({ error: 'Explicit confirmation is required before deleting a menu item.' });
    }
    const authResult = await verifyOwnedShopForAssistant(req, typeof shopId === 'string' ? shopId : '');
    if (authResult.status !== 200) {
      return res.status(authResult.status).json({ error: authResult.error });
    }

    const cleanItemId = typeof itemId === 'string' ? itemId.trim() : '';
    if (!cleanItemId) {
      return res.status(400).json({ error: 'Menu item ID is required to confirm deletion.' });
    }

    const existingRow = db
      .prepare('SELECT * FROM menu_items WHERE id = ? AND shop_id = ?')
      .get(cleanItemId, authResult.shopRow.id) as any;

    if (!existingRow) {
      return res.status(404).json({ error: 'Menu item not found inside your shop.' });
    }

    const mediaTargets = collectMenuItemMediaTargets(existingRow);
    deleteMenuItemCascadeFromDb(existingRow.id);
    await deleteMenuItemFromFirestore(existingRow.id);
    await adjustShopItemCountInFirestore(authResult.shopRow.id, -1);
    if (mediaTargets.length > 0) {
      void removeUnreferencedServerSupabaseImages(mediaTargets);
    }

    const action: AssistantActionCard = {
      id: `act_deleted_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'ITEM_DELETED',
      summary: `Deleted "${existingRow.title}" from your menu.`,
      item: {
        id: existingRow.id,
        title: existingRow.title,
        category: existingRow.category,
        price: Number(existingRow.price) || 0,
        menuType: existingRow.menu_type,
        image: existingRow.image || '',
      },
      resolution: 'confirmed',
    };

    return res.json({
      success: true,
      deletedItemId: existingRow.id,
      action,
    });
  } catch (err) {
    console.error('BurMeal Help (Shop) confirm-delete error:', err);
    return res.status(500).json({ error: 'Failed to delete menu item.' });
  }
};

app.post('/api/assistant/confirm-delete', handleAssistantConfirmDelete);
app.post('/api/shop-assistant/confirm-delete', handleAssistantConfirmDelete);

// 14c. Public BurMeal Help Assistant (Strictly read-only FAQ, no tools/DB/storage access, rate-limited)
const publicHelpRateLimiter = createSlidingWindowRateLimiter(
  PUBLIC_HELP_RATE_LIMIT_MAX,
  PUBLIC_HELP_RATE_LIMIT_WINDOW_MS
);

// Strictly SELECT-only public catalog loaders (zero owner email, ownerId, credentials, or private rows).
function loadPublicCatalogForHelp(): {
  dishes: PublicDishSuggestion[];
  shops: PublicShopSuggestion[];
  activeDailySpecials: number;
} {
  const shopRows = db
    .prepare(
      `SELECT s.id, s.name, s.bio, s.cuisine_type, s.location_area, s.city, s.region, s.country,
              s.is_open, s.operating_hours, s.profile_image_url, s.avatar_image, s.service_badges,
              s.whatsapp_phone, s.viber_phone, s.line_id, s.facebook_url, s.phone_number,
              (SELECT COUNT(*) FROM menu_items m WHERE m.shop_id = s.id) as item_count
       FROM shops s
       WHERE s.status = 'APPROVED'
       ORDER BY s.is_open DESC, s.created_at DESC
       LIMIT 150`
    )
    .all() as any[];

  const shopMetaMap = new Map<
    string,
    { serviceBadges: string[]; contactLinks: PublicShopSuggestion['contactLinks'] }
  >();

  const shops: PublicShopSuggestion[] = shopRows.map((s) => {
    const serviceBadges = normalizeShopServiceBadges(s.service_badges);
    const contactLinks = {
      whatsappPhone: s.whatsapp_phone || undefined,
      viberPhone: s.viber_phone || undefined,
      lineId: s.line_id || undefined,
      facebookUrl: s.facebook_url || undefined,
      phoneNumber: s.phone_number || undefined,
    };
    shopMetaMap.set(s.id, { serviceBadges, contactLinks });
    return {
      id: s.id,
      name: s.name || '',
      bio: (s.bio || '').slice(0, 180),
      cuisineType: s.cuisine_type || 'Burmese Cuisine',
      locationArea: s.location_area || '',
      city: s.city || '',
      region: s.region || '',
      country: s.country || '',
      isOpen: Boolean(s.is_open),
      operatingHours: s.operating_hours || '',
      avatarImage: s.profile_image_url || s.avatar_image || '',
      itemCount: Number(s.item_count) || 0,
      serviceBadges,
      contactLinks,
    };
  });

  const dishRows = db
    .prepare(
      `SELECT m.id, m.shop_id, m.title, m.description, m.category, m.menu_type, m.price,
              m.image, m.is_halal, m.is_vegetarian, m.stock_status, m.available_days,
              m.special_date, m.unit_label, m.created_at, m.expires_at,
              s.name as shop_name, s.city, s.region, s.country
       FROM menu_items m
       JOIN shops s ON m.shop_id = s.id
       WHERE s.status = 'APPROVED'
       ORDER BY m.created_at DESC
       LIMIT 300`
    )
    .all() as any[];

  const dishes: PublicDishSuggestion[] = dishRows
    .filter(
      (r) =>
        !isWeeklyMenuItemExpired({
          menuType: r.menu_type,
          createdAt: r.created_at,
          expiresAt: r.expires_at,
        })
    )
    .map((r) => {
      let availableDays: string[] | null = null;
      if (typeof r.available_days === 'string' && r.available_days.trim()) {
        try {
          const parsed = JSON.parse(r.available_days);
          if (Array.isArray(parsed)) availableDays = parsed.filter((d) => typeof d === 'string');
        } catch {
          availableDays = null;
        }
      }
      const meta = shopMetaMap.get(r.shop_id);
      return {
        id: r.id,
        shopId: r.shop_id,
        shopName: r.shop_name || '',
        title: r.title || '',
        description: (r.description || '').slice(0, 180),
        category: r.category || '',
        menuType: r.menu_type,
        price: Number(r.price) || 0,
        image: r.image || '',
        isHalal: Boolean(r.is_halal),
        isVegetarian: Boolean(r.is_vegetarian),
        city: r.city || '',
        region: r.region || '',
        country: r.country || '',
        stockStatus: r.stock_status || null,
        availableDays,
        specialDate: r.special_date || null,
        unitLabel: r.unit_label || null,
        serviceBadges: meta?.serviceBadges || [],
        contactLinks: meta?.contactLinks,
      };
    });

  const specialRows = db.prepare('SELECT * FROM daily_special_posts LIMIT 100').all() as any[];
  const activeDailySpecials = specialRows
    .map(formatDailySpecialPostRow)
    .filter((p) => !isDailySpecialExpired(p)).length;

  return { dishes, shops, activeDailySpecials };
}

app.post('/api/assistant/help', async (req: Request, res: Response) => {
  try {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : '') ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';

    const limit = publicHelpRateLimiter.check(clientIp);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      return res.status(429).json({
        error: `Too many questions sent too quickly. Please wait ${limit.retryAfterSeconds} seconds and try again.`,
        code: 'RATE_LIMITED',
      });
    }

    const { message, history } = req.body || {};
    let cachedCatalog: ReturnType<typeof loadPublicCatalogForHelp> | null = null;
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
          const locationCounts = new Map<string, number>();
          for (const s of cat.shops) {
            const label = [s.city, s.country].filter(Boolean).join(', ');
            if (label) locationCounts.set(label, (locationCounts.get(label) || 0) + 1);
          }
          const topLocations = Array.from(locationCounts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([label]) => label);
          return {
            totalShops: cat.shops.length,
            openShops: cat.shops.filter((s) => s.isOpen).length,
            totalItems: cat.dishes.length,
            activeDailySpecials: cat.activeDailySpecials,
            topLocations,
          };
        },
      },
    });
    return res.json({
      success: true,
      reply: result.reply,
      suggestions: result.suggestions,
    });
  } catch (err: any) {
    console.error('Public Help Assistant error:', err);
    const status =
      typeof err?.statusCode === 'number'
        ? err.statusCode
        : typeof err?.status === 'number'
        ? err.status
        : 500;
    const safeStatus = status >= 400 && status < 600 ? status : 500;
    const code =
      typeof err?.code === 'string' && err.code
        ? err.code
        : safeStatus === 429
        ? 'RATE_LIMITED'
        : safeStatus === 400
        ? 'INVALID_REQUEST'
        : safeStatus === 503
        ? 'AI_UNAVAILABLE'
        : 'HELP_ERROR';
    const message =
      safeStatus === 429
        ? 'Help assistant is busy right now. Please wait a moment and try again.'
        : safeStatus === 503
        ? 'Live AI help is temporarily unavailable. Please try again shortly.'
        : err?.message || 'Unable to answer right now. Please try again shortly.';
    return res.status(safeStatus).json({ error: message, code });
  }
});

// Admin health check endpoint (mock seeding removed; real user data only)
app.post('/api/admin/seed', (req: Request, res: Response) => {
  const user = getAuthenticatedUser(req);
  if (!user || user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Admin only' });
  }
  return res.json({ success: true, message: 'Live database active (mock seeding disabled).' });
});

// SEO & Search Engine Endpoints
app.get('/robots.txt', (_req: Request, res: Response) => {
  res.type('text/plain');
  res.send(
    `User-agent: *\nAllow: /\nDisallow: /settings\nDisallow: /saved\nDisallow: /following\nDisallow: /profile\n\nSitemap: https://burmeal.astronerd.me/sitemap.xml\n`
  );
});

app.get('/sitemap.xml', (_req: Request, res: Response) => {
  res.type('application/xml');
  res.sendFile(path.resolve(process.cwd(), 'public', 'sitemap.xml'));
});

// Mount Vite middleware in development
async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const vitePromise = createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    vitePromise.catch((err) => {
      console.error('Failed to initialize Vite dev middleware:', err);
      process.exit(1);
    });

    app.use(async (req, res, next) => {
      if (
        req.method !== 'GET' ||
        req.path.startsWith('/api') ||
        req.path.startsWith('/@') ||
        req.path.startsWith('/src/') ||
        req.path.startsWith('/node_modules/') ||
        req.path.startsWith('/assets/') ||
        /\.[a-z0-9]{1,12}$/i.test(req.path)
      ) {
        return next();
      }
      try {
        const vite = await vitePromise;
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const rawHtml = fs.readFileSync(indexPath, 'utf-8');
        const requestOrigin = resolveRequestOrigin(req.headers);
        const withOriginMeta = rewriteHtmlShareMetaForOrigin(rawHtml, requestOrigin);
        const transformed = await vite.transformIndexHtml(req.originalUrl, withOriginMeta);
        return res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (err) {
        return next(err);
      }
    });

    app.use((req, res, next) => {
      vitePromise
        .then((vite) => vite.middlewares(req, res, next))
        .catch(next);
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distIndexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res) => {
      const requestOrigin = resolveRequestOrigin(req.headers);
      const html = rewriteHtmlShareMetaForOrigin(distIndexHtml, requestOrigin);
      res.status(200).set({ 'Content-Type': 'text/html' }).send(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BurMeal server running on http://0.0.0.0:${PORT}`);
    setTimeout(() => {
      triggerDailySpecialCleanupBackground(true);
      triggerWeeklyMenuCleanupBackground(true);
    }, 5000);
    setInterval(() => {
      triggerDailySpecialCleanupBackground(true);
      triggerWeeklyMenuCleanupBackground(true);
    }, 5 * 60 * 1000);
  });
}

startServer();
