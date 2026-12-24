export type InstallPlatform = 'ios' | 'android' | 'desktop';

export type InstallBrowserKind =
  | 'safari'
  | 'ios-chrome'
  | 'ios-edge'
  | 'ios-firefox'
  | 'chromium'
  | 'samsung'
  | 'firefox'
  | 'in-app'
  | 'other';

export type InstallActionMode =
  | 'installed'
  | 'native-prompt'
  | 'web-install-api'
  | 'open-standalone-tab'
  | 'in-app-escape'
  | 'ios-share-sheet'
  | 'ios-add-to-home'
  | 'macos-safari-dock'
  | 'browser-bar-ready';

export function isStandaloneDisplayMode(
  matchMediaStandalone: boolean,
  navigatorStandalone?: boolean
): boolean {
  return Boolean(matchMediaStandalone || navigatorStandalone === true);
}

/**
 * Detects iOS / iPadOS accurately including iPadOS 13+ (which reports a desktop Macintosh UA
 * while exposing maxTouchPoints > 1).
 */
export function detectInstallPlatform(
  userAgent: string,
  maxTouchPoints = 0
): InstallPlatform {
  const ua = (userAgent || '').toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) {
    return 'ios';
  }
  if (/macintosh/.test(ua) && maxTouchPoints > 1) {
    return 'ios';
  }
  if (/android/.test(ua)) {
    return 'android';
  }
  return 'desktop';
}

/**
 * Detects browser family including social/messaging in-app WebViews (Facebook, Messenger,
 * Instagram, LINE, Viber, TikTok, WeChat, etc.) that block PWA installation on iOS & Android.
 */
