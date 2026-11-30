import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTopLevelInstallUrl,
  detectInstallPlatform,
  getInstallInstructions,
  getInstallReadinessInfo,
  hasInstallIntentInSearch,
  isEmbeddedIframe,
  isStandaloneDisplayMode,
  resolveInstallActionMode,
  shouldShowFirstTimeInstallPopup,
  shouldShowInstallAlert,
} from './pwaHelpers.ts';

test('isStandaloneDisplayMode detects Chromium matchMedia and iOS navigator.standalone', () => {
  assert.equal(isStandaloneDisplayMode(false, false), false);
  assert.equal(isStandaloneDisplayMode(false, undefined), false);
  assert.equal(isStandaloneDisplayMode(true, false), true);
  assert.equal(isStandaloneDisplayMode(false, true), true);
  assert.equal(isStandaloneDisplayMode(true, true), true);
});

test('detectInstallPlatform distinguishes iOS, Android, and desktop user agents', () => {
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15'),
    'ios'
  );
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'),
    'ios'
  );
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/124.0.0.0 Mobile Safari/537.36'),
    'android'
  );
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'),
    'desktop'
  );
});

test('isEmbeddedIframe and standalone install URL helpers detect preview frames cleanly', () => {
  const win = { id: 'win' };
  const top = { id: 'top' };
  assert.equal(isEmbeddedIframe(win, win), false);
  assert.equal(isEmbeddedIframe(win, top), true);
  assert.equal(isEmbeddedIframe(undefined, undefined), false);

  assert.equal(hasInstallIntentInSearch('?pwa-install=1'), true);
  assert.equal(hasInstallIntentInSearch('?tab=shops&pwa-install=1'), true);
  assert.equal(hasInstallIntentInSearch('?tab=shops'), false);
  assert.equal(hasInstallIntentInSearch(''), false);

  assert.equal(
    buildTopLevelInstallUrl('https://burmeal.example.com/', '/'),
    'https://burmeal.example.com/?pwa-install=1'
  );
});

test('resolveInstallActionMode prioritizes native prompt, Web Install API, iframe launch, and iOS', () => {
  assert.equal(
    resolveInstallActionMode({
      isInstalled: true,
      hasDeferredPrompt: true,
      hasWebInstallApi: true,
      isInIframe: false,
      platform: 'android',
    }),
    'installed'
  );
  assert.equal(
    resolveInstallActionMode({
      isInstalled: false,
      hasDeferredPrompt: true,
      hasWebInstallApi: false,
      isInIframe: false,
      platform: 'android',
    }),
    'native-prompt'
  );
  assert.equal(
    resolveInstallActionMode({
      isInstalled: false,
      hasDeferredPrompt: false,
      hasWebInstallApi: true,
      isInIframe: false,
      platform: 'desktop',
    }),
    'web-install-api'
  );
  assert.equal(
    resolveInstallActionMode({
      isInstalled: false,
      hasDeferredPrompt: false,
      hasWebInstallApi: true,
      isInIframe: true,
      platform: 'desktop',
    }),
    'open-standalone-tab'
  );
  assert.equal(
    resolveInstallActionMode({
      isInstalled: false,
      hasDeferredPrompt: false,
      hasWebInstallApi: false,
      isInIframe: false,
      platform: 'ios',
    }),
    'ios-add-to-home'
  );
});

test('shouldShowInstallAlert shows alert only when not installed and not dismissed', () => {
  assert.equal(shouldShowInstallAlert({ isInstalled: false, isDismissed: false }), true);
  assert.equal(shouldShowInstallAlert({ isInstalled: true, isDismissed: false }), false);
  assert.equal(shouldShowInstallAlert({ isInstalled: false, isDismissed: true }), false);
  assert.equal(shouldShowInstallAlert({ isInstalled: true, isDismissed: true }), false);
});

test('shouldShowFirstTimeInstallPopup gates properly on install state, acknowledgement, and blocking modals', () => {
  assert.equal(
    shouldShowFirstTimeInstallPopup({
      isInstalled: false,
      isDismissed: false,
      hasSeenFirstTimePrompt: false,
      isBlockedByOtherModal: false,
    }),
    true
  );
  assert.equal(
    shouldShowFirstTimeInstallPopup({
      isInstalled: true,
      isDismissed: false,
      hasSeenFirstTimePrompt: false,
      isBlockedByOtherModal: false,
    }),
    false
  );
  assert.equal(
    shouldShowFirstTimeInstallPopup({
      isInstalled: false,
      isDismissed: false,
      hasSeenFirstTimePrompt: true,
      isBlockedByOtherModal: false,
    }),
    false
  );
  assert.equal(
    shouldShowFirstTimeInstallPopup({
      isInstalled: false,
      isDismissed: false,
      hasSeenFirstTimePrompt: false,
      isBlockedByOtherModal: true,
    }),
    false
  );
});

test('getInstallReadinessInfo prioritizes native one-click ready status and iframe standalone prompt', () => {
  const nativeReady = getInstallReadinessInfo({ isInstallable: true, platform: 'android' });
  assert.equal(nativeReady.isNativeReady, true);
  assert.equal(nativeReady.badgeText, 'One-Click Install Ready');
  assert.equal(nativeReady.ctaLabel, 'Install App Now');

  const iframeInfo = getInstallReadinessInfo({
    isInstallable: false,
    platform: 'desktop',
    isInIframe: true,
  });
  assert.equal(iframeInfo.isNativeReady, false);
  assert.equal(iframeInfo.ctaLabel, 'Install App Now');
});

test('getInstallInstructions returns concise platform-specific copy', () => {
  const ios = getInstallInstructions('ios');
  assert.ok(ios.steps.some((s) => s.includes('Add to Home Screen')));

  const android = getInstallInstructions('android');
  assert.ok(android.steps.length >= 1);

  const desktop = getInstallInstructions('desktop');
  assert.ok(desktop.steps.length >= 1);
});
