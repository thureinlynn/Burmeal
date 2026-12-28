import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BURMEAL_APP_VERSION,
  INTRO_GUIDE_STEPS,
  TRANSIENT_CACHE_STORAGE_KEYS,
  buildVersionCheckResult,
  clearAppCaches,
  compareSemver,
} from './appMaintenanceHelpers';

test('compareSemver accurately orders versions', () => {
  assert.equal(compareSemver('2.4.0', '2.4.0'), 0);
  assert.equal(compareSemver('2.5.0', '2.4.9'), 1);
  assert.equal(compareSemver('2.4.0', '2.4.1'), -1);
  assert.equal(compareSemver('v3.0.0', '2.9.9'), 1);
});

test('buildVersionCheckResult detects up-to-date, remote updates, waiting SW, and offline state', () => {
  const same = buildVersionCheckResult({
    currentVersion: '2.4.0',
    remoteVersion: '2.4.0',
    hasWaitingServiceWorker: false,
  });
  assert.equal(same.status, 'up-to-date');
  assert.ok(same.messageEn.includes('2.4.0'));

  const newer = buildVersionCheckResult({
    currentVersion: '2.4.0',
    remoteVersion: '2.5.0',
  });
  assert.equal(newer.status, 'update-available');
  assert.equal(newer.latestVersion, '2.5.0');

  const swWaiting = buildVersionCheckResult({
    currentVersion: '2.4.0',
    remoteVersion: '2.4.0',
    hasWaitingServiceWorker: true,
  });
  assert.equal(swWaiting.status, 'update-available');
  assert.equal(swWaiting.hasWaitingServiceWorker, true);

  const offline = buildVersionCheckResult({
    currentVersion: '2.4.0',
    errorMessage: 'Failed to fetch',
  });
  assert.equal(offline.status, 'error');
});

test('clearAppCaches removes CacheStorage entries and transient storage keys without wiping auth/theme prefs', async () => {
  const deletedCaches: string[] = [];
  const removedLocal: string[] = [];
  const removedSession: string[] = [];

  const result = await clearAppCaches({
    cacheStorage: {
      keys: async () => ['workbox-precache-v2', 'google-fonts-cache'],
      delete: async (name: string) => {
        deletedCaches.push(name);
        return true;
      },
    },
    localStorageRef: {
      removeItem: (k: string) => removedLocal.push(k),
    },
    sessionStorageRef: {
      removeItem: (k: string) => removedSession.push(k),
    },
  });

  assert.deepEqual(deletedCaches, ['workbox-precache-v2', 'google-fonts-cache']);
  assert.deepEqual(removedLocal, [...TRANSIENT_CACHE_STORAGE_KEYS]);
  assert.deepEqual(removedSession, [...TRANSIENT_CACHE_STORAGE_KEYS]);
  assert.equal(result.clearedCount, 4);
  const removedLocalSet = new Set<string>(removedLocal);
  assert.equal(removedLocalSet.has('burmeal_token'), false);
  assert.equal(removedLocalSet.has('burmeal_theme'), false);
});

test('INTRO_GUIDE_STEPS contains 4 bilingual steps and matches BURMEAL_APP_VERSION', () => {
  assert.equal(INTRO_GUIDE_STEPS.length, 4);
  assert.equal(BURMEAL_APP_VERSION, '2.4.0');
  for (const step of INTRO_GUIDE_STEPS) {
    assert.ok(step.titleEn.trim().length > 0);
    assert.ok(step.titleMy.trim().length > 0);
    assert.ok(step.descEn.trim().length > 0);
    assert.ok(step.descMy.trim().length > 0);
  }
});
