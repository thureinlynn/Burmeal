import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  ChevronRight,
  Circle,
  LayoutDashboard,
  MapPin,
  Megaphone,
  Store,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { DailySpecialPost, MenuItem, Shop } from '../types';
import {
  SHOP_OWNER_TUTORIAL_STEPS,
  ShopDashboardTabId,
  TutorialActionTarget,
  clampTutorialStepIndex,
  computeShopOwnerSetupChecklist,
} from '../utils/shopOwnerTutorialHelpers';

interface ShopOwnerTutorialModalProps {
  isOpen: boolean;
  shop: Shop;
  menuItems: MenuItem[];
  dailySpecialPosts: DailySpecialPost[];
  initialLang: 'en' | 'my';
  initialStep?: number;
  onStepChange?: (stepIndex: number) => void;
  onSkip: () => void;
  onComplete: () => void;
  onActionJump: (target: TutorialActionTarget, currentStep: number) => void;
  onChecklistNavigate: (tab: ShopDashboardTabId, currentStep: number) => void;
}

function getStepIcon(stepId: string) {
  switch (stepId) {
    case 'dashboard_controls':
      return LayoutDashboard;
    case 'menus_and_limits':
      return UtensilsCrossed;
    case 'daily_specials_and_feed':
      return Megaphone;
    case 'shop_info_and_direct_orders':
      return MapPin;
    case 'burmeal_help_copilot':
      return Bot;
    default:
      return BookOpen;
  }
}

