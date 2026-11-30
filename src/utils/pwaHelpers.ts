export type InstallPlatform = 'ios' | 'android' | 'desktop';

export type InstallActionMode =
  | 'installed'
  | 'native-prompt'
  | 'web-install-api'
  | 'open-standalone-tab'
  | 'ios-add-to-home'
  | 'browser-bar-ready';

export function isStandaloneDisplayMode(
  matchMediaStandalone: boolean,
  navigatorStandalone?: boolean
): boolean {
  return Boolean(matchMediaStandalone || navigatorStandalone === true);
}

export function detectInstallPlatform(userAgent: string): InstallPlatform {
  const ua = (userAgent || '').toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) {
    return 'ios';
  }
  if (/android/.test(ua)) {
    return 'android';
  }
  return 'desktop';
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

export function resolveInstallActionMode(params: {
  isInstalled: boolean;
  hasDeferredPrompt: boolean;
  hasWebInstallApi: boolean;
  isInIframe: boolean;
  platform: InstallPlatform;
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
  if (params.platform === 'ios') {
    return 'ios-add-to-home';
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

  if (params.platform === 'ios') {
    return {
      badgeText: 'iOS Home Screen',
      headline: 'Add BurMeal to Home Screen',
      description: 'Add BurMeal to your iPhone or iPad Home Screen for full-screen app access.',
      ctaLabel: 'Install App',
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

export function getInstallInstructions(platform: InstallPlatform): {
  title: string;
  subtitle: string;
  steps: string[];
} {
  if (platform === 'ios') {
    return {
      title: 'Add BurMeal to Home Screen',
      subtitle: 'Apple Safari requires tapping Share → Add to Home Screen.',
      steps: [
        'Tap the Share button in Safari.',
        'Select "Add to Home Screen" and tap "Add".',
      ],
    };
  }

  if (platform === 'android') {
    return {
      title: 'Install BurMeal App',
      subtitle: 'One-tap installation via Chrome.',
      steps: ['Confirm the native Install prompt when it appears.'],
    };
  }

  return {
    title: 'Install BurMeal App',
    subtitle: 'One-click installation in your browser.',
    steps: ['Confirm the native Install prompt or click the install icon in your address bar.'],
  };
}
