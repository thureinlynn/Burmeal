import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, ExternalLink, Loader2, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallBannerProps {
  isBlockedByOtherModal?: boolean;
  isOnboardingModalOpen?: boolean;
}

export const PWAInstallBanner: React.FC<PWAInstallBannerProps> = ({
  isBlockedByOtherModal,
  isOnboardingModalOpen,
}) => {
  const {
    isInstallable,
    isInstalled,
    isDismissed,
    isInstalling,
    isInIframe,
    platform,
    topLevelInstallUrl,
    isDirectInstallSheetOpen,
    showIosSheet,
    installToastMessage,
    install,
    dismiss,
    closeDirectInstallSheet,
    closeIosSheet,
    dismissToast,
  } = usePWAInstall();

  const shouldRenderTopBanner =
    !isInstalled &&
    !isDismissed &&
    !isBlockedByOtherModal &&
    (isInstallable || isInIframe || platform === 'ios');

  const showTopLevelSheet =
    !isInstalled && !isOnboardingModalOpen && isDirectInstallSheetOpen;

  return (
    <>
      {shouldRenderTopBanner && (
        <div
          role="region"
          aria-label="PWA Install Alert"
          data-testid="pwa-install-alert"
          className="bg-gradient-to-r from-amber-600 via-amber-700 to-amber-800 text-white px-4 py-2.5 text-xs md:text-sm shadow-md transition-all sticky top-16 z-30"
        >
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2.5 text-center sm:text-left">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0 hidden sm:inline-block" />
              <span className="font-semibold tracking-tight">
                Install BurMeal App for one-tap mobile &amp; desktop access with offline speed.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {isInIframe && !isInstallable ? (
                <a
                  href={topLevelInstallUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="pwa-banner-install-link"
                  onClick={dismiss}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-amber-50 text-amber-900 font-bold text-xs shadow-2xs transition-all active:scale-95 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>Install App Now</span>
                  <ExternalLink className="w-3 h-3 opacity-70 shrink-0" />
                </a>
              ) : (
                <button
                  type="button"
                  disabled={isInstalling}
                  data-testid="pwa-banner-install-btn"
                  onClick={() => void install()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-amber-50 text-amber-900 font-bold text-xs shadow-2xs transition-all active:scale-95 cursor-pointer disabled:opacity-70"
                >
                  {isInstalling ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <Download className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{isInstalling ? 'Installing...' : 'Install App Now'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={dismiss}
                aria-label="Dismiss install alert"
                className="p-1 rounded-lg text-amber-200 hover:text-white hover:bg-amber-800/60 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* One-Click Standalone Installer Sheet (opened via ?pwa-install=1 from preview iframe) */}
      {showTopLevelSheet && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="pwa-direct-install-sheet"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-6 shadow-2xl space-y-5 relative">
            <button
              type="button"
              aria-label="Close app installer"
              onClick={closeDirectInstallSheet}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3.5 pr-6">
              <img
                src="/pwa-192x192.png"
                alt="BurMeal App Icon"
                className="w-14 h-14 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs shrink-0 object-cover"
              />
              <div>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isInstallable ? 'Native Installer Ready' : 'Standalone App'}</span>
                </span>
                <h3 className="text-lg font-bold font-display text-stone-900 dark:text-stone-100 leading-tight mt-0.5">
                  Install BurMeal App
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                  Full-screen app experience with instant launch &amp; offline caching.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={isInstalling}
                data-testid="pwa-direct-install-cta"
                onClick={() => void install()}
                className="w-full py-3 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm shadow-sm transition-all active:scale-98 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
              >
                {isInstalling ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Opening Native Installer...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Install BurMeal Now</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={closeDirectInstallSheet}
                className="w-full py-2 rounded-xl text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
              >
                Continue in Browser
              </button>
            </div>
          </div>
        </div>
      )}

      {/* iOS Safari Minimal Visual Add-to-Home Prompt (only on iPhone/iPad Safari) */}
      {showIosSheet && platform === 'ios' && !isInstalled && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="pwa-ios-install-sheet"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/apple-touch-icon.png"
                  alt="BurMeal iOS Icon"
                  className="w-11 h-11 rounded-xl border border-stone-200 dark:border-stone-700 shrink-0 object-cover"
                />
                <div>
                  <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                    Add BurMeal to iPhone
                  </h3>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    iOS Safari installs web apps via the Share icon
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close iOS prompt"
                onClick={closeIosSheet}
                className="p-1 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200/70 dark:border-stone-700/60 text-xs text-stone-700 dark:text-stone-200">
              <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Share className="w-4 h-4" />
              </div>
              <span>
                Tap Safari&apos;s <strong>Share</strong> icon, then tap{' '}
                <strong className="inline-flex items-center gap-1">
                  <Smartphone className="w-3.5 h-3.5 inline" /> Add to Home Screen
                </strong>
                .
              </span>
            </div>

            <button
              type="button"
              onClick={closeIosSheet}
              className="w-full py-2.5 rounded-xl bg-stone-900 hover:bg-amber-600 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Non-blocking status toast (never an instruction dialog) */}
      {installToastMessage && (
        <div
          role="status"
          data-testid="pwa-install-toast"
          className="fixed bottom-20 md:bottom-5 right-4 z-50 max-w-sm flex items-center gap-2.5 rounded-xl bg-stone-900 dark:bg-stone-800 text-white border border-stone-700 px-3.5 py-2.5 text-xs font-medium shadow-xl"
        >
          <Download className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="flex-1 leading-snug">{installToastMessage}</span>
          <button
            type="button"
            aria-label="Close notification"
            onClick={dismissToast}
            className="p-0.5 text-stone-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline Mode — Cached content shown.</span>
    </div>
  );
};
