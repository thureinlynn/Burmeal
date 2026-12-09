import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canTriggerChunkReload,
  importWithRetry,
  isDynamicImportError,
} from './lazyWithRetry.ts';

test('isDynamicImportError detects Vite/browser module fetch failures cleanly', () => {
  assert.equal(
    isDynamicImportError(
      new TypeError(
        'Failed to fetch dynamically imported module: https://example.com/src/components/ShopProfileView.tsx'
      )
    ),
    true
  );
  assert.equal(isDynamicImportError(new Error('Loading chunk 42 failed.')), true);
  assert.equal(isDynamicImportError(new Error('Network timeout')), false);
});

test('canTriggerChunkReload enforces 15s cooldown to prevent reload loops', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  assert.equal(canTriggerChunkReload(mockStorage, 100_000), true);
  assert.equal(canTriggerChunkReload(mockStorage, 105_000), false);
  assert.equal(canTriggerChunkReload(mockStorage, 116_000), true);
});

test('importWithRetry retries transient dynamic import errors before succeeding', async () => {
  let calls = 0;
  const res = await importWithRetry(
    async () => {
      calls += 1;
      if (calls < 3) {
        throw new TypeError('Failed to fetch dynamically imported module: /ShopProfileView.tsx');
      }
      return { ok: true };
    },
    { retries: 2, retryDelayMs: 1 }
  );

  assert.equal(calls, 3);
  assert.deepEqual(res, { ok: true });
});
