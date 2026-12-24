import { useEffect, useSyncExternalStore } from 'react';
import {
  InstallActionMode,
  InstallBrowserKind,
  InstallPlatform,
  buildOpenInSystemBrowserUrl,
  buildTopLevelInstallUrl,
  detectBrowserKind,
  detectInstallPlatform,
  hasInstallIntentInSearch,
  isEmbeddedIframe,
  isMacOSSafari,
  isStandaloneDisplayMode,
  resolveInstallActionMode,
} from '../utils/pwaHelpers';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface NavigatorWithInstall extends Navigator {
  standalone?: boolean;
  install?: (options?: { manifest?: string }) => Promise<void>;
  getInstalledRelatedApps?: () => Promise<Array<{ platform?: string; url?: string; id?: string }>>;
}

const DISMISS_SESSION_KEY = 'burmeal_pwa_alert_dismissed';
const FIRST_PROMPT_SEEN_KEY = 'burmeal_pwa_first_prompt_seen';

declare global {
  interface Window {
    __burmealDeferredPrompt?: BeforeInstallPromptEvent | null;
    __burmealAppInstalled?: boolean;
  }
}

interface PwaStoreState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isDismissed: boolean;
  hasSeenFirstTimePrompt: boolean;
  isInstalling: boolean;
  isInIframe: boolean;
  hasWebInstallApi: boolean;
  hasWebShare: boolean;
  isMacSafari: boolean;
  platform: InstallPlatform;
  browserKind: InstallBrowserKind;
  topLevelInstallUrl: string;
  openInBrowserUrl: string | null;
  isDirectInstallSheetOpen: boolean;
  showIosSheet: boolean;
  showInAppSheet: boolean;
  installToastMessage: string | null;
}

const listeners = new Set<() => void>();
let toastTimer: number | null = null;
let initialized = false;

function readInitialState(): PwaStoreState {
  if (typeof window === 'undefined') {
    return {
      deferredPrompt: null,
      isInstalled: false,
      isDismissed: false,
      hasSeenFirstTimePrompt: false,
      isInstalling: false,
      isInIframe: false,
      hasWebInstallApi: false,
      hasWebShare: false,
      isMacSafari: false,
      platform: 'desktop',
      browserKind: 'other',
      topLevelInstallUrl: '/?pwa-install=1',
      openInBrowserUrl: null,
      isDirectInstallSheetOpen: false,
      showIosSheet: false,
      showInAppSheet: false,
      installToastMessage: null,
    };
  }

  const nav = window.navigator as NavigatorWithInstall;
  const touchPoints = typeof nav.maxTouchPoints === 'number' ? nav.maxTouchPoints : 0;
  const mql = window.matchMedia?.('(display-mode: standalone)')?.matches ?? false;
  const installed =
    Boolean(window.__burmealAppInstalled) || isStandaloneDisplayMode(mql, nav.standalone);
  const inIframe = isEmbeddedIframe(window.self, window.top);
  const hasIntent = !inIframe && !installed && hasInstallIntentInSearch(window.location.search);
  const platform = detectInstallPlatform(nav.userAgent, touchPoints);
  const browserKind = detectBrowserKind(nav.userAgent, touchPoints);
  const macSafari = isMacOSSafari(nav.userAgent, touchPoints);

  let dismissed = false;
  let seenFirst = false;
  try {
    dismissed = window.sessionStorage.getItem(DISMISS_SESSION_KEY) === '1';
    seenFirst = window.localStorage.getItem(FIRST_PROMPT_SEEN_KEY) === '1';
  } catch {
    // Ignore storage errors
  }

  return {
    deferredPrompt: window.__burmealDeferredPrompt || null,
    isInstalled: installed,
    isDismissed: dismissed,
    hasSeenFirstTimePrompt: seenFirst,
    isInstalling: false,
    isInIframe: inIframe,
    hasWebInstallApi: typeof nav.install === 'function',
    hasWebShare: typeof nav.share === 'function',
    isMacSafari: macSafari,
    platform,
    browserKind,
    topLevelInstallUrl: buildTopLevelInstallUrl(window.location.origin, window.location.pathname),
    openInBrowserUrl: buildOpenInSystemBrowserUrl(window.location.href, platform),
    isDirectInstallSheetOpen: hasIntent,
    showIosSheet: false,
    showInAppSheet: false,
    installToastMessage: null,
  };
}

let storeState: PwaStoreState = readInitialState();

