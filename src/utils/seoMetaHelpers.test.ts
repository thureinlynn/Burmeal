import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANONICAL_PUBLIC_ORIGIN,
  SHARE_LOGO_PATH,
  resolveRequestOrigin,
  rewriteHtmlShareMetaForOrigin,
} from './seoMetaHelpers.ts';

test('resolveRequestOrigin uses forwarded host and https for preview domains', () => {
  const origin = resolveRequestOrigin({
    'x-forwarded-host': 'ais-pre-5rbher76u3fl7wcodwk2po-671505508421.asia-southeast1.run.app',
    'x-forwarded-proto': 'https',
    host: 'localhost:3000',
  });
  assert.equal(
    origin,
    'https://ais-pre-5rbher76u3fl7wcodwk2po-671505508421.asia-southeast1.run.app'
  );
});

test('resolveRequestOrigin normalizes canonical domain and rejects unsafe headers', () => {
  assert.equal(
    resolveRequestOrigin({ host: 'burmeal.astronerd.me' }),
    CANONICAL_PUBLIC_ORIGIN
  );
  assert.equal(
    resolveRequestOrigin({ host: 'evil.com/path?x=1' }),
    CANONICAL_PUBLIC_ORIGIN
  );
  assert.equal(
    resolveRequestOrigin({ host: 'localhost:3000' }),
    'http://localhost:3000'
  );
});

test('rewriteHtmlShareMetaForOrigin updates og:image, twitter:image, og:url, and JSON-LD logo for preview host', () => {
  const sampleHtml = `
    <meta property="og:url" content="${CANONICAL_PUBLIC_ORIGIN}/" />
    <meta property="og:image" content="${CANONICAL_PUBLIC_ORIGIN}${SHARE_LOGO_PATH}" />
    <meta name="twitter:url" content="${CANONICAL_PUBLIC_ORIGIN}/" />
    <meta name="twitter:image" content="${CANONICAL_PUBLIC_ORIGIN}${SHARE_LOGO_PATH}" />
    <script type="application/ld+json">{"logo":"${CANONICAL_PUBLIC_ORIGIN}${SHARE_LOGO_PATH}"}</script>
    <link rel="canonical" href="${CANONICAL_PUBLIC_ORIGIN}/" />
  `;
  const previewOrigin = 'https://ais-pre-demo.run.app';
  const rewritten = rewriteHtmlShareMetaForOrigin(sampleHtml, previewOrigin);

  assert.match(rewritten, new RegExp(`og:image" content="${previewOrigin}${SHARE_LOGO_PATH}"`));
  assert.match(rewritten, new RegExp(`twitter:image" content="${previewOrigin}${SHARE_LOGO_PATH}"`));
  assert.match(rewritten, new RegExp(`"logo":"${previewOrigin}${SHARE_LOGO_PATH}"`));
  assert.match(rewritten, new RegExp(`og:url" content="${previewOrigin}/"`));
  // Canonical link stays pointed at canonical production domain
  assert.match(rewritten, new RegExp(`<link rel="canonical" href="${CANONICAL_PUBLIC_ORIGIN}/"`));
});

test('rewriteHtmlShareMetaForOrigin is a no-op for canonical production origin', () => {
  const sampleHtml = `<meta property="og:image" content="${CANONICAL_PUBLIC_ORIGIN}${SHARE_LOGO_PATH}" />`;
  assert.equal(
    rewriteHtmlShareMetaForOrigin(sampleHtml, CANONICAL_PUBLIC_ORIGIN),
    sampleHtml
  );
});
