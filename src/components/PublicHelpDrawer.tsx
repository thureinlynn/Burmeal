import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  ExternalLink,
  Heart,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  RotateCcw,
  Send,
  Store,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { AnimatedBotButton } from './AnimatedBotButton';
import { buildContactLinks, formatPrice } from '../utils/filter';
import { getShopServiceBadgeLabel, normalizeShopServiceBadges } from '../utils/shopServiceBadges';
import {
  PUBLIC_HELP_MAX_MESSAGE_LEN,
  PUBLIC_HELP_STARTER_CHIPS,
  PublicDishSuggestion,
  PublicHelpHistoryMessage,
  PublicHelpSuggestions,
  PublicShopSuggestion,
  buildLocalHelpFallback,
} from '../utils/publicHelpHelpers';

interface HelpChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestions?: PublicHelpSuggestions;
  isError?: boolean;
  isFallback?: boolean;
  fallbackReason?: string;
  retryText?: string;
}

interface PublicHelpDrawerProps {
  onSelectShop?: (shopId: string) => void;
  onSelectItemById?: (item: PublicDishSuggestion) => void;
  onToggleSaveItem?: (item: PublicDishSuggestion) => void;
  savedItemIds?: Set<string>;
  catalogDishes?: PublicDishSuggestion[];
  catalogShops?: PublicShopSuggestion[];
}

