import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowUpDown,
  ChevronRight,
  Clock,
  Coins,
  HelpCircle,
  ImagePlus,
  Layers,
  Leaf,
  Megaphone,
  MessageCircle,
  PencilLine,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  Truck,
  UtensilsCrossed,
} from 'lucide-react';
import {
  SHOP_ASSISTANT_GUIDE_CATEGORIES,
  SHOP_ASSISTANT_POWER_TIPS,
  SHOP_ASSISTANT_QUICK_STEPS,
  ShopGuideTabId,
} from '../utils/shopAssistantHelpers';
import {
  PUBLIC_HELP_GUIDE_CATEGORIES,
  PUBLIC_HELP_TIPS,
  PublicHelpGuideTabId,
} from '../utils/publicHelpHelpers';

interface ShopAssistantGuidePanelProps {
  shopName: string;
  isOpen: boolean;
  lang: 'en' | 'my';
  onSelectPrompt: (prompt: string) => void;
  onAttachPhoto: () => void;
  onCloseGuide?: () => void;
}

interface PublicHelpGuidePanelProps {
  lang: 'en' | 'my';
  dishCount: number;
  shopCount: number;
  onSelectPrompt: (prompt: string) => void;
  onCloseGuide?: () => void;
}

function getShopItemIcon(id: string) {
  switch (id) {
    case 'add_en':
      return UtensilsCrossed;
    case 'edit_item':
      return PencilLine;
    case 'bulk_update':
      return Layers;
    case 'safe_delete':
      return Trash2;
    case 'insights_en':
      return Activity;
    case 'hours_my':
      return Clock;
    case 'contacts_bio':
      return MessageCircle;
    case 'promo_en':
      return Megaphone;
    case 'daily_special':
      return Sparkles;
    case 'weekend_push':
      return ArrowUpDown;
    default:
      return HelpCircle;
  }
}

function getShopTipIcon(id: string) {
  switch (id) {
    case 'tip_photo':
      return ImagePlus;
    case 'tip_numerals':
      return Coins;
    case 'tip_batch':
      return Layers;
    case 'tip_confirm':
      return ShieldCheck;
    default:
      return Sparkles;
  }
}

function getPublicItemIcon(id: string) {
  switch (id) {
    case 'find_mohinga_my':
      return Search;
    case 'budget_en':
      return Coins;
    case 'find_veg_en':
      return Leaf;
    case 'delivery_en':
      return Truck;
    case 'open_shop_my':
      return Store;
    case 'menu_types_my':
      return Layers;
    case 'one_day_special_en':
      return Sparkles;
    case 'order_contact_my':
      return MessageCircle;
    default:
      return HelpCircle;
  }
}

function getPublicTipIcon(id: string) {
  switch (id) {
    case 'help_tip_craving':
      return Search;
    case 'help_tip_save':
      return MessageCircle;
    case 'help_tip_dietary':
      return ShieldCheck;
    default:
      return HelpCircle;
  }
}

interface PromptLangToggleProps {
  value: 'en' | 'my';
  onChange: (next: 'en' | 'my') => void;
}

const PromptLangToggle: React.FC<PromptLangToggleProps> = ({ value, onChange }) => (
  <div
    role="group"
    aria-label="Prompt language"
    className="inline-flex items-center p-0.5 rounded-lg bg-stone-200/70 dark:bg-stone-800 shrink-0"
  >
    <button
      type="button"
      onClick={() => onChange('en')}
      aria-pressed={value === 'en'}
      data-testid="guide-lang-en"
      className={`min-h-[40px] min-w-[44px] px-2.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1A21] dark:focus-visible:ring-rose-400 ${
        value === 'en'
          ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
          : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
      }`}
    >
      EN
    </button>
    <button
      type="button"
      onClick={() => onChange('my')}
      aria-pressed={value === 'my'}
      data-testid="guide-lang-my"
      className={`min-h-[40px] min-w-[44px] px-2.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1A21] dark:focus-visible:ring-rose-400 ${
        value === 'my'
          ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
          : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
      }`}
    >
      မြန်မာ
    </button>
  </div>
);