function updateStore(partial: Partial<PwaStoreState>) {
  storeState = { ...storeState, ...partial };
  for (const listener of listeners) {
    listener();
  }
}

function showInstallToast(message: string) {
  if (typeof window === 'undefined') return;
  if (toastTimer) {
    window.clearTimeout(toastTimer);
  }
  updateStore({ installToastMessage: message });
  toastTimer = window.setTimeout(() => {
    updateStore({ installToastMessage: null });
    toastTimer = null;
  }, 5500);
}

function clearInstallSearchParam() {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('pwa-install')) {
      url.searchParams.delete('pwa-install');
      const next = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, '', next || '/');
    }
  } catch {
    // Ignore history errors
  }
}

function initGlobalListeners() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const nav = window.navigator as NavigatorWithInstall;

  const checkStandalone = () => {
    const mql = window.matchMedia?.('(display-mode: standalone)')?.matches ?? false;
    const standalone =
      Boolean(window.__burmealAppInstalled) || isStandaloneDisplayMode(mql, nav.standalone);
    if (standalone !== storeState.isInstalled) {
      updateStore({
        isInstalled: standalone,
        isDirectInstallSheetOpen: standalone ? false : storeState.isDirectInstallSheetOpen,
        showIosSheet: standalone ? false : storeState.showIosSheet,
        showInAppSheet: standalone ? false : storeState.showInAppSheet,
      });
    }
  };

  checkStandalone();

  if (typeof nav.getInstalledRelatedApps === 'function') {
    nav
      .getInstalledRelatedApps()
      .then((apps) => {
        if (Array.isArray(apps) && apps.some((app) => app.platform === 'webapp')) {
          window.__burmealAppInstalled = true;
          updateStore({
            isInstalled: true,
            deferredPrompt: null,
            isDirectInstallSheetOpen: false,
            showIosSheet: false,
            showInAppSheet: false,
          });
        }
      })
      .catch(() => {});
  }

  const mediaQuery = window.matchMedia?.('(display-mode: standalone)');
  if (mediaQuery?.addEventListener) {
    mediaQuery.addEventListener('change', checkStandalone);
  }

  const handleBeforeInstallPrompt = (e: Event) => {
    e.preventDefault();
    const bipEvent = e as BeforeInstallPromptEvent;
    window.__burmealDeferredPrompt = bipEvent;
    updateStore({
      deferredPrompt: bipEvent,
      hasWebInstallApi: typeof nav.install === 'function',
    });
  };

  const handleEarlyBipReady = () => {
    if (window.__burmealDeferredPrompt) {
      updateStore({ deferredPrompt: window.__burmealDeferredPrompt });
    }
  };

  const handleAppInstalled = () => {
    window.__burmealAppInstalled = true;
    window.__burmealDeferredPrompt = null;
    clearInstallSearchParam();
    try {
      window.localStorage.setItem(FIRST_PROMPT_SEEN_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    updateStore({
      isInstalled: true,
      deferredPrompt: null,
      hasSeenFirstTimePrompt: true,
      isInstalling: false,
      isDirectInstallSheetOpen: false,
      showIosSheet: false,
      showInAppSheet: false,
    });
    showInstallToast('BurMeal App installed! Launch it anytime from your home screen or dock.');
  };

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('burmeal:bip-ready', handleEarlyBipReady);
  window.addEventListener('appinstalled', handleAppInstalled);
  window.addEventListener('burmeal:app-installed', handleAppInstalled);
}

function subscribe(listener: () => void) {
  initGlobalListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): PwaStoreState {
  return storeState;
}

async function waitForDeferredPrompt(timeoutMs = 700): Promise<BeforeInstallPromptEvent | null> {
  const existing = storeState.deferredPrompt || window.__burmealDeferredPrompt;
  if (existing) return existing;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: BeforeInstallPromptEvent | null) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('beforeinstallprompt', onBip);
      window.removeEventListener('burmeal:bip-ready', onReady);
      window.clearTimeout(timer);
      resolve(val);
    };
    const onBip = (e: Event) => {
      e.preventDefault();
      const bipEvent = e as BeforeInstallPromptEvent;
      window.__burmealDeferredPrompt = bipEvent;
      updateStore({ deferredPrompt: bipEvent });
      finish(bipEvent);
    };
    const onReady = () => {
      if (window.__burmealDeferredPrompt) {
        finish(window.__burmealDeferredPrompt);
      }
    };
    window.addEventListener('beforeinstallprompt', onBip, { once: true });
    window.addEventListener('burmeal:bip-ready', onReady, { once: true });
    const timer = window.setTimeout(() => {
      finish(window.__burmealDeferredPrompt || null);
    }, timeoutMs);
  });
}

