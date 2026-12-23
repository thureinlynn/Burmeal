import { initializeApp, getApps, getApp } from 'firebase/app';
import type { Analytics } from 'firebase/analytics';
import { firebaseConfig } from './firebaseConfig';
import { getStoredCookieConsent } from './utils/cookieConsentHelpers';
import {
  buildAnalyticsConsentState,
  buildGtagEventParams,
  getGaDisableKey,
  shouldEnableFirebaseAnalytics,
} from './utils/analyticsHelpers';
import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  deleteUser,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  getDocs,
  onSnapshot,
  writeBatch,
  serverTimestamp,
  increment,
  arrayUnion,
  arrayRemove,
} from 'firebase/firestore';

export {
  signInWithPopup,
  firebaseSignOut as signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  deleteUser,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  writeBatch,
  serverTimestamp,
  increment,
  arrayUnion,
  arrayRemove,
  type FirebaseUser,
};

export { firebaseConfig };

// Initialize or reuse Firebase App instance
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createAuthClient() {
  if (typeof window === 'undefined') {
    return getAuth(app);
  }
  try {
    return initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
}

export const auth = createAuthClient();
function createFirestoreClient() {
  if (typeof window === 'undefined') {
    return getFirestore(app);
  }
  try {
    return initializeFirestore(app, {
      experimentalForceLongPolling: true,
    });
  } catch {
    return getFirestore(app);
  }
}

export const db = createFirestoreClient();

export const GA_MEASUREMENT_ID = firebaseConfig.measurementId;

type GtagFn = (...args: unknown[]) => void;

function getWindowGtag(): GtagFn | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    dataLayer?: unknown[];
    gtag?: GtagFn;
  };
  win.dataLayer = win.dataLayer || [];
  if (typeof win.gtag !== 'function') {
    win.gtag = function () {
      // Push Arguments object to match gtag.js dataLayer contract
      // eslint-disable-next-line prefer-rest-params
      win.dataLayer!.push(arguments);
    };
  }
  return win.gtag;
}

function setGaDisableFlag(enabled: boolean): void {
  if (typeof window === 'undefined' || !GA_MEASUREMENT_ID) return;
  (window as unknown as Record<string, boolean>)[getGaDisableKey(GA_MEASUREMENT_ID)] = !enabled;
}

// Lazily initialize Firebase Analytics in the background when supported to link firebase_id
// without blocking mobile/WebView event delivery via gtag.js.
export let analytics: Analytics | null = null;
type AnalyticsModule = typeof import('firebase/analytics');
let analyticsModulePromise: Promise<AnalyticsModule | null> | null = null;
let analyticsReadyPromise: Promise<Analytics | null> | null = null;
let hasSentAnalyticsUserId = false;

function getAnalyticsModule(): Promise<AnalyticsModule | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!analyticsModulePromise) {
    analyticsModulePromise = import('firebase/analytics').catch(() => {
      analyticsModulePromise = null;
      return null;
    });
  }
  return analyticsModulePromise;
}

function ensureAnalytics(): Promise<Analytics | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (analytics) return Promise.resolve(analytics);
  if (!analyticsReadyPromise) {
    analyticsReadyPromise = getAnalyticsModule()
      .then(async (mod) => {
        if (!mod) {
          analyticsReadyPromise = null;
          return null;
        }
        const supported = await mod.isSupported().catch(() => false);
        if (!supported) {
          return null;
        }
        let instance: Analytics;
        try {
          instance = mod.initializeAnalytics(app, {
            config: {
              send_page_view: false,
              transport_type: 'beacon',
            },
          });
        } catch {
          instance = mod.getAnalytics(app);
        }
        const consent = getStoredCookieConsent(window.localStorage);
        mod.setAnalyticsCollectionEnabled(instance, shouldEnableFirebaseAnalytics(consent));
        analytics = instance;
        return instance;
      })
      .catch(() => {
        analyticsReadyPromise = null;
        return null;
      });
  }
  return analyticsReadyPromise;
}

export async function setFirebaseAnalyticsConsent(enabled: boolean): Promise<void> {
  if (typeof window === 'undefined') return;
  setGaDisableFlag(enabled);
  try {
    const gtag = getWindowGtag();
    gtag?.('consent', 'update', buildAnalyticsConsentState(enabled));
  } catch {
    // Ignore analytics consent errors in restricted browsers
  }

  if (!enabled && !analytics && !analyticsReadyPromise) return;
  const [mod, instance] = await Promise.all([getAnalyticsModule(), ensureAnalytics()]);
  if (!mod || !instance) return;
  try {
    mod.setAnalyticsCollectionEnabled(instance, enabled);
  } catch {
    // Ignore analytics consent errors in restricted browsers
  }
}

export async function setFirebaseAnalyticsUser(uid: string | null): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!uid && !hasSentAnalyticsUserId && !analytics) return;
  hasSentAnalyticsUserId = Boolean(uid);

  const consent = getStoredCookieConsent(window.localStorage);
  if (shouldEnableFirebaseAnalytics(consent) && GA_MEASUREMENT_ID) {
    try {
      const gtag = getWindowGtag();
      gtag?.('config', GA_MEASUREMENT_ID, {
        update: true,
        send_page_view: false,
        user_id: uid || null,
      });
    } catch {
      // Ignore analytics user errors
    }
  }

  if (!analytics) return;
  const mod = await getAnalyticsModule();
  if (!mod) return;
  try {
    mod.setUserId(analytics, uid);
  } catch {
    // Ignore analytics user errors
  }
}

export async function trackFirebaseAnalyticsEvent(
  eventName: string,
  eventParams?: Record<string, unknown>
): Promise<void> {
  if (typeof window === 'undefined') return;
  const consent = getStoredCookieConsent(window.localStorage);
  const enabled = shouldEnableFirebaseAnalytics(consent);
  setGaDisableFlag(enabled);
  if (!enabled) return;

  try {
    const gtag = getWindowGtag();
    if (gtag && GA_MEASUREMENT_ID) {
      gtag('event', eventName, buildGtagEventParams(GA_MEASUREMENT_ID, eventParams));
    }
  } catch {
    // Ignore analytics logging failures
  }

  // Warm Firebase Analytics non-blockingly so supported browsers attach firebase_id
  if (!analytics) {
    void ensureAnalytics();
  }
}

// Auth Providers
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Error logging conforming to FirestoreErrorInfo
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      providerInfo:
        auth.currentUser?.providerData?.map((p: any) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.warn('Firestore Operation Context:', JSON.stringify(errInfo));
  return errInfo;
}

// Test Connection safely on demand
export async function testFirestoreConnection(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  try {
    await getDocFromServer(doc(db, 'system', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firebase client is offline. Verify network connection and project rules.');
    }
    return false;
  }
}
