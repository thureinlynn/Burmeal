import { initializeApp, getApps, getApp } from 'firebase/app';
import type { Analytics } from 'firebase/analytics';
import { getStoredCookieConsent } from './utils/cookieConsentHelpers';
import { shouldEnableFirebaseAnalytics } from './utils/analyticsHelpers';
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

export const firebaseConfig = {
  apiKey: 'AIzaSyDWO3qOyvvUsQ4igX1RFpqYJwblHF5zfD0',
  authDomain: 'burmeal-48966.firebaseapp.com',
  projectId: 'burmeal-48966',
  storageBucket: 'burmeal-48966.firebasestorage.app',
  messagingSenderId: '1034717391066',
  appId: '1:1034717391066:web:e8c51b067880ad41de9de3',
  measurementId: 'G-K4824DNVJV',
};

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
  try {
    return initializeFirestore(app, {
      experimentalAutoDetectLongPolling: true,
    });
  } catch {
    return getFirestore(app);
  }
}

export const db = createFirestoreClient();

// Lazily initialize Firebase Analytics only when supported and analytics consent is enabled
export let analytics: Analytics | null = null;
type AnalyticsModule = typeof import('firebase/analytics');
let analyticsModulePromise: Promise<AnalyticsModule | null> | null = null;
let analyticsReadyPromise: Promise<Analytics | null> | null = null;

function getAnalyticsModule(): Promise<AnalyticsModule | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!analyticsModulePromise) {
    analyticsModulePromise = import('firebase/analytics').catch(() => null);
  }
  return analyticsModulePromise;
}

function ensureAnalytics(): Promise<Analytics | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (analytics) return Promise.resolve(analytics);
  if (!analyticsReadyPromise) {
    analyticsReadyPromise = getAnalyticsModule()
      .then(async (mod) => {
        if (!mod) return null;
        const supported = await mod.isSupported().catch(() => false);
        if (!supported) return null;
        const instance = mod.getAnalytics(app);
        const consent = getStoredCookieConsent(window.localStorage);
        mod.setAnalyticsCollectionEnabled(instance, shouldEnableFirebaseAnalytics(consent));
        analytics = instance;
        return instance;
      })
      .catch(() => null);
  }
  return analyticsReadyPromise;
}

export async function setFirebaseAnalyticsConsent(enabled: boolean): Promise<void> {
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
  if (!uid && !analytics) return;
  const [mod, instance] = await Promise.all([getAnalyticsModule(), ensureAnalytics()]);
  if (!mod || !instance) return;
  try {
    mod.setUserId(instance, uid);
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
  if (!shouldEnableFirebaseAnalytics(consent)) return;
  const [mod, instance] = await Promise.all([getAnalyticsModule(), ensureAnalytics()]);
  if (!mod || !instance) return;
  try {
    mod.logEvent(instance, eventName as string, eventParams);
  } catch {
    // Ignore analytics logging failures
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

// Test Connection safely
export async function testFirestoreConnection(): Promise<boolean> {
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

// Initial boot connection check
testFirestoreConnection();
