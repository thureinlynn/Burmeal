import React, { useEffect, useState } from 'react';
import {
  X,
  MapPin,
  MessageCircle,
  Bookmark,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Check,
  Compass,
} from 'lucide-react';
import { BURMEAL_APP_VERSION, INTRO_GUIDE_STEPS } from '../utils/appMaintenanceHelpers';

interface IntroGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialLang?: 'en' | 'my';
  onOpenLocationPicker?: () => void;
}

const STEP_ICONS = [MapPin, MessageCircle, Bookmark, Sparkles];

export const IntroGuideModal: React.FC<IntroGuideModalProps> = ({
  isOpen,
  onClose,
  initialLang = 'en',
  onOpenLocationPicker,
}) => {
  const [guideLang, setGuideLang] = useState<'en' | 'my'>(initialLang);
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    setGuideLang(initialLang);
  }, [initialLang]);

  useEffect(() => {
    if (!isOpen) return;
    setStepIdx(0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isMy = guideLang === 'my';
  const totalSteps = INTRO_GUIDE_STEPS.length;
  const activeStep = INTRO_GUIDE_STEPS[stepIdx] || INTRO_GUIDE_STEPS[0];
  const StepIcon = STEP_ICONS[stepIdx] || Compass;

  const handleNext = () => {
    if (stepIdx < totalSteps - 1) {
      setStepIdx((prev) => prev + 1);
    } else {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-stone-950/70 animate-modal-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="intro-guide-modal-title"
      data-testid="intro-guide-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-2xl overflow-hidden animate-modal-card-in">
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between gap-3 bg-stone-50/70 dark:bg-stone-950/50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/70 flex items-center justify-center shrink-0">
              <Compass className="w-4.5 h-4.5 text-amber-700 dark:text-amber-400" />
            </div>
            <div className="min-w-0">
              <h2
                id="intro-guide-modal-title"
                className="text-sm sm:text-base font-bold font-display text-stone-900 dark:text-stone-100 truncate"
              >
                {isMy ? 'BurMeal အသုံးပြုနည်း လမ်းညွှန်' : 'Welcome to BurMeal — Intro Guide'}
              </h2>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                {isMy
                  ? `အဆင့် ${stepIdx + 1} / ${totalSteps} · v${BURMEAL_APP_VERSION}`
                  : `Step ${stepIdx + 1} of ${totalSteps} · v${BURMEAL_APP_VERSION}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 p-0.5">
              <button
                type="button"
                data-testid="intro-guide-lang-en"
                onClick={() => setGuideLang('en')}
                className={`px-2.5 py-1.5 text-[11px] font-bold rounded-lg transition-colors cursor-pointer ${
                  guideLang === 'en'
                    ? 'bg-amber-600 text-white'
                    : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                data-testid="intro-guide-lang-my"
                onClick={() => setGuideLang('my')}
                className={`px-2.5 py-1.5 text-[11px] font-bold rounded-lg transition-colors cursor-pointer ${
                  guideLang === 'my'
                    ? 'bg-amber-600 text-white'
                    : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700'
                }`}
              >
                မြန်မာ
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              data-testid="intro-guide-close-btn"
              aria-label={isMy ? 'ပိတ်မည်' : 'Close intro guide'}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        {/* Step Indicator Row */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-4 gap-2" role="tablist" aria-label="Intro guide chapters">
            {INTRO_GUIDE_STEPS.map((step, idx) => {
              const isCurrent = idx === stepIdx;
              const isVisited = idx < stepIdx;
              return (
                <button
                  key={step.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  data-testid={`intro-guide-tab-${idx}`}
                  onClick={() => setStepIdx(idx)}
                  className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-900 dark:text-amber-200 font-bold'
                      : isVisited
                      ? 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 font-semibold'
                      : 'bg-white dark:bg-stone-900 border-stone-200/80 dark:border-stone-800 text-stone-500 dark:text-stone-400 hover:border-amber-300'
                  }`}
                >
                  <span className="block text-[10px] uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    {step.num}
                  </span>
                  <span className="block text-[11px] truncate">
                    {isMy ? step.titleMy : step.titleEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body Content */}
        <div className="p-5 space-y-4">
          <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/40 p-5 space-y-3">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <StepIcon className="w-5 h-5" />
              </div>
              <div className="space-y-1.5 min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  {isMy ? `အခန်း ${activeStep.num}` : `Chapter ${activeStep.num}`}
                </p>
                <h3 className="text-base sm:text-lg font-bold font-display text-stone-900 dark:text-stone-100 leading-snug">
                  {isMy ? activeStep.titleMy : activeStep.titleEn}
                </h3>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
              {isMy ? activeStep.descMy : activeStep.descEn}
            </p>
          </div>

          {stepIdx === 0 && onOpenLocationPicker && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLocationPicker();
              }}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/35 hover:bg-amber-100 dark:hover:bg-amber-900/45 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>{isMy ? 'ဒေသ / မြို့ ရွေးချယ်မှု ဖွင့်မည်' : 'Open Region & City Picker'}</span>
            </button>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-stone-100 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-950/35 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            data-testid="intro-guide-skip-btn"
            className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
          >
            {isMy ? 'ပိတ်မည်' : 'Skip'}
          </button>

          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((prev) => Math.max(0, prev - 1))}
                data-testid="intro-guide-prev-btn"
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-xs font-bold text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-700 flex items-center gap-1 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>{isMy ? 'နောက်သို့' : 'Back'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleNext}
              data-testid="intro-guide-next-btn"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              {stepIdx < totalSteps - 1 ? (
                <>
                  <span>{isMy ? 'ရှေ့သို့' : 'Next'}</span>
                  <ChevronRight className="w-4 h-4" />
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{isMy ? 'ပြီးပါပြီ' : 'Done'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
