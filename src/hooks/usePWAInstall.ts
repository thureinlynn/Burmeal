import { useEffect, useSyncExternalStore } from 'react';
import {
  InstallActionMode,
  InstallPlatform,
  buildTopLevelInstallUrl,
  detectInstallPlatform,
  hasInstallIntentInSearch,
  isEmbeddedIframe,
  isStandaloneDisplayMode,
  resolveInstallActionMode,
} from '../utils/pwaHelpers';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface NavigatorWithInstall extends Navigator {
  standalone?: boolean;
  install?: (installUrl?: string, manifestId?: string) => Promise<void>;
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
  platform: InstallPlatform;
  topLevelInstallUrl: string;
  isDirectInstallSheetOpen: boolean;
  showIosSheet: boolean;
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
      platform: 'desktop',
      topLevelInstallUrl: '/?pwa-install=1',
      isDirectInstallSheetOpen: false,
      showIosSheet: false,
      installToastMessage: null,
    };
  }

  const nav = window.navigator as NavigatorWithInstall;
  const mql = window.matchMedia?.('(display-mode: standalone)')?.matches ?? false;
  const installed =
    Boolean(window.__burmealAppInstalled) || isStandaloneDisplayMode(mql, nav.standalone);
  const inIframe = isEmbeddedIframe(window.self, window.top);
  const hasIntent = !inIframe && !installed && hasInstallIntentInSearch(window.location.search);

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
    platform: detectInstallPlatform(nav.userAgent),
    topLevelInstallUrl: buildTopLevelInstallUrl(window.location.origin, window.location.pathname),
    isDirectInstallSheetOpen: hasIntent,
    showIosSheet: false,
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
  }, 4500);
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

async function waitForDeferredPrompt(timeoutMs = 450): Promise<BeforeInstallPromptEvent | null> {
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

  const dismissToast = () => {
    updateStore({ installToastMessage: null });
  };

  const install = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (typeof window === 'undefined') return 'unavailable';
    if (state.isInstalled) return 'accepted';

    const nav = window.navigator as NavigatorWithInstall;
    updateStore({ isInstalling: true });

    try {
      // 1. Standard Chromium one-click native install prompt
      let promptEvent = state.deferredPrompt || window.__burmealDeferredPrompt || null;
      if (!promptEvent && !state.isInIframe) {
        promptEvent = await waitForDeferredPrompt(1500);
      }

      if (promptEvent) {
        await promptEvent.prompt();
        const { outcome } = await promptEvent.userChoice;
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
      }

      // 2. Latest W3C Web Install API (navigator.install) when supported in top-level browser
      if (typeof nav.install === 'function' && !state.isInIframe) {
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
          if (err?.name === 'AbortError') {
            updateStore({ isInstalling: false });
            return 'dismissed';
          }
        }
      }

      // 3. iOS Safari (no programmatic install API in WebKit yet)
      if (state.platform === 'ios' && !state.isInIframe) {
        updateStore({ isInstalling: false, showIosSheet: true });
        return 'unavailable';
      }

      // 4. Desktop/Android browser where native prompt was already suppressed (Incognito/Firefox/cooldown)
      updateStore({ isInstalling: false });
      if (!state.isInIframe) {
        showInstallToast(
          'Click the Install icon in your browser address bar to install BurMeal in one click.'
        );
      }
      return 'unavailable';
    } catch {
      updateStore({ isInstalling: false });
      return 'unavailable';
    }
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
  });

  const isInstallable = Boolean(state.deferredPrompt) || (state.hasWebInstallApi && !state.isInIframe);

  return {
    isInstallable,
    isInstalled: state.isInstalled,
    isDismissed: state.isDismissed,
    hasSeenFirstTimePrompt: state.hasSeenFirstTimePrompt,
    isInstalling: state.isInstalling,
    isInIframe: state.isInIframe,
    platform: state.platform,
    actionMode,
    topLevelInstallUrl: state.topLevelInstallUrl,
    isDirectInstallSheetOpen: state.isDirectInstallSheetOpen,
    showIosSheet: state.showIosSheet,
    installToastMessage: state.installToastMessage,
    install,
    dismiss,
    closeDirectInstallSheet,
    closeIosSheet,
    dismissToast,
    acknowledgeFirstTimePrompt,
  };
}
