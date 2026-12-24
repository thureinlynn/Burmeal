import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOpenInSystemBrowserUrl,
  buildTopLevelInstallUrl,
  detectBrowserKind,
  detectInstallPlatform,
  getInstallInstructions,
  getInstallReadinessInfo,
  hasInstallIntentInSearch,
  isEmbeddedIframe,
  isMacOSSafari,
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

test('detectInstallPlatform distinguishes iOS, modern iPadOS (maxTouchPoints), Android, and desktop', () => {
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15'),
    'ios'
  );
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'),
    'ios'
  );
  // Modern iPadOS reports a Macintosh UA with maxTouchPoints > 1
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15', 5),
    'ios'
  );
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15', 0),
    'desktop'
  );
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/124.0.0.0 Mobile Safari/537.36'),
    'android'
  );
});

test('detectBrowserKind identifies in-app WebViews, iOS third-party browsers, Safari, Samsung, Chromium, and Firefox', () => {
  assert.equal(detectBrowserKind('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) FBAN/FBIOS FBAV/450.0'), 'in-app');
  assert.equal(detectBrowserKind('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Line/14.3.0'), 'in-app');
  assert.equal(detectBrowserKind('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Viber/22.0'), 'in-app');
  assert.equal(detectBrowserKind('Mozilla/5.0 (Linux; Android 14; SM-S918B; wv) Chrome/124.0 Mobile Safari/537.36'), 'in-app');
  assert.equal(detectBrowserKind('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) CriOS/124.0 Mobile/15E148 Safari/604.1'), 'ios-chrome');
  assert.equal(detectBrowserKind('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) EdgiOS/124.0 Mobile/15E148 Safari/604.1'), 'ios-edge');
  assert.equal(detectBrowserKind('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) FxiOS/124.0 Mobile/15E148 Safari/604.1'), 'ios-firefox');
  assert.equal(detectBrowserKind('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Version/17.4 Mobile/15E148 Safari/604.1'), 'safari');
  assert.equal(detectBrowserKind('Mozilla/5.0 (Linux; Android 14; SM-S918B) SamsungBrowser/25.0 Chrome/121.0'), 'samsung');
  assert.equal(detectBrowserKind('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36'), 'chromium');
  assert.equal(detectBrowserKind('Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0'), 'firefox');

  assert.equal(
    isMacOSSafari('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15', 0),
    true
  );
  assert.equal(
    isMacOSSafari('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15', 5),
    false
  );
});

test('buildOpenInSystemBrowserUrl constructs safe iOS Safari and Android Chrome escape URLs', () => {
  assert.equal(
    buildOpenInSystemBrowserUrl('https://burmeal.astronerd.me/?tab=shops', 'ios'),
    'x-safari-https://burmeal.astronerd.me/?tab=shops'
  );
  const androidIntent = buildOpenInSystemBrowserUrl('https://burmeal.astronerd.me/?tab=shops', 'android');
  assert.ok(androidIntent?.startsWith('intent://burmeal.astronerd.me/?tab=shops#Intent;scheme=https;package=com.android.chrome;'));
  assert.equal(buildOpenInSystemBrowserUrl('javascript:alert(1)', 'ios'), null);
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

test('resolveInstallActionMode prioritizes native prompt, Web Install API, iframe, in-app escape, iOS share sheet, and macOS Safari', () => {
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
      browserKind: 'in-app',
    }),
    'in-app-escape'
  );
  assert.equal(
    resolveInstallActionMode({
      isInstalled: false,
      hasDeferredPrompt: false,
      hasWebInstallApi: false,
      isInIframe: false,
      platform: 'ios',
      browserKind: 'safari',
      hasWebShare: true,
    }),
    'ios-share-sheet'
  );
  assert.equal(
    resolveInstallActionMode({
      isInstalled: false,
      hasDeferredPrompt: false,
      hasWebInstallApi: false,
      isInIframe: false,
      platform: 'ios',
      hasWebShare: false,
    }),
    'ios-add-to-home'
  );
  assert.equal(
    resolveInstallActionMode({
      isInstalled: false,
      hasDeferredPrompt: false,
      hasWebInstallApi: false,
      isInIframe: false,
      platform: 'desktop',
      isMacSafari: true,
    }),
    'macos-safari-dock'
  );
});

test('shouldShowInstallAlert and shouldShowFirstTimeInstallPopup gate cleanly', () => {
  assert.equal(shouldShowInstallAlert({ isInstalled: false, isDismissed: false }), true);
  assert.equal(shouldShowInstallAlert({ isInstalled: true, isDismissed: false }), false);
  assert.equal(shouldShowInstallAlert({ isInstalled: false, isDismissed: true }), false);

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

test('getInstallReadinessInfo and getInstallInstructions cover every browser honestly', () => {
  const nativeReady = getInstallReadinessInfo({ isInstallable: true, platform: 'android' });
  assert.equal(nativeReady.isNativeReady, true);
  assert.equal(nativeReady.ctaLabel, 'Install App Now');

  const inApp = getInstallReadinessInfo({ isInstallable: false, platform: 'ios', browserKind: 'in-app' });
  assert.equal(inApp.ctaLabel, 'Open in Safari');

  const iosShare = getInstallReadinessInfo({
    isInstallable: false,
    platform: 'ios',
    browserKind: 'safari',
    hasWebShare: true,
  });
  assert.equal(iosShare.badgeText, 'One-Tap Share Menu');

  const macDock = getInstallReadinessInfo({
    isInstallable: false,
    platform: 'desktop',
    isMacSafari: true,
  });
  assert.equal(macDock.ctaLabel, 'Add to Dock');

  assert.ok(getInstallInstructions('ios', 'ios-chrome').steps[0].includes('top address bar'));
  assert.ok(getInstallInstructions('ios', 'safari').steps[0].includes('Safari toolbar'));
  assert.ok(getInstallInstructions('desktop', 'safari').steps[0].includes('Add to Dock'));
  assert.ok(getInstallInstructions('android', 'in-app').steps[0].includes('Open in Chrome'));
});
