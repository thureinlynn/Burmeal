import React, { useState } from 'react';
import {
  BookOpen,
  RefreshCw,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Download,
  RotateCw,
} from 'lucide-react';
import {
  BURMEAL_APP_VERSION,
  ClearCacheResult,
  VersionCheckResult,
  clearAppCaches,
  runLiveVersionCheck,
} from '../utils/appMaintenanceHelpers';

interface AppMaintenanceCardProps {
  lang: 'en' | 'my';
  onOpenIntroGuide: () => void;
  onCacheCleared?: () => void;
}

export const AppMaintenanceCard: React.FC<AppMaintenanceCardProps> = ({
  lang,
  onOpenIntroGuide,
  onCacheCleared,
}) => {
  const isMy = lang === 'my';
  const [isCheckingVersion, setIsCheckingVersion] = useState(false);
  const [versionResult, setVersionResult] = useState<VersionCheckResult | null>(null);

  const [isClearingCache, setIsClearingCache] = useState(false);
  const [cacheResult, setCacheResult] = useState<ClearCacheResult | null>(null);

  const handleVersionCheck = async () => {
    setIsCheckingVersion(true);
    try {
      const result = await runLiveVersionCheck();
      setVersionResult(result);
    } finally {
      setIsCheckingVersion(false);
    }
  };

  const handleClearCache = async () => {
    setIsClearingCache(true);
    try {
      const result = await clearAppCaches();
      setCacheResult(result);
      onCacheCleared?.();
    } finally {
      setIsClearingCache(false);
    }
  };

  const handleApplyUpdateReload = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration?.();
        if (reg?.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
    } catch {
      // Proceed to reload directly
    }
    window.location.reload();
  };

  const checkedTimeLabel = versionResult
    ? new Date(versionResult.checkedAtIso).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return (
    <div
      data-testid="settings-maintenance-card"
      className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 shadow-xs space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold font-display text-stone-900 dark:text-stone-100">
            {isMy ? 'App လမ်းညွှန်၊ ဗားရှင်းနှင့် Cache' : 'App Guide, Version Check & Cache'}
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            {isMy
              ? `လက်ရှိဗားရှင်း v${BURMEAL_APP_VERSION} · App အသစ်စစ်ဆေးခြင်းနှင့် ယာယီဖိုင်ရှင်းလင်းခြင်း`
              : `Installed v${BURMEAL_APP_VERSION} · Check for latest release, clear stale caches, or view intro guide.`}
          </p>
        </div>
        <span className="self-start sm:self-center text-[11px] font-bold px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-stone-200/80 dark:border-stone-700">
          v{BURMEAL_APP_VERSION}
        </span>
      </div>

      {/* Three Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button
          type="button"
          data-testid="settings-intro-guide-btn"
          onClick={onOpenIntroGuide}
          className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/35 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>{isMy ? 'Intro လမ်းညွှန်' : 'Intro Guide'}</span>
        </button>

        <button
          type="button"
          data-testid="settings-version-check-btn"
          onClick={handleVersionCheck}
          disabled={isCheckingVersion}
          className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:border-amber-400 hover:bg-amber-50/60 dark:hover:bg-stone-700/80 text-stone-800 dark:text-stone-100 text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw
            className={`w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 ${
              isCheckingVersion ? 'animate-spin' : ''
            }`}
          />
          <span>
            {isCheckingVersion
              ? isMy
                ? 'စစ်ဆေးနေသည်...'
                : 'Checking...'
              : isMy
              ? 'Version စစ်မည်'
              : 'Version Check'}
          </span>
        </button>

        <button
          type="button"
          data-testid="settings-clear-cache-btn"
          onClick={handleClearCache}
          disabled={isClearingCache}
          className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 hover:border-rose-300 dark:hover:border-rose-800 hover:bg-rose-50/60 dark:hover:bg-rose-950/30 text-stone-800 dark:text-stone-100 text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
        >
          <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          <span>
            {isClearingCache
              ? isMy
                ? 'ရှင်းလင်းနေသည်...'
                : 'Clearing...'
              : isMy
              ? 'Cache ရှင်းမည်'
              : 'Clear Cache'}
          </span>
        </button>
      </div>

      {/* Inline Feedback Banners */}
      {versionResult && (
        <div
          role="status"
          data-testid="settings-version-status"
          className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
            versionResult.status === 'up-to-date'
              ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200'
              : versionResult.status === 'update-available'
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800/70 text-amber-900 dark:text-amber-200'
              : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            {versionResult.status === 'up-to-date' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : versionResult.status === 'update-available' ? (
              <Download className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-stone-500 dark:text-stone-400 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <p className="font-semibold leading-snug">
                {isMy ? versionResult.messageMy : versionResult.messageEn}
              </p>
              {checkedTimeLabel && (
                <p className="text-[11px] opacity-75 mt-0.5">
                  {isMy ? `စစ်ဆေးချိန်: ${checkedTimeLabel}` : `Checked at ${checkedTimeLabel}`}
                </p>
              )}
            </div>
          </div>

          {versionResult.status === 'update-available' && (
            <button
              type="button"
              data-testid="settings-reload-update-btn"
              onClick={handleApplyUpdateReload}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>{isMy ? 'အပ်ဒိတ်တင်ရန် ပြန်ဖွင့်မည်' : 'Reload to Update'}</span>
            </button>
          )}
        </div>
      )}

      {cacheResult && (
        <div
          role="status"
          data-testid="settings-cache-status"
          className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
        >
          <div className="flex items-start gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <p className="font-semibold leading-snug">
              {isMy ? cacheResult.messageMy : cacheResult.messageEn}
            </p>
          </div>
          <button
            type="button"
            data-testid="settings-refresh-after-cache-btn"
            onClick={() => window.location.reload()}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>{isMy ? 'App ပြန်ဖွင့်မည်' : 'Refresh App'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