export function usePWAInstall() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    initGlobalListeners();
  }, []);

  const acknowledgeFirstTimePrompt = () => {
    updateStore({ hasSeenFirstTimePrompt: true });
    try {
      window.localStorage.setItem(FIRST_PROMPT_SEEN_KEY, '1');
    } catch {
      // Ignore storage failures
    }
  };

  const closeDirectInstallSheet = () => {
    clearInstallSearchParam();
    updateStore({ isDirectInstallSheetOpen: false });
  };

  const closeIosSheet = () => {
    updateStore({ showIosSheet: false });
  };

  const closeInAppSheet = () => {
    updateStore({ showInAppSheet: false });
  };

  const dismissToast = () => {
    updateStore({ installToastMessage: null });
  };

  const copyInstallLink = async (): Promise<boolean> => {
    if (typeof window === 'undefined') return false;
    try {
      const target = state.topLevelInstallUrl || window.location.href;
      await navigator.clipboard.writeText(target);
      showInstallToast('Link copied! Paste it in Safari or Chrome to install BurMeal.');
      return true;
    } catch {
      return false;
    }
  };

  /**
   * Triggers the real native OS Share Sheet synchronously on iOS/iPadOS so transient
   * user activation is preserved and "Add to Home Screen" is one tap away.
   */
  const openNativeIosShareSheet = async (): Promise<boolean> => {
    if (typeof window === 'undefined') return false;
    const nav = window.navigator as NavigatorWithInstall;
    if (typeof nav.share !== 'function') return false;
    try {
      await nav.share({
        title: 'BurMeal',
        text: 'Add BurMeal to your Home Screen for fast full-screen access.',
        url: window.location.origin + '/',
      });
      return true;
    } catch (err: any) {
      if (err?.name === 'AbortError') return true;
      return false;
    }
  };

  const install = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (typeof window === 'undefined') return 'unavailable';
    if (state.isInstalled) return 'accepted';

    const nav = window.navigator as NavigatorWithInstall;

    // 1. Standard Chromium one-click native install prompt (call immediately to keep user activation)
    const immediatePrompt = state.deferredPrompt || window.__burmealDeferredPrompt || null;
    if (immediatePrompt) {
      updateStore({ isInstalling: true });
      try {
        await immediatePrompt.prompt();
        const { outcome } = await immediatePrompt.userChoice;
        acknowledgeFirstTimePrompt();
        if (outcome === 'accepted') {
          window.__burmealAppInstalled = true;
          window.__burmealDeferredPrompt = null;
          clearInstallSearchParam();
          updateStore({
            isInstalled: true,
            deferredPrompt: null,
            isInstalling: false,
            isDirectInstallSheetOpen: false,
          });
          return 'accepted';
        }
        updateStore({ isInstalling: false });
        return 'dismissed';
      } catch {
        updateStore({ isInstalling: false });
      }
    }

    // 2. Latest W3C Web Install API (navigator.install) — invoke synchronously to keep transient activation!
    if (typeof nav.install === 'function' && !state.isInIframe) {
      updateStore({ isInstalling: true });
      try {
        await nav.install();
        acknowledgeFirstTimePrompt();
        window.__burmealAppInstalled = true;
        clearInstallSearchParam();
        updateStore({
          isInstalled: true,
          isInstalling: false,
          isDirectInstallSheetOpen: false,
        });
        return 'accepted';
      } catch (err: any) {
        updateStore({ isInstalling: false });
        if (err?.name === 'AbortError') {
          return 'dismissed';
        }
        // Try standard manifest object overload if supported by newer Chromium flags
        try {
          await nav.install({ manifest: `${window.location.origin}/manifest.webmanifest` });
          acknowledgeFirstTimePrompt();
          window.__burmealAppInstalled = true;
          clearInstallSearchParam();
          updateStore({
            isInstalled: true,
            isInstalling: false,
            isDirectInstallSheetOpen: false,
          });
          return 'accepted';
        } catch (err2: any) {
          if (err2?.name === 'AbortError') {
            return 'dismissed';
          }
        }
      }
    }

    // 3. Social/messaging in-app browser (Facebook, Instagram, LINE, Viber, etc.) blocks PWA install
    if (state.browserKind === 'in-app' && !state.isInIframe) {
      updateStore({
        isInstalling: false,
        showInAppSheet: true,
        openInBrowserUrl: buildOpenInSystemBrowserUrl(window.location.href, state.platform),
      });
      return 'unavailable';
    }

    // 4. iPhone / iPad (iOS/iPadOS): ZERO dead wait! Launch native OS Share Sheet immediately
    //    so "Add to Home Screen" is accessible directly from a single tap.
    if (state.platform === 'ios' && !state.isInIframe) {
      updateStore({ isInstalling: false, showIosSheet: true });
      if (typeof nav.share === 'function') {
        showInstallToast('Tap "Add to Home Screen" in the Share menu to install BurMeal.');
        void openNativeIosShareSheet();
      }
      return 'unavailable';
    }

    // 5. macOS Safari 17+ (no programmatic prompt; File -> Add to Dock)
    if (state.isMacSafari && !state.isInIframe) {
      updateStore({ isInstalling: false });
      showInstallToast('In Safari, click File → Add to Dock to install BurMeal as an app.');
      return 'unavailable';
    }

    // 6. Android/Desktop Chromium where beforeinstallprompt may still be arriving
    if (!state.isInIframe) {
      updateStore({ isInstalling: true });
      const latePrompt = await waitForDeferredPrompt(900);
      if (latePrompt) {
        try {
          await latePrompt.prompt();
          const { outcome } = await latePrompt.userChoice;
          acknowledgeFirstTimePrompt();
          if (outcome === 'accepted') {
            window.__burmealAppInstalled = true;
            window.__burmealDeferredPrompt = null;
            clearInstallSearchParam();
            updateStore({
              isInstalled: true,
              deferredPrompt: null,
              isInstalling: false,
              isDirectInstallSheetOpen: false,
            });
            return 'accepted';
          }
          updateStore({ isInstalling: false });
          return 'dismissed';
        } catch {
          // Fall through to clean toast
        }
      }
      updateStore({ isInstalling: false });
      if (state.platform === 'android') {
        showInstallToast(
          'Tap the browser menu (⋮) → "Install app" or "Add to Home screen" to install BurMeal.'
        );
      } else if (state.browserKind === 'firefox') {
        showInstallToast(
          'Firefox desktop does not support one-click web app install. Open BurMeal in Chrome or Edge to install.'
        );
      } else {
        showInstallToast(
          'Click the Install icon in your browser address bar (or menu → Install BurMeal).'
        );
      }
    }
    return 'unavailable';
  };

  const dismiss = () => {
    acknowledgeFirstTimePrompt();
    clearInstallSearchParam();
    updateStore({
      isDismissed: true,
      isDirectInstallSheetOpen: false,
    });
    try {
      window.sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
    } catch {
      // Ignore storage failures in restricted contexts
    }
  };

  const actionMode: InstallActionMode = resolveInstallActionMode({
    isInstalled: state.isInstalled,
    hasDeferredPrompt: Boolean(state.deferredPrompt),
    hasWebInstallApi: state.hasWebInstallApi,
    isInIframe: state.isInIframe,
    platform: state.platform,
    browserKind: state.browserKind,
    hasWebShare: state.hasWebShare,
    isMacSafari: state.isMacSafari,
  });

  const isInstallable = Boolean(state.deferredPrompt) || (state.hasWebInstallApi && !state.isInIframe);

  return {
    isInstallable,
    isInstalled: state.isInstalled,
    isDismissed: state.isDismissed,
    hasSeenFirstTimePrompt: state.hasSeenFirstTimePrompt,
    isInstalling: state.isInstalling,
    isInIframe: state.isInIframe,
    hasWebShare: state.hasWebShare,
    isMacSafari: state.isMacSafari,
    platform: state.platform,
    browserKind: state.browserKind,
    actionMode,
    topLevelInstallUrl: state.topLevelInstallUrl,
    openInBrowserUrl: state.openInBrowserUrl,
    isDirectInstallSheetOpen: state.isDirectInstallSheetOpen,
    showIosSheet: state.showIosSheet,
    showInAppSheet: state.showInAppSheet,
    installToastMessage: state.installToastMessage,
    install,
    dismiss,
    copyInstallLink,
    openNativeIosShareSheet,
    closeDirectInstallSheet,
    closeIosSheet,
    closeInAppSheet,
    dismissToast,
    acknowledgeFirstTimePrompt,
  };
}
