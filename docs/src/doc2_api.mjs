import { renderCover, wrapDocument } from './styles.mjs';

function ep({ method, path, auth = 'Public', desc, params = [], req = null, res = null, codes = '', note = '' }) {
  const mClass = `m-${method.toLowerCase()}`;
  const aClass = auth.includes('Admin') ? 'b-admin' : auth.includes('Public') ? 'b-pub' : 'b-auth';
  const paramHtml = params.length
    ? `<ul class="kv-list">${params.map((p) => `<li><code>${p.name}</code> <em>(${p.in}${p.req ? ', required' : ''})</em> — ${p.desc}</li>`).join('')}</ul>`
    : '';
  return `
  <div class="endpoint">
    <div class="endpoint-head">
      <div><span class="badge ${mClass}">${method}</span><span class="endpoint-path">${path}</span></div>
      <span class="${aClass}">${auth}</span>
    </div>
    <div class="endpoint-body">
      <p>${desc}</p>
      ${codes ? `<div class="endpoint-meta"><span><strong>Status Codes:</strong> ${codes}</span></div>` : ''}
      ${paramHtml}
      ${req ? `<div style="font-size:6.9pt;font-weight:700;color:#78716c;margin-top:3px;">REQUEST BODY</div><pre><code>${req}</code></pre>` : ''}
      ${res ? `<div style="font-size:6.9pt;font-weight:700;color:#78716c;margin-top:3px;">RESPONSE (200 OK)</div><pre><code>${res}</code></pre>` : ''}
      ${note ? `<p style="font-size:7.1pt;color:#92400e;margin-top:3px;margin-bottom:0;"><strong>Note:</strong> ${note}</p>` : ''}
    </div>
  </div>`;
}

