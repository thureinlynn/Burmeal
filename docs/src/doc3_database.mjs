import { renderCover, wrapDocument } from './styles.mjs';

export function buildDoc3Database(logoDataUri) {
  const coverHtml = renderCover({
    logoDataUri,
    badge: 'Volume 3 of 5  ·  Data Model, Cloud Sync & Media Architecture',
    title: 'Database, Firestore<br/>&amp; Storage Guide',
    subtitle:
      'Complete schema dictionary for SQLite (WAL mode), Cloud Firestore collections and security rules, Supabase Storage object paths, image compression limits, 48-hour expiration lifecycles, and shop account cascade deletion.',
    docNumber: 'BM-DB-003',
    audience: 'Data, Backend & DevOps Engineers',
    stats: [
      { value: '7 Tables', label: 'SQLite WAL Relational Core' },
      { value: '10+ Docs', label: 'Firestore Cloud Collections' },
      { value: '1.5 / 5 MB', label: 'Eco Dish / Profile Caps' },
    ],
  });

  const bodyHtml = `
    <div class="toc">
      <div class="toc-title">Table of Contents</div>
      <div class="toc-grid">
        <div class="toc-item"><strong>01</strong> Dual-Store Strategy &amp; Prisma Note</div>
        <div class="toc-item"><strong>02</strong> SQLite Entity-Relationship Diagram</div>
        <div class="toc-item"><strong>03</strong> SQLite Table Dictionaries (7 Tables)</div>
        <div class="toc-item"><strong>04</strong> Indexes &amp; Automatic Migrations</div>
        <div class="toc-item"><strong>05</strong> Cloud Firestore Collections &amp; Rules</div>
        <div class="toc-item"><strong>06</strong> Supabase Storage &amp; Asset Protection</div>
        <div class="toc-item"><strong>07</strong> 48-Hour TTL Expiration Engine</div>
        <div class="toc-item"><strong>08</strong> Account Cascade Deletion Sequence</div>
      </div>
    </div>

    <h1 class="sec-title"><span class="sec-num">01</span>Dual-Store Strategy &amp; Legacy Prisma Note</h1>
    <p>BurMeal persists authoritative data across <strong>two synchronized datastores</strong> plus a <strong>Supabase CDN media bucket</strong>:</p>
    <ul>
      <li><strong>SQLite (<code>data/burmeal.db</code>):</strong> Active local relational database using <code>better-sqlite3</code> with <code>WAL</code> journaling and <code>foreign_keys = ON</code>. Powers Express API queries, sessions, slot-limit transactions, and cascades.</li>
      <li><strong>Cloud Firestore (project <code>burmeal-48966</code>):</strong> Real-time cross-device cloud store synced asynchronously by both <code>src/server/firestoreSync.ts</code> (Express) and <code>src/services/firestoreService.ts</code> (Browser SDK). Ensures continuity on static hosts without Express.</li>
      <li><strong>Supabase Storage (bucket <code>shop-profiles</code>):</strong> Public object storage for compressed user-uploaded images and 12 protected regional cover artworks.</li>
    </ul>
    <div class="callout callout-amber">
      <div class="callout-title">Note on prisma/schema.prisma</div>
      The repository includes a PostgreSQL-oriented <code>prisma/schema.prisma</code> (and <code>prisma/seed.ts</code>) intended as an early blueprint for future Postgres/Neon scaling. It is <strong>not used at runtime</strong> and predates newer columns (<code>GROCERY</code>, <code>unit_label</code>, <code>stock_status</code>, <code>expires_at</code>, <code>daily_special_posts</code>, <code>is_open</code>, <code>is_premium</code>, <code>service_badges</code>, GPS coordinates, and <code>website</code>). Use the SQLite schema below as the single source of truth.
    </div>

    <h1 class="sec-title"><span class="sec-num">02</span>SQLite Entity-Relationship Diagram</h1>
    <div class="diagram-box">
      <svg viewBox="0 0 740 245" width="100%" xmlns="http://www.w3.org/2000/svg" style="font-family:'JetBrains Mono',monospace;">
        <!-- users -->
        <rect x="16" y="18" width="155" height="108" rx="6" fill="#fff" stroke="#1c1917" stroke-width="1.3"/>
        <rect x="16" y="18" width="155" height="22" rx="5" fill="#1c1917"/>
        <text x="93" y="33" text-anchor="middle" font-size="8.5" font-weight="700" fill="#fbbf24">users</text>
        <text x="24" y="54" font-size="7" fill="#1c1917">PK id (TEXT)</text>
        <text x="24" y="67" font-size="7" fill="#44403c">UQ email (TEXT)</text>
        <text x="24" y="80" font-size="7" fill="#44403c">   password_hash</text>
        <text x="24" y="93" font-size="7" fill="#44403c">   name, role, avatar_url</text>
        <text x="24" y="106" font-size="7" fill="#44403c">   created_at (ISO)</text>

        <!-- sessions -->
        <rect x="16" y="148" width="155" height="78" rx="6" fill="#fff" stroke="#57534e" stroke-width="1.2"/>
        <rect x="16" y="148" width="155" height="20" rx="5" fill="#44403c"/>
        <text x="93" y="162" text-anchor="middle" font-size="8" font-weight="700" fill="#fff">sessions</text>
        <text x="24" y="182" font-size="7" fill="#1c1917">PK token (tok_...)</text>
        <text x="24" y="195" font-size="7" fill="#44403c">FK user_id → users.id</text>
        <text x="24" y="208" font-size="7" fill="#44403c">   expires_at (30d ISO)</text>

        <!-- shops -->
        <rect x="230" y="18" width="185" height="145" rx="6" fill="#fff" stroke="#d97706" stroke-width="1.5"/>
        <rect x="230" y="18" width="185" height="22" rx="5" fill="#d97706"/>
        <text x="322" y="33" text-anchor="middle" font-size="8.5" font-weight="700" fill="#fff">shops</text>
        <text x="238" y="54" font-size="7" fill="#1c1917">PK id (TEXT)</text>
        <text x="238" y="67" font-size="7" fill="#92400e">FK owner_id → users.id</text>
        <text x="238" y="80" font-size="7" fill="#44403c">   name, bio, status</text>
        <text x="238" y="93" font-size="7" fill="#44403c">   cover_image, avatar_image</text>
        <text x="238" y="106" font-size="7" fill="#44403c">   country, region, city, lat, lng</text>
        <text x="238" y="119" font-size="7" fill="#44403c">   whatsapp/viber/line/fb/phone</text>
        <text x="238" y="132" font-size="7" fill="#44403c">   is_open, is_premium</text>
        <text x="238" y="145" font-size="7" fill="#44403c">   operating_hours, service_badges</text>

        <!-- follows -->
        <rect x="230" y="178" width="185" height="58" rx="6" fill="#fff" stroke="#2563eb" stroke-width="1.2"/>
        <rect x="230" y="178" width="185" height="19" rx="5" fill="#2563eb"/>
        <text x="322" y="191" text-anchor="middle" font-size="7.8" font-weight="700" fill="#fff">follows (no shop FK*)</text>
        <text x="238" y="210" font-size="7" fill="#1c1917">PK (customer_id, shop_id)</text>
        <text x="238" y="223" font-size="7" fill="#44403c">FK customer_id → users.id</text>

        <!-- menu_items -->
        <rect x="478" y="18" width="240" height="106" rx="6" fill="#fff" stroke="#059669" stroke-width="1.4"/>
        <rect x="478" y="18" width="240" height="22" rx="5" fill="#059669"/>
        <text x="598" y="33" text-anchor="middle" font-size="8.5" font-weight="700" fill="#fff">menu_items</text>
        <text x="486" y="54" font-size="7" fill="#1c1917">PK id (TEXT)</text>
        <text x="486" y="67" font-size="7" fill="#065f46">FK shop_id → shops.id (CASCADE)</text>
        <text x="486" y="80" font-size="7" fill="#44403c">   title, description, price, category</text>
        <text x="486" y="93" font-size="7" fill="#44403c">   menu_type, is_vegetarian, is_halal</text>
        <text x="486" y="106" font-size="7" fill="#44403c">   image, image_storage_path, expires_at</text>
        <text x="486" y="117" font-size="7" fill="#44403c">   unit_label, stock_status, available_days</text>

        <!-- daily_special_posts -->
        <rect x="478" y="136" width="240" height="60" rx="6" fill="#fff" stroke="#7c3aed" stroke-width="1.2"/>
        <rect x="478" y="136" width="240" height="19" rx="5" fill="#7c3aed"/>
        <text x="598" y="149" text-anchor="middle" font-size="7.8" font-weight="700" fill="#fff">daily_special_posts (48h TTL)</text>
        <text x="486" y="168" font-size="7" fill="#1c1917">PK id · FK shop_id → shops.id</text>
        <text x="486" y="181" font-size="7" fill="#44403c">   title, post, image, expires_at</text>

        <!-- saved_items -->
        <rect x="478" y="204" width="240" height="36" rx="6" fill="#fff" stroke="#2563eb" stroke-width="1.2"/>
        <text x="486" y="219" font-size="7.3" font-weight="700" fill="#1d4ed8">saved_items (no item FK*)</text>
        <text x="486" y="232" font-size="6.8" fill="#44403c">PK (customer_id, item_id) · created_at</text>

        <!-- Relationship Lines -->
        <line x1="93" y1="126" x2="93" y2="148" stroke="#44403c" stroke-width="1.3"/>
        <line x1="171" y1="68" x2="230" y2="68" stroke="#d97706" stroke-width="1.3"/>
        <line x1="415" y1="68" x2="478" y2="68" stroke="#059669" stroke-width="1.3"/>
        <path d="M 415 110 L 448 110 L 448 166 L 478 166" fill="none" stroke="#7c3aed" stroke-width="1.2"/>
        <path d="M 171 108 L 200 108 L 200 207 L 230 207" fill="none" stroke="#2563eb" stroke-width="1.2" stroke-dasharray="3 2"/>
        <path d="M 415 222 L 478 222" fill="none" stroke="#2563eb" stroke-width="1.1" stroke-dasharray="3 2"/>
      </svg>
      <div class="diagram-caption">Figure 3 — SQLite ER schema (*follows and saved_items intentionally omit shop/item foreign keys so Firestore-only IDs persist seamlessly).</div>
    </div>

    <h1 class="sec-title"><span class="sec-num">03</span>SQLite Table Summary &amp; Indexes</h1>
    <table>
      <thead>
        <tr><th style="width:21%;">Table</th><th style="width:23%;">Primary / Foreign Keys</th><th>Key Columns &amp; Constraints</th></tr>
      </thead>
      <tbody>
        <tr><td><code>users</code></td><td>PK <code>id</code> · UQ <code>email</code></td><td><code>password_hash</code>, <code>name</code>, <code>role CHECK('CUSTOMER','SHOP_OWNER','ADMIN')</code>, <code>avatar_url</code>, <code>created_at</code></td></tr>
        <tr><td><code>sessions</code></td><td>PK <code>token</code> · FK <code>user_id</code></td><td><code>ON DELETE CASCADE</code> from <code>users</code>. Stores <code>expires_at</code> (ISO +30d).</td></tr>
        <tr><td><code>shops</code></td><td>PK <code>id</code> · FK <code>owner_id</code></td><td><code>status CHECK('PENDING','APPROVED','REJECTED')</code>, <code>is_open</code> (default 1), <code>is_premium</code> (default 0), <code>service_badges</code> (JSON array), <code>latitude</code>/<code>longitude</code>, <code>website</code>, <code>facebook_url</code>, <code>whatsapp_phone</code>, <code>viber_phone</code>, <code>line_id</code>, <code>phone_number</code></td></tr>
        <tr><td><code>menu_items</code></td><td>PK <code>id</code> · FK <code>shop_id</code></td><td><code>menu_type CHECK('SPECIAL','WEEKLY','PERMANENT','GROCERY')</code>, <code>is_vegetarian</code>, <code>is_halal</code>, <code>available_days</code> (JSON), <code>unit_label</code>, <code>stock_status</code>, <code>image_storage_path</code>, <code>expires_at</code></td></tr>
        <tr><td><code>daily_special_posts</code></td><td>PK <code>id</code> · FK <code>shop_id</code></td><td>Denormalized shop snapshot (<code>shop_name</code>, <code>shop_avatar_image</code>, <code>shop_country/region/city</code>), <code>title</code>, <code>post</code>, <code>image</code>, <code>image_storage_path</code>, <code>created_at</code>, <code>expires_at</code></td></tr>
        <tr><td><code>follows</code></td><td>PK <code>(customer_id, shop_id)</code></td><td>FK <code>customer_id → users(id) CASCADE</code>. Allows Firestore-only <code>shop_id</code>.</td></tr>
        <tr><td><code>saved_items</code></td><td>PK <code>(customer_id, item_id)</code></td><td>FK <code>customer_id → users(id) CASCADE</code>. Allows Firestore-only <code>item_id</code>.</td></tr>
      </tbody>
    </table>
    <p style="font-size:7.6pt;"><strong>Performance Indexes:</strong> <code>idx_shops_status_open</code>, <code>idx_shops_country</code>, <code>idx_menu_items_shop_type</code>, <code>idx_menu_items_expires</code>, <code>idx_follows_shop</code>, <code>idx_follows_customer</code>, <code>idx_saved_items_customer</code>, <code>idx_daily_special_shop_expires</code>. Startup <code>initDb()</code> runs idempotent column additions, legacy <code>GROCERY</code> check-constraint upgrades, <code>WEEKLY</code> expiry backfills, and mock-seed purging automatically.</p>

    <div class="page-break"></div>

    <h1 class="sec-title"><span class="sec-num">04</span>Cloud Firestore Collections &amp; Security Rules</h1>
    <p>Firestore project: <code>burmeal-48966</code>. Global catch-all rule blocks all unlisted collections by default (<code>allow read, write: if false</code>).</p>
    <table>
      <thead>
        <tr><th style="width:26%;">Collection Path</th><th style="width:22%;">Rules (Read / Write / Delete)</th><th>Purpose &amp; Notes</th></tr>
      </thead>
      <tbody>
        <tr><td><code>/users/{userId}</code> (+ subcols)</td><td>Read: <code>true</code> · Write: validId · Del: <code>false</code></td><td>User profile + <code>followedShopIds[]</code>, <code>savedItemIds[]</code>. Subcollections strictly <code>isOwner(userId)</code>.</td></tr>
        <tr><td><code>/accounts/{userId}</code> &amp; <code>/user_accounts/{userId}</code></td><td>Read: <code>true</code> · Write: validId · Del: <code>false</code></td><td>Mirrored account records for reliable cross-device profile &amp; social lookup.</td></tr>
        <tr><td><code>/shops/{shopId}</code> (+ subcols)</td><td>Read: <code>true</code> · Write: validId · Del: <code>isSignedIn()</code></td><td>Authoritative shop profiles, <code>followerCount</code>, badges, coordinates.</td></tr>
        <tr><td><code>/menu_items/{itemId}</code> &amp; <code>/items/{itemId}</code></td><td>Read: <code>true</code> · Write/Del: validId</td><td>Dishes/groceries + <code>saveCount</code>. Legacy <code>/items</code> mirror kept for compatibility.</td></tr>
        <tr><td><code>/daily_special_posts/{postId}</code></td><td>Read: <code>true</code> · Write/Del: validId</td><td>Active 48h Daily Special feed posts.</td></tr>
        <tr><td><code>/follows/{customerId_shopId}</code></td><td>Read: <code>true</code> · Write: schema check · Del: validId</td><td>Validated keys (<code>id, customerId, customerEmail, shopId, createdAt</code>).</td></tr>
        <tr><td><code>/saved_items/{customerId_itemId}</code></td><td>Read: <code>true</code> · Write: schema check · Del: validId</td><td>Validated keys (<code>id, customerId, customerEmail, itemId, createdAt</code>).</td></tr>
        <tr><td><code>/system/{docId}</code>, <code>/app_config/{docId}</code></td><td>Read: open · Write: validId / signedIn</td><td>Connection check &amp; platform configuration documents.</td></tr>
        <tr><td><code>categories, banners, promotions, reviews, shop_reviews, orders, notifications, reports</code></td><td>Pre-staged rules</td><td>Reserved collections ready for Phase 2–3 platform expansion (see Volume 5 Roadmap).</td></tr>
      </tbody>
    </table>

    <h1 class="sec-title"><span class="sec-num">05</span>Supabase Storage (<code>shop-profiles</code> Bucket)</h1>
    <div class="grid-2">
      <div class="card">
        <div class="card-head">Object Path Naming &amp; Limits</div>
        <ul>
          <li><strong>Profile Avatar:</strong> <code>public/{uid}-{ts}.{ext}</code> · ≤ <strong>5 MB</strong> (1200×1200 max)</li>
          <li><strong>Shop Cover:</strong> <code>public/cover-{id}-{ts}.{ext}</code> · ≤ <strong>5 MB</strong> (1920×1080 max)</li>
          <li><strong>Daily Special:</strong> <code>public/daily-special-{id}-{ts}.{ext}</code> · ≤ <strong>5 MB</strong> (1600×1600 max)</li>
          <li><strong>Menu / Grocery Dish:</strong> <code>public/menu-item-{id}-{ts}.{ext}</code> · ≤ <strong>1.5 MB</strong> eco limit (1400×1400 max)</li>
          <li><strong>Protected Default Covers:</strong> <code>regional-covers/country_cover_{code}_{ts}.jpg</code> (never deleted!)</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-head">Allowed Formats &amp; Safety Rules</div>
        <ul>
          <li><strong>Allowed Extensions:</strong> <code>jpg</code>, <code>jpeg</code>, <code>png</code>, <code>webp</code>, <code>gif</code>, <code>avif</code></li>
          <li><strong>Compression:</strong> Client-side canvas compression prior to upload (<code>imageUploadCompression.ts</code>)</li>
          <li><strong>Cache-Control:</strong> <code>3600</code> seconds, <code>upsert: false</code></li>
          <li><strong>Reference Guard:</strong> <code>isMediaTargetStillReferencedInDb()</code> prevents deleting shared URLs still used by another item/shop</li>
          <li><strong>RLS Fallback:</strong> If client anon key cannot remove objects, client calls authenticated <code>POST /api/storage/cleanup</code></li>
        </ul>
      </div>
    </div>

    <h1 class="sec-title"><span class="sec-num">06</span>Automated 48-Hour TTL Expiration Engine</h1>
    <p>Both <strong>Daily Special posts</strong> and <strong>WEEKLY menu items</strong> expire strictly <strong>48 hours</strong> (<code>172,800,000 ms</code>) after publication (or after being moved from Regular/Grocery into Weekly). Cleanup runs automatically via three layers:</p>
    <ol>
      <li><strong>Server Startup + Recurring Interval:</strong> Initial cleanup fires 5 seconds after port 3000 binds, then repeats every <strong>5 minutes</strong> (<code>server.ts:3324–3331</code>).</li>
      <li><strong>Throttled Read Triggers:</strong> <code>GET /api/shops</code>, <code>GET /api/menu-items</code>, <code>GET /api/daily-specials</code>, and <code>GET /api/saved-items</code> trigger background purges at most once per 60 seconds (<code>CLEANUP_MIN_INTERVAL_MS</code>).</li>
      <li><strong>Client-Side Verification Purge:</strong> When clients fetch Firestore and encounter expired WEEKLY items, they call <code>POST /api/menu-items/purge-expired</code> and clean up Firestore/Supabase in the background.</li>
    </ol>

    <h1 class="sec-title"><span class="sec-num">07</span>Shop Account Cascade Deletion Sequence</h1>
    <div class="diagram-box">
      <svg viewBox="0 0 720 96" width="100%" xmlns="http://www.w3.org/2000/svg" style="font-family:'Noto Sans',sans-serif;">
        <defs><marker id="a3" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#b91c1c"/></marker></defs>
        <rect x="6" y="20" width="122" height="54" rx="6" fill="#fef2f2" stroke="#dc2626"/>
        <text x="67" y="42" text-anchor="middle" font-size="7.6" font-weight="800" fill="#991b1b">1. Typed Confirm</text>
        <text x="67" y="55" text-anchor="middle" font-size="6.4" fill="#7f1d1d">Match Shop Name</text>
        <text x="67" y="65" text-anchor="middle" font-size="6.4" fill="#7f1d1d">(or "DELETE")</text>

        <rect x="150" y="20" width="132" height="54" rx="6" fill="#fffbeb" stroke="#d97706"/>
        <text x="216" y="40" text-anchor="middle" font-size="7.6" font-weight="800" fill="#92400e">2. Express API Tx</text>
        <text x="216" y="53" text-anchor="middle" font-size="6.3" fill="#78350f">DELETE → POST fallback</text>
        <text x="216" y="64" text-anchor="middle" font-size="6.3" fill="#78350f">Cascade SQLite tables</text>

        <rect x="304" y="20" width="132" height="54" rx="6" fill="#eff6ff" stroke="#2563eb"/>
        <text x="370" y="40" text-anchor="middle" font-size="7.6" font-weight="800" fill="#1e3a8a">3. Cloud Cascade</text>
        <text x="370" y="53" text-anchor="middle" font-size="6.3" fill="#1d4ed8">Firestore shop/items/</text>
        <text x="370" y="64" text-anchor="middle" font-size="6.3" fill="#1d4ed8">specials + Supabase</text>

        <rect x="458" y="20" width="122" height="54" rx="6" fill="#faf5ff" stroke="#7c3aed"/>
        <text x="519" y="40" text-anchor="middle" font-size="7.6" font-weight="800" fill="#4c1d95">4. Firebase Auth</text>
        <text x="519" y="53" text-anchor="middle" font-size="6.3" fill="#6d28d9">deleteUser(fbUser)</text>
        <text x="519" y="64" text-anchor="middle" font-size="6.3" fill="#6d28d9">or signOut fallback</text>

        <rect x="602" y="20" width="112" height="54" rx="6" fill="#ecfdf5" stroke="#059669"/>
        <text x="658" y="40" text-anchor="middle" font-size="7.6" font-weight="800" fill="#065f46">5. Client Reset</text>
        <text x="658" y="53" text-anchor="middle" font-size="6.3" fill="#047857">Purge localStorage</text>
        <text x="658" y="64" text-anchor="middle" font-size="6.3" fill="#047857">Redirect to Feed</text>

        <line x1="128" y1="47" x2="148" y2="47" stroke="#b91c1c" stroke-width="1.4" marker-end="url(#a3)"/>
        <line x1="282" y1="47" x2="302" y2="47" stroke="#b91c1c" stroke-width="1.4" marker-end="url(#a3)"/>
        <line x1="436" y1="47" x2="456" y2="47" stroke="#b91c1c" stroke-width="1.4" marker-end="url(#a3)"/>
        <line x1="580" y1="47" x2="600" y2="47" stroke="#b91c1c" stroke-width="1.4" marker-end="url(#a3)"/>
      </svg>
      <div class="diagram-caption">Figure 4 — 5-stage cascade deletion ensuring zero orphaned shop rows, dishes, specials, uploaded photos, or session tokens. (Note: Firestore user profile docs are anonymized/downgraded if security rules forbid deleting /users/{uid}.)</div>
    </div>
  `;

  return wrapDocument({
    title: 'BurMeal Database, Firestore & Storage Guide (BM-DB-003)',
    shortTitle: 'DATABASE & STORAGE GUIDE  ·  BM-DB-003',
    coverHtml,
    bodyHtml,
  });
}
