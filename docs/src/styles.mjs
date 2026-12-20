export function getSharedCss(docShortTitle) {
  return `
  @page {
    size: A4 portrait;
    margin: 20mm 16mm 18mm 16mm;
    @top-left {
      content: "BURMEAL PLATFORM DOCS";
      font-family: "Noto Sans", "DejaVu Sans", sans-serif;
      font-size: 7pt;
      font-weight: 700;
      letter-spacing: 0.12em;
      color: #a8a29e;
      border-bottom: 0.5pt solid #e7e5e4;
      padding-bottom: 4pt;
      margin-bottom: 8pt;
    }
    @top-right {
      content: "${docShortTitle}";
      font-family: "Noto Sans", "DejaVu Sans", sans-serif;
      font-size: 7pt;
      font-weight: 600;
      color: #b45309;
      border-bottom: 0.5pt solid #e7e5e4;
      padding-bottom: 4pt;
      margin-bottom: 8pt;
    }
    @bottom-left {
      content: "burmeal.astronerd.me  ·  Platform Version 1.0  ·  December 2026";
      font-family: "Noto Sans", "DejaVu Sans", sans-serif;
      font-size: 7pt;
      color: #a8a29e;
      border-top: 0.5pt solid #e7e5e4;
      padding-top: 4pt;
    }
    @bottom-right {
      content: "Page " counter(page) " of " counter(pages);
      font-family: "Noto Sans", "DejaVu Sans", sans-serif;
      font-size: 7pt;
      font-weight: 600;
      color: #57534e;
      border-top: 0.5pt solid #e7e5e4;
      padding-top: 4pt;
    }
  }
  @page :first {
    margin: 0;
    @top-left { content: none; border: none; }
    @top-right { content: none; border: none; }
    @bottom-left { content: none; border: none; }
    @bottom-right { content: none; border: none; }
  }

  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Noto Sans", "DejaVu Sans", -apple-system, sans-serif;
    font-size: 9pt;
    line-height: 1.5;
    color: #1c1917;
    background: #ffffff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  /* Cover Page */
  .cover {
    width: 210mm;
    height: 297mm;
    background: linear-gradient(155deg, #1c1917 0%, #292524 52%, #451a03 100%);
    color: #fafaf9;
    padding: 26mm 22mm 22mm 22mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    position: relative;
    overflow: hidden;
    page-break-after: always;
  }
  .cover::before {
    content: "";
    position: absolute;
    top: -40mm;
    right: -35mm;
    width: 145mm;
    height: 145mm;
    border-radius: 999px;
    background: radial-gradient(circle, rgba(245, 158, 11, 0.24) 0%, rgba(217, 119, 6, 0.04) 65%, transparent 72%);
  }
  .cover::after {
    content: "";
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    height: 5mm;
    background: linear-gradient(90deg, #f59e0b 0%, #d97706 50%, #991b1b 100%);
  }
  .cover-brand {
    display: flex;
    align-items: center;
    gap: 12px;
    position: relative;
    z-index: 2;
  }
  .cover-logo {
    width: 48px;
    height: 48px;
    border-radius: 12px;
    background: #ffffff;
    padding: 4px;
    object-fit: contain;
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35);
  }
  .cover-brand-name {
    font-size: 20pt;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: #fff;
  }
  .cover-brand-sub {
    font-size: 8.5pt;
    color: #fbbf24;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .cover-body {
    position: relative;
    z-index: 2;
    margin-top: -12mm;
  }
  .cover-badge {
    display: inline-block;
    padding: 4px 11px;
    border-radius: 999px;
    border: 1px solid rgba(251, 191, 36, 0.45);
    background: rgba(245, 158, 11, 0.14);
    color: #fcd34d;
    font-size: 7.5pt;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    margin-bottom: 14px;
  }
  .cover-title {
    font-size: 31pt;
    line-height: 1.12;
    font-weight: 800;
    letter-spacing: -0.025em;
    margin: 0 0 14px 0;
    color: #ffffff;
  }
  .cover-subtitle {
    font-size: 12pt;
    line-height: 1.5;
    color: #d6d3d1;
    max-width: 148mm;
    margin: 0 0 26px 0;
    font-weight: 400;
  }
  .cover-highlights {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    margin-top: 10px;
  }
  .cover-stat {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 10px;
    padding: 12px 14px;
  }
  .cover-stat-value {
    font-size: 17pt;
    font-weight: 800;
    color: #fbbf24;
    line-height: 1.1;
  }
  .cover-stat-label {
    font-size: 7.5pt;
    color: #d6d3d1;
    margin-top: 4px;
    letter-spacing: 0.02em;
  }
  .cover-footer {
    position: relative;
    z-index: 2;
    border-top: 1px solid rgba(255, 255, 255, 0.14);
    padding-top: 14px;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    font-size: 7.5pt;
  }
  .cover-meta-label {
    color: #a8a29e;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    font-weight: 700;
    margin-bottom: 3px;
  }
  .cover-meta-val {
    color: #f5f5f4;
    font-weight: 600;
  }

  /* Headings & Sections */
  h1.sec-title {
    font-size: 16pt;
    font-weight: 800;
    color: #1c1917;
    letter-spacing: -0.02em;
    margin: 20px 0 8px 0;
    padding-bottom: 5px;
    border-bottom: 2px solid #d97706;
    page-break-after: avoid;
    break-after: avoid;
  }
  h1.sec-title:first-child { margin-top: 0; }
  .sec-num {
    color: #d97706;
    margin-right: 6px;
    font-family: "JetBrains Mono", monospace;
    font-size: 13pt;
  }
  h2 {
    font-size: 11.5pt;
    font-weight: 700;
    color: #292524;
    margin: 15px 0 6px 0;
    page-break-after: avoid;
    break-after: avoid;
  }
  h3 {
    font-size: 9.5pt;
    font-weight: 700;
    color: #78350f;
    margin: 10px 0 4px 0;
    page-break-after: avoid;
    break-after: avoid;
  }
  p {
    margin: 0 0 7px 0;
    color: #292524;
  }
  ul, ol {
    margin: 4px 0 8px 0;
    padding-left: 18px;
  }
  li {
    margin-bottom: 2.5px;
    color: #292524;
  }
  .page-break { page-break-before: always; break-before: page; }

  /* TOC */
  .toc {
    background: #fafaf9;
    border: 1px solid #e7e5e4;
    border-left: 4px solid #d97706;
    border-radius: 8px;
    padding: 14px 18px;
    margin: 0 0 18px 0;
    break-inside: avoid;
  }
  .toc-title {
    font-size: 8.5pt;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: #b45309;
    margin-bottom: 8px;
  }
  .toc-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 5px 18px;
    font-size: 8.5pt;
  }
  .toc-item {
    display: flex;
    gap: 6px;
    color: #44403c;
  }
  .toc-item strong {
    color: #b45309;
    font-family: "JetBrains Mono", monospace;
    min-width: 22px;
  }

  /* Tables */
  table {
    width: 100%;
    border-collapse: collapse;
    margin: 7px 0 12px 0;
    font-size: 7.7pt;
    line-height: 1.38;
  }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  th {
    background: #1c1917;
    color: #fafaf9;
    text-align: left;
    padding: 5.5px 7px;
    font-weight: 700;
    font-size: 7.2pt;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    border: 0.5pt solid #1c1917;
  }
  td {
    padding: 5px 7px;
    border-bottom: 0.5pt solid #e7e5e4;
    border-left: 0.5pt solid #f5f5f4;
    border-right: 0.5pt solid #f5f5f4;
    vertical-align: top;
    color: #292524;
  }
  tbody tr:nth-child(even) td { background: #fcfcfb; }

  /* Code & Inline Code */
  code {
    font-family: "JetBrains Mono", "DejaVu Sans Mono", monospace;
    font-size: 7.6pt;
    background: #f5f5f4;
    color: #9a3412;
    padding: 1px 4px;
    border-radius: 3px;
    border: 0.4pt solid #e7e5e4;
  }
  th code {
    background: rgba(255, 255, 255, 0.14);
    color: #fcd34d;
    border: 0.4pt solid rgba(255, 255, 255, 0.25);
    text-transform: none;
    font-size: 7pt;
  }
  pre {
    font-family: "JetBrains Mono", "DejaVu Sans Mono", monospace;
    font-size: 6.9pt;
    line-height: 1.42;
    background: #1c1917;
    color: #f5f5f4;
    padding: 9px 11px;
    border-radius: 6px;
    overflow: hidden;
    white-space: pre-wrap;
    word-break: break-word;
    margin: 5px 0 10px 0;
    border-left: 3px solid #f59e0b;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  pre code {
    background: transparent;
    color: inherit;
    border: none;
    padding: 0;
    font-size: inherit;
  }

  /* Callouts */
  .callout {
    border-radius: 7px;
    padding: 9px 12px;
    margin: 8px 0 11px 0;
    font-size: 8.2pt;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .callout-amber {
    background: #fffbeb;
    border: 1px solid #fde68a;
    border-left: 4px solid #d97706;
  }
  .callout-red {
    background: #fef2f2;
    border: 1px solid #fecaca;
    border-left: 4px solid #dc2626;
  }
  .callout-green {
    background: #ecfdf5;
    border: 1px solid #a7f3d0;
    border-left: 4px solid #059669;
  }
  .callout-slate {
    background: #f5f5f4;
    border: 1px solid #d6d3d1;
    border-left: 4px solid #44403c;
  }
  .callout-title {
    font-weight: 800;
    font-size: 8pt;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin-bottom: 3px;
  }
  .callout-amber .callout-title { color: #b45309; }
  .callout-red .callout-title { color: #b91c1c; }
  .callout-green .callout-title { color: #047857; }
  .callout-slate .callout-title { color: #292524; }

  /* Cards Grid */
  .grid-2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin: 7px 0 11px 0;
  }
  .grid-3 {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 9px;
    margin: 7px 0 11px 0;
  }
  .card {
    border: 0.8pt solid #e7e5e4;
    background: #fafaf9;
    border-radius: 7px;
    padding: 9px 11px;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .card-head {
    font-size: 8.5pt;
    font-weight: 800;
    color: #1c1917;
    margin-bottom: 4px;
  }
  .card p, .card li { font-size: 7.7pt; line-height: 1.4; }

  /* HTTP Method Badges */
  .badge {
    display: inline-block;
    font-family: "JetBrains Mono", monospace;
    font-size: 6.5pt;
    font-weight: 800;
    padding: 1.5px 5.5px;
    border-radius: 3px;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    vertical-align: middle;
  }
  .m-get { background: #dbeafe; color: #1d4ed8; }
  .m-post { background: #d1fae5; color: #047857; }
  .m-put { background: #fef3c7; color: #b45309; }
  .m-patch { background: #ede9fe; color: #6d28d9; }
  .m-delete { background: #fee2e2; color: #b91c1c; }
  .b-auth { background: #ffedd5; color: #c2410c; font-family: "Noto Sans", sans-serif; font-size: 6.2pt; font-weight: 700; padding: 1px 5px; border-radius: 3px; }
  .b-pub { background: #e7e5e4; color: #44403c; font-family: "Noto Sans", sans-serif; font-size: 6.2pt; font-weight: 700; padding: 1px 5px; border-radius: 3px; }
  .b-admin { background: #fecdd3; color: #be123c; font-family: "Noto Sans", sans-serif; font-size: 6.2pt; font-weight: 700; padding: 1px 5px; border-radius: 3px; }
  .b-high { background: #fee2e2; color: #b91c1c; font-size: 6.4pt; font-weight: 800; padding: 1.5px 5px; border-radius: 3px; }
  .b-med { background: #fef3c7; color: #b45309; font-size: 6.4pt; font-weight: 800; padding: 1.5px 5px; border-radius: 3px; }
  .b-low { background: #e0f2fe; color: #0369a1; font-size: 6.4pt; font-weight: 800; padding: 1.5px 5px; border-radius: 3px; }

  /* Endpoint Card */
  .endpoint {
    border: 0.8pt solid #d6d3d1;
    border-radius: 7px;
    margin: 9px 0 11px 0;
    overflow: hidden;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .endpoint-head {
    background: #f5f5f4;
    border-bottom: 0.6pt solid #d6d3d1;
    padding: 6px 10px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .endpoint-path {
    font-family: "JetBrains Mono", monospace;
    font-size: 8.5pt;
    font-weight: 700;
    color: #1c1917;
    margin-left: 6px;
  }
  .endpoint-body {
    padding: 7px 10px 8px 10px;
    font-size: 7.8pt;
  }
  .endpoint-body p { font-size: 7.8pt; margin-bottom: 4px; }
  .endpoint-meta {
    display: flex;
    gap: 14px;
    font-size: 7.2pt;
    color: #57534e;
    margin-bottom: 5px;
    flex-wrap: wrap;
  }
  .endpoint-body pre {
    margin: 4px 0 3px 0;
    padding: 6px 8px;
    font-size: 6.6pt;
  }
  .kv-list {
    margin: 2px 0 5px 0;
    padding-left: 14px;
    font-size: 7.4pt;
  }
  .kv-list li { margin-bottom: 1.5px; }

  /* Diagram box */
  .diagram-box {
    border: 0.8pt solid #e7e5e4;
    border-radius: 8px;
    background: #fcfcfb;
    padding: 10px;
    margin: 8px 0 12px 0;
    text-align: center;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .diagram-caption {
    font-size: 7.2pt;
    color: #78716c;
    margin-top: 5px;
    font-style: italic;
  }

  /* Checklist */
  .checklist {
    list-style: none;
    padding-left: 4px;
    margin: 5px 0 10px 0;
  }
  .checklist li {
    position: relative;
    padding-left: 17px;
    margin-bottom: 3.5px;
    font-size: 8pt;
  }
  .checklist li::before {
    content: "☐";
    position: absolute;
    left: 0;
    top: -0.5px;
    color: #b45309;
    font-weight: 800;
    font-size: 9pt;
  }
  .checklist.done li::before {
    content: "✓";
    color: #059669;
  }
  `;
}