export function buildDoc2Api(logoDataUri) {
  const coverHtml = renderCover({
    logoDataUri,
    badge: 'Volume 2 of 5  ·  REST API & Integration Specification',
    title: 'BurMeal API<br/>Reference Guide',
    subtitle:
      'Developer-ready specification for all 34 unique REST API & SEO endpoints (+1 production SPA catch-all; 36 total registrations including 1 duplicate route), bearer-token authentication, Firebase session sync, dual-store error handling, HTTP 405 static-host fallback, and messaging deep-link integrations. Paired with docs/openapi.yaml (OpenAPI 3.1.0).',
    docNumber: 'BM-API-002',
    audience: 'Backend, Frontend & Integrators',
    stats: [
      { value: '34', label: 'Unique API & SEO Endpoints' },
      { value: 'OAS 3.1', label: 'OpenAPI YAML Included' },
      { value: '30 Days', label: 'Opaque Bearer Token TTL' },
    ],
  });

  const bodyHtml = `
    <div class="toc">
      <div class="toc-title">Table of Contents</div>
      <div class="toc-grid">
        <div class="toc-item"><strong>01</strong> Base URLs, Conventions &amp; Auth</div>
        <div class="toc-item"><strong>02</strong> Complete Endpoint Index (34 Routes)</div>
        <div class="toc-item"><strong>03</strong> Auth &amp; Session Endpoints</div>
        <div class="toc-item"><strong>04</strong> Shop &amp; Admin Endpoints</div>
        <div class="toc-item"><strong>05</strong> Menu Item Endpoints</div>
        <div class="toc-item"><strong>06</strong> Social, Saved &amp; Sync Endpoints</div>
        <div class="toc-item"><strong>07</strong> Daily Special Endpoints (48h TTL)</div>
        <div class="toc-item"><strong>08</strong> Storage, SEO &amp; Static 405 Fallback</div>
        <div class="toc-item"><strong>09</strong> Direct-Order Messaging Deep Links</div>
        <div class="toc-item"><strong>10</strong> Error Format &amp; Status Codes</div>
      </div>
    </div>

    <h1 class="sec-title"><span class="sec-num">01</span>Base URLs, Conventions &amp; Authentication</h1>
    <div class="grid-2">
      <div class="card">
        <div class="card-head">Base URLs &amp; Payload Limits</div>
        <ul>
          <li><strong>Local / Express Dev:</strong> <code>http://localhost:3000</code></li>
          <li><strong>Production Canonical:</strong> <code>https://burmeal.astronerd.me</code></li>
          <li><strong>JSON Body Limit:</strong> <code>10mb</code> (<code>express.json({ limit: '10mb' })</code>)</li>
          <li><strong>Content-Type:</strong> <code>application/json</code> (except SEO routes)</li>
          <li><strong>Timestamps:</strong> ISO-8601 UTC strings (<code>2026-12-20T05:24:00.000Z</code>)</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-head">Bearer Token Authentication</div>
        <ul>
          <li><strong>Header:</strong> <code>Authorization: Bearer tok_&lt;48 hex chars&gt;</code></li>
          <li><strong>Entropy:</strong> <code>crypto.randomBytes(24).toString('hex')</code> (192-bit)</li>
          <li><strong>Session TTL:</strong> 30 days in SQLite <code>sessions</code> table</li>
          <li><strong>Expiry:</strong> Automatically deleted on next failed lookup</li>
          <li><strong>Machine Spec:</strong> Import <code>docs/openapi.yaml</code> into Postman / Swagger</li>
        </ul>
      </div>
    </div>

    <h1 class="sec-title"><span class="sec-num">02</span>Complete Endpoint Index (34 API &amp; SEO Routes)</h1>
    <table>
      <thead>
        <tr><th style="width:11%;">Method</th><th style="width:31%;">Path</th><th style="width:18%;">Auth / Role</th><th>Summary</th></tr>
      </thead>
      <tbody>
        <tr><td><span class="badge m-post">POST</span></td><td><code>/api/auth/register</code></td><td>Public</td><td>Create Customer or Shop Owner (+ auto-create APPROVED shop)</td></tr>
        <tr><td><span class="badge m-post">POST</span></td><td><code>/api/auth/login</code></td><td>Public</td><td>Email/password login returning bearer token &amp; shopId</td></tr>
        <tr><td><span class="badge m-post">POST</span></td><td><code>/api/auth/firebase-login</code></td><td>Public*</td><td>Exchange Firebase Google Auth UID for SQLite session</td></tr>
        <tr><td><span class="badge m-post">POST</span></td><td><code>/api/auth/firebase-sync</code></td><td>Public*</td><td>Sync Firebase user + shop into SQLite &amp; issue token</td></tr>
        <tr><td><span class="badge m-get">GET</span></td><td><code>/api/auth/me</code></td><td>Bearer</td><td>Get active authenticated user and linked shopId</td></tr>
        <tr><td><span class="badge m-post">POST</span></td><td><code>/api/auth/logout</code></td><td>Bearer (opt)</td><td>Delete bearer token from <code>sessions</code> table</td></tr>
        <tr><td><span class="badge m-patch">PATCH</span></td><td><code>/api/auth/profile</code></td><td>Bearer</td><td>Update display name (2–60 chars) &amp; sync to Firestore</td></tr>
        <tr><td><span class="badge m-post">POST</span></td><td><code>/api/auth/change-password</code></td><td>Bearer</td><td>Verify current password &amp; update bcrypt hash (duplicated at line 890)</td></tr>
        <tr><td><span class="badge m-get">GET</span></td><td><code>/api/shops</code></td><td>Public / Opt Auth</td><td>List APPROVED open shops (region, country, followedOnly, Admin status)</td></tr>
        <tr><td><span class="badge m-get">GET</span></td><td><code>/api/owner/shop</code></td><td>Bearer</td><td>Get owner's own storefront (even when closed)</td></tr>
        <tr><td><span class="badge m-get">GET</span></td><td><code>/api/shops/:id</code></td><td>Public / Opt Auth</td><td>Fetch single shop detail (closed visible only to owner/admin)</td></tr>
        <tr><td><span class="badge m-put">PUT</span></td><td><code>/api/shops/:id</code></td><td>Owner / Admin</td><td>Update shop profile, map pin, contact links, badges, hours, images</td></tr>
        <tr><td><span class="badge m-delete">DELETE</span></td><td><code>/api/shops/:id</code></td><td>Owner / Admin</td><td>Cascade-delete shop, items, specials, media, Firestore &amp; owner user</td></tr>
        <tr><td><span class="badge m-post">POST</span></td><td><code>/api/shops/:id/delete</code></td><td>Owner / Admin</td><td>POST alias for proxies/firewalls that block HTTP DELETE (405)</td></tr>
        <tr><td><span class="badge m-patch">PATCH</span></td><td><code>/api/admin/shops/:id/status</code></td><td>ADMIN</td><td>Set shop status to <code>APPROVED</code>, <code>REJECTED</code>, or <code>PENDING</code></td></tr>
        <tr><td><span class="badge m-get">GET</span></td><td><code>/api/menu-items</code></td><td>Public / Opt Auth</td><td>Smart search &amp; filter dishes/groceries (DISCOVER or FOLLOWED)</td></tr>
        <tr><td><span class="badge m-post">POST</span></td><td><code>/api/menu-items</code></td><td>Owner / Admin</td><td>Create dish/grocery (enforces Free slot limits → 409)</td></tr>
        <tr><td><span class="badge m-put">PUT</span></td><td><code>/api/menu-items/:id</code></td><td>Owner / Admin</td><td>Update or upsert dish (resets 48h TTL when moved to WEEKLY)</td></tr>
        <tr><td><span class="badge m-delete">DELETE</span></td><td><code>/api/menu-items/:id</code></td><td>Owner / Admin</td><td>Delete dish from SQLite, Firestore &amp; unreferenced Supabase media</td></tr>
        <tr><td><span class="badge m-post">POST</span></td><td><code>/api/menu-items/purge-expired</code></td><td>Public</td><td>Authoritatively verify &amp; purge up to 50 expired WEEKLY IDs</td></tr>
        <tr><td><span class="badge m-post">POST</span></td><td><code>/api/shops/:id/follow</code></td><td>Bearer</td><td>Toggle or explicitly set shop follow state &amp; followerCount</td></tr>
        <tr><td><span class="badge m-post">POST</span></td><td><code>/api/menu-items/:id/save</code></td><td>Bearer</td><td>Toggle or explicitly set dish bookmark &amp; saveCount</td></tr>
        <tr><td><span class="badge m-get">GET</span></td><td><code>/api/saved-items</code></td><td>Bearer</td><td>List saved dishes merged across SQLite &amp; Firestore</td></tr>
        <tr><td><span class="badge m-get">GET</span></td><td><code>/api/user/social-ids</code></td><td>Bearer</td><td>Return merged <code>followedShopIds</code> and <code>savedItemIds</code></td></tr>
        <tr><td><span class="badge m-post">POST</span></td><td><code>/api/user/social-sync</code></td><td>Bearer</td><td>Reconcile follows/saves + explicit unfollow/unsave tombstones</td></tr>
        <tr><td><span class="badge m-get">GET</span></td><td><code>/api/daily-specials</code></td><td>Public / Opt Auth</td><td>List non-expired 48h Daily Special posts</td></tr>
        <tr><td><span class="badge m-post">POST</span></td><td><code>/api/daily-specials</code></td><td>Owner / Admin</td><td>Publish Daily Special (max 1 active per shop → 409)</td></tr>
        <tr><td><span class="badge m-patch">PATCH</span></td><td><code>/api/daily-specials/:id</code></td><td>Owner / Admin</td><td>Update title, body, or photo of an active Daily Special</td></tr>
        <tr><td><span class="badge m-delete">DELETE</span></td><td><code>/api/daily-specials/:id</code></td><td>Owner / Admin</td><td>Delete Daily Special &amp; its Supabase image</td></tr>
        <tr><td><span class="badge m-post">POST</span></td><td><code>/api/storage/cleanup</code></td><td>Owner / Admin</td><td>Remove up to 20 prefix-scoped Supabase Storage paths</td></tr>
        <tr><td><span class="badge m-post">POST</span></td><td><code>/api/storage/mirror-url</code></td><td>Owner / Admin</td><td>SSRF-safe server fetch &amp; mirror of external image to Supabase</td></tr>
        <tr><td><span class="badge m-post">POST</span></td><td><code>/api/admin/seed</code></td><td>ADMIN</td><td>Health check confirming live DB (mock seeding disabled)</td></tr>
        <tr><td><span class="badge m-get">GET</span></td><td><code>/robots.txt</code></td><td>Public</td><td>Crawler directive pointing to canonical sitemap</td></tr>
        <tr><td><span class="badge m-get">GET</span></td><td><code>/sitemap.xml</code></td><td>Public</td><td>Serves <code>public/sitemap.xml</code> as <code>application/xml</code></td></tr>
      </tbody>
    </table>
    <p style="font-size:7.2pt;color:#78716c;">*Audit note: <code>firebase-login</code> and <code>firebase-sync</code> currently accept client-sent UIDs without verifying a Firebase ID token via <code>firebase-admin</code>. See Volume 4 (Security Hardening) for the recommended upgrade.</p>

    <div class="page-break"></div>

    <h1 class="sec-title"><span class="sec-num">03</span>Auth &amp; Session Endpoints</h1>
    ${ep({
      method: 'POST', path: '/api/auth/register', auth: 'Public',
      desc: 'Registers a new <code>CUSTOMER</code> or <code>SHOP_OWNER</code> account (ADMIN cannot be self-assigned). Shop owners immediately receive an <code>APPROVED</code> storefront record mirrored to Firestore.',
      codes: '200 OK · 400 Bad Request · 500 Server Error',
      req: `{ "email": "chef@example.com", "password": "Password123!", "name": "Daw Mya",
  "role": "SHOP_OWNER", "shopName": "Golden Lotus Kitchen",
  "cuisineType": "Burmese Cuisine", "locationArea": "Sanchaung",
  "address": "123 Pyay Rd", "city": "Yangon", "region": "Yangon Region", "country": "Myanmar" }`,
      res: `{ "user": { "id": "usr_fd3e660d", "email": "chef@example.com", "name": "Daw Mya", "role": "SHOP_OWNER", "avatarUrl": "..." },
  "shopId": "shop_7916f466", "token": "tok_27e9e370097c73b1fa23aef4..." }`,
    })}
    ${ep({
      method: 'POST', path: '/api/auth/login', auth: 'Public',
      desc: 'Authenticates an existing local user with <code>bcryptjs</code> hash verification, creates a 30-day session token, and syncs the user profile to Firestore.',
      codes: '200 OK · 400 Missing Fields · 401 Invalid Credentials',
      req: `{ "email": "chef@example.com", "password": "Password123!" }`,
      res: `{ "user": { "id": "usr_fd3e660d", "email": "chef@example.com", "name": "Daw Mya", "role": "SHOP_OWNER", "avatarUrl": "..." },
  "shopId": "shop_7916f466", "token": "tok_..." }`,
    })}
    ${ep({
      method: 'POST', path: '/api/auth/firebase-sync', auth: 'Public (Firebase Client)',
      desc: 'Upserts a Firebase Auth user (migrating legacy user ID if matched by email) and optional <code>shop</code> record into SQLite, issuing a fresh Express bearer token.',
      codes: '200 OK · 400 Missing user.id · 500 Server Error',
      req: `{ "user": { "id": "fbUid123", "email": "owner@example.com", "name": "Owner", "role": "SHOP_OWNER" },
  "shop": { "id": "shop_abc", "name": "Lotus Kitchen", "country": "Myanmar", "region": "Yangon Region", "isOpen": true, "serviceBadges": ["DELIVERY"] } }`,
      res: `{ "success": true, "token": "tok_...", "shopId": "shop_abc" }`,
    })}
    ${ep({
      method: 'PATCH', path: '/api/auth/profile', auth: 'Bearer Token',
      desc: 'Updates the authenticated user display name (trimmed, collapsed whitespace, 2–60 chars) in SQLite and mirrors to Firestore.',
      codes: '200 OK · 400 Validation · 401 Unauthorized',
      req: `{ "name": "Golden Lotus Chef" }`,
      res: `{ "success": true, "user": { "id": "usr_...", "email": "...", "name": "Golden Lotus Chef", "role": "SHOP_OWNER" } }`,
    })}
    ${ep({
      method: 'POST', path: '/api/auth/change-password', auth: 'Bearer Token',
      desc: 'Verifies <code>currentPassword</code> against bcrypt hash and stores a new salted hash (min 6 chars). Also note <code>GET /api/auth/me</code> returns <code>{ user, shopId }</code> and <code>POST /api/auth/logout</code> deletes the active token.',
      codes: '200 OK · 400 Invalid Length · 401 Invalid Session / Wrong Password · 404 User Not Found',
      req: `{ "currentPassword": "OldPassword1", "newPassword": "NewPassword2" }`,
      res: `{ "success": true }`,
      note: 'Handler appears twice in server.ts (lines 846 & 890) and queries expires_at > datetime("now") against ISO strings — see Volume 4 fixes.',
    })}

    <h1 class="sec-title"><span class="sec-num">04</span>Shop &amp; Admin Endpoints</h1>
    ${ep({
      method: 'GET', path: '/api/shops', auth: 'Public (Opt Bearer)',
      desc: 'Lists public <code>APPROVED</code> and open shops ordered newest-first. When <code>followedOnly=true</code> and signed in, merges Firestore-origin shops absent from SQLite. Admins may pass <code>status=PENDING|REJECTED</code>.',
      codes: '200 OK · 500 Server Error',
      params: [
        { name: 'country', in: 'query', desc: 'Country name filter (handles UAE/United Arab Emirates & EU aliases).' },
        { name: 'regionId', in: 'query', desc: 'Region code (e.g. <code>MM-YGN</code>, <code>AE-DXB</code>, <code>VN-SGN</code>, <code>US-SF</code>).' },
        { name: 'followedOnly', in: 'query', desc: '<code>true</code> returns only shops followed by authenticated user.' },
        { name: 'status', in: 'query', desc: 'Admin only: <code>PENDING</code>, <code>APPROVED</code>, or <code>REJECTED</code>.' },
      ],
      res: `[ { "id": "shop_7916f466", "name": "Golden Lotus", "status": "APPROVED", "isOpen": true, "isPremium": false,
    "country": "Myanmar", "region": "Yangon Region", "city": "Yangon", "latitude": 16.8409, "longitude": 96.1735,
    "serviceBadges": ["ONLINE_ORDER", "DELIVERY"], "followerCount": 14, "itemCount": 8, "isFollowed": true } ]`,
    })}
    ${ep({
      method: 'PUT', path: '/api/shops/:id', auth: 'Owner / Admin',
      desc: 'Updates storefront metadata, GPS coordinates, contact links, operating hours, open/closed visibility, <code>serviceBadges</code>, and images. Automatically mirrors external cover/profile URLs into Supabase and deletes replaced old Supabase objects.',
      codes: '200 OK · 401 Unauthorized · 403 Forbidden · 404 Not Found',
      req: `{ "name": "Golden Lotus Kitchen", "bio": "Family recipes", "locationArea": "Sanchaung",
  "country": "Myanmar", "region": "Yangon Region", "city": "Yangon", "latitude": 16.805, "longitude": 96.135,
  "whatsappPhone": "95912345678", "viberPhone": "95912345678", "lineId": "goldenlotus",
  "isOpen": true, "operatingHours": "9:00 AM - 8:00 PM", "serviceBadges": ["ONLINE_ORDER", "TAKE_OUT"] }`,
      res: `{ "success": true, "message": "Shop profile updated successfully.", "coverImage": "https://...supabase.co/...", "profileImageUrl": "...", "avatarImage": "..." }`,
    })}
    ${ep({
      method: 'DELETE', path: '/api/shops/:id  (POST /api/shops/:id/delete)', auth: 'Owner / Admin',
      desc: 'Permanently deletes the shop, its menu items, Daily Specials, follows, saved-item references, owner sessions, and owner user record (when <code>deleteAccount !== false</code> and no other shop is owned). Removes unreferenced Supabase media (owner-prefix validated) and cascades to Firestore.',
      codes: '200 OK · 400 Bad Request · 401 Unauthorized · 403 Forbidden · 404 Admin Only',
      req: `{ "deleteAccount": true, "mediaPaths": ["public/cover-shop_abc-170000.jpg"] }`,
      res: `{ "success": true, "deletedShopId": "shop_abc", "deletedAccount": true, "deletedMenuItemIds": ["item_1"], "deletedDailySpecialIds": ["dsp_1"] }`,
      note: 'POST /api/shops/:id/delete shares identical handler, auth, and ownership checks for proxies/firewalls that block HTTP DELETE with 405.',
    })}
    ${ep({
      method: 'PATCH', path: '/api/admin/shops/:id/status', auth: 'ADMIN Only',
      desc: 'Changes shop moderation status and syncs immediately to Firestore.',
      codes: '200 OK · 400 Invalid Status · 403 Admin Required',
      req: `{ "status": "APPROVED" }`,
      res: `{ "success": true, "status": "APPROVED" }`,
    })}

    <div class="page-break"></div>

    <h1 class="sec-title"><span class="sec-num">05</span>Menu Item Endpoints</h1>
    ${ep({
      method: 'GET', path: '/api/menu-items', auth: 'Public (Opt Bearer)',
      desc: 'Fetches menu items with SQL filtering plus the full Smart Search ranking engine (Burmese-English synonyms, quoted phrases, negative exclusions, fuzzy matching). Triggers throttled 48h WEEKLY cleanup.',
      codes: '200 OK · 500 Server Error',
      params: [
        { name: 'shopId', in: 'query', desc: 'Scope to a single shop (owners/admins also see closed shops).' },
        { name: 'menuType', in: 'query', desc: '<code>ALL</code> (WEEKLY+PERMANENT+GROCERY), <code>SPECIAL</code>, <code>WEEKLY</code>, <code>PERMANENT</code>, <code>GROCERY</code>.' },
        { name: 'category', in: 'query', desc: 'Exact category string or <code>ALL</code>.' },
        { name: 'isVegetarian / isHalal', in: 'query', desc: 'Set to <code>true</code> to filter dietary tags.' },
        { name: 'query', in: 'query', desc: 'Smart Search string (e.g. <code>"tea leaf" -pork</code>).' },
        { name: 'feedType', in: 'query', desc: '<code>DISCOVER</code> (default) or <code>FOLLOWED</code> (auth required).' },
        { name: 'country / regionId', in: 'query', desc: 'Regional filter applied when not scoping by shopId or FOLLOWED.' },
      ],
      res: `{ "items": [ { "id": "item_1", "shopId": "shop_abc", "title": "Mohinga", "price": 6500, "menuType": "WEEKLY",
    "category": "Noodles & Broth", "isVegetarian": false, "isHalal": true, "isSaved": false, "saveCount": 3,
    "expiresAt": "2026-12-22T05:24:00.000Z", "contactLinks": { "whatsappPhone": "959...", "viberPhone": "..." } } ],
  "feedSource": "DISCOVER", "followedCount": 0 }`,
    })}
    ${ep({
      method: 'POST', path: '/api/menu-items', auth: 'Owner / Admin',
      desc: 'Creates a dish or grocery item (<code>INSERT OR REPLACE</code>). Enforces free-tier limits: <strong>6 WEEKLY</strong>, <strong>10 PERMANENT</strong>, <strong>20 GROCERY</strong> (unlimited if shop <code>isPremium</code>). Automatically sets 48h <code>expiresAt</code> for <code>WEEKLY</code> items and mirrors external image URLs to Supabase.',
      codes: '200 OK · 400 Missing Fields · 401 Unauthorized · 403 Forbidden · 404 Shop Not Found · 409 Slot Limit Reached',
      req: `{ "shopId": "shop_abc", "title": "Mohinga", "description": "Authentic catfish broth noodles",
  "image": "https://...supabase.co/.../menu-item-shop_abc-1.jpg", "price": 6500,
  "category": "Noodles & Broth", "menuType": "WEEKLY", "isVegetarian": false, "isHalal": true,
  "availableDays": ["Sat", "Sun"], "unitLabel": null, "stockStatus": null }`,
      res: `{ "success": true, "id": "item_a1b2c3d4", "itemId": "item_a1b2c3d4", "item": { "...MenuItem" } }`,
    })}
    ${ep({
      method: 'PUT', path: '/api/menu-items/:id', auth: 'Owner / Admin',
      desc: 'Updates an existing menu item or upserts if synced from Firestore. Moving an item from Regular/Grocery into <code>WEEKLY</code> starts a fresh 48-hour expiration timer. Cleans up replaced Supabase image if unreferenced.',
      codes: '200 OK · 401 Unauthorized · 403 Forbidden · 404 Shop Not Found · 409 Slot Limit Reached',
      res: `{ "success": true, "image": "https://...", "imageStoragePath": "public/menu-item-...", "expiresAt": "2026-12-22T05:24:00.000Z" }`,
    })}
    ${ep({
      method: 'POST', path: '/api/menu-items/purge-expired', auth: 'Public',
      desc: 'Verifies up to 50 submitted IDs against SQLite or Firestore. Deletes only items confirmed expired beyond 48 hours and removes unreferenced Supabase media.',
      codes: '200 OK',
      req: `{ "ids": ["item_exp1", "item_exp2"] }`,
      res: `{ "success": true, "purged": 2 }`,
    })}

    <h1 class="sec-title"><span class="sec-num">06</span>Social, Saved &amp; Daily Special Endpoints</h1>
    ${ep({
      method: 'POST', path: '/api/shops/:id/follow  &  POST /api/menu-items/:id/save', auth: 'Bearer Token',
      desc: 'Idempotently toggles or sets follow/save state via optional <code>desiredState</code> boolean. Syncs subcollections &amp; aggregate counters to Firestore unless <code>skipFirestoreCounterSync: true</code>.',
      codes: '200 OK · 401 Unauthorized · 500 Server Error',
      req: `{ "desiredState": true, "skipFirestoreCounterSync": false }`,
      res: `{ "followed": true, "followerCount": 15 }   // or { "saved": true, "saveCount": 4 }`,
    })}
    ${ep({
      method: 'POST', path: '/api/user/social-sync', auth: 'Bearer Token',
      desc: 'Batch-reconciles offline/client follows &amp; saves with explicit unfollow/unsave tombstones (max 200 IDs per list) so removed relations never resurrect as zombies.',
      codes: '200 OK · 401 Unauthorized',
      req: `{ "followedShopIds": ["shop_1"], "unfollowedShopIds": ["shop_2"], "savedItemIds": ["item_9"], "unsavedItemIds": [] }`,
      res: `{ "success": true, "followedShopIds": ["shop_1"], "savedItemIds": ["item_9"] }`,
    })}
    ${ep({
      method: 'POST', path: '/api/daily-specials', auth: 'Owner / Admin',
      desc: 'Publishes a Facebook-style Daily Special feed post with strict <strong>1 active post per shop</strong> rule and automatic 48-hour expiry. Also supports <code>GET /api/daily-specials</code>, <code>PATCH /api/daily-specials/:id</code>, and <code>DELETE /api/daily-specials/:id</code>.',
      codes: '200 OK · 400 Validation · 401 Unauthorized · 403 Forbidden · 409 Active Special Exists',
      req: `{ "shopId": "shop_abc", "title": "Fresh Tea Leaf Salad", "post": "Made to order until 6 PM today!", "image": "https://..." }`,
      res: `{ "success": true, "id": "dsp_1797366981219_a1b2c3", "post": { "...DailySpecialPost", "expiresAt": "2026-12-22T..." } }`,
    })}

    <div class="page-break"></div>

    <h1 class="sec-title"><span class="sec-num">07</span>Storage Endpoints &amp; SSRF Protection</h1>
    ${ep({
      method: 'POST', path: '/api/storage/mirror-url', auth: 'SHOP_OWNER / ADMIN',
      desc: 'Fetches an external <code>http(s)</code> image server-side (bypassing browser CORS), validates MIME type &amp; byte size (≤1.5 MB menu item, ≤5 MB profile/cover/special), uploads to Supabase <code>shop-profiles</code>, and returns the CDN URL.',
      codes: '200 OK · 400 Invalid URL · 401 Unauthorized · 403 Forbidden / Unauthorized scopeId',
      req: `{ "url": "https://cdn.example.com/mohinga.jpg", "kind": "menu-item", "scopeId": "shop_abc" }`,
      res: `{ "success": true, "publicUrl": "https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/public/menu-item-shop_abc-1797.jpg", "storagePath": "public/menu-item-shop_abc-1797.jpg", "mirrored": true }`,
      note: 'Blocks SSRF hosts: localhost, .local, .internal, loopback (127.0.0.0/8, ::1), RFC1918 (10/8, 172.16/12, 192.168/16), link-local (169.254/16, fe80::), CGNAT (100.64/10). Re-validates final URL after redirects.',
    })}
    ${ep({
      method: 'POST', path: '/api/storage/cleanup', auth: 'SHOP_OWNER / ADMIN',
      desc: 'Deletes up to 20 Supabase Storage objects. Non-admin owners can only delete objects matching their own UID or owned shop prefixes (<code>public/{id}-</code>, <code>public/cover-{id}-</code>, <code>public/menu-item-{id}-</code>, <code>public/daily-special-{id}-</code>). Protected <code>regional-covers/</code> assets are never deletable.',
      codes: '200 OK · 401 Unauthorized · 403 Forbidden',
      req: `{ "paths": ["public/menu-item-shop_abc-170000.jpg"] }`,
      res: `{ "success": true, "removed": 1 }`,
    })}

    <h1 class="sec-title"><span class="sec-num">08</span>Shop Deletion HTTP 405 &amp; Static-Host Fallback</h1>
    <p>Static SPA hosts (such as Vercel with <code>vercel.json</code> rewriting <code>/(.*)</code> → <code>/index.html</code>) and restrictive reverse proxies reject HTTP <code>DELETE</code> requests with <strong>405 Method Not Allowed</strong> (<code>text/html</code>). <code>apiClient.deleteShopAccount</code> uses <code>classifyShopDeleteApiResponse()</code> to handle every environment cleanly without ever bypassing genuine backend authorization rejections:</p>

    <div class="diagram-box">
      <svg viewBox="0 0 720 140" width="100%" xmlns="http://www.w3.org/2000/svg" style="font-family:'Noto Sans',sans-serif;">
        <defs><marker id="a2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#44403c"/></marker></defs>
        <rect x="8" y="42" width="132" height="52" rx="7" fill="#fef3c7" stroke="#d97706" stroke-width="1.4"/>
        <text x="74" y="64" text-anchor="middle" font-size="8" font-weight="800" fill="#92400e">1. DELETE</text>
        <text x="74" y="77" text-anchor="middle" font-size="6.8" fill="#78350f">/api/shops/:id</text>

        <rect x="180" y="10" width="160" height="36" rx="6" fill="#ecfdf5" stroke="#059669"/>
        <text x="260" y="26" text-anchor="middle" font-size="7.5" font-weight="800" fill="#065f46">200 JSON { success: true }</text>
        <text x="260" y="38" text-anchor="middle" font-size="6.4" fill="#047857">server_deleted → cloud cleanup</text>

        <rect x="180" y="54" width="160" height="36" rx="6" fill="#fee2e2" stroke="#dc2626"/>
        <text x="260" y="70" text-anchor="middle" font-size="7.5" font-weight="800" fill="#991b1b">401/403/5xx JSON Error</text>
        <text x="260" y="82" text-anchor="middle" font-size="6.4" fill="#b91c1c">401 → sync &amp; retry · else HALT</text>

        <rect x="180" y="98" width="160" height="36" rx="6" fill="#fffbeb" stroke="#d97706"/>
        <text x="260" y="114" text-anchor="middle" font-size="7.5" font-weight="800" fill="#92400e">405 (Proxy/Static Host)</text>
        <text x="260" y="126" text-anchor="middle" font-size="6.4" fill="#b45309">retry_post → Step 2</text>

        <rect x="382" y="76" width="142" height="52" rx="7" fill="#dbeafe" stroke="#2563eb" stroke-width="1.4"/>
        <text x="453" y="98" text-anchor="middle" font-size="8" font-weight="800" fill="#1e3a8a">2. POST Fallback</text>
        <text x="453" y="111" text-anchor="middle" font-size="6.8" fill="#1d4ed8">/api/shops/:id/delete</text>

        <rect x="562" y="16" width="150" height="48" rx="7" fill="#ecfdf5" stroke="#059669"/>
        <text x="637" y="36" text-anchor="middle" font-size="7.6" font-weight="800" fill="#065f46">Firestore + Supabase</text>
        <text x="637" y="49" text-anchor="middle" font-size="6.6" fill="#047857">+ Firebase Auth deleteUser</text>

        <rect x="562" y="78" width="150" height="50" rx="7" fill="#f5f5f4" stroke="#57534e"/>
        <text x="637" y="97" text-anchor="middle" font-size="7.3" font-weight="800" fill="#1c1917">Non-JSON 405/404/2xx</text>
        <text x="637" y="110" text-anchor="middle" font-size="6.4" fill="#57534e">static_fallback → Proceed to</text>
        <text x="637" y="121" text-anchor="middle" font-size="6.4" fill="#57534e">Firestore/Storage/Auth cleanup</text>

        <line x1="140" y1="58" x2="178" y2="28" stroke="#44403c" stroke-width="1.2" marker-end="url(#a2)"/>
        <line x1="140" y1="68" x2="178" y2="72" stroke="#44403c" stroke-width="1.2" marker-end="url(#a2)"/>
        <line x1="140" y1="78" x2="178" y2="115" stroke="#44403c" stroke-width="1.2" marker-end="url(#a2)"/>
        <line x1="340" y1="115" x2="380" y2="105" stroke="#44403c" stroke-width="1.2" marker-end="url(#a2)"/>
        <line x1="340" y1="28" x2="560" y2="38" stroke="#059669" stroke-width="1.2" marker-end="url(#a2)"/>
        <line x1="524" y1="102" x2="560" y2="102" stroke="#44403c" stroke-width="1.2" marker-end="url(#a2)"/>
        <line x1="637" y1="78" x2="637" y2="66" stroke="#059669" stroke-width="1.2" marker-end="url(#a2)"/>
      </svg>
      <div class="diagram-caption">Figure 2 — Resilient DELETE → POST → Static-host fallback flow guaranteeing safe account deletion across Express, proxied, and Vercel deployments.</div>
    </div>

    <h1 class="sec-title"><span class="sec-num">09</span>Direct-Order Messaging Deep-Link Formats</h1>
    <table>
      <thead>
        <tr><th style="width:18%;">Channel</th><th style="width:24%;">Shop Field</th><th style="width:36%;">Generated URL / Scheme</th><th>Notes</th></tr>
      </thead>
      <tbody>
        <tr><td><strong>WhatsApp</strong></td><td><code>whatsappPhone</code></td><td><code>https://wa.me/{digitsOnly}</code></td><td>Strip <code>+</code>, spaces, and dashes</td></tr>
        <tr><td><strong>Viber</strong></td><td><code>viberPhone</code></td><td><code>viber://chat?number={encodedPhone}</code></td><td>Opens native Viber mobile/desktop app</td></tr>
        <tr><td><strong>LINE</strong></td><td><code>lineId</code></td><td><code>https://line.me/ti/p/~{lineId}</code></td><td>Accepts full URL or bare LINE ID</td></tr>
        <tr><td><strong>Facebook</strong></td><td><code>facebookUrl</code></td><td><code>https://facebook.com/{page}</code></td><td>Normalized via <code>normalizeWebsiteUrl</code></td></tr>
        <tr><td><strong>Phone Call</strong></td><td><code>phoneNumber</code></td><td><code>tel:{phoneNumber}</code></td><td>Direct dialer handoff</td></tr>
      </tbody>
    </table>

    <h1 class="sec-title"><span class="sec-num">10</span>Standard Error Format &amp; HTTP Status Codes</h1>
    <pre><code>// Standard error response
{ "error": "Human-readable error explanation." }

