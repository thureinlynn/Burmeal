import { renderCover, wrapDocument } from './styles.mjs';

export function buildDoc4OpsSecurity(logoDataUri) {
  const coverHtml = renderCover({
    logoDataUri,
    badge: 'Volume 4 of 5  ·  Engineering Operations',
    title: 'Deployment, Security Audit &amp; Operations Playbook',
    subtitle:
      'Production environment configuration, build &amp; test commands, Node/Express vs. static hosting topologies, PWA Workbox caching, dynamic OpenGraph/SEO architecture, prioritized security audit findings, backups, and incident response.',
    stats: [
      { value: '6', label: 'Core Env Variables' },
      { value: '7', label: 'Security Audit Findings' },
      { value: '183', label: 'Passing Unit Tests' },
    ],
    docNumber: 'BM-OPS-004',
    audience: 'DevOps, Security &amp; SRE',
  });

  const bodyHtml = `
    <div class="toc">
      <div class="toc-title">Table of Contents — Volume 4</div>
      <div class="toc-grid">
        <div class="toc-item"><strong>01</strong> Environment Variables &amp; Secrets Matrix</div>
        <div class="toc-item"><strong>02</strong> Local Dev, Build &amp; Verification Pipeline</div>
        <div class="toc-item"><strong>03</strong> Deployment Topologies &amp; Static 405 Matrix</div>
        <div class="toc-item"><strong>04</strong> PWA Workbox &amp; Dynamic SEO Architecture</div>
        <div class="toc-item"><strong>05</strong> Security Posture &amp; Enforced Controls</div>
        <div class="toc-item"><strong>06</strong> Actionable Security &amp; Code Audit Findings</div>
        <div class="toc-item"><strong>07</strong> SQLite Maintenance, Backups &amp; DR</div>
        <div class="toc-item"><strong>08</strong> Monitoring, Incident Response &amp; Pre-Launch Gate</div>
      </div>
    </div>

    <h1 class="sec-title"><span class="sec-num">01</span>Environment Variables &amp; Secrets Matrix</h1>
    <p>
      Runtime configuration is defined in <code>.env.example</code>. Never commit real secrets to version control, never expose
      <code>SUPABASE_SERVICE_ROLE_KEY</code> or <code>GEMINI_API_KEY</code> to browser code, and never add a UI panel requesting end-users to paste API keys.
    </p>
    <table>
      <thead>
        <tr>
          <th style="width:28%;">Variable Name</th>
          <th style="width:12%;">Scope</th>
          <th style="width:11%;">Required</th>
          <th>Purpose &amp; Operational Notes</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><code>APP_URL</code></td>
          <td><span class="badge m-get">Server</span></td>
          <td>Recommended</td>
          <td>Canonical external origin used by <code>seoMetaHelpers.ts</code> for <code>robots.txt</code>, <code>sitemap.xml</code>, canonical tags, and OpenGraph URLs (<code>https://burmeal.astronerd.me</code> in production).</td>
        </tr>
        <tr>
          <td><code>GEMINI_API_KEY</code></td>
          <td><span class="badge m-delete">Secret</span></td>
          <td>If AI used</td>
          <td>Reserved for server-side <code>@google/genai</code> proxy routes (declared in <code>metadata.json</code> capabilities). Never prefix with <code>VITE_</code>.</td>
        </tr>
        <tr>
          <td><code>VITE_GOOGLE_MAPS_API_KEY</code></td>
          <td><span class="badge m-put">Client</span></td>
          <td>Optional</td>
          <td>Enables <code>@vis.gl/react-google-maps</code> rendering. Restrict by HTTP referrer in Google Cloud Console. Platform gracefully falls back to Leaflet / OpenStreetMap.</td>
        </tr>
        <tr>
          <td><code>VITE_SUPABASE_URL</code></td>
          <td><span class="badge m-put">Client+Srv</span></td>
          <td>Yes</td>
          <td>Supabase project base URL hosting the public <code>shop-profiles</code> storage bucket (<code>https://oiyejybkorjvxsispjkg.supabase.co</code>).</td>
        </tr>
        <tr>
          <td><code>VITE_SUPABASE_ANON_KEY</code></td>
          <td><span class="badge m-put">Client</span></td>
          <td>Yes</td>
          <td>Supabase publishable/anon key used for direct browser image uploads governed by Storage RLS policies. Public by design.</td>
        </tr>
        <tr>
          <td><code>SUPABASE_SERVICE_ROLE_KEY</code></td>
          <td><span class="badge m-delete">Secret</span></td>
          <td>Recommended</td>
          <td>Server-only key enabling privileged Supabase Storage deletions during shop account deletion and <code>POST /api/storage/cleanup</code> / <code>mirror-url</code>. Bypass RLS — strictly server-side.</td>
        </tr>
        <tr>
          <td><code>PORT</code></td>
          <td><span class="badge m-get">Server</span></td>
          <td>Default 3000</td>
          <td>HTTP bind port for <code>server.ts</code> / <code>server.js</code>. Platform container runtime expects port <code>3000</code>.</td>
        </tr>
        <tr>
          <td><code>NODE_ENV</code></td>
          <td><span class="badge m-get">Server</span></td>
          <td>Auto</td>
          <td>When <code>production</code>, Express serves prebuilt <code>dist/</code> static assets and activates the SPA catch-all. Otherwise mounts Vite middleware.</td>
        </tr>
      </tbody>
    </table>

    <div class="callout callout-slate">
      <div class="callout-title">Public Firebase Client Configuration</div>
      Web Firebase identifiers are stored in <code>firebase-applet-config.json</code> (project <code>burmeal-48966</code>,
      authDomain <code>burmeal-48966.firebaseapp.com</code>, storageBucket <code>burmeal-48966.firebasestorage.app</code>).
      Client Firebase config is intentionally public; real data security must be enforced by <strong>Firestore Security Rules</strong> and <strong>Firebase Auth Authorized Domains</strong>.
    </div>

    <h1 class="sec-title"><span class="sec-num">02</span>Local Dev, Build &amp; Verification Pipeline</h1>
    <p>
      BurMeal uses a unified TypeScript + Vite 8.3 + Express 4.21 ESM architecture. Production bundles compile the React SPA into <code>dist/</code>
      and bundle <code>server.ts</code> via <code>esbuild</code> into <code>server.js</code> with externalized native packages (<code>better-sqlite3</code>, etc.).
    </p>
    <table>
      <thead>
        <tr>
          <th style="width:30%;">Command</th>
          <th style="width:28%;">Underlying Script</th>
          <th>Purpose</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><code>npm run dev</code></td>
          <td><code>tsx server.ts</code></td>
          <td>Starts Express on port 3000 with Vite middleware mounted (HMR disabled in container).</td>
        </tr>
        <tr>
          <td><code>npm run build</code></td>
          <td><code>vite build &amp;&amp; esbuild server.ts ...</code></td>
          <td>Outputs client SPA + PWA service worker to <code>dist/</code> and ESM server bundle to <code>server.js</code>.</td>
        </tr>
        <tr>
          <td><code>npm run start</code></td>
          <td><code>node server.js</code></td>
          <td>Runs the compiled production full-stack server on <code>PORT</code> (default <code>3000</code>).</td>
        </tr>
        <tr>
          <td><code>npm run preview</code></td>
          <td><code>node server.js</code></td>
          <td>Alias of <code>start</code> for local production smoke testing.</td>
        </tr>
        <tr>
          <td><code>npm run lint</code></td>
          <td><code>tsc --noEmit</code></td>
          <td>Full TypeScript 7.0 static type-check across client and server sources.</td>
        </tr>
        <tr>
          <td><code>npx tsx --test src/utils/*.test.ts</code></td>
          <td>Node built-in test runner</td>
          <td>Executes all 30 unit test suites (183 tests covering validation, i18n, deletion, SEO, TTL, search).</td>
        </tr>
        <tr>
          <td><code>npm run clean</code></td>
          <td><code>rm -rf dist server.js</code></td>
          <td>Removes compiled build artifacts before a clean CI rebuild.</td>
        </tr>
      </tbody>
    </table>

    <pre><code># Recommended CI/CD Verification Gate (run before deploying)
npm ci
npm run lint
npx --yes tsx --test src/utils/*.test.ts
npm run build
# Smoke-test compiled server against a staging copy of data/burmeal.db</code></pre>

    <div class="callout callout-amber">
      <div class="callout-title">Native Dependency Note (better-sqlite3)</div>
      Because <code>esbuild</code> uses <code>--packages=external</code>, <code>better-sqlite3</code> native bindings must match the Node.js ABI of the runtime container.
      Always run <code>npm ci</code> / <code>npm rebuild better-sqlite3</code> in the target Docker image or Node.js major version rather than copying <code>node_modules</code> across operating systems.
    </div>

    <div class="page-break"></div>

    <h1 class="sec-title"><span class="sec-num">03</span>Deployment Topologies &amp; Static 405 Matrix</h1>
    <p>
      BurMeal can run in two deployment modes. Understanding the difference is critical because static SPA hosts cannot execute Express <code>/api/*</code> routes.
    </p>

    <div class="diagram-box">
      <svg viewBox="0 0 740 168" width="100%" xmlns="http://www.w3.org/2000/svg" style="font-family: 'Noto Sans', sans-serif;">
        <!-- Topology A -->
        <rect x="14" y="12" width="346" height="144" rx="9" fill="#ecfdf5" stroke="#059669" stroke-width="1.4"/>
        <text x="187" y="32" text-anchor="middle" font-size="9.5" font-weight="800" fill="#065f46">Topology A — Full-Stack Node.js (Recommended)</text>
        <text x="187" y="45" text-anchor="middle" font-size="7" fill="#047857">Cloud Run · VPS + Nginx/Caddy · Render · Railway · Fly.io</text>
        <rect x="30" y="58" width="100" height="40" rx="6" fill="#fff" stroke="#6ee7b7"/>
        <text x="80" y="75" text-anchor="middle" font-size="7.5" font-weight="700" fill="#1c1917">TLS Proxy</text>
        <text x="80" y="87" text-anchor="middle" font-size="6.4" fill="#57534e">HTTPS :443 → :3000</text>
        <rect x="146" y="58" width="100" height="40" rx="6" fill="#fff" stroke="#6ee7b7"/>
        <text x="196" y="75" text-anchor="middle" font-size="7.5" font-weight="700" fill="#1c1917">node server.js</text>
        <text x="196" y="87" text-anchor="middle" font-size="6.4" fill="#57534e">API + SPA + Cron</text>
        <rect x="262" y="58" width="84" height="40" rx="6" fill="#fff" stroke="#6ee7b7"/>
        <text x="304" y="75" text-anchor="middle" font-size="7.5" font-weight="700" fill="#1c1917">Persistent Disk</text>
        <text x="304" y="87" text-anchor="middle" font-size="6.4" fill="#57534e">data/burmeal.db</text>
        <text x="187" y="122" text-anchor="middle" font-size="7" fill="#065f46">✓ Full /api/* REST + SEO rewriting + 48h TTL background timer</text>
        <text x="187" y="136" text-anchor="middle" font-size="7" fill="#065f46">✓ Server-side Supabase Storage cleanup &amp; image mirroring</text>

        <!-- Topology B -->
        <rect x="380" y="12" width="346" height="144" rx="9" fill="#fffbeb" stroke="#d97706" stroke-width="1.4"/>
        <text x="553" y="32" text-anchor="middle" font-size="9.5" font-weight="800" fill="#92400e">Topology B — Static SPA Host (Fallback Mode)</text>
        <text x="553" y="45" text-anchor="middle" font-size="7" fill="#b45309">Vercel (vercel.json) · Netlify · Firebase Hosting (SPA)</text>
        <rect x="398" y="58" width="110" height="40" rx="6" fill="#fff" stroke="#fcd34d"/>
        <text x="453" y="75" text-anchor="middle" font-size="7.5" font-weight="700" fill="#1c1917">Global CDN</text>
        <text x="453" y="87" text-anchor="middle" font-size="6.4" fill="#57534e">dist/ + index.html</text>
        <rect x="526" y="58" width="182" height="40" rx="6" fill="#fff" stroke="#fcd34d"/>
        <text x="617" y="75" text-anchor="middle" font-size="7.5" font-weight="700" fill="#1c1917">Direct Cloud SDKs</text>
        <text x="617" y="87" text-anchor="middle" font-size="6.4" fill="#57534e">Firebase Auth/Firestore + Supabase</text>
        <text x="553" y="122" text-anchor="middle" font-size="7" fill="#92400e">⚠ /api/* returns HTML 405/404; client falls back automatically</text>
        <text x="553" y="136" text-anchor="middle" font-size="7" fill="#92400e">⚠ Requires tighter Firestore rules &amp; client-side delete fallback</text>
      </svg>
      <div class="diagram-caption">Figure 4.1 — Production hosting comparison: Full-Stack Node.js (Express + SQLite) vs. Static SPA CDN fallback (vercel.json).</div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:26%;">Capability</th>
          <th style="width:37%;">Full-Stack Node (<code>node server.js</code>)</th>
          <th>Static SPA (<code>vercel.json</code>)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>API Endpoints</strong></td>
          <td>All 34 REST/SEO routes active (<code>GET/POST/PUT/PATCH/DELETE</code>).</td>
          <td>Rewritten to <code>index.html</code>; mutating requests return HTTP <code>405</code>/<code>404</code>.</td>
        </tr>
        <tr>
          <td><strong>Shop Account Deletion</strong></td>
          <td><code>DELETE /api/shops/:id</code> or <code>POST /api/shops/:id/delete</code> purges SQLite + triggers Storage cleanup.</td>
          <td><code>classifyShopDeleteApiResponse()</code> detects non-JSON static 405 and executes Firestore + Auth + Storage deletion client-side.</td>
        </tr>
        <tr>
          <td><strong>48h TTL Purge Timer</strong></td>
          <td>Automatic server sweep 5s after boot + every 5 minutes.</td>
          <td>Lazy filter on read; no background cron sweep without Cloud Functions.</td>
        </tr>
        <tr>
          <td><strong>Dynamic OpenGraph / SEO</strong></td>
          <td>Rewrites canonical, OG, Twitter, <code>robots.txt</code>, and <code>sitemap.xml</code> per request host.</td>
          <td>Serves static <code>index.html</code> meta tags only.</td>
        </tr>
        <tr>
          <td><strong>Image Mirroring</strong></td>
          <td><code>POST /api/storage/mirror-url</code> mirrors URLs using service role key.</td>
          <td>Unavailable; client uses direct upload or remote image URLs.</td>
        </tr>
        <tr>
          <td><strong>Horizontal Scaling</strong></td>
          <td>Single instance only while on SQLite file. Requires PostgreSQL or Firestore-primary for multi-replica scaling.</td>
          <td>Unlimited CDN scaling (frontend assets only).</td>
        </tr>
      </tbody>
    </table>

    <p>
      <strong>Reverse Proxy Guidance:</strong> When placing Nginx, Caddy, or Cloud Load Balancer in front of <code>server.js</code>,
      forward <code>X-Forwarded-Proto</code>, <code>X-Forwarded-Host</code>, and <code>Host</code> headers so dynamic SEO rewriting works accurately.
      Ensure HTTP methods <code>DELETE</code>, <code>PUT</code>, and <code>PATCH</code> are permitted on <code>/api/*</code>.
    </p>

    <h1 class="sec-title"><span class="sec-num">04</span>PWA Workbox &amp; Dynamic SEO Architecture</h1>
    <div class="grid-2">
      <div class="card">
        <div class="card-head">Progressive Web App (vite.config.ts)</div>
        <ul>
          <li><strong>Plugin:</strong> <code>vite-plugin-pwa</code> 2.0.0 with <code>registerType: 'autoUpdate'</code>.</li>
          <li><strong>Manifest Shortcuts:</strong> Direct launch links to <code>/?tab=feed</code> (Kitchen Feed) and <code>/?tab=shops</code> (Shop Directory).</li>
          <li><strong>Navigation Fallback Guard:</strong> <code>navigateFallbackDenylist: [/^\/api\//]</code> prevents the service worker from intercepting REST calls with cached HTML.</li>
          <li><strong>Runtime Caching:</strong> Google Fonts use Workbox <code>CacheFirst</code> strategy for instant typographic rendering offline.</li>
          <li><strong>Bundle Splitting:</strong> Manual vendor chunks keep initial mobile payloads lightweight (Firebase, Maps, Lucide, Motion separated).</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-head">SEO, OpenGraph &amp; Crawlability</div>
        <ul>
          <li><strong>Helper Module:</strong> <code>src/utils/seoMetaHelpers.ts</code> (shared by server &amp; tests).</li>
          <li><strong>Dynamic Endpoints:</strong> <code>GET /robots.txt</code> and <code>GET /sitemap.xml</code> resolve the active origin from <code>APP_URL</code> or request headers (canonical fallback: <code>https://burmeal.astronerd.me</code>).</li>
          <li><strong>HTML Rewriting:</strong> Production Express handler injects request-accurate <code>og:url</code>, <code>og:image</code>, <code>twitter:image</code>, and <code>&lt;link rel="canonical"&gt;</code>.</li>
          <li><strong>Structured Data:</strong> JSON-LD metadata supports rich previews when sharing BurMeal shop links in WhatsApp, Viber, LINE, and Facebook.</li>
        </ul>
      </div>
    </div>

    <div class="page-break"></div>

    <h1 class="sec-title"><span class="sec-num">05</span>Security Posture &amp; Enforced Controls</h1>
    <p>Existing security controls verified in the current v1.0 codebase:</p>
    <div class="grid-2">
      <div class="card">
        <div class="card-head">Authentication &amp; Password Hygiene</div>
        <ul>
          <li>Local passwords hashed with <code>bcryptjs</code> (never stored or returned in plaintext).</li>
          <li>Cryptographically random session bearer tokens stored in SQLite <code>sessions</code> table with expiration timestamps.</li>
          <li>Ownership checks enforced before mutating/deleting shops, menu items, and daily specials (<code>403 Forbidden</code> on mismatch).</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-head">Media, Data &amp; Frontend Hardening</div>
        <ul>
          <li>Server JSON body limit capped at <code>10mb</code> to mitigate memory-exhaustion payloads.</li>
          <li>Supabase <code>shop-profiles</code> storage uploads restricted to image MIME types and size limits.</li>
          <li><code>SUPABASE_SERVICE_ROLE_KEY</code> kept strictly server-side; React uses safe JSX escaping with no raw HTML injection.</li>
        </ul>
      </div>
    </div>

    <h1 class="sec-title"><span class="sec-num">06</span>Actionable Security &amp; Code Audit Findings</h1>
    <p>
      The following <strong>7 real findings</strong> were identified during the v1.0 codebase audit. They are intentionally documented here without altering application code so the engineering team can prioritize remediation before large-scale public launch.
    </p>

    <table>
      <thead>
        <tr>
          <th style="width:7%;">ID</th>
          <th style="width:10%;">Severity</th>
          <th style="width:24%;">Location</th>
          <th style="width:30%;">Finding &amp; Risk</th>
          <th>Recommended Remediation</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><code>S-01</code></td>
          <td><span class="b-high">HIGH</span></td>
          <td><code>firestore.rules</code></td>
          <td>Permissive client write rules (<code>create/update/delete</code>) across <code>users</code>, <code>accounts</code>, <code>user_accounts</code>, <code>shops</code>, <code>menu_items</code>, <code>items</code>, and <code>daily_special_posts</code> allow broad modification by any client to preserve fallback compatibility.</td>
          <td>Lock mutations to <code>request.auth.uid == resource.data.ownerUid</code> (and explicit <code>isAdmin</code> custom claim). Route privileged server writes through <code>firebase-admin</code> instead of open rules.</td>
        </tr>
        <tr>
          <td><code>S-02</code></td>
          <td><span class="b-high">HIGH</span></td>
          <td><code>server.ts</code><br/><code>/api/auth/firebase-login</code><br/><code>/api/auth/firebase-sync</code></td>
          <td>Endpoints accept client-submitted UID and email fields without verifying a signed Firebase ID token server-side. An attacker could forge a session for a known email/UID.</td>
          <td>Require the client to send Firebase <code>idToken</code>, verify it via <code>firebase-admin</code> <code>auth().verifyIdToken()</code>, and derive UID/email solely from the verified token claims.</td>
        </tr>
        <tr>
          <td><code>S-03</code></td>
          <td><span class="b-med">MEDIUM</span></td>
          <td><code>server.ts</code> (L954–1013)<br/><code>buildRegionSqlClause</code></td>
          <td>Region/country SQL filter interpolates escaped string literals (<code>replace(/'/g, "''")</code>) instead of parameterized <code>?</code> bindings.</td>
          <td>Refactor to push all dynamic values into a parameterized bindings array (<code>params.push(val)</code>) alongside <code>?</code> placeholders.</td>
        </tr>
        <tr>
          <td><code>S-04</code></td>
          <td><span class="b-med">MEDIUM</span></td>
          <td><code>server.ts</code> (L1–350+)<br/>Middleware</td>
          <td>No <code>helmet</code> security headers, explicit CORS origin allowlist, or rate limiting on auth (<code>login</code>/<code>register</code>), <code>mirror-url</code>, and storage cleanup routes.</td>
          <td>Add <code>helmet()</code>, strict <code>cors({ origin: ALLOWED_ORIGINS })</code>, and <code>express-rate-limit</code> (e.g., 10 req/min on auth, 5 req/min on cleanup/mirroring). Also guard <code>mirror-url</code> against private IP SSRF ranges.</td>
        </tr>
        <tr>
          <td><code>S-05</code></td>
          <td><span class="b-med">MEDIUM</span></td>
          <td><code>server.ts</code> (L846 &amp; L890)<br/>SQLite TTL queries</td>
          <td>Duplicate <code>POST /api/auth/change-password</code> route registration (second handler shadowed). Also SQLite compares ISO-8601 strings (<code>2026-12-20T...Z</code>) against <code>datetime("now")</code> (space-separated), which can misfire on same-day comparisons because ASCII <code>'T' &gt; ' '</code>.</td>
          <td>Remove the duplicate route handler and replace <code>datetime("now")</code> comparisons with a bound JS parameter <code>new Date().toISOString()</code> everywhere.</td>
        </tr>
        <tr>
          <td><code>S-06</code></td>
          <td><span class="b-low">LOW</span></td>
          <td><code>src/services/supabaseClient.ts</code><br/><code>server.ts</code></td>
          <td>Embedded fallback publishable Supabase anon key (<code>sb_publishable_...</code>). Safe as a public anon dev default, but complicates key rotation across staging/prod environments.</td>
          <td>Fail fast or warn cleanly when <code>VITE_SUPABASE_ANON_KEY</code> is absent in production builds; inject strictly through CI/CD environment secrets.</td>
        </tr>
        <tr>
          <td><code>S-07</code></td>
          <td><span class="b-low">LOW</span></td>
          <td><code>data/burmeal.db</code><br/>SQLite file</td>
          <td>Single-file embedded database constrains horizontal auto-scaling to 1 active replica and risks lock contention under heavy write bursts.</td>
          <td>Plan migration to managed PostgreSQL (Cloud SQL / Neon / Supabase Postgres) via <code>prisma/schema.prisma</code> or Firestore-primary when scaling past a single node.</td>
        </tr>
      </tbody>
    </table>

    <div class="callout callout-red">
      <div class="callout-title">Priority Remediation Order</div>
      Before opening public self-service signups at scale: resolve <strong>S-01</strong> (Firestore rules) and <strong>S-02</strong> (server-side Firebase ID token verification) first, followed immediately by <strong>S-03</strong> (parameterized region query), <strong>S-04</strong> (rate limiting + SSRF protection on <code>mirror-url</code> + Helmet), and <strong>S-05</strong> (ISO timestamp comparison fix + duplicate route removal).
    </div>

    <div class="page-break"></div>

    <h1 class="sec-title"><span class="sec-num">07</span>SQLite Maintenance, Backups &amp; Disaster Recovery</h1>
    <p>
      While BurMeal operates on <code>data/burmeal.db</code>, protect customer accounts and shop records with atomic online backups — never copy a live SQLite file with plain <code>cp</code> while writes are active.
    </p>
    <div class="grid-2">
      <div class="card">
        <div class="card-head">Recommended Backup Schedule</div>
        <ul>
          <li><strong>Daily Automated Snapshot:</strong> <code>sqlite3 data/burmeal.db ".backup '/backups/burmeal-$(date +%F).db'"</code></li>
          <li><strong>Off-Site Replication:</strong> Upload encrypted snapshots to GCS / S3 with 30-day retention and lifecycle rules.</li>
          <li><strong>Firestore Exports:</strong> Enable scheduled daily managed Firestore exports into a separate bucket.</li>
          <li><strong>Supabase Storage:</strong> Track referenced URLs cleanly; avoid deleting bucket objects before backup retention expires.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-head">RTO / RPO &amp; Restore Drill</div>
        <ul>
          <li><strong>Target RPO:</strong> &le; 24 hours (hourly snapshots recommended post-growth).</li>
          <li><strong>Target RTO:</strong> &lt; 15 minutes (swap snapshot, run <code>PRAGMA integrity_check;</code>, restart server).</li>
          <li><strong>Monthly Maintenance:</strong> Run <code>PRAGMA optimize;</code> and check <code>sessions</code> table row growth (purge expired sessions).</li>
          <li><strong>Quarterly Drill:</strong> Restore latest snapshot into a staging container and verify login, feed, and shop image URLs.</li>
        </ul>
      </div>
    </div>

    <pre><code># Safe online SQLite backup &amp; integrity verification
sqlite3 data/burmeal.db ".backup 'data/backups/burmeal-backup.db'"
sqlite3 data/backups/burmeal-backup.db "PRAGMA integrity_check;"
# Expected output: ok

# Purge expired bearer sessions (optional maintenance)
sqlite3 data/burmeal.db "DELETE FROM sessions WHERE expires_at &lt; strftime('%Y-%m-%dT%H:%M:%fZ','now');"</code></pre>

    <h1 class="sec-title"><span class="sec-num">08</span>Monitoring, Incident Response &amp; Pre-Launch Gate</h1>
    <h3>Recommended Operational Metrics &amp; Alerts</h3>
    <table>
      <thead>
        <tr>
          <th style="width:24%;">Signal</th>
          <th style="width:22%;">Warning Threshold</th>
          <th style="width:22%;">Critical Threshold</th>
          <th>First Action</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>HTTP 5xx Error Rate</td>
          <td>&gt; 1% (5 min window)</td>
          <td>&gt; 5% (2 min window)</td>
          <td>Check server stdout logs, SQLite disk space, and Supabase API status.</td>
        </tr>
        <tr>
          <td>API P95 Latency</td>
          <td>&gt; 400 ms</td>
          <td>&gt; 1,500 ms</td>
          <td>Inspect slow queries (<code>GET /api/shops</code>, <code>menu-items</code>), WAL checkpoint size, CPU saturation.</td>
        </tr>
        <tr>
          <td>Disk Usage (SQLite Vol)</td>
          <td>&gt; 75%</td>
          <td>&gt; 90%</td>
          <td>Rotate logs, purge old backup copies on local volume, expand persistent disk.</td>
        </tr>
        <tr>
          <td>Storage 4xx / Upload Fails</td>
          <td>&gt; 2%</td>
          <td>&gt; 10%</td>
          <td>Check Supabase quota, bucket RLS policies, and client image file sizes (&gt; limit).</td>
        </tr>
        <tr>
          <td>48h TTL Sweep Errors</td>
          <td>2 consecutive fails</td>
          <td>1 hour without sweep</td>
          <td>Verify server process uptime and invoke <code>POST /api/menu-items/purge-expired</code>.</td>
        </tr>
      </tbody>
    </table>

    <h3>Incident Response Playbook (SEV-1 Outage)</h3>
    <ol>
      <li><strong>Acknowledge &amp; Triage (0–5 min):</strong> Confirm scope (API down vs. Firestore offline vs. Supabase media vs. DNS/TLS).</li>
      <li><strong>Stabilize (5–15 min):</strong> Roll back last deploy if regression; restart container if hung; verify <code>GET /api/shops</code> returns HTTP 200 JSON.</li>
      <li><strong>Communicate:</strong> Post brief status update for affected shop owners (expected restoration window, whether data is intact).</li>
      <li><strong>Post-Mortem (within 48 h):</strong> Record root cause, timeline, customer impact, and one preventative automated test or alert.</li>
    </ol>

    <h3>Technical Pre-Launch Checklist</h3>
    <ul class="checklist">
      <li>Custom domain TLS certificate active on <code>burmeal.astronerd.me</code> with HTTP→HTTPS redirect.</li>
      <li><code>APP_URL</code>, <code>VITE_SUPABASE_URL</code>, <code>VITE_SUPABASE_ANON_KEY</code>, and <code>SUPABASE_SERVICE_ROLE_KEY</code> set in production environment.</li>
      <li>Firebase Authentication Authorized Domains include production origin and dev preview domains.</li>
      <li>Security audit findings <strong>S-01</strong> through <strong>S-05</strong> remediated and regression-tested.</li>
      <li>Automated daily SQLite backup + Firestore export verified with at least one restore drill.</li>
      <li>Uptime monitor pinging <code>https://burmeal.astronerd.me/api/shops</code> every 60 seconds with email/Slack alerts.</li>
      <li>Admin account provisioned, default seed route disabled or admin-gated, and demo test shops removed.</li>
    </ul>
  `;

  return wrapDocument({
    title: 'BurMeal — Deployment, Security Audit & Operations Playbook',
    shortTitle: 'BM-OPS-004 · Deployment & Security',
    coverHtml,
    bodyHtml,
  });
}
