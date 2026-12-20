import { renderCover, wrapDocument } from './styles.mjs';

export function buildDoc5Governance(logoDataUri) {
  const coverHtml = renderCover({
    logoDataUri,
    badge: 'Volume 5 of 5  ·  Launch &amp; Governance',
    title: 'Legal, Governance, Onboarding &amp; Growth Roadmap',
    subtitle:
      'Everything needed beyond code to operate BurMeal as a sustainable platform: launch readiness checklist, legal &amp; privacy policy templates, shop onboarding guides, admin SOPs, monetization tiers, and a 3-phase expansion roadmap.',
    stats: [
      { value: '8', label: 'Staged Future Collections' },
      { value: '2', label: 'Shop Tiers (Free / Pro)' },
      { value: '3', label: 'Growth Roadmap Phases' },
    ],
    docNumber: 'BM-GOV-005',
    audience: 'Founders, Ops &amp; Legal',
  });

  const bodyHtml = `
    <div class="toc">
      <div class="toc-title">Table of Contents — Volume 5</div>
      <div class="toc-grid">
        <div class="toc-item"><strong>01</strong> Platform Launch Readiness Checklist</div>
        <div class="toc-item"><strong>02</strong> Terms of Service &amp; Liability Summary</div>
        <div class="toc-item"><strong>03</strong> Privacy Policy &amp; Cookie Consent Matrix</div>
        <div class="toc-item"><strong>04</strong> Account Deletion &amp; Data Retention Policy</div>
        <div class="toc-item"><strong>05</strong> Shop Owner Onboarding &amp; Hygiene Standards</div>
        <div class="toc-item"><strong>06</strong> Admin Operations Standard Operating Procedures</div>
        <div class="toc-item"><strong>07</strong> Monetization &amp; Premium Tier Framework</div>
        <div class="toc-item"><strong>08</strong> 3-Phase Platform Product Roadmap</div>
      </div>
    </div>

    <div class="callout callout-amber">
      <div class="callout-title">Legal Advisory Note</div>
      Policy summaries in Sections 02–04 are structured platform templates aligned directly with BurMeal's technical architecture and data flows.
      Have qualified local legal counsel review and localize final text for each operating jurisdiction (Myanmar, Singapore, Thailand, Malaysia, Vietnam, UAE, etc.) prior to public commercial launch.
    </div>

    <h1 class="sec-title"><span class="sec-num">01</span>Platform Launch Readiness Checklist</h1>
    <p>Beyond application code and hosting, launching a trustworthy multi-region food discovery marketplace requires operational readiness across six pillars:</p>
    <div class="grid-2">
      <div class="card">
        <div class="card-head">Legal &amp; Business Compliance</div>
        <ul class="checklist">
          <li>Publish Terms of Service, Privacy Policy, and Cookie Policy links in footer.</li>
          <li>Confirm business entity registration &amp; local food-listing marketplace disclaimers.</li>
          <li>Define takedown contact email (e.g., <code>support@burmeal.astronerd.me</code>).</li>
          <li>Establish copyright/IP complaint workflow for user-uploaded photos.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-head">Trust, Safety &amp; Moderation</div>
        <ul class="checklist">
          <li>Document shop approval criteria (real contact phone, menu photos, valid region).</li>
          <li>Prepare response SLA for reported misleading listings or fake kitchens (24–48 h).</li>
          <li>Publish clear allergen, halal/vegan, and home-kitchen hygiene guidelines.</li>
          <li>Assign at least 2 admin operators with backup access credentials.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-head">Support &amp; Communications</div>
        <ul class="checklist">
          <li>Set up custom-domain inbox with SPF, DKIM, and DMARC records.</li>
          <li>Draft welcome kit &amp; quick-start guide for first-time shop owners.</li>
          <li>Prepare official WhatsApp/Viber/Facebook announcement channels for downtime.</li>
          <li>Create FAQ covering "How to order", "Reset password", and "Delete shop".</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-head">Analytics, Brand &amp; Acquisition</div>
        <ul class="checklist">
          <li>Configure privacy-friendly analytics (track region switches, deep-link clicks).</li>
          <li>Submit <code>https://burmeal.astronerd.me/sitemap.xml</code> to Google Search Console.</li>
          <li>Seed 10–20 authentic founding kitchens per target launch city (Yangon, BKK, SG, DXB, SGN).</li>
          <li>Verify OpenGraph preview cards inside WhatsApp, Viber, LINE, and Facebook.</li>
        </ul>
      </div>
    </div>

    <h1 class="sec-title"><span class="sec-num">02</span>Terms of Service &amp; Liability Summary</h1>
    <p>Key contractual clauses tailored to BurMeal's <strong>non-custodial direct-contact</strong> marketplace model:</p>
    <table>
      <thead>
        <tr>
          <th style="width:24%;">Clause Area</th>
          <th>Recommended Policy Position (Aligned with v1.0 Architecture)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Platform Role (Non-Custodial)</strong></td>
          <td>BurMeal is a discovery and directory platform only. BurMeal does <strong>not</strong> process customer payments, hold funds, prepare food, or operate delivery fleets. All orders, prices, refunds, and delivery agreements occur directly between the diner and the shop via WhatsApp, Viber, LINE, Facebook, or phone.</td>
        </tr>
        <tr>
          <td><strong>Shop Representations</strong></td>
          <td>Shop owners warrant that menu descriptions, prices, allergen/halal/dietary badges, operating hours, location coordinates, and uploaded photographs are accurate, lawfully licensed, and comply with applicable local food-safety regulations.</td>
        </tr>
        <tr>
          <td><strong>Acceptable Content</strong></td>
          <td>Prohibits fraudulent listings, impersonation, copyrighted stock photos passed off as original dishes, spam, hate speech, illegal goods, and off-topic advertising. BurMeal reserves the right to suspend or reject non-compliant shops.</td>
        </tr>
        <tr>
          <td><strong>Menu Expiration</strong></td>
          <td>Daily Special posts automatically expire after 48 hours and may be purged from public view and storage without prior notice to maintain marketplace freshness.</td>
        </tr>
        <tr>
          <td><strong>Availability &amp; Disclaimers</strong></td>
          <td>Service provided "as is" with reasonable uptime efforts. BurMeal disclaims liability for food quality, allergic reactions, delivery delays, or off-platform payment disputes.</td>
        </tr>
        <tr>
          <td><strong>Account Termination</strong></td>
          <td>Shop owners may permanently delete their account at any time via Shop Settings. BurMeal may suspend accounts violating safety, fraud, or legal compliance standards.</td>
        </tr>
      </tbody>
    </table>

    <div class="page-break"></div>

    <h1 class="sec-title"><span class="sec-num">03</span>Privacy Policy &amp; Cookie Consent Matrix</h1>
    <p>
      BurMeal respects regional privacy laws (GDPR principles, Singapore PDPA, Thailand PDPA, Vietnam PDPD). The matrix below maps every persisted client storage key and server data category directly to its lawful purpose.
    </p>
    <table>
      <thead>
        <tr>
          <th style="width:26%;">Storage / Data Category</th>
          <th style="width:15%;">Consent Tier</th>
          <th style="width:25%;">Where Stored</th>
          <th>Purpose &amp; Retention</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Auth Session Token &amp; User Profile</td>
          <td><span class="badge m-get">Essential</span></td>
          <td><code>localStorage</code> + SQLite / Firestore</td>
          <td>Keeps user signed in, verifies shop ownership. Deleted on logout or account deletion.</td>
        </tr>
        <tr>
          <td><code>burmeal_cookie_consent</code></td>
          <td><span class="badge m-get">Essential</span></td>
          <td><code>localStorage</code></td>
          <td>Remembers the user's privacy/cookie banner choice across visits.</td>
        </tr>
        <tr>
          <td>Region, Language (EN/MY) &amp; Theme</td>
          <td><span class="badge m-put">Functional</span></td>
          <td><code>localStorage</code></td>
          <td>Preserves preferred country/city filter, language, and UI preferences locally.</td>
        </tr>
        <tr>
          <td>Saved Dishes &amp; Followed Shops</td>
          <td><span class="badge m-put">Functional</span></td>
          <td>SQLite / Firestore + local cache</td>
          <td>Powers personalized Favorites &amp; Kitchen Feed when signed in. Purged on account deletion.</td>
        </tr>
        <tr>
          <td>Browser Geolocation (Optional)</td>
          <td><span class="badge m-patch">Opt-in</span></td>
          <td>In-memory / client only</td>
          <td>Used solely to sort nearby shops or pin a shop's map coordinate. Never sold to third parties.</td>
        </tr>
        <tr>
          <td>Shop Public Profile &amp; Contact Channels</td>
          <td><span class="badge m-post">Published</span></td>
          <td>SQLite + Firestore + Supabase</td>
          <td>Displayed publicly at the shop owner's request (phone, WhatsApp, Viber, LINE, address, images).</td>
        </tr>
        <tr>
          <td>Analytics / Advertising Trackers</td>
          <td><span class="badge m-delete">None in v1.0</span></td>
          <td>N/A</td>
          <td>If added later (e.g., GA4), must remain gated behind explicit opt-in via <code>burmeal_cookie_consent</code>.</td>
        </tr>
      </tbody>
    </table>

    <h1 class="sec-title"><span class="sec-num">04</span>Account Deletion &amp; Data Retention Policy</h1>
    <p>
      To comply with modern privacy mandates and App Store / Google Play expectations, BurMeal provides <strong>self-service permanent shop account deletion</strong> inside <em>Shop Settings</em> with explicit confirmation.
    </p>
    <ul>
      <li><strong>Immediate Cascade Removal:</strong> Deletes the shop record, all linked <code>menu_items</code>, <code>daily_special_posts</code>, <code>follows</code>, <code>saved_items</code>, active <code>sessions</code>, and the owner user account across SQLite, Firestore, and Firebase Authentication.</li>
      <li><strong>Media Cleanup:</strong> Uploaded profile pictures, cover banners, dish images, and daily special photos stored under Supabase <code>shop-profiles</code> are removed as part of deletion (and swept by <code>POST /api/storage/cleanup</code>).</li>
      <li><strong>Backup Window Disclosure:</strong> Inform users that residual encrypted database snapshots roll off automatically within <strong>30 days</strong> per the backup retention schedule.</li>
      <li><strong>Offline / Off-Platform Messages:</strong> Messages already exchanged between diners and shops on WhatsApp, Viber, LINE, or Facebook are outside BurMeal's systems and governed by those apps' policies.</li>
      <li><strong>Ephemeral Specials:</strong> Daily Special posts expire automatically at <strong>48 hours</strong> and are purged during scheduled sweeps.</li>
    </ul>

    <h1 class="sec-title"><span class="sec-num">05</span>Shop Owner Onboarding &amp; Hygiene Standards</h1>
    <div class="grid-3">
      <div class="card">
        <div class="card-head">Step 1 — Account &amp; Approval</div>
        <p>Sign up via Email or Google Sign-In as a Shop Owner. Submit shop name, country/region/city, neighborhood area, and at least one verified contact channel (WhatsApp, Viber, LINE, or phone).</p>
      </div>
      <div class="card">
        <div class="card-head">Step 2 — Brand &amp; Visuals</div>
        <p>Upload a crisp square logo and wide cover photo — or keep the curated regional default cover (Myanmar, Thailand, Singapore, Malaysia, Vietnam, UAE, etc.). Add map coordinates for accurate discovery.</p>
      </div>
      <div class="card">
        <div class="card-head">Step 3 — Publish Menus</div>
        <p>Start with <strong>Weekly Menu</strong> items (prioritized first in Kitchen Feed), backed by <strong>Regular Menu</strong> classics and <strong>Groceries</strong>. Post time-limited 48h Daily Specials for fresh cooked batches.</p>
      </div>
    </div>

    <h3>Listing Quality &amp; Food Hygiene Guidelines</h3>
    <ul>
      <li>Use clear, authentic daylight photos of real dishes — avoid watermarked images or misleading stock art.</li>
      <li>Include clear pricing with the region's currency, portion size, spice level, and accurate dietary labels (<em>Halal</em>, <em>Vegetarian</em>, <em>Vegan</em>, <em>Contains Nuts/Shellfish</em>).</li>
      <li>State preparation lead times honestly (e.g., <em>Pre-order 1 day ahead</em> vs. <em>Ready for same-day pickup</em>).</li>
      <li>Respond promptly to customer inquiries and mark sold-out Daily Specials immediately to preserve trust.</li>
    </ul>

    <div class="page-break"></div>

    <h1 class="sec-title"><span class="sec-num">06</span>Admin Operations Standard Operating Procedures</h1>
    <table>
      <thead>
        <tr>
          <th style="width:24%;">Workflow</th>
          <th style="width:18%;">Frequency / SLA</th>
          <th>Standard Operating Steps</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>New Shop Review</strong></td>
          <td>Daily (&lt; 24 h)</td>
          <td>Verify shop name is non-spam, contact channel works, region/city matches map pin, and images are appropriate. Call <code>PATCH /api/admin/shops/:id/status</code> with <code>approved</code> or <code>rejected</code> (plus clear feedback reason).</td>
        </tr>
        <tr>
          <td><strong>Dispute / Takedown Report</strong></td>
          <td>Within 48 h</td>
          <td>Document complaint URL/ID, inspect offending menu/post, temporarily set shop to <code>pending</code> or <code>suspended</code> if credible fraud/safety issue, notify owner via email, and log resolution outcome.</td>
        </tr>
        <tr>
          <td><strong>Adding a New Country / Region</strong></td>
          <td>As needed</td>
          <td>(1) Add country, regions, cities, currency, and coordinates in <code>src/constants/regions.ts</code>; (2) Upload regional default cover image to Supabase <code>shop-profiles</code> and register its URL; (3) Update EN/MY i18n strings; (4) Add unit tests for filtering &amp; default cover lookup; (5) Update OpenAPI &amp; docs.</td>
        </tr>
        <tr>
          <td><strong>Orphan Media Sweep</strong></td>
          <td>Weekly</td>
          <td>Verify <code>POST /api/storage/cleanup</code> runs cleanly in logs to reclaim Supabase storage from expired Daily Specials and deleted accounts.</td>
        </tr>
        <tr>
          <td><strong>Manual Data Backup Verification</strong></td>
          <td>Monthly</td>
          <td>Trigger backup check, verify SQLite <code>PRAGMA integrity_check;</code> returns <code>ok</code>, and confirm Firestore export timestamps are current.</td>
        </tr>
      </tbody>
    </table>

    <h1 class="sec-title"><span class="sec-num">07</span>Monetization &amp; Premium Tier Framework</h1>
    <p>
      The v1.0 database schema and API already include the <code>isPremium</code> flag on shops — making subscription or sponsored-tier monetization ready to activate without schema rewrites.
    </p>
    <table>
      <thead>
        <tr>
          <th style="width:28%;">Capability</th>
          <th style="width:34%;">Free Shop Tier (<code>isPremium: false</code>)</th>
          <th>Pro / Premium Tier (<code>isPremium: true</code>)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Public Storefront &amp; Direct Links</strong></td>
          <td>Included (WhatsApp, Viber, LINE, FB, Maps)</td>
          <td>Included + Verified/Featured Pro Badge</td>
        </tr>
        <tr>
          <td><strong>Weekly Menu Slots</strong></td>
          <td>Standard free cap (enforced server-side)</td>
          <td>Expanded / Unlimited active slots</td>
        </tr>
        <tr>
          <td><strong>Regular Menu Slots</strong></td>
          <td>Standard free cap</td>
          <td>Expanded / Unlimited catalog items</td>
        </tr>
        <tr>
          <td><strong>Grocery / Dry Goods Slots</strong></td>
          <td>Standard free cap</td>
          <td>Expanded / Unlimited pantry items</td>
        </tr>
        <tr>
          <td><strong>48h Daily Specials</strong></td>
          <td>Standard daily allowance</td>
          <td>Higher cap + priority Kitchen Feed placement</td>
        </tr>
        <tr>
          <td><strong>Future Value-Adds</strong></td>
          <td>Basic follower count</td>
          <td>Analytics dashboard, homepage banner promotions, multi-branch management</td>
        </tr>
      </tbody>
    </table>

    <div class="callout callout-green">
      <div class="callout-title">Suggested Go-To-Market Monetization Path</div>
      Keep BurMeal <strong>100% free</strong> for the first 3–6 months per launch city to build density across both diners and kitchens.
      Introduce optional low-cost monthly Pro plans (e.g., local-currency equivalent of USD $5–$12/month via Stripe/local QR pay) and featured regional banners once active weekly diners pass critical mass.
    </div>

    <h1 class="sec-title"><span class="sec-num">08</span>3-Phase Platform Product Roadmap</h1>
    <p>
      BurMeal's Firestore schema already pre-stages <strong>8 forward-looking collections</strong> (<code>categories</code>, <code>banners</code>, <code>promotions</code>, <code>reviews</code>, <code>shop_reviews</code>, <code>orders</code>, <code>notifications</code>, <code>reports</code>), enabling smooth phased expansion:
    </p>
    <div class="grid-3">
      <div class="card">
        <div class="card-head">Phase 1 — Hardening &amp; Scale (Q1)</div>
        <ul>
          <li>Remediate Audit Findings <code>S-01</code> to <code>S-05</code> (Firestore rules, Admin SDK token verification, Helmet, rate limits, parameterized queries).</li>
          <li>Add automated CI/CD pipeline + daily encrypted backups + uptime alerts.</li>
          <li>Launch founding cities (Yangon, Bangkok, Singapore, KL, HCMC, Dubai).</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-head">Phase 2 — Engagement &amp; Trust (Q2)</div>
        <ul>
          <li>Activate <code>reviews</code> &amp; <code>shop_reviews</code> with verified diner ratings.</li>
          <li>Launch <code>reports</code> moderation queue inside Admin Dashboard.</li>
          <li>Enable <code>notifications</code> (push/web alerts when followed shops post a Weekly Menu or Daily Special).</li>
          <li>Add <code>banners</code> &amp; <code>promotions</code> CMS for seasonal campaigns (Thingyan, Songkran, Eid, Tet).</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-head">Phase 3 — Commerce &amp; Multi-Region (Q3–Q4)</div>
        <ul>
          <li>Migrate primary relational store to managed PostgreSQL (Cloud SQL / Supabase) for horizontal scaling.</li>
          <li>Optional in-app order requests (<code>orders</code> collection) while retaining zero-fee direct chat.</li>
          <li>Self-serve Pro billing portal toggling <code>isPremium</code> automatically.</li>
          <li>Move dynamic <code>categories</code> to CMS and expand localization (TH, VI, MS, AR).</li>
        </ul>
      </div>
    </div>

    <h2 style="margin-top:16px;">Documentation Suite Index</h2>
    <table>
      <thead>
        <tr>
          <th style="width:16%;">Doc ID</th>
          <th style="width:36%;">File Name (under <code>/docs/</code>)</th>
          <th>Primary Contents</th>
        </tr>
      </thead>
      <tbody>
        <tr><td><code>BM-DOC-001</code></td><td><code>BurMeal_Platform_Documentation.pdf</code></td><td>Architecture, product features, roles, 12 regions, categories, i18n, module map</td></tr>
        <tr><td><code>BM-API-002</code></td><td><code>BurMeal_API_Reference.pdf</code></td><td>34 REST &amp; SEO endpoints, auth flows, payloads, 405 fallback, deep-link schemes</td></tr>
        <tr><td><code>BM-DB-003</code></td><td><code>BurMeal_Database_Storage_Guide.pdf</code></td><td>SQLite ER schema, Firestore collections/rules, Supabase bucket, 48h TTL, cascade delete</td></tr>
        <tr><td><code>BM-OPS-004</code></td><td><code>BurMeal_Deployment_Security_Operations.pdf</code></td><td>Env vars, build/test pipeline, topologies, PWA/SEO, 7 security audit findings, DR</td></tr>
        <tr><td><code>BM-GOV-005</code></td><td><code>BurMeal_Platform_Governance_Roadmap.pdf</code></td><td>Launch checklist, ToS/Privacy/Cookie policies, SOPs, monetization, 3-phase roadmap</td></tr>
        <tr><td><code>OAS-3.1.0</code></td><td><code>openapi.yaml</code></td><td>Machine-readable OpenAPI 3.1.0 specification (Swagger / Postman / SDK import)</td></tr>
      </tbody>
    </table>
  `;

  return wrapDocument({
    title: 'BurMeal — Legal, Governance, Onboarding & Growth Roadmap',
    shortTitle: 'BM-GOV-005 · Governance & Roadmap',
    coverHtml,
    bodyHtml,
  });
}
