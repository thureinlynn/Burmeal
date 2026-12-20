import { renderCover, wrapDocument } from './styles.mjs';

export function buildDoc1Platform(logoDataUri) {
  const coverHtml = renderCover({
    logoDataUri,
    badge: 'Volume 1 of 5  ·  Master Architecture & Product Manual',
    title: 'BurMeal Platform<br/>Documentation',
    subtitle:
      'Complete architectural, functional, regional, and frontend specification for BurMeal — a public-facing food discovery and direct-contact platform connecting global communities with authentic Burmese home cooking and artisanal shops.',
    docNumber: 'BM-DOC-001',
    audience: 'Founders, Product & Engineers',
    stats: [
      { value: '12', label: 'Countries & 60+ Regions' },
      { value: '4 Tiers', label: 'Daily, Weekly, Regular & Grocery' },
      { value: '23', label: 'Culinary & Grocery Categories' },
    ],
  });

  const bodyHtml = `
    <div class="toc">
      <div class="toc-title">Table of Contents</div>
      <div class="toc-grid">
        <div class="toc-item"><strong>01</strong> Executive Overview &amp; Product Model</div>
        <div class="toc-item"><strong>02</strong> Hybrid System Architecture</div>
        <div class="toc-item"><strong>03</strong> User Roles &amp; Permissions Matrix</div>
        <div class="toc-item"><strong>04</strong> Core Feature Catalog &amp; Flows</div>
        <div class="toc-item"><strong>05</strong> Multi-Tier Menu &amp; Slot Rules</div>
        <div class="toc-item"><strong>06</strong> Countries, Regions &amp; Currencies</div>
        <div class="toc-item"><strong>07</strong> Categories &amp; Service Badges</div>
        <div class="toc-item"><strong>08</strong> Smart Search &amp; Bilingual i18n</div>
        <div class="toc-item"><strong>09</strong> Deep Links, Slugs &amp; Frontend State</div>
        <div class="toc-item"><strong>10</strong> Component &amp; Test Inventory</div>
      </div>
    </div>

    <h1 class="sec-title"><span class="sec-num">01</span>Executive Overview &amp; Product Model</h1>
    <p><strong>BurMeal</strong> (<code>https://burmeal.astronerd.me</code>) is a public-facing food discovery and direct-contact marketplace built for Burmese (Myanmar) diaspora communities and authentic artisanal home kitchens worldwide. Unlike commission-heavy delivery apps, BurMeal connects diners <strong>directly</strong> with shop owners through native chat deep links (<strong>WhatsApp, Viber, LINE, Facebook, and Phone</strong>) with zero platform transaction fees.</p>
    <div class="grid-3">
      <div class="card">
        <div class="card-head">Discovery-First Model</div>
        <p>Guests browse regional dishes, active kitchens, daily specials, and Burmese groceries immediately without forced login. Login is required only to follow shops, bookmark dishes, or manage a storefront.</p>
      </div>
      <div class="card">
        <div class="card-head">Direct-Contact Ordering</div>
        <p>No checkout cart or payment custody. Every dish and shop exposes verified messaging channels so buyers coordinate pickup, delivery, allergens, and payment straight with the cook.</p>
      </div>
      <div class="card">
        <div class="card-head">Zero Mock Data Policy</div>
        <p>Startup purge routines strip legacy seed records from SQLite and client delta caches so only authentic kitchens and dishes published by real shop owners appear in production.</p>
      </div>
    </div>

    <h1 class="sec-title"><span class="sec-num">02</span>Hybrid System Architecture</h1>
    <p>BurMeal runs a resilient dual-store hybrid architecture so it operates smoothly both with a full Node.js/Express server (Cloud Run / VPS / local dev) and gracefully degrades on static SPA hosts (e.g., Vercel) via Cloud Firestore, Supabase Storage, and local delta caches.</p>

    <div class="diagram-box">
      <svg viewBox="0 0 740 286" width="100%" xmlns="http://www.w3.org/2000/svg" style="font-family: 'Noto Sans', sans-serif;">
        <defs>
          <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1 L10 5 L0 9 z" fill="#78716c"/>
          </marker>
          <marker id="arrA" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1 L10 5 L0 9 z" fill="#d97706"/>
          </marker>
        </defs>
        <!-- Client Layer -->
        <rect x="18" y="20" width="215" height="235" rx="10" fill="#fffbeb" stroke="#d97706" stroke-width="1.6"/>
        <text x="125" y="42" text-anchor="middle" font-size="10.5" font-weight="800" fill="#92400e">CLIENT PWA (React 19 + Vite 8)</text>
        <rect x="34" y="56" width="183" height="36" rx="6" fill="#ffffff" stroke="#fcd34d"/>
        <text x="125" y="72" text-anchor="middle" font-size="8.5" font-weight="700" fill="#1c1917">Consumer Views &amp; Smart Search</text>
        <text x="125" y="84" text-anchor="middle" font-size="7" fill="#78716c">Home · Following · Shops · Saved · Settings</text>
        <rect x="34" y="102" width="183" height="36" rx="6" fill="#ffffff" stroke="#fcd34d"/>
        <text x="125" y="118" text-anchor="middle" font-size="8.5" font-weight="700" fill="#1c1917">Shop Dashboard &amp; Admin Panel</text>
        <text x="125" y="130" text-anchor="middle" font-size="7" fill="#78716c">Overview · Menus · Shop Info · Approvals</text>
        <rect x="34" y="148" width="183" height="38" rx="6" fill="#ffffff" stroke="#fcd34d"/>
        <text x="125" y="164" text-anchor="middle" font-size="8.5" font-weight="700" fill="#1c1917">Service Layer &amp; Local Cache</text>
        <text x="125" y="176" text-anchor="middle" font-size="7" fill="#78716c">apiClient.ts · firestoreService · localStorage</text>
        <rect x="34" y="196" width="183" height="42" rx="6" fill="#fef3c7" stroke="#f59e0b"/>
        <text x="125" y="213" text-anchor="middle" font-size="8.5" font-weight="700" fill="#92400e">Workbox SW + Direct Deep Links</text>
        <text x="125" y="226" text-anchor="middle" font-size="7" fill="#78350f">WhatsApp · Viber · LINE · Facebook · Maps</text>

        <!-- Express Backend -->
        <rect x="278" y="20" width="196" height="145" rx="10" fill="#f5f5f4" stroke="#44403c" stroke-width="1.6"/>
        <text x="376" y="42" text-anchor="middle" font-size="10.5" font-weight="800" fill="#1c1917">EXPRESS API (server.ts)</text>
        <text x="376" y="55" text-anchor="middle" font-size="7.2" fill="#57534e">Node.js ESM · Port 3000 · 34 API/SEO + SPA</text>
        <rect x="294" y="66" width="164" height="28" rx="5" fill="#ffffff" stroke="#d6d3d1"/>
        <text x="376" y="83" text-anchor="middle" font-size="7.8" font-weight="700" fill="#1c1917">Auth &amp; Session Guard (Bearer tok_)</text>
        <rect x="294" y="100" width="164" height="26" rx="5" fill="#ffffff" stroke="#d6d3d1"/>
        <text x="376" y="116" text-anchor="middle" font-size="7.8" font-weight="700" fill="#1c1917">48h TTL Cleanup &amp; SSRF Mirror</text>
        <rect x="294" y="132" width="164" height="24" rx="5" fill="#1c1917"/>
        <text x="376" y="147" text-anchor="middle" font-size="7.6" font-weight="700" fill="#fbbf24">SQLite WAL (data/burmeal.db)</text>

        <!-- Cloud Services -->
        <rect x="520" y="20" width="202" height="72" rx="10" fill="#eff6ff" stroke="#2563eb" stroke-width="1.5"/>
        <text x="621" y="40" text-anchor="middle" font-size="9.5" font-weight="800" fill="#1e3a8a">Firebase Platform</text>
        <text x="621" y="54" text-anchor="middle" font-size="7.4" fill="#1d4ed8">Auth (Email/Pass + Google Popup)</text>
        <text x="621" y="66" text-anchor="middle" font-size="7.4" fill="#1d4ed8">Cloud Firestore (Project burmeal-48966)</text>
        <text x="621" y="79" text-anchor="middle" font-size="6.8" fill="#64748b">GA4 Analytics (consent-gated)</text>

        <rect x="520" y="106" width="202" height="62" rx="10" fill="#ecfdf5" stroke="#059669" stroke-width="1.5"/>
        <text x="621" y="126" text-anchor="middle" font-size="9.5" font-weight="800" fill="#065f46">Supabase Storage</text>
        <text x="621" y="140" text-anchor="middle" font-size="7.4" fill="#047857">Bucket: shop-profiles (Public CDN)</text>
        <text x="621" y="153" text-anchor="middle" font-size="6.8" fill="#475569">Profiles · Covers · Dishes · Specials</text>

        <rect x="520" y="182" width="202" height="73" rx="10" fill="#faf5ff" stroke="#7c3aed" stroke-width="1.5"/>
        <text x="621" y="202" text-anchor="middle" font-size="9.5" font-weight="800" fill="#4c1d95">Maps, Geocoding &amp; AI Ready</text>
        <text x="621" y="216" text-anchor="middle" font-size="7.3" fill="#6d28d9">Google Maps JS API / Leaflet Fallback</text>
        <text x="621" y="229" text-anchor="middle" font-size="7.3" fill="#6d28d9">OpenStreetMap Nominatim Geocoding</text>
        <text x="621" y="242" text-anchor="middle" font-size="6.8" fill="#64748b">Gemini SDK installed (@google/genai)</text>

        <!-- SEO / Static Host Note -->
        <rect x="278" y="182" width="196" height="73" rx="10" fill="#fef2f2" stroke="#dc2626" stroke-width="1.3" stroke-dasharray="4 3"/>
        <text x="376" y="202" text-anchor="middle" font-size="8.6" font-weight="800" fill="#991b1b">Static Host / Vercel SPA Mode</text>
        <text x="376" y="216" text-anchor="middle" font-size="7" fill="#7f1d1d">vercel.json rewrites /(.*) → /index.html</text>
        <text x="376" y="228" text-anchor="middle" font-size="7" fill="#7f1d1d">No /api/* server → 405 HTML on DELETE</text>
        <text x="376" y="241" text-anchor="middle" font-size="7" font-weight="700" fill="#991b1b">Fallback: Firestore + Supabase direct</text>

        <!-- Connectors -->
        <line x1="233" y1="88" x2="276" y2="88" stroke="#44403c" stroke-width="1.5" marker-end="url(#arr)"/>
        <text x="255" y="82" text-anchor="middle" font-size="6.5" fill="#44403c">REST</text>
        <line x1="474" y1="62" x2="518" y2="56" stroke="#2563eb" stroke-width="1.3" marker-end="url(#arr)"/>
        <line x1="474" y1="112" x2="518" y2="132" stroke="#059669" stroke-width="1.3" marker-end="url(#arr)"/>
        <path d="M 233 167 L 254 167 L 254 270 L 496 270 L 496 72 L 518 72" fill="none" stroke="#d97706" stroke-width="1.2" stroke-dasharray="4 2" marker-end="url(#arrA)"/>
        <path d="M 233 216 L 276 216" fill="none" stroke="#dc2626" stroke-width="1.1" stroke-dasharray="3 2" marker-end="url(#arr)"/>
        <path d="M 233 238 L 244 238 L 244 280 L 506 280 L 506 220 L 518 220" fill="none" stroke="#7c3aed" stroke-width="1.1" marker-end="url(#arr)"/>
        <text x="375" y="266" text-anchor="middle" font-size="6.1" fill="#b45309" font-weight="600">Direct Firebase Fallback</text>
      </svg>
      <div class="diagram-caption">Figure 1 — BurMeal hybrid architecture showing full-stack Express/SQLite path and direct Firebase/Supabase static-host fallback path.</div>
    </div>

    <h1 class="sec-title"><span class="sec-num">03</span>User Roles &amp; Permissions Matrix</h1>
    <table>
      <thead>
        <tr>
          <th style="width:26%;">Capability</th>
          <th style="width:14%;">Guest</th>
          <th style="width:20%;">CUSTOMER</th>
          <th style="width:22%;">SHOP_OWNER</th>
          <th style="width:18%;">ADMIN</th>
        </tr>
      </thead>
      <tbody>
        <tr><td>Browse feed, shops, groceries &amp; Daily Specials</td><td>✓</td><td>✓</td><td>✓</td><td>✓</td></tr>
        <tr><td>Smart search, regional filter &amp; dietary tags</td><td>✓</td><td>✓</td><td>✓</td><td>✓</td></tr>
        <tr><td>Share shop / dish URLs &amp; deep-link contact</td><td>✓</td><td>✓</td><td>✓</td><td>✓</td></tr>
        <tr><td>Follow shops &amp; bookmark/save menu items</td><td>Login prompt</td><td>✓</td><td>✓</td><td>✓</td></tr>
        <tr><td>Edit display name &amp; password</td><td>—</td><td>✓</td><td>✓</td><td>✓</td></tr>
        <tr><td>Google Sign-In popup (Firebase Auth)</td><td>Sign in</td><td>✓</td><td>Existing shop email*</td><td>—</td></tr>
        <tr><td>Manage Shop Info, hours, badges, map pin &amp; open/closed</td><td>—</td><td>—</td><td>Own shop</td><td>Any shop</td></tr>
        <tr><td>Create / edit / delete dishes &amp; Daily Specials</td><td>—</td><td>—</td><td>Own shop (slot limits)</td><td>Any shop</td></tr>
        <tr><td>Upload / clean up Supabase media &amp; mirror URLs</td><td>—</td><td>—</td><td>Own prefixes only</td><td>Unrestricted</td></tr>
        <tr><td>Permanently delete shop &amp; owner account</td><td>—</td><td>—</td><td>Own shop (typed confirm)</td><td>Any shop</td></tr>
        <tr><td>Approve / reject / pend shops &amp; view closed shops</td><td>—</td><td>—</td><td>Own shop only</td><td>✓ All shops</td></tr>
      </tbody>
    </table>
    <p style="font-size:7.4pt; color:#78716c;">*Google Sign-In assigns <code>CUSTOMER</code> to brand-new accounts. If the email matches an existing <code>SHOP_OWNER</code> profile/shop in Firestore, the session elevates to that shop owner's storefront.</p>

    <div class="page-break"></div>

    <h1 class="sec-title"><span class="sec-num">04</span>Core Feature Catalog &amp; Flows</h1>
    <div class="grid-2">
      <div class="card">
        <div class="card-head">1. Regional Onboarding &amp; Header Picker</div>
        <p>First-time visitors complete a 2-step country/region modal (skipped when landing on a shared shop/dish deep link). Selection persists in <code>localStorage</code> and scopes feeds, currencies, and default cover artwork.</p>
      </div>
      <div class="card">
        <div class="card-head">2. Home Discovery Feed</div>
        <p>Filterable by Menu Type (<code>All Menu</code>, <code>Weekly Menu</code>, <code>Regular Menu</code>, <code>Grocery</code>), 23 categories, dietary badges (<code>Vegetarian</code>, <code>Halal</code>), and Smart Search. Infinite scroll loads 10 Daily Specials / 14 items per batch.</p>
      </div>
      <div class="card">
        <div class="card-head">3. Following Feed &amp; Priority Preview</div>
        <p>Shows updates strictly from followed open shops. <em>Active Kitchen Dishes</em> previews prioritize active <strong>Weekly Menu</strong> items first and automatically fall back to <strong>Regular Menu</strong> items when none are active.</p>
      </div>
      <div class="card">
        <div class="card-head">4. Shop Directory &amp; Public Storefront</div>
        <p>Alphabetically sorted approved/open shops with follower &amp; dish counts, service badges, operating hours, interactive map modal, Daily Special banner, full menu tabs, and direct messaging buttons.</p>
      </div>
      <div class="card">
        <div class="card-head">5. Shop Dashboard (4 Tabs)</div>
        <ul>
          <li><strong>Overview:</strong> Open/closed toggle, follower &amp; save metrics, slot usage summary.</li>
          <li><strong>Menus:</strong> CRUD for Weekly, Regular, Grocery, and 48h Daily Special posts with client-side image compression.</li>
          <li><strong>Shop Info:</strong> Bio, neighborhood, full address, GPS map picker, contact channels, service badges, profile/cover uploads (draft-preserved when attaching images).</li>
          <li><strong>Settings:</strong> Account credentials, password update, EN/MY language, dark mode, sign out, and <strong>Shop Account Deletion</strong> with typed confirmation phrase.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-head">6. Saved Items, Admin &amp; PWA</div>
        <ul>
          <li><strong>Saved Items:</strong> Cross-store bookmarked dishes synced between SQLite &amp; Firestore with save counts.</li>
          <li><strong>Admin Panel:</strong> Pending / Approved / Rejected queues with one-click status approval and Firestore sync.</li>
          <li><strong>PWA &amp; Cookie Consent:</strong> Installable manifest with shortcuts (<em>Feed</em>, <em>Shops</em>), offline font caching, and granular cookie preferences (<code>essential</code>, <code>preferences</code>, <code>analytics</code>) gating GA4.</li>
        </ul>
      </div>
    </div>

    <h1 class="sec-title"><span class="sec-num">05</span>Multi-Tier Menu &amp; Slot Limits</h1>
    <p>BurMeal enforces free-tier capacity limits across menu types on both client (<code>src/utils/menuLimitHelpers.ts</code>) and server (<code>POST /api/menu-items</code>, <code>PUT /api/menu-items/:id</code> returning HTTP <code>409</code>). Shops with <code>isPremium: true</code> bypass slot limits.</p>
    <table>
      <thead>
        <tr>
          <th>Menu Tier / Type</th>
          <th>UI Label</th>
          <th>Free Slot Limit</th>
          <th>Premium Limit</th>
          <th>Auto-Expiry (TTL)</th>
          <th>Special Fields</th>
        </tr>
      </thead>
      <tbody>
        <tr><td><code>Daily Special Post</code></td><td>Daily Special</td><td>1 active post / shop</td><td>1 active post / shop</td><td><strong>48 hours</strong> (hard delete + media cleanup)</td><td><code>title</code> (≤160), <code>post</code> (≤4000), optional <code>image</code></td></tr>
        <tr><td><code>SPECIAL</code></td><td>Daily Special (dish)</td><td>Unlimited (legacy)</td><td>Unlimited</td><td>None (date-tagged)</td><td><code>specialDate</code> (<code>YYYY-MM-DD</code>)</td></tr>
        <tr><td><code>WEEKLY</code></td><td>Weekly Menu</td><td><strong>6 items</strong> / shop</td><td>Unlimited</td><td><strong>48 hours</strong> (starts fresh if moved into WEEKLY)</td><td><code>availableDays[]</code>, <code>expiresAt</code></td></tr>
        <tr><td><code>PERMANENT</code></td><td>Regular Menu</td><td><strong>10 items</strong> / shop</td><td>Unlimited</td><td>None (persistent)</td><td>Core catalog dishes</td></tr>
        <tr><td><code>GROCERY</code></td><td>Grocery</td><td><strong>20 items</strong> / shop</td><td>Unlimited</td><td>None (persistent)</td><td><code>unitLabel</code>, <code>stockStatus</code> (<code>IN_STOCK</code> / <code>LOW_STOCK</code> / <code>OUT_OF_STOCK</code>)</td></tr>
      </tbody>
    </table>

    <h1 class="sec-title"><span class="sec-num">06</span>Supported Countries, Regions &amp; Currencies</h1>
    <p>BurMeal ships with <strong>12 countries</strong>, localized currencies/formatting decimals, default map coordinates, dedicated Supabase-hosted regional cover illustrations (<code>regional-covers/country_cover_*</code>), and 60+ regional hubs (source: <code>src/utils/countries.ts</code> &amp; <code>src/utils/coverDesigns.ts</code>).</p>
    <table>
      <thead>
        <tr>
          <th>Code</th>
          <th>Country</th>
          <th>Currency (Sym / Dec / Step)</th>
          <th>Region IDs &amp; Featured Hubs</th>
        </tr>
      </thead>
      <tbody>
        <tr><td><code>MM</code></td><td>Myanmar</td><td>MMK (Ks / 0 / 100)</td><td><code>MM-ALL</code>, <code>MM-YGN</code> Yangon, <code>MM-MDY</code> Mandalay, <code>MM-SHN</code> Shan State, <code>MM-BGO</code> Bago, <code>MM-AYY</code> Ayeyarwady, <code>MM-MON</code> Mon, <code>MM-KRN</code> Kayin</td></tr>
        <tr><td><code>TH</code></td><td>Thailand</td><td>THB (฿ / 2 / 1)</td><td><code>TH-ALL</code>, <code>TH-BKK</code> Bangkok, <code>TH-CNX</code> Chiang Mai, <code>TH-MSOT</code> Mae Sot, <code>TH-PKT</code> Phuket</td></tr>
        <tr><td><code>SG</code></td><td>Singapore</td><td>SGD (S$ / 2 / 0.10)</td><td><code>SG-ALL</code> Central (Peninsula Plaza), <code>SG-EST</code> East Coast, <code>SG-WST</code> Jurong, <code>SG-NOR</code> Woodlands</td></tr>
        <tr><td><code>MY</code></td><td>Malaysia</td><td>MYR (RM / 2 / 0.50)</td><td><code>MY-ALL</code>, <code>MY-KL</code> Kuala Lumpur, <code>MY-SEL</code> Selangor, <code>MY-PEN</code> Penang, <code>MY-JB</code> Johor Bahru</td></tr>
        <tr><td><code>US</code></td><td>United States</td><td>USD ($ / 2 / 0.10)</td><td><code>US-ALL</code>, <code>US-SF</code> Bay Area, <code>US-LA</code> Los Angeles, <code>US-NYC</code> NYC/Queens, <code>US-TX</code> Texas, <code>US-DC</code> DC Metro, <code>US-FW</code> Fort Wayne/IN, <code>US-SEA</code> Seattle</td></tr>
        <tr><td><code>EU</code></td><td>European Union</td><td>EUR (€ / 2 / 0.10)</td><td><code>EU-ALL</code>, <code>EU-DE</code> Germany, <code>EU-FR</code> France, <code>EU-NL</code> Netherlands, <code>EU-IT</code> Italy, <code>EU-ES</code> Spain, <code>EU-SE</code> Sweden, <code>EU-BE</code> Belgium</td></tr>
        <tr><td><code>GB</code></td><td>United Kingdom</td><td>GBP (£ / 2 / 0.10)</td><td><code>GB-ALL</code>, <code>GB-LDN</code> London, <code>GB-MAN</code> Manchester, <code>GB-BIR</code> Birmingham, <code>GB-EDI</code> Edinburgh, <code>GB-OXF</code> Oxford/Cambridge, <code>GB-BRS</code> Bristol</td></tr>
        <tr><td><code>JP</code></td><td>Japan</td><td>JPY (¥ / 0 / 50)</td><td><code>JP-ALL</code>, <code>JP-TYO</code> Tokyo (Takadanobaba), <code>JP-YOK</code> Yokohama, <code>JP-OSA</code> Osaka, <code>JP-NGO</code> Nagoya, <code>JP-KOB</code> Kobe/Kyoto</td></tr>
        <tr><td><code>AU</code></td><td>Australia</td><td>AUD (A$ / 2 / 0.50)</td><td><code>AU-ALL</code>, <code>AU-SYD</code> Sydney, <code>AU-MEL</code> Melbourne, <code>AU-BNE</code> Brisbane, <code>AU-PER</code> Perth, <code>AU-ADL</code> Adelaide</td></tr>
        <tr><td><code>KR</code></td><td>South Korea</td><td>KRW (₩ / 0 / 500)</td><td><code>KR-ALL</code>, <code>KR-SEL</code> Seoul, <code>KR-INC</code> Incheon (Bupyeong), <code>KR-ANS</code> Ansan, <code>KR-BUS</code> Busan, <code>KR-DAE</code> Daegu, <code>KR-SUW</code> Suwon</td></tr>
        <tr><td><code>AE</code></td><td>UAE</td><td>AED (AED / 2 / 0.50)</td><td><code>AE-ALL</code>, <code>AE-DXB</code> Dubai (Deira/Satwa), <code>AE-AUH</code> Abu Dhabi, <code>AE-SHJ</code> Sharjah, <code>AE-AJM</code> Ajman, <code>AE-AAN</code> Al Ain</td></tr>
        <tr><td><code>VN</code></td><td>Vietnam</td><td>VND (₫ / 0 / 1000)</td><td><code>VN-ALL</code>, <code>VN-SGN</code> Ho Chi Minh City, <code>VN-HAN</code> Hanoi, <code>VN-DAD</code> Da Nang &amp; Hoi An, <code>VN-NHA</code> Nha Trang, <code>VN-HPH</code> Hai Phong</td></tr>
      </tbody>
    </table>

    <div class="page-break"></div>

    <h1 class="sec-title"><span class="sec-num">07</span>Categories &amp; Shop Service Badges</h1>
    <div class="grid-2">
      <div class="card">
        <div class="card-head">Culinary Categories (15)</div>
        <ul>
          <li>Noodles &amp; Broth <em>(default)</em></li>
          <li>Shan &amp; Regional Noodles</li>
          <li>Burmese Curries &amp; Stews</li>
          <li>Rice &amp; Biryani &nbsp;·&nbsp; Rice &amp; Main Dishes</li>
          <li>Salads &amp; Let-Thoke &nbsp;·&nbsp; Salads &amp; Snacks</li>
          <li>Street Food &amp; Fritters</li>
          <li>Grilled, BBQ &amp; Roasted</li>
          <li>Stir-Fry &amp; Wok Dishes</li>
          <li>Breakfast Specials &nbsp;·&nbsp; Soups &amp; Hot Pot</li>
          <li>Pickles, Pastes &amp; Sides</li>
          <li>Desserts &amp; Traditional Sweets</li>
          <li>Tea, Coffee &amp; Beverages</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-head">Grocery Categories (8)</div>
        <ul>
          <li>Dry Pantry &amp; Spices <em>(default)</em></li>
          <li>Rice, Grains &amp; Pulses</li>
          <li>Sauces, Pastes &amp; Oils</li>
          <li>Fresh Produce &amp; Herbs</li>
          <li>Snacks &amp; Dried Goods</li>
          <li>Tea, Coffee &amp; Mixes</li>
          <li>Frozen &amp; Meal Kits</li>
          <li>Asian Mart &amp; Essentials</li>
        </ul>
        <div class="card-head" style="margin-top:8px;">Shop Service Badges (8, EN/MY)</div>
        <p><code>ONLINE_ORDER</code> · <code>DELIVERY</code> · <code>RESERVATION</code> · <code>PHYSICAL_SHOP</code> · <code>TAKE_OUT</code> · <code>CATERING</code> · <code>WOMEN_OPERATE</code> · <code>GROCERY</code></p>
      </div>
    </div>

    <h1 class="sec-title"><span class="sec-num">08</span>Smart Search &amp; Bilingual Localization</h1>
    <p><strong>Smart Search Engine</strong> (<code>src/utils/smartSearch.ts</code>) executes identically on both client and Express backend with zero external search cluster required:</p>
    <ul>
      <li><strong>Weighted Field Indexing:</strong> Searches <code>title</code>, <code>category</code>, <code>shopName</code>, <code>description</code>, <code>unitLabel</code>, dietary/type <code>tags</code>, <code>location</code>, and <code>shopBio</code>.</li>
      <li><strong>Burmese-English Synonym Clusters:</strong> Bidirectional transliteration &amp; Myanmar Unicode script matching (e.g., <code>mohinga</code> ↔ <code>မုန့်ဟင်းခါး</code> ↔ <code>fish noodle</code>; <code>laphet</code> ↔ <code>tea leaf</code> ↔ <code>လက်ဖက်</code>; <code>danbauk</code> ↔ <code>biryani</code> ↔ <code>ဒံပေါက်</code>).</li>
      <li><strong>Advanced Query Syntax:</strong> Exact quoted phrases (<code>"shan noodle"</code>), negative term exclusions (<code>-pork</code>), fuzzy typo tolerance, "Did you mean?" suggestions, smart autocomplete, and safe match-term highlighting.</li>
      <li><strong>Bilingual i18n:</strong> Full English (<code>en</code>) and Burmese/Myanmar (<code>my</code>) dictionaries across navigation, forms, badges, dietary filters, and status messages (<code>src/utils/i18n.ts</code>).</li>
    </ul>

    <h1 class="sec-title"><span class="sec-num">09</span>Deep Links, Slugs &amp; Browser State</h1>
    <table>
      <thead>
        <tr><th style="width:32%;">URL Pattern / Key</th><th style="width:18%;">Scope</th><th>Purpose &amp; Behavior</th></tr>
      </thead>
      <tbody>
        <tr><td><code>/{shopSlug}</code></td><td>Routing</td><td>Opens shop storefront directly. Unicode NFC slugified; collisions append 6-char shop ID suffix.</td></tr>
        <tr><td><code>/{shopSlug}?item={itemId}</code></td><td>Routing</td><td>Opens shop storefront and launches the dish detail modal immediately.</td></tr>
        <tr><td><code>/?tab=feed|shops</code></td><td>PWA Shortcut</td><td>Android/Desktop app icon shortcuts into Daily Feed or Shops directory.</td></tr>
        <tr><td><code>burmeal_token</code></td><td>localStorage</td><td>Opaque bearer session token (<code>tok_...</code>). Cleared on logout or shop deletion.</td></tr>
        <tr><td><code>burmeal_user_data</code></td><td>localStorage</td><td>Cached JSON <code>User</code> profile for instant UI hydration.</td></tr>
        <tr><td><code>burmeal_shop_id</code></td><td>localStorage</td><td>Linked shop ID for signed-in <code>SHOP_OWNER</code> sessions.</td></tr>
        <tr><td><code>burmeal_country</code> / <code>burmeal_region_id</code></td><td>localStorage</td><td>Selected country name and region code (e.g. <code>MM-YGN</code>).</td></tr>
        <tr><td><code>burmeal_lang</code> / <code>burmeal_theme</code></td><td>localStorage</td><td>Language (<code>en</code> | <code>my</code>) and theme mode (<code>light</code> | <code>dark</code>).</td></tr>
        <tr><td><code>burmeal_pref_halal</code> / <code>veg</code> / <code>notify</code></td><td>localStorage</td><td>Saved customer dietary &amp; notification preferences.</td></tr>
        <tr><td><code>burmeal_cookie_consent</code></td><td>localStorage + Cookie</td><td>Consent record (<code>status</code>, <code>essential</code>, <code>preferences</code>, <code>analytics</code>, <code>version: 1</code>).</td></tr>
        <tr><td><code>burmeal_real_delta_v1</code></td><td>localStorage</td><td>Offline/static-host delta cache (replaces legacy <code>burmeal_delta_v3</code>).</td></tr>
      </tbody>
    </table>
    <p style="font-size:7.4pt; color:#78716c;"><strong>Reserved Path Slugs</strong> (never assigned to shops): <code>api</code>, <code>assets</code>, <code>src</code>, <code>public</code>, <code>feed</code>, <code>following</code>, <code>shops</code>, <code>saved</code>, <code>profile</code>, <code>settings</code>, <code>admin</code>, <code>shop</code>, <code>menu</code>, <code>login</code>, <code>register</code>, <code>robots.txt</code>, <code>sitemap.xml</code>, <code>sw.js</code>, <code>manifest.webmanifest</code>, <code>index.html</code>.</p>

    <h1 class="sec-title"><span class="sec-num">10</span>Codebase &amp; Automated Test Inventory</h1>
    <div class="grid-3">
      <div class="card">
        <div class="card-head">UI Components (26)</div>
        <p><code>Navbar</code>, <code>BottomNav</code>, <code>FilterBar</code>, <code>MenuCard</code>, <code>ShopCard</code>, <code>DailySpecialFeedCard</code>, <code>FollowedShopRow</code>, <code>ShopProfileView</code>, <code>ShopDashboard</code>, <code>AdminPanel</code>, <code>CustomerProfile</code>, <code>SettingsView</code>, <code>AuthModal</code>, <code>LocationModal</code>, <code>ShopLocationPicker</code>, <code>ShopLocationModal</code>, <code>ItemDetailModal</code>, <code>ImageLightboxModal</code>, <code>ShareButton</code>, <code>CookieConsentPopup</code>, <code>PWAInstallBanner</code>, <code>ScrollLoadMoreSentinel</code>, <code>LazyErrorBoundary</code>, etc.</p>
      </div>
      <div class="card">
        <div class="card-head">Context &amp; Services (7)</div>
        <p><strong>Contexts:</strong> <code>AuthContext</code>, <code>LocationContext</code>, <code>LanguageContext</code>, <code>ThemeContext</code>.<br/><strong>Services:</strong> <code>apiClient.ts</code> (REST + local fallback), <code>firestoreService.ts</code> (Cloud Firestore SDK), <code>supabaseClient.ts</code> (uploads, compression, cleanup, mirroring).</p>
      </div>
      <div class="card">
        <div class="card-head">Logic &amp; Tests (62 / 30)</div>
        <p>62 pure TypeScript modules under <code>src/utils/</code> covering search, regions, limits, TTLs, slugs, consent, analytics, deletion, drafts, social sync, SEO, and PWA helpers — verified by <strong>30 unit test files (183 passing tests)</strong> via <code>node:test</code> + <code>tsx</code>.</p>
      </div>
    </div>
  `;

  return wrapDocument({
    title: 'BurMeal Platform Documentation (BM-DOC-001)',
    shortTitle: 'PLATFORM DOCUMENTATION  ·  BM-DOC-001',
    coverHtml,
    bodyHtml,
  });
}