export function renderCover({
  logoDataUri,
  badge,
  title,
  subtitle,
  stats = [],
  docNumber,
  audience,
}) {
  const statsHtml = stats
    .map(
      (s) => `
      <div class="cover-stat">
        <div class="cover-stat-value">${s.value}</div>
        <div class="cover-stat-label">${s.label}</div>
      </div>`
    )
    .join('');

  return `
  <section class="cover">
    <div class="cover-brand">
      ${logoDataUri ? `<img class="cover-logo" src="${logoDataUri}" alt="BurMeal Logo" />` : ''}
      <div>
        <div class="cover-brand-name">BurMeal</div>
        <div class="cover-brand-sub">Food Discovery &amp; Direct-Contact Platform</div>
      </div>
    </div>

    <div class="cover-body">
      <div class="cover-badge">${badge}</div>
      <h1 class="cover-title">${title}</h1>
      <p class="cover-subtitle">${subtitle}</p>
      <div class="cover-highlights">${statsHtml}</div>
    </div>

    <div class="cover-footer">
      <div>
        <div class="cover-meta-label">Document ID</div>
        <div class="cover-meta-val">${docNumber}</div>
      </div>
      <div>
        <div class="cover-meta-label">Primary Audience</div>
        <div class="cover-meta-val">${audience}</div>
      </div>
      <div>
        <div class="cover-meta-label">Canonical Origin</div>
        <div class="cover-meta-val">burmeal.astronerd.me</div>
      </div>
      <div>
        <div class="cover-meta-label">Release / Date</div>
        <div class="cover-meta-val">v1.0 &middot; Dec 2026</div>
      </div>
    </div>
  </section>`;
}

export function wrapDocument({ title, shortTitle, coverHtml, bodyHtml }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${title}</title>
  <style>${getSharedCss(shortTitle)}</style>
</head>
<body>
  ${coverHtml}
  <main>
    ${bodyHtml}
  </main>
</body>
</html>`;
}
