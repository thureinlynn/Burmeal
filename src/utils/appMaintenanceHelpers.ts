export const BURMEAL_APP_VERSION = '2.4.0';

export const TRANSIENT_CACHE_STORAGE_KEYS = [
  'burmeal_delta_v3',
  'burmeal_sw_reloaded',
] as const;

export const INTRO_GUIDE_STEPS: ReadonlyArray<{
  id: string;
  num: string;
  titleEn: string;
  titleMy: string;
  descEn: string;
  descMy: string;
}> = [
  {
    id: 'region_discovery',
    num: '01',
    titleEn: 'Pick Your Region & Smart Search',
    titleMy: 'ဒေသရွေးချယ်ပြီး စမတ်ရှာဖွေပါ',
    descEn:
      'Choose your country and city from the top header anytime to see kitchens near you. Filter by Regular, Weekly, 48-hour Daily Specials, or Grocery items, plus Halal and Vegetarian tags.',
    descMy:
      'ထိပ်ဘားမှ နိုင်ငံနှင့် မြို့ကို ရွေးချယ်ပြီး သင့်အနီးရှိ ဆိုင်များကို ကြည့်ရှုနိုင်ပါသည်။ ပုံမှန်မီနူး၊ အပတ်စဉ်၊ ၄၈ နာရီ နေ့စဉ်အထူးနှင့် ကုန်ခြောက်များကို Halal / Vegetarian ဖြင့် စစ်ထုတ်နိုင်ပါသည်။',
  },
  {
    id: 'zero_commission_orders',
    num: '02',
    titleEn: 'Direct Contact & Zero Commission',
    titleMy: 'ဆိုင်သို့ တိုက်ရိုက်မှာယူပါ (ကော်မရှင်မရှိ)',
    descEn:
      'Tap any shop or dish card to view full prices, operating hours, pickup/delivery notes, and map pin. Contact kitchens directly via WhatsApp, Viber, LINE, Phone, or Facebook.',
    descMy:
      'ဆိုင် သို့မဟုတ် ဟင်းပွဲကတ်ကို နှိပ်၍ စျေးနှုန်း၊ ဖွင့်ချိန်၊ ပို့ဆောင်ရေးနှင့် မြေပုံတည်နေရာတို့ကို ကြည့်နိုင်ပါသည်။ WhatsApp, Viber, LINE, ဖုန်း သို့မဟုတ် Facebook မှတစ်ဆင့် တိုက်ရိုက်မှာယူနိုင်ပါသည်။',
  },
  {
    id: 'save_follow_sync',
    num: '03',
    titleEn: 'Follow Favorite Kitchens & Save Dishes',
    titleMy: 'နှစ်သက်ရာဆိုင်များကို Follow နှင့် Save လုပ်ပါ',
    descEn:
      'Sign in as a customer to bookmark favorite dishes in Saved and follow kitchens for fresh updates in your Following feed.',
    descMy:
      'အသုံးပြုသူအကောင့်ဖြင့် ဝင်ရောက်ကာ ကြိုက်နှစ်သက်သော ဟင်းပွဲများကို Saved တွင် သိမ်းဆည်းနိုင်ပြီး ဆိုင်အသစ်တင်တိုင်း Following တွင် ကြည့်နိုင်ပါသည်။',
  },
  {
    id: 'help_and_install',
    num: '04',
    titleEn: 'BurMeal Help Assistant & App Install',
    titleMy: 'BurMeal Help လမ်းညွှန်နှင့် App ထည့်သွင်းခြင်း',
    descEn:
      'Ask BurMeal Help in English or Burmese for dish suggestions or budget picks anytime, and tap Install in the header to add BurMeal to your home screen.',
    descMy:
      'ဘတ်ဂျက် သို့မဟုတ် ဟင်းပွဲအကြံဉာဏ်များအတွက် BurMeal Help ကို အချိန်မရွေး မေးမြန်းနိုင်ပြီး Header ရှိ Install ခလုတ်ဖြင့် ဖုန်း/ကွန်ပျူတာတွင် App အဖြစ် ထည့်သွင်းနိုင်ပါသည်။',
  },
];

export interface VersionCheckResult {
  status: 'up-to-date' | 'update-available' | 'error';
  currentVersion: string;
  latestVersion: string;
  checkedAtIso: string;
  hasWaitingServiceWorker: boolean;
  messageEn: string;
  messageMy: string;
}

export interface ClearCacheResult {
  deletedCacheNames: string[];
  clearedLocalKeys: string[];
  clearedCount: number;
  messageEn: string;
  messageMy: string;
}

/**
 * Compares dot-separated semver strings (e.g. '2.4.1' > '2.4.0').
 */
export function compareSemver(a: string, b: string): number {
  const partsA = String(a || '0')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const partsB = String(b || '0')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(partsA.length, partsB.length, 3);
  for (let i = 0; i < len; i++) {
    const numA = partsA[i] ?? 0;
    const numB = partsB[i] ?? 0;
    if (numA > numB) return 1;
    if (numA < numB) return -1;
  }
  return 0;
}