function renderInlineFormatted(text: string): React.ReactNode {
  const segments = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
  return segments.map((seg, idx) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return (
        <strong key={idx} className="font-semibold">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    if (seg.startsWith('*') && seg.endsWith('*') && seg.length > 2) {
      return (
        <em key={idx} className="italic">
          {seg.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{seg}</React.Fragment>;
  });
}

function renderFormattedText(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, idx) => {
    const bulletMatch = line.match(/^\s*[-•*]\s+(.*)$/);
    if (bulletMatch) {
      return (
        <div key={idx} className="flex items-start gap-1.5 pl-0.5 my-0.5">
          <span className="text-[#7A1A21] dark:text-rose-400 font-bold leading-relaxed shrink-0">•</span>
          <span className="flex-1">{renderInlineFormatted(bulletMatch[1])}</span>
        </div>
      );
    }
    return (
      <React.Fragment key={idx}>
        {renderInlineFormatted(line)}
        {idx < lines.length - 1 ? '\n' : null}
      </React.Fragment>
    );
  });
}

function formatMenuTypeTag(menuType: PublicDishSuggestion['menuType'], isBurmese: boolean): string {
  switch (menuType) {
    case 'SPECIAL':
      return isBurmese ? 'တစ်ရက်စာ' : 'One-Day Special';
    case 'WEEKLY':
      return isBurmese ? 'အပတ်စဉ်' : 'Weekly';
    case 'GROCERY':
      return isBurmese ? 'ကုန်ခြောက်' : 'Grocery';
    default:
      return isBurmese ? 'ပုံမှန်' : 'Regular';
  }
}

function buildQuickContactActions(shop: PublicShopSuggestion) {
  const links = buildContactLinks({
    ...(shop.contactLinks || {}),
    shopName: shop.name,
  });
  const actions: Array<{ id: string; label: string; href: string; external: boolean; color: string }> = [];
  if (links.whatsappUrl) {
    actions.push({
      id: 'wa',
      label: 'WhatsApp',
      href: links.whatsappUrl,
      external: true,
      color: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
    });
  }
  if (links.viberUrl) {
    actions.push({
      id: 'viber',
      label: 'Viber',
      href: links.viberUrl,
      external: false,
      color: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800',
    });
  }
  if (links.lineUrl && /^https?:\/\//i.test(links.lineUrl)) {
    actions.push({
      id: 'line',
      label: 'LINE',
      href: links.lineUrl,
      external: true,
      color: 'bg-lime-50 text-lime-700 border-lime-200 dark:bg-lime-950/50 dark:text-lime-300 dark:border-lime-800',
    });
  }
  if (links.fbUrl && /^https?:\/\//i.test(links.fbUrl)) {
    actions.push({
      id: 'fb',
      label: 'Facebook',
      href: links.fbUrl,
      external: true,
      color: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
    });
  }
  if (links.telUrl) {
    actions.push({
      id: 'phone',
      label: 'Call',
      href: links.telUrl,
      external: false,
      color: 'bg-stone-100 text-stone-700 border-stone-200 dark:bg-stone-800 dark:text-stone-200 dark:border-stone-700',
    });
  }
  return actions.slice(0, 4);
}

/**
 * Public read-only FAQ, onboarding & live dish-discovery Help Assistant ("BurMeal Help").
 * Strictly separated from the authenticated Shop Owner Management Assistant:
 * text-only Q&A, no image uploads, zero write/update/delete tools.
 * Includes a grounded local catalog fallback if the live AI endpoint is temporarily unreachable.
 */
export const PublicHelpDrawer: React.FC<PublicHelpDrawerProps> = ({
  onSelectShop,
  onSelectItemById,
  onToggleSaveItem,
  savedItemIds,
  catalogDishes = [],
  catalogShops = [],
}) => {
  const { lang } = useLanguage();
  const isBurmese = lang === 'my';

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<HelpChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages, isSending]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [inputText, isOpen]);

  const sendQuestion = async (overrideText?: string) => {
    if (isSending) return;
    const text = (overrideText ?? inputText).trim().slice(0, PUBLIC_HELP_MAX_MESSAGE_LEN);
    if (!text) return;

    const historyPayload: PublicHelpHistoryMessage[] = messages
      .filter((m) => !m.isError)
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    const userMsg: HelpChatMessage = {
      id: `hu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text,
    };

    setMessages((prev) => [...prev, userMsg]);
    if (overrideText === undefined) setInputText('');
    setIsSending(true);

    try {
      const res = await fetch('/api/assistant/help', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: historyPayload,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};

      // Clean validation feedback for HTTP 400 (no fallback needed for invalid user input)
      if (res.status === 400) {
        setMessages((prev) => [
          ...prev,
          {
            id: `herr_${Date.now()}`,
            role: 'assistant',
            text:
              data?.error ||
              (isBurmese
                ? 'မေးခွန်းကို ပြန်လည်စစ်ဆေးပြီး ပို့ပေးပါ။'
                : 'Please check your question and try again.'),
            isError: true,
            retryText: text,
          },
        ]);
        return;
      }

      if (!res.ok || !data?.reply) {
        const reason =
          typeof data?.error === 'string' && data.error.trim()
            ? data.error.trim()
            : `HTTP ${res.status || 'unreachable'}`;
        const fallback = buildLocalHelpFallback({
          message: text,
          dishes: catalogDishes,
          shops: catalogShops,
          langHint: isBurmese ? 'my' : 'en',
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `hfb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            role: 'assistant',
            text: fallback.reply,
            suggestions:
              fallback.suggestions.dishes.length > 0 || fallback.suggestions.shops.length > 0
                ? fallback.suggestions
                : undefined,
            isFallback: true,
            fallbackReason: reason,
            retryText: text,
          },
        ]);
        return;
      }

      const rawSuggestions = data.suggestions as PublicHelpSuggestions | undefined;
      const suggestions: PublicHelpSuggestions | undefined =
        rawSuggestions &&
        ((Array.isArray(rawSuggestions.dishes) && rawSuggestions.dishes.length > 0) ||
          (Array.isArray(rawSuggestions.shops) && rawSuggestions.shops.length > 0))
          ? {
              dishes: Array.isArray(rawSuggestions.dishes) ? rawSuggestions.dishes : [],
              shops: Array.isArray(rawSuggestions.shops) ? rawSuggestions.shops : [],
            }
          : undefined;

      setMessages((prev) => [
        ...prev,
        {
          id: `ha_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          text: String(data.reply),
          suggestions,
        },
      ]);
    } catch (err: any) {
      const fallback = buildLocalHelpFallback({
        message: text,
        dishes: catalogDishes,
        shops: catalogShops,
        langHint: isBurmese ? 'my' : 'en',
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `hfb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          text: fallback.reply,
          suggestions:
            fallback.suggestions.dishes.length > 0 || fallback.suggestions.shops.length > 0
              ? fallback.suggestions
              : undefined,
          isFallback: true,
          fallbackReason: err?.message || (isBurmese ? 'ချိတ်ဆက်မှု ပြတ်တောက်နေပါသည်။' : 'Network unreachable'),
          retryText: text,
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleDishClick = (dish: PublicDishSuggestion) => {
    if (onSelectItemById) {
      onSelectItemById(dish);
      setIsOpen(false);
    } else if (onSelectShop) {
      onSelectShop(dish.shopId);
      setIsOpen(false);
    }
  };

  const handleShopClick = (shop: PublicShopSuggestion) => {
    if (onSelectShop) {
      onSelectShop(shop.id);
      setIsOpen(false);
    }
  };

  const remainingChars = PUBLIC_HELP_MAX_MESSAGE_LEN - inputText.length;

  return (
    <>
      {!isOpen && (
        <AnimatedBotButton
          variant="help"
          testId="open-public-help-btn"
          ariaLabel={isBurmese ? 'BurMeal အကူအညီ မေးမည်' : 'Open BurMeal Help assistant'}
          onClick={() => {
            setIsOpen(true);
            setTimeout(() => textareaRef.current?.focus(), 120);
          }}
        />
      )}

      {isOpen && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="BurMeal Help"
          data-testid="public-help-drawer"
          className="fixed bottom-0 right-0 md:bottom-6 md:right-6 z-50 w-full md:w-[395px] h-[78vh] md:h-[600px] max-h-[calc(100dvh-1rem)] bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-t-3xl md:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Distinct Minimalist Header */}
          <div className="px-4 py-3.5 bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-[#7A1A21]/10 dark:bg-rose-950/60 border border-[#7A1A21]/20 dark:border-rose-800/60 flex items-center justify-center shrink-0 overflow-hidden p-0.5">
                <img
                  src="/assets/aistudio/Gemini_Generated_Image_64bd73a263bd4941_21beaae4.png"
                  alt="BurMeal Bot"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-stone-900 dark:text-stone-100 leading-tight truncate">
                  BurMeal Help
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                  {isBurmese ? 'ဟင်းလျာရှာဖွေရေးနှင့် လမ်းညွှန် · EN / မြန်မာ' : 'Dish Discovery & Guide · EN / မြန်မာ'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  title={isBurmese ? 'စကားပြောခန်းအသစ်' : 'Clear chat'}
                  onClick={() => setMessages([])}
                  className="p-1.5 rounded-xl text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                data-testid="close-public-help-btn"
                aria-label={isBurmese ? 'ပိတ်မည်' : 'Close BurMeal Help'}
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-xl text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3 bg-stone-50 dark:bg-stone-950/50">
            {messages.length === 0 ? (
              <div className="space-y-4 py-1">
                <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 space-y-1.5">
                  <div className="text-sm font-bold text-stone-900 dark:text-stone-100">
                    {isBurmese ? 'မင်္ဂလာပါ! ဘာကူညီပေးရမလဲ?' : 'Welcome to BurMeal Help!'}
                  </div>
                  <p className="text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                    {isBurmese
                      ? 'ဟင်းလျာ၊ စျေးနှုန်းသက်သာသော အစားအစာ၊ ဟာလာလ်/သက်သတ်လွတ်နှင့် ပို့ဆောင်ပေးသောဆိုင်များကို ရှာဖွေနိုင်သလို ဆိုင်ဖွင့်နည်းနှင့် မီနူးတင်နည်းများကိုလည်း မေးမြန်းနိုင်ပါတယ်။'
                      : 'Ask me to find Burmese dishes by craving, budget, Halal/Vegetarian tags, or delivery/pickup — or ask how to open a shop and post menus.'}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400 px-1">
                    {isBurmese ? 'အမေးများသော မေးခွန်းများ' : 'Quick questions'}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {PUBLIC_HELP_STARTER_CHIPS.map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        data-testid={`help-chip-${chip.id}`}
                        onClick={() => void sendQuestion(chip.text)}
                        className="text-left px-3.5 py-2.5 rounded-2xl bg-white dark:bg-stone-900 hover:bg-[#7A1A21]/5 dark:hover:bg-stone-800 border border-stone-200 dark:border-stone-800 hover:border-[#7A1A21]/40 dark:hover:border-rose-700 text-xs font-medium text-stone-800 dark:text-stone-100 transition-colors cursor-pointer"
                      >
                        {chip.text}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                        isUser
                          ? 'bg-[#7A1A21] text-white rounded-br-sm'
                          : msg.isError
                          ? 'bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-bl-sm'
                          : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-800 dark:text-stone-100 rounded-bl-sm shadow-xs'
                      }`}
                    >
                      {msg.isFallback && (
                        <div
                          data-testid="public-help-fallback-banner"
                          className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 px-2.5 py-1.5 text-[10px] font-medium text-amber-800 dark:text-amber-300"
                        >
                          <span className="truncate">
                            {isBurmese
                              ? 'Catalog မှ တိုက်ရိုက်ရှာပြထားပါသည် (AI ယာယီမရသေးပါ)'
                              : 'Catalog mode · Live AI temporarily unavailable'}
                          </span>
                          {msg.retryText && (
                            <button
                              type="button"
                              onClick={() => void sendQuestion(msg.retryText)}
                              className="shrink-0 inline-flex items-center gap-0.5 font-semibold underline cursor-pointer"
                            >
                              <RotateCcw className="w-2.5 h-2.5" />
                              {isBurmese ? 'ထပ်စမ်း' : 'Retry'}
                            </button>
                          )}
                        </div>
                      )}
                      {renderFormattedText(msg.text)}
                      {msg.isError && msg.retryText && (
                        <div className="mt-2">
                          <button
                            type="button"
                            onClick={() => void sendQuestion(msg.retryText)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{isBurmese ? 'ပြန်ကြိုးစားမည်' : 'Retry'}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Live Read-Only Dish Suggestion Cards + Save Button */}
                    {msg.suggestions?.dishes && msg.suggestions.dishes.length > 0 && (
                      <div className="mt-2 w-full max-w-[94%] space-y-1.5" data-testid="help-dish-suggestions">
                        {msg.suggestions.dishes.map((dish) => {
                          const isSaved = Boolean(savedItemIds?.has(dish.id));
                          const badges = normalizeShopServiceBadges(dish.serviceBadges);
                          const hasDelivery = badges.includes('DELIVERY');
                          const hasTakeOut = badges.includes('TAKE_OUT');
                          return (
                            <div
                              key={dish.id}
                              className="w-full flex items-center gap-2 p-2 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 hover:border-[#7A1A21]/50 transition-colors"
                            >
                              <button
                                type="button"
                                onClick={() => handleDishClick(dish)}
                                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                              >
                                {dish.image ? (
                                  <img
                                    src={dish.image}
                                    alt={dish.title}
                                    className="w-12 h-12 rounded-xl object-cover shrink-0 bg-stone-100 dark:bg-stone-800"
                                  />
                                ) : (
                                  <div className="w-12 h-12 rounded-xl bg-[#7A1A21]/10 flex items-center justify-center shrink-0">
                                    <UtensilsCrossed className="w-4 h-4 text-[#7A1A21]" />
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                                    {dish.title}
                                  </div>
                                  <div className="text-[11px] text-[#7A1A21] dark:text-rose-300 font-semibold flex items-center gap-1.5">
                                    <span>{formatPrice(dish.price, dish.country)}</span>
                                    <span className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300">
                                      {formatMenuTypeTag(dish.menuType, isBurmese)}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                                    {[dish.shopName, dish.city].filter(Boolean).join(' · ')}
                                    {dish.isHalal ? ' · Halal' : ''}
                                    {dish.isVegetarian ? ' · Veg' : ''}
                                    {hasDelivery ? (isBurmese ? ' · ပို့ဆောင်' : ' · Delivery') : ''}
                                    {hasTakeOut ? (isBurmese ? ' · ပါဆယ်' : ' · Pickup') : ''}
                                  </div>
                                </div>
                              </button>
                              <div className="flex items-center gap-1 shrink-0">
                                {onToggleSaveItem && (
                                  <button
                                    type="button"
                                    data-testid={`help-save-dish-${dish.id}`}
                                    aria-label={isSaved ? 'Unsave dish' : 'Save dish'}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onToggleSaveItem(dish);
                                    }}
                                    className={`p-1.5 rounded-xl border transition-colors cursor-pointer ${
                                      isSaved
                                        ? 'bg-rose-50 border-rose-200 text-[#7A1A21] dark:bg-rose-950/60 dark:border-rose-800 dark:text-rose-300'
                                        : 'bg-stone-50 border-stone-200 text-stone-400 hover:text-[#7A1A21] dark:bg-stone-800 dark:border-stone-700'
                                    }`}
                                  >
                                    <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  aria-label="Open dish"
                                  onClick={() => handleDishClick(dish)}
                                  className="p-1 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
                                >
                                  <ChevronRight className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Live Read-Only Shop Suggestion Cards + Delivery/Pickup & Contact Actions */}
                    {msg.suggestions?.shops && msg.suggestions.shops.length > 0 && (
                      <div className="mt-2 w-full max-w-[94%] space-y-1.5" data-testid="help-shop-suggestions">
                        {msg.suggestions.shops.map((shop) => {
                          const serviceBadges = normalizeShopServiceBadges(shop.serviceBadges).slice(0, 3);
                          const contactActions = buildQuickContactActions(shop);
                          return (
                            <div
                              key={shop.id}
                              className="w-full p-2.5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 hover:border-[#7A1A21]/50 transition-colors space-y-2"
                            >
                              <button
                                type="button"
                                onClick={() => handleShopClick(shop)}
                                className="w-full text-left flex items-center gap-2.5 cursor-pointer"
                              >
                                {shop.avatarImage ? (
                                  <img
                                    src={shop.avatarImage}
                                    alt={shop.name}
                                    className="w-11 h-11 rounded-full object-cover shrink-0 bg-stone-100 dark:bg-stone-800"
                                  />
                                ) : (
                                  <div className="w-11 h-11 rounded-full bg-[#7A1A21]/10 flex items-center justify-center shrink-0">
                                    <Store className="w-4 h-4 text-[#7A1A21]" />
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                                      {shop.name}
                                    </span>
                                    <span
                                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                                        shop.isOpen
                                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                          : 'bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400'
                                      }`}
                                    >
                                      {shop.isOpen ? (isBurmese ? 'ဖွင့်' : 'Open') : isBurmese ? 'ပိတ်' : 'Closed'}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-stone-500 dark:text-stone-400 truncate flex items-center gap-1 mt-0.5">
                                    <MapPin className="w-3 h-3 shrink-0" />
                                    <span className="truncate">
                                      {[shop.locationArea, shop.city, shop.country].filter(Boolean).join(', ') ||
                                        shop.cuisineType}
                                    </span>
                                  </div>
                                </div>
                                <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
                              </button>

                              {serviceBadges.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {serviceBadges.map((badgeId) => (
                                    <span
                                      key={badgeId}
                                      className="text-[9px] font-medium px-1.5 py-0.5 rounded-md bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300"
                                    >
                                      {getShopServiceBadgeLabel(badgeId, isBurmese ? 'my' : 'en')}
                                    </span>
                                  ))}
                                </div>
                              )}

                              {contactActions.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 pt-0.5">
                                  {contactActions.map((act) => (
                                    <a
                                      key={act.id}
                                      href={act.href}
                                      target={act.external ? '_blank' : undefined}
                                      rel={act.external ? 'noopener noreferrer' : undefined}
                                      onClick={(e) => e.stopPropagation()}
                                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-semibold transition-opacity hover:opacity-85 ${act.color}`}
                                    >
                                      {act.id === 'phone' ? (
                                        <Phone className="w-2.5 h-2.5" />
                                      ) : act.external ? (
                                        <ExternalLink className="w-2.5 h-2.5" />
                                      ) : (
                                        <MessageCircle className="w-2.5 h-2.5" />
                                      )}
                                      <span>{act.label}</span>
                                    </a>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {isSending && (
              <div className="flex items-start" data-testid="public-help-typing-indicator">
                <div className="rounded-2xl rounded-bl-sm bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 px-3.5 py-2.5 inline-flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7A1A21] dark:text-rose-400" />
                  <span>{isBurmese ? 'အဖြေရှာနေပါသည်...' : 'Searching & thinking...'}</span>
                </div>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Text-only Composer (NO image upload button) */}
          <div className="px-3 py-3 bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 shrink-0 space-y-1.5">
            <div className="flex items-end gap-2">
              <textarea
                ref={textareaRef}
                data-testid="public-help-input"
                rows={1}
                maxLength={PUBLIC_HELP_MAX_MESSAGE_LEN}
                value={inputText}
                disabled={isSending}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendQuestion();
                  }
                }}
                placeholder={
                  isBurmese
                    ? 'ဟင်းလျာရှာရန် သို့မဟုတ် BurMeal အကြောင်း မေးပါ...'
                    : 'Find dishes or ask about BurMeal...'
                }
                className="flex-1 resize-none max-h-28 text-xs sm:text-sm px-3.5 py-2.5 rounded-2xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-[#7A1A21]"
              />
              <button
                type="button"
                data-testid="public-help-send-btn"
                aria-label={isBurmese ? 'ပို့မည်' : 'Send question'}
                disabled={isSending || !inputText.trim()}
                onClick={() => void sendQuestion()}
                className="w-10 h-10 rounded-2xl bg-[#7A1A21] hover:bg-[#5F1319] text-white flex items-center justify-center shrink-0 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {isSending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </div>
            {remainingChars <= 120 && (
              <div className="text-[10px] text-right text-stone-400 pr-1">
                {inputText.length}/{PUBLIC_HELP_MAX_MESSAGE_LEN}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