export function detectBrowserKind(
  userAgent: string,
  maxTouchPoints = 0
): InstallBrowserKind {
  const ua = userAgent || '';
  const lower = ua.toLowerCase();

  if (
    /fban|fbav|fb_iab|messenger|instagram|line\/|viber|tiktok|bytedancewebview|micromessenger|snapchat|twitter|linkedinapp/.test(
      lower
    ) ||
    (/android/.test(lower) && /;\s*wv\)/.test(lower))
  ) {
    return 'in-app';
  }

  const platform = detectInstallPlatform(ua, maxTouchPoints);
  if (platform === 'ios') {
    if (/crios/i.test(ua)) return 'ios-chrome';
    if (/edgios/i.test(ua)) return 'ios-edge';
    if (/fxios/i.test(ua)) return 'ios-firefox';
    if (/safari/i.test(ua)) return 'safari';
    return 'other';
  }

  if (/samsungbrowser/i.test(ua)) return 'samsung';
  if (/firefox\//i.test(ua)) return 'firefox';
  if (/edg\/|opr\/|chrome\/|chromium\//i.test(ua)) return 'chromium';
  if (/safari\//i.test(ua) && /macintosh/i.test(ua)) return 'safari';
  return 'other';
}

export function isMacOSSafari(userAgent: string, maxTouchPoints = 0): boolean {
  const platform = detectInstallPlatform(userAgent, maxTouchPoints);
  return platform === 'desktop' && detectBrowserKind(userAgent, maxTouchPoints) === 'safari';
}

export function isEmbeddedIframe(
  selfWin?: unknown,
  topWin?: unknown
): boolean {
  if (!selfWin || !topWin) return false;
  return selfWin !== topWin;
}

export function hasInstallIntentInSearch(search: string): boolean {
  if (!search) return false;
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
    return params.get('pwa-install') === '1';
  } catch {
    return false;
  }
}

export function buildTopLevelInstallUrl(origin: string, pathname = '/'): string {
  const cleanOrigin = (origin || '').replace(/\/+$/, '');
  const cleanPath = pathname && pathname.startsWith('/') ? pathname : '/';
  return `${cleanOrigin}${cleanPath}?pwa-install=1`;
}

/**
 * Builds an OS deep-link to escape social/messaging in-app browsers into real Safari or Chrome
 * where PWA installation actually works.
 */
export function buildOpenInSystemBrowserUrl(
  rawUrl: string,
  platform: InstallPlatform
): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (platform === 'ios') {
      return `x-safari-${parsed.toString()}`;
    }
    if (platform === 'android') {
      const hostAndPath = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
      const scheme = parsed.protocol.replace(':', '');
      return `intent://${hostAndPath}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(
        parsed.toString()
      )};end`;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function resolveInstallActionMode(params: {
  isInstalled: boolean;
  hasDeferredPrompt: boolean;
  hasWebInstallApi: boolean;
  isInIframe: boolean;
  platform: InstallPlatform;
  browserKind?: InstallBrowserKind;
  hasWebShare?: boolean;
  isMacSafari?: boolean;
}): InstallActionMode {
  if (params.isInstalled) {
    return 'installed';
  }
  if (params.hasDeferredPrompt) {
    return 'native-prompt';
  }
  if (params.hasWebInstallApi && !params.isInIframe) {
    return 'web-install-api';
  }
  if (params.isInIframe) {
    return 'open-standalone-tab';
  }
  if (params.browserKind === 'in-app') {
    return 'in-app-escape';
  }
  if (params.platform === 'ios') {
    return params.hasWebShare ? 'ios-share-sheet' : 'ios-add-to-home';
  }
  if (params.isMacSafari) {
    return 'macos-safari-dock';
  }
  return 'browser-bar-ready';
}

export function shouldShowInstallAlert(params: {
  isInstalled: boolean;
  isDismissed: boolean;
}): boolean {
  return !params.isInstalled && !params.isDismissed;
}

export function shouldShowFirstTimeInstallPopup(params: {
  isInstalled: boolean;
  isDismissed: boolean;
  hasSeenFirstTimePrompt: boolean;
  isBlockedByOtherModal: boolean;
}): boolean {
  return (
    !params.isInstalled &&
    !params.isDismissed &&
    !params.hasSeenFirstTimePrompt &&
    !params.isBlockedByOtherModal
  );
}

export function getInstallReadinessInfo(params: {
  isInstallable: boolean;
  platform: InstallPlatform;
  isInIframe?: boolean;
  browserKind?: InstallBrowserKind;
  hasWebShare?: boolean;
  isMacSafari?: boolean;
}): {
  badgeText: string;
  headline: string;
  description: string;
  ctaLabel: string;
  isNativeReady: boolean;
} {
  if (params.isInstallable) {
    return {
      badgeText: 'One-Click Install Ready',
      headline: 'Install BurMeal App',
      description:
        'Click Install App Now to add BurMeal directly to your device with full-screen access and offline speed.',
      ctaLabel: 'Install App Now',
      isNativeReady: true,
    };
  }

  if (params.isInIframe) {
    return {
      badgeText: 'Direct App Installer',
      headline: 'Install BurMeal as a Standalone App',
      description:
        'Click Install App Now to open the direct one-click browser installer outside preview frame.',
      ctaLabel: 'Install App Now',
      isNativeReady: false,
    };
  }

  if (params.browserKind === 'in-app') {
    return {
      badgeText: 'Open in Browser',
      headline: 'Open in Safari or Chrome to Install',
      description:
        'In-app browsers block home-screen installation. Tap below to open BurMeal directly in your phone browser.',
      ctaLabel: params.platform === 'ios' ? 'Open in Safari' : 'Open in Chrome',
      isNativeReady: false,
    };
  }

  if (params.platform === 'ios') {
    return {
      badgeText: params.hasWebShare ? 'One-Tap Share Menu' : 'iOS Home Screen',
      headline: 'Add BurMeal to Home Screen',
      description:
        'Tap Install App to open the native Share menu, then choose Add to Home Screen.',
      ctaLabel: 'Install App',
      isNativeReady: false,
    };
  }

  if (params.isMacSafari) {
    return {
      badgeText: 'macOS Safari Dock',
      headline: 'Add BurMeal to Dock',
      description: 'Open File → Add to Dock in Safari to launch BurMeal as a desktop app.',
      ctaLabel: 'Add to Dock',
      isNativeReady: false,
    };
  }

  if (params.platform === 'android') {
    return {
      badgeText: 'Android App Ready',
      headline: 'Install BurMeal on Android',
      description: 'Install BurMeal on your device for full-screen mobile access.',
      ctaLabel: 'Install App',
      isNativeReady: false,
    };
  }

  return {
    badgeText: 'Desktop App Ready',
    headline: 'Install BurMeal App',
    description: 'Install BurMeal directly on your device for full-screen standalone access.',
    ctaLabel: 'Install App',
    isNativeReady: false,
  };
}

export function getInstallInstructions(
  platform: InstallPlatform,
  browserKind?: InstallBrowserKind
): {
  title: string;
  subtitle: string;
  steps: string[];
} {
  if (browserKind === 'in-app') {
    return {
      title: 'Open in Your Phone Browser',
      subtitle: 'Social/messaging apps block direct PWA installation.',
      steps: [
        platform === 'ios'
          ? 'Tap "Open in Safari" below (or the ⋯ menu → Open in Browser).'
          : 'Tap "Open in Chrome" below (or the ⋮ menu → Open in Browser).',
        'Then tap Install App to add BurMeal to your Home Screen.',
      ],
    };
  }

  if (platform === 'ios') {
    const shareLocation =
      browserKind === 'ios-chrome' || browserKind === 'ios-edge' || browserKind === 'ios-firefox'
        ? 'in the top address bar'
        : 'in Safari toolbar';
    return {
      title: 'Add BurMeal to Home Screen',
      subtitle: 'Apple requires confirming Add to Home Screen from the native Share menu.',
      steps: [
        `Tap the Share button ${shareLocation}.`,
        'Select "Add to Home Screen" and tap "Add".',
      ],
    };
  }

  if (platform === 'android') {
    return {
      title: 'Install BurMeal App',
      subtitle: 'One-tap installation via Chrome or Samsung Internet.',
      steps: ['Confirm the native Install prompt when it appears, or open browser menu (⋮) → Install app.'],
    };
  }

  if (browserKind === 'safari') {
    return {
      title: 'Add BurMeal to Dock',
      subtitle: 'Quick install in macOS Safari 17+.',
      steps: ['Click File in the Safari menu bar → Add to Dock.'],
    };
  }

  return {
    title: 'Install BurMeal App',
    subtitle: 'One-click installation in your browser.',
    steps: ['Confirm the native Install prompt or click the install icon in your address bar.'],
  };
}
