import React, { useEffect, useState } from 'react';
import { WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getInstallInstructions } from '../utils/pwaHelpers';

interface PWAInstallBannerProps {
  isBlockedByOtherModal?: boolean;
}

export const PWAInstallBanner: React.FC<PWAInstallBannerProps> = ({
  isBlockedByOtherModal,
}) => {
  const { isInstalled, isDismissed, platform, install, dismiss } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  useEffect(() => {
    const handleOpenGuide = () => setShowGuideModal(true);
    window.addEventListener('burmeal:open-install-guide', handleOpenGuide);
    return () => {
      window.removeEventListener('burmeal:open-install-guide', handleOpenGuide);
    };
  }, []);

  const handleInstallClick = async () => {
    const res = await install();
    if (res === 'unavailable') {
      setShowGuideModal(true);
    }
  };

  const showBanner = !isInstalled && !isDismissed && !isBlockedByOtherModal;

  return (
    <>
      {showBanner && (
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
                Install BurMeal App for instant full-screen mobile access & offline support.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleInstallClick}
                className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-amber-50 text-amber-900 font-bold text-xs shadow-2xs transition-all active:scale-95 cursor-pointer"
              >
                Install App Now
              </button>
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

      {showGuideModal && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="pwa-install-guide-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/assets/aistudio/Gemini_Generated_Image_seoyymseoyymseoy_d7564f40.png"
                  alt="BurMeal App"
                  className="w-10 h-10 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 p-1 shrink-0 object-contain"
                />
                <div>
                  <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                    {getInstallInstructions(platform).title}
                  </h3>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                    {getInstallInstructions(platform).subtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => setShowGuideModal(false)}
                className="p-1 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-2 text-xs text-stone-700 dark:text-stone-300 bg-stone-50 dark:bg-stone-800/70 rounded-xl p-3.5 border border-stone-200/70 dark:border-stone-700/60">
              {getInstallInstructions(platform).steps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2 rounded-xl bg-stone-900 hover:bg-amber-600 dark:bg-stone-800 dark:text-stone-100 dark:border dark:border-stone-700 dark:hover:bg-amber-600 dark:hover:border-amber-600 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Got It
            </button>
          </div>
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