export function buildVersionCheckResult(params: {
  currentVersion?: string;
  remoteVersion?: string | null;
  hasWaitingServiceWorker?: boolean;
  checkedAtIso?: string;
  errorMessage?: string;
}): VersionCheckResult {
  const currentVersion = params.currentVersion || BURMEAL_APP_VERSION;
  const checkedAtIso = params.checkedAtIso || new Date().toISOString();
  const hasWaitingServiceWorker = Boolean(params.hasWaitingServiceWorker);

  if (params.errorMessage && !hasWaitingServiceWorker && !params.remoteVersion) {
    return {
      status: 'error',
      currentVersion,
      latestVersion: currentVersion,
      checkedAtIso,
      hasWaitingServiceWorker: false,
      messageEn: `Version check offline — running v${currentVersion}.`,
      messageMy: `အင်တာနက်ချိတ်ဆက်မှုမရှိသဖြင့် လက်ရှိ v${currentVersion} ဖြင့် အသုံးပြုနေပါသည်။`,
    };
  }

  const latestVersion = params.remoteVersion || currentVersion;
  const isNewerRemote = compareSemver(latestVersion, currentVersion) > 0;

  if (hasWaitingServiceWorker || isNewerRemote) {
    return {
      status: 'update-available',
      currentVersion,
      latestVersion,
      checkedAtIso,
      hasWaitingServiceWorker,
      messageEn: isNewerRemote
        ? `Update v${latestVersion} is ready (currently v${currentVersion}). Reload to apply.`
        : `A new app update is ready for v${currentVersion}. Reload to apply.`,
      messageMy: isNewerRemote
        ? `ဗားရှင်းအသစ် v${latestVersion} အဆင်သင့်ဖြစ်နေပါပြီ (လက်ရှိ v${currentVersion})။ ပြန်လည်ဖွင့်၍ အပ်ဒိတ်လုပ်ပါ။`
        : `App အပ်ဒိတ်အသစ် အဆင်သင့်ဖြစ်နေပါပြီ။ ပြန်လည်ဖွင့်၍ အသုံးပြုပါ။`,
    };
  }

  return {
    status: 'up-to-date',
    currentVersion,
    latestVersion,
    checkedAtIso,
    hasWaitingServiceWorker: false,
    messageEn: `You are on the latest version (v${currentVersion}).`,
    messageMy: `နောက်ဆုံးထွက် ဗားရှင်း (v${currentVersion}) ကို အသုံးပြုနေပါသည်။`,
  };
}

export async function runLiveVersionCheck(): Promise<VersionCheckResult> {
  const checkedAtIso = new Date().toISOString();
  let hasWaitingServiceWorker = false;
  let remoteVersion: string | null = null;
  let errorMessage: string | undefined;

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration?.();
      if (registration) {
        if (registration.waiting) {
          hasWaitingServiceWorker = true;
        }
        try {
          await registration.update();
          if (registration.waiting || registration.installing) {
            hasWaitingServiceWorker = true;
          }
        } catch {
          // Ignore SW update check failure when offline or dev mode
        }
      }
    }
  } catch {
    // Ignore SW errors cleanly
  }

  try {
    if (typeof fetch === 'function') {
      const res = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as { version?: string } | null;
        if (data?.version && typeof data.version === 'string') {
          remoteVersion = data.version.trim();
        }
      }
    }
  } catch (err: any) {
    errorMessage = err?.message || 'Network unavailable';
  }

  return buildVersionCheckResult({
    currentVersion: BURMEAL_APP_VERSION,
    remoteVersion,
    hasWaitingServiceWorker,
    checkedAtIso,
    errorMessage,
  });
}

export async function clearAppCaches(deps?: {
  cacheStorage?: {
    keys: () => Promise<string[]>;
    delete: (name: string) => Promise<boolean>;
  } | null;
  localStorageRef?: { removeItem: (k: string) => void } | null;
  sessionStorageRef?: { removeItem: (k: string) => void } | null;
}): Promise<ClearCacheResult> {
  const cacheStorage =
    deps && 'cacheStorage' in deps
      ? deps.cacheStorage
      : typeof window !== 'undefined' && 'caches' in window
      ? window.caches
      : null;

  const localStorageRef =
    deps && 'localStorageRef' in deps
      ? deps.localStorageRef
      : typeof window !== 'undefined'
      ? window.localStorage
      : null;

  const sessionStorageRef =
    deps && 'sessionStorageRef' in deps
      ? deps.sessionStorageRef
      : typeof window !== 'undefined'
      ? window.sessionStorage
      : null;

  const deletedCacheNames: string[] = [];
  if (cacheStorage) {
    try {
      const keys = await cacheStorage.keys();
      for (const key of keys) {
        const deleted = await cacheStorage.delete(key);
        if (deleted) deletedCacheNames.push(key);
      }
    } catch {
      // Ignore cache API rejection
    }
  }

  const clearedLocalKeys: string[] = [];
  for (const key of TRANSIENT_CACHE_STORAGE_KEYS) {
    try {
      localStorageRef?.removeItem(key);
      sessionStorageRef?.removeItem(key);
      clearedLocalKeys.push(key);
    } catch {
      // Ignore storage access errors
    }
  }

  const clearedCount = deletedCacheNames.length + clearedLocalKeys.length;
  return {
    deletedCacheNames,
    clearedLocalKeys,
    clearedCount,
    messageEn:
      deletedCacheNames.length > 0
        ? `Cleared ${deletedCacheNames.length} app cache store(s) and refreshed local feed caches.`
        : 'Cleared local feed caches. Your sign-in and theme settings are kept intact.',
    messageMy:
      deletedCacheNames.length > 0
        ? `App cache (${deletedCacheNames.length}) ခုနှင့် ယာယီဒေတာများကို ရှင်းလင်းပြီးပါပြီ။`
        : 'ယာယီဒေတာများကို ရှင်းလင်းပြီးပါပြီ။ အကောင့်နှင့် ဆက်တင်များ မပျက်စီးပါ။',
  };
}
