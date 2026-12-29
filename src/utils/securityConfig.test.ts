import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('public/.well-known/security.txt defines required RFC 9116 fields', () => {
  const secTxtPath = path.resolve(process.cwd(), 'public', '.well-known', 'security.txt');
  const raw = fs.readFileSync(secTxtPath, 'utf-8');
  assert.match(raw, /^Contact:\s*mailto:[^\s]+/m);
  assert.match(raw, /^Expires:\s*2027-12-31T23:59:59\.000Z$/m);
  assert.match(raw, /^Preferred-Languages:\s*en,\s*my$/m);
});

test('vercel.json includes baseline security headers and CSP Report-Only without COEP or dropping existing routes', () => {
  const vercelPath = path.resolve(process.cwd(), 'vercel.json');
  const parsed = JSON.parse(fs.readFileSync(vercelPath, 'utf-8'));

  assert.ok(Array.isArray(parsed.headers));
  assert.ok(Array.isArray(parsed.rewrites));
  assert.equal(parsed.rewrites.length, 2);

  const globalRule = parsed.headers.find((h: any) => h.source === '/(.*)');
  assert.ok(globalRule, 'Missing /(.*) global headers rule');

  const headerMap = new Map<string, string>(
    globalRule.headers.map((entry: { key: string; value: string }) => [entry.key, entry.value])
  );

  assert.equal(headerMap.get('X-Frame-Options'), 'SAMEORIGIN');
  assert.equal(headerMap.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(headerMap.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
  assert.equal(headerMap.get('Cross-Origin-Opener-Policy'), 'same-origin-allow-popups');
  assert.equal(headerMap.get('Cross-Origin-Resource-Policy'), 'cross-origin');
  assert.equal(headerMap.has('Cross-Origin-Embedder-Policy'), false);
  assert.equal(headerMap.has('Content-Security-Policy'), false);

  const cspReportOnly = headerMap.get('Content-Security-Policy-Report-Only') || '';
  assert.ok(cspReportOnly.includes("default-src 'self'"));
  assert.ok(cspReportOnly.includes('https://oiyejybkorjvxsispjkg.supabase.co'));
  assert.ok(cspReportOnly.includes('https://burmeal-48966.firebaseapp.com'));
  assert.ok(cspReportOnly.includes('https://identitytoolkit.googleapis.com'));
  assert.ok(cspReportOnly.includes('https://firestore.googleapis.com'));
  assert.ok(cspReportOnly.includes('https://fonts.googleapis.com'));
  assert.ok(cspReportOnly.includes('https://fonts.gstatic.com'));
  assert.ok(cspReportOnly.includes('https://www.googletagmanager.com'));
  assert.ok(cspReportOnly.includes("worker-src 'self' blob:"));

  // Verify existing PWA routes remain configured
  const swRule = parsed.headers.find((h: any) => h.source === '/sw.js');
  const manifestRule = parsed.headers.find((h: any) => h.source === '/manifest.webmanifest');
  assert.ok(swRule);
  assert.ok(manifestRule);
});