export const ShopAssistantGuidePanel: React.FC<ShopAssistantGuidePanelProps> = ({
  shopName,
  isOpen,
  lang,
  onSelectPrompt,
  onAttachPhoto,
  onCloseGuide,
}) => {
  const [activeTab, setActiveTab] = useState<ShopGuideTabId>('menu');
  const [guideLang, setGuideLang] = useState<'en' | 'my'>(lang);

  useEffect(() => {
    setGuideLang(lang);
  }, [lang]);

  const isMy = guideLang === 'my';
  const activeCategory = SHOP_ASSISTANT_GUIDE_CATEGORIES.find((cat) => cat.id === activeTab);

  const tabs: Array<{ id: ShopGuideTabId; label: string }> = [
    ...SHOP_ASSISTANT_GUIDE_CATEGORIES.map((cat) => ({
      id: cat.id,
      label: isMy ? cat.labelMy : cat.labelEn,
    })),
    { id: 'tips', label: isMy ? 'အကြံပြု' : 'Tips' },
  ];

  return (
    <div className="space-y-4 py-1" data-testid="shop-assistant-guide">
      {onCloseGuide && (
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onCloseGuide}
            data-testid="shop-guide-back-btn"
            className="inline-flex items-center gap-1.5 min-h-[44px] pr-2 text-xs font-semibold text-[#7A1A21] dark:text-rose-300 hover:underline cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1A21] rounded-md"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>{isMy ? 'စကားပြောခန်းသို့ ပြန်သွားမည်' : 'Back to chat'}</span>
          </button>
        </div>
      )}

      {/* Editorial Welcome Header — directly on neutral canvas for calm depth */}
      <div className="space-y-3 px-0.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold tracking-tight text-stone-900 dark:text-stone-100 text-balance truncate">
              {isMy ? `မင်္ဂလာပါ ${shopName}` : `Welcome, ${shopName}`}
            </h3>
            <PromptLangToggle value={guideLang} onChange={setGuideLang} />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-stone-500 dark:text-stone-400">
            <span>{isOpen ? (isMy ? 'ဆိုင်ဖွင့်ထားသည်' : 'Open now') : isMy ? 'ဆိုင်ပိတ်ထားသည်' : 'Closed'}</span>
            <span aria-hidden="true">·</span>
            <span>{isMy ? 'မီနူး၊ ပုံနဲ့ ဆိုင်စီမံခန့်ခွဲရေး' : 'Menus, photos & profile'}</span>
          </div>
          <p className="text-xs leading-relaxed text-stone-600 dark:text-stone-400 pt-0.5">
            {isMy
              ? 'ဓာတ်ပုံပို့ပြီး မီနူးအသစ်ထည့်ခြင်း၊ ဈေးနှုန်းပြင်ခြင်း၊ ကြော်ငြာစာရေးခြင်းတို့ကို မြန်မာ/အင်္ဂလိပ်လို တိုက်ရိုက်ခိုင်းနိုင်ပါသည်။'
              : 'Update dishes, attach photos, adjust prices in bulk, or draft bilingual promo captions using everyday language.'}
          </p>
        </div>

        {/* Single primary focal action: Photo-first dish upload */}
        <button
          type="button"
          onClick={onAttachPhoto}
          data-testid="shop-guide-attach-photo-btn"
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#7A1A21] hover:bg-[#5F1319] active:scale-[0.99] text-white text-xs font-semibold transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#7A1A21] dark:focus-visible:ring-offset-stone-950"
        >
          <ImagePlus className="w-4 h-4 shrink-0" />
          <span>{isMy ? 'ဟင်းဓာတ်ပုံတင်ပြီး မီနူးထည့်မယ်' : 'Attach a dish photo'}</span>
        </button>
      </div>

      {/* Segmented Category Filter Tabs */}
      <div
        role="tablist"
        aria-label={isMy ? 'အကူအညီ အမျိုးအစားများ' : 'Assistant categories'}
        className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-stone-200/70 dark:bg-stone-800/90"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={isActive}
              data-testid={`shop-guide-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap truncate cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1A21] dark:focus-visible:ring-rose-400 ${
                isActive
                  ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content — single-elevation container with hairline row dividers */}
      {activeCategory ? (
        <div
          role="tabpanel"
          className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 divide-y divide-stone-100 dark:divide-stone-800 overflow-hidden"
        >
          {activeCategory.items.map((item) => {
            const Icon = getShopItemIcon(item.id);
            const label = isMy ? item.labelMy : item.labelEn;
            const hint = isMy ? item.hintMy : item.hintEn;
            const prompt = isMy ? item.promptMy : item.promptEn;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`assistant-quick-${item.id}`}
                onClick={() => onSelectPrompt(prompt)}
                className="w-full min-h-[58px] px-3.5 py-3 flex items-center gap-3 text-left hover:bg-stone-50 dark:hover:bg-stone-800/70 active:bg-stone-100 dark:active:bg-stone-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7A1A21] dark:focus-visible:ring-rose-400"
              >
                <div className="w-9 h-9 rounded-full bg-stone-100 dark:bg-stone-800 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[#7A1A21] dark:text-rose-300" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                    {label}
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                    {hint}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-stone-400 dark:text-stone-500 shrink-0" />
              </button>
            );
          })}
        </div>
      ) : (
        <div
          role="tabpanel"
          className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 divide-y divide-stone-100 dark:divide-stone-800 overflow-hidden"
        >
          {SHOP_ASSISTANT_POWER_TIPS.map((tip) => {
            const Icon = getShopTipIcon(tip.id);
            return (
              <div key={tip.id} className="px-3.5 py-3 flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-stone-100 dark:bg-stone-800 flex items-center justify-center shrink-0 mt-0.5">
                  <Icon className="w-4 h-4 text-[#7A1A21] dark:text-rose-300" />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                    {isMy ? tip.titleMy : tip.titleEn}
                  </div>
                  <p className="text-[11px] leading-relaxed text-stone-600 dark:text-stone-400">
                    {isMy ? tip.bodyMy : tip.bodyEn}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Editorial 3-Step Quick Start — below tabs for effortless discovery */}
      <div className="pt-1 space-y-2">
        <div className="px-0.5 flex items-center justify-between text-xs font-semibold text-stone-700 dark:text-stone-300">
          <span>{isMy ? 'အမြန်စတင်နည်း' : 'How it works'}</span>
          <span className="text-[11px] font-normal text-stone-500 dark:text-stone-400 tabular-nums">
            {isMy ? 'အဆင့် ၃ ဆင့်' : '3 steps'}
          </span>
        </div>
        <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 divide-y divide-stone-100 dark:divide-stone-800">
          {SHOP_ASSISTANT_QUICK_STEPS.map((step) => (
            <div key={step.num} className="px-3.5 py-3 flex items-start gap-3">
              <span className="font-display text-xs font-semibold text-[#7A1A21] dark:text-rose-300 tabular-nums pt-0.5 shrink-0 w-5">
                {step.num}.
              </span>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                  {isMy ? step.titleMy : step.titleEn}
                </div>
                <p className="text-[11px] leading-relaxed text-stone-500 dark:text-stone-400">
                  {isMy ? step.descMy : step.descEn}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const PublicHelpGuidePanel: React.FC<PublicHelpGuidePanelProps> = ({
  lang,
  dishCount,
  shopCount,
  onSelectPrompt,
  onCloseGuide,
}) => {
  const [activeTab, setActiveTab] = useState<PublicHelpGuideTabId>('discover');
  const [guideLang, setGuideLang] = useState<'en' | 'my'>(lang);

  useEffect(() => {
    setGuideLang(lang);
  }, [lang]);

  const isMy = guideLang === 'my';
  const activeCategory = PUBLIC_HELP_GUIDE_CATEGORIES.find((cat) => cat.id === activeTab);
  const hasLiveCatalog = dishCount > 0 || shopCount > 0;

  const tabs: Array<{ id: PublicHelpGuideTabId; label: string }> = [
    ...PUBLIC_HELP_GUIDE_CATEGORIES.map((cat) => ({
      id: cat.id,
      label: isMy ? cat.labelMy : cat.labelEn,
    })),
    { id: 'tips', label: isMy ? 'အကြံပြု' : 'Tips' },
  ];

  return (
    <div className="space-y-4 py-1" data-testid="public-help-guide">
      {onCloseGuide && (
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onCloseGuide}
            data-testid="public-guide-back-btn"
            className="inline-flex items-center gap-1.5 min-h-[44px] pr-2 text-xs font-semibold text-[#7A1A21] dark:text-rose-300 hover:underline cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1A21] rounded-md"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>{isMy ? 'စကားပြောခန်းသို့ ပြန်သွားမည်' : 'Back to chat'}</span>
          </button>
        </div>
      )}

      {/* Editorial Welcome Header — clean unboxed metadata */}
      <div className="space-y-1.5 px-0.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-semibold tracking-tight text-stone-900 dark:text-stone-100 text-balance">
            {isMy ? 'ဘာရှာပေးရမလဲ?' : 'Find dishes & quick answers'}
          </h3>
          <PromptLangToggle value={guideLang} onChange={setGuideLang} />
        </div>

        {hasLiveCatalog && (
          <div
            data-testid="public-help-catalog-meta"
            className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-stone-500 dark:text-stone-400 tabular-nums"
          >
            <span>{isMy ? 'တိုက်ရိုက်ရှာဖွေမှု' : 'Live catalog'}</span>
            {dishCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{isMy ? `ဟင်းလျာ ${dishCount} ခု` : `${dishCount} dishes`}</span>
              </>
            )}
            {shopCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{isMy ? `ဆိုင် ${shopCount} ဆိုင်` : `${shopCount} shops`}</span>
              </>
            )}
          </div>
        )}

        <p className="text-xs leading-relaxed text-stone-600 dark:text-stone-400">
          {isMy
            ? 'စားချင်သည့်ဟင်းလျာ၊ ဈေးနှုန်း၊ ဟာလာလ်/သက်သတ်လွတ် သို့မဟုတ် ဆိုင်ဖွင့်နည်းနှင့် မီနူးတင်နည်းများကို မြန်မာ/အင်္ဂလိပ်လို မေးမြန်းနိုင်ပါသည်။'
            : 'Ask by craving, budget, Halal or Vegetarian tags, and delivery options — or learn how to open a shop and post menus.'}
        </p>
      </div>

      {/* Segmented Category Tabs */}
      <div
        role="tablist"
        aria-label={isMy ? 'လမ်းညွှန် အမျိုးအစားများ' : 'Help categories'}
        className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-stone-200/70 dark:bg-stone-800/90"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={isActive}
              data-testid={`public-guide-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap truncate cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1A21] dark:focus-visible:ring-rose-400 ${
                isActive
                  ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Prompt Rows or Scannable Tips */}
      {activeCategory ? (
        <div
          role="tabpanel"
          className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 divide-y divide-stone-100 dark:divide-stone-800 overflow-hidden"
        >
          {activeCategory.items.map((item) => {
            const Icon = getPublicItemIcon(item.id);
            const label = isMy ? item.labelMy : item.labelEn;
            const hint = isMy ? item.hintMy : item.hintEn;
            const prompt = isMy ? item.promptMy : item.promptEn;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`help-chip-${item.id}`}
                onClick={() => onSelectPrompt(prompt)}
                className="w-full min-h-[58px] px-3.5 py-3 flex items-center gap-3 text-left hover:bg-stone-50 dark:hover:bg-stone-800/70 active:bg-stone-100 dark:active:bg-stone-800 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7A1A21] dark:focus-visible:ring-rose-400"
              >
                <div className="w-9 h-9 rounded-full bg-stone-100 dark:bg-stone-800 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[#7A1A21] dark:text-rose-300" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                    {label}
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                    {hint}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-stone-400 dark:text-stone-500 shrink-0" />
              </button>
            );
          })}
        </div>
      ) : (
        <div
          role="tabpanel"
          className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 divide-y divide-stone-100 dark:divide-stone-800 overflow-hidden"
        >
          {PUBLIC_HELP_TIPS.map((tip) => {
            const Icon = getPublicTipIcon(tip.id);
            return (
              <div key={tip.id} className="px-3.5 py-3 flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-stone-100 dark:bg-stone-800 flex items-center justify-center shrink-0 mt-0.5">
                  <Icon className="w-4 h-4 text-[#7A1A21] dark:text-rose-300" />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                    {isMy ? tip.titleMy : tip.titleEn}
                  </div>
                  <p className="text-[11px] leading-relaxed text-stone-600 dark:text-stone-400">
                    {isMy ? tip.bodyMy : tip.bodyEn}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Subtle inline dietary note when browsing prompts */}
      {activeCategory && (
        <p className="px-1 text-[11px] leading-relaxed text-stone-500 dark:text-stone-400">
          {isMy
            ? 'မှတ်ချက် — ဓာတ်မတည့်မှု၊ ပါဝင်ပစ္စည်းနဲ့ ဆိုင်ဖွင့်ချိန်ကို မှာယူမီ ဆိုင်ထံ တိုက်ရိုက်အတည်ပြုပေးပါ။'
            : 'Prices and dietary tags reflect shop listings — always confirm allergens and availability directly with the shop.'}
        </p>
      )}
    </div>
  );
};