export const ShopOwnerTutorialModal: React.FC<ShopOwnerTutorialModalProps> = ({
  isOpen,
  shop,
  menuItems,
  dailySpecialPosts,
  initialLang,
  initialStep = 0,
  onStepChange,
  onSkip,
  onComplete,
  onActionJump,
  onChecklistNavigate,
}) => {
  const [stepIndex, setStepIndex] = useState<number>(() => clampTutorialStepIndex(initialStep));
  const [guideLang, setGuideLang] = useState<'en' | 'my'>(initialLang);

  useEffect(() => {
    setGuideLang(initialLang);
  }, [initialLang]);

  useEffect(() => {
    if (isOpen) {
      setStepIndex(clampTutorialStepIndex(initialStep));
    }
  }, [isOpen, initialStep]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSkip();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onSkip]);

  if (!isOpen) return null;

  const isMy = guideLang === 'my';
  const totalSteps = SHOP_OWNER_TUTORIAL_STEPS.length;
  const activeStep = SHOP_OWNER_TUTORIAL_STEPS[stepIndex] || SHOP_OWNER_TUTORIAL_STEPS[0];
  const StepIcon = getStepIcon(activeStep.id);
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === totalSteps - 1;

  const checklist = computeShopOwnerSetupChecklist(shop, menuItems, dailySpecialPosts);
  const completedCount = checklist.filter((item) => item.done).length;

  const selectStep = (nextIdx: number) => {
    const clamped = clampTutorialStepIndex(nextIdx, totalSteps);
    setStepIndex(clamped);
    onStepChange?.(clamped);
  };

  const title = isMy ? activeStep.titleMy : activeStep.titleEn;
  const summary = isMy ? activeStep.summaryMy : activeStep.summaryEn;
  const highlights = isMy ? activeStep.highlightsMy : activeStep.highlightsEn;
  const actionLabel = isMy ? activeStep.actionLabelMy : activeStep.actionLabelEn;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shop-owner-tutorial-title"
      data-testid="shop-owner-tutorial-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-stone-950/70"
    >
      <div className="w-full sm:max-w-3xl max-h-[92dvh] bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden text-stone-900 dark:text-stone-100">
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 pt-4 pb-3.5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/70 dark:border-amber-800/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="shop-owner-tutorial-title"
                className="font-display text-base sm:text-lg font-bold tracking-tight text-stone-900 dark:text-stone-100 truncate"
              >
                {isMy ? 'ဆိုင်ပိုင်ရှင် လမ်းညွှန်' : 'Shop Owner Guide'}
              </h2>
              <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400 truncate tabular-nums">
                <span className="truncate">{shop.name}</span>
                <span aria-hidden="true">·</span>
                <span className="shrink-0">
                  {isMy ? `အဆင့် ${activeStep.num} / 0${totalSteps}` : `Step ${activeStep.num} of 0${totalSteps}`}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Language Switcher */}
            <div
              role="group"
              aria-label="Guide language"
              className="inline-flex items-center p-0.5 rounded-lg bg-stone-100 dark:bg-stone-800 border border-stone-200/80 dark:border-stone-700"
            >
              <button
                type="button"
                onClick={() => setGuideLang('en')}
                aria-pressed={guideLang === 'en'}
                data-testid="tutorial-lang-en"
                className={`min-h-[44px] min-w-[44px] px-2.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  guideLang === 'en'
                    ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setGuideLang('my')}
                aria-pressed={guideLang === 'my'}
                data-testid="tutorial-lang-my"
                className={`min-h-[44px] min-w-[48px] px-2.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  guideLang === 'my'
                    ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                မြန်မာ
              </button>
            </div>

            <button
              type="button"
              onClick={onSkip}
              data-testid="tutorial-header-close-btn"
              aria-label={isMy ? 'လမ်းညွှန်ပိတ်မည်' : 'Close tutorial'}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-stone-500 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-900 dark:hover:text-stone-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Interactive Chapter Step Selector */}
        <div className="px-4 sm:px-6 py-2.5 bg-stone-50 dark:bg-stone-950/50 border-b border-stone-200 dark:border-stone-800 shrink-0">
          <div
            role="tablist"
            aria-label={isMy ? 'လမ်းညွှန် အပိုင်းများ' : 'Tutorial chapters'}
            className="grid grid-cols-5 gap-1.5"
          >
            {SHOP_OWNER_TUTORIAL_STEPS.map((step, idx) => {
              const active = idx === stepIndex;
              const visited = idx < stepIndex;
              return (
                <button
                  key={step.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  data-testid={`tutorial-step-tab-${idx}`}
                  onClick={() => selectStep(idx)}
                  className={`min-h-[44px] px-2 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
                    active
                      ? 'bg-[#7A1A21] text-white shadow-xs'
                      : visited
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/50'
                      : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-400 border border-stone-200 dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700'
                  }`}
                >
                  <span className="tabular-nums">{step.num}</span>
                  <span className="hidden md:inline truncate">
                    {idx === 0
                      ? isMy
                        ? 'စတင်ရန်'
                        : 'Status'
                      : idx === 1
                      ? isMy
                        ? 'မီနူး'
                        : 'Menus'
                      : idx === 2
                      ? isMy
                        ? 'အထူး'
                        : 'Specials'
                      : idx === 3
                      ? isMy
                        ? 'ဆက်သွယ်ရန်'
                        : 'Orders'
                      : 'BurMeal Help'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Primary Chapter Walkthrough Column */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#7A1A21]/10 dark:bg-rose-950/50 text-[#7A1A21] dark:text-rose-300 flex items-center justify-center shrink-0 mt-0.5">
                  <StepIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <h3 className="font-display text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100 leading-snug text-balance">
                    {title}
                  </h3>
                  <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                    {summary}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-800 divide-y divide-stone-200/80 dark:divide-stone-800">
                {highlights.map((line, i) => (
                  <div key={i} className="px-4 py-3 flex items-start gap-3">
                    <span className="font-display text-xs font-bold text-[#7A1A21] dark:text-rose-300 tabular-nums pt-0.5 shrink-0">
                      0{i + 1}.
                    </span>
                    <p className="text-xs sm:text-[13px] leading-relaxed text-stone-700 dark:text-stone-200">
                      {line}
                    </p>
                  </div>
                ))}
              </div>

              {/* Contextual Jump Action for This Step */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  data-testid="tutorial-step-action-btn"
                  onClick={() => onActionJump(activeStep.actionTarget, stepIndex)}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-[0.99] text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap"
                >
                  <span>{actionLabel}</span>
                  <ChevronRight className="w-4 h-4 shrink-0" />
                </button>

                <span className="text-[11px] text-stone-500 dark:text-stone-400">
                  {shop.status === 'PENDING'
                    ? isMy
                      ? 'ဆိုင်အခြေအနေ: စိစစ်နေဆဲ'
                      : 'Shop status: Pending review'
                    : shop.status === 'APPROVED'
                    ? isMy
                      ? 'ဆိုင်အခြေအနေ: အတည်ပြုပြီး'
                      : 'Shop status: Approved'
                    : isMy
                    ? 'ဆိုင်အခြေအနေ: စစ်ဆေးရန်လို'
                    : 'Shop status: Needs attention'}
                </span>
              </div>
            </div>

            {/* Secondary Live Shop Readiness Checklist */}
            <aside className="lg:col-span-5 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100">
                    {isMy ? 'သင့်ဆိုင် အဆင်သင့်ဖြစ်မှု' : 'Your Store Readiness'}
                  </h4>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    {isMy ? 'နှိပ်ပြီး တိုက်ရိုက်ဖြည့်နိုင်ပါသည်' : 'Tap any step to open it directly'}
                  </p>
                </div>
                <span className="text-xs font-semibold text-stone-600 dark:text-stone-300 tabular-nums shrink-0">
                  {completedCount}/{checklist.length}
                </span>
              </div>

              <div className="divide-y divide-stone-100 dark:divide-stone-800">
                {checklist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`tutorial-checklist-${item.id}`}
                    onClick={() => onChecklistNavigate(item.targetTab, stepIndex)}
                    className="w-full min-h-[48px] px-4 py-2.5 flex items-center gap-3 text-left hover:bg-stone-50 dark:hover:bg-stone-800/70 transition-colors cursor-pointer"
                  >
                    {item.done ? (
                      <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3" />
                      </span>
                    ) : (
                      <Circle className="w-5 h-5 text-stone-300 dark:text-stone-600 shrink-0" />
                    )}
                    <span
                      className={`text-xs flex-1 min-w-0 leading-snug ${
                        item.done
                          ? 'text-stone-500 dark:text-stone-400 line-through'
                          : 'font-medium text-stone-800 dark:text-stone-200'
                      }`}
                    >
                      {isMy ? item.labelMy : item.labelEn}
                    </span>
                    <ChevronRight className="w-4 h-4 text-stone-400 dark:text-stone-500 shrink-0" />
                  </button>
                ))}
              </div>
            </aside>
          </div>
        </div>

        {/* Footer Controls: Skip Anytime + Back / Next */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-stone-200 dark:border-stone-800 bg-stone-50/90 dark:bg-stone-950/70 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onSkip}
            data-testid="tutorial-skip-btn"
            className="min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-semibold text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 rounded-xl hover:bg-stone-200/70 dark:hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            {isMy ? 'လမ်းညွှန် ကျော်သွားမည်' : 'Skip guide'}
          </button>

          <div className="flex items-center gap-2 ml-auto">
            {!isFirstStep && (
              <button
                type="button"
                onClick={() => selectStep(stepIndex - 1)}
                data-testid="tutorial-prev-btn"
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs sm:text-sm font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>{isMy ? 'နောက်သို့' : 'Back'}</span>
              </button>
            )}

            {!isLastStep ? (
              <button
                type="button"
                onClick={() => selectStep(stepIndex + 1)}
                data-testid="tutorial-next-btn"
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#7A1A21] hover:bg-[#5F1319] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{isMy ? 'ရှေ့ဆက်မည်' : 'Next step'}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onComplete}
                data-testid="tutorial-finish-btn"
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#7A1A21] hover:bg-[#5F1319] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>{isMy ? 'လမ်းညွှန် ပြီးဆုံးပြီ' : 'Done'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