// 409 Conflict (Menu item slot limit reached)
{
  "error": "Weekly is limited to 6 items per shop (6/6). Delete or move an existing Weekly item first, or subscribe to Premium Shop for unlimited items.",
  "code": "MENU_ITEM_LIMIT_REACHED",
  "menuType": "WEEKLY",
  "limit": 6,
  "currentCount": 6
}</code></pre>
    <div class="grid-3">
      <div class="card"><div class="card-head"><code>200</code> / <code>400</code></div><p><code>200</code> JSON success payload. <code>400</code> missing/invalid fields (name length, status enum, bad URL, Daily Special text >160 chars).</p></div>
      <div class="card"><div class="card-head"><code>401</code> / <code>403</code></div><p><code>401</code> missing, invalid, or expired bearer token. <code>403</code> wrong role or cross-owner mutation attempt.</p></div>
      <div class="card"><div class="card-head"><code>404</code> / <code>409</code> / <code>500</code></div><p><code>404</code> missing/closed shop or post. <code>409</code> menu slot limit or 2nd Daily Special conflict. <code>500</code> unexpected server error.</p></div>
    </div>
  `;

  return wrapDocument({
    title: 'BurMeal API Reference Guide (BM-API-002)',
    shortTitle: 'API REFERENCE GUIDE  ·  BM-API-002',
    coverHtml,
    bodyHtml,
  });
}
