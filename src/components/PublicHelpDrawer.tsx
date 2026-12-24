import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Loader2,
  MapPin,
  RotateCcw,
  Send,
  Store,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { AnimatedBotButton } from './AnimatedBotButton';
import { formatPrice } from '../utils/filter';
import {
  PUBLIC_HELP_MAX_MESSAGE_LEN,
  PUBLIC_HELP_STARTER_CHIPS,
  PublicDishSuggestion,
  PublicHelpHistoryMessage,
  PublicHelpSuggestions,
  PublicShopSuggestion,
} from '../utils/publicHelpHelpers';

interface HelpChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestions?: PublicHelpSuggestions;
  isError?: boolean;
  retryText?: string;
}

interface PublicHelpDrawerProps {
  onSelectShop?: (shopId: string) => void;
  onSelectItemById?: (item: PublicDishSuggestion) => void;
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

/**
 * Public read-only FAQ, onboarding & live dish-discovery Help Assistant ("BurMeal Help").
 * Strictly separated from the authenticated Shop Owner Management Assistant:
 * text-only Q&A, no image uploads, zero write/update/delete tools.
 */
export const PublicHelpDrawer: React.FC<PublicHelpDrawerProps> = ({
  onSelectShop,
  onSelectItemById,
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
      if (!res.ok || !data?.reply) {
        const unreachableMsg =
          res.status === 404 || res.status === 405
            ? isBurmese
              ? 'လက်ရှိဆာဗာတွင် AI အကူအညီ API ကို မတွေ့ရှိပါ။'
              : 'The Help Assistant API is not available on this host (requires the Node backend).'
            : '';
        throw new Error(
          data?.error ||
            unreachableMsg ||
            (isBurmese
              ? 'လက်ရှိတွင် ပြန်ဖြေ၍မရပါ။ ခဏအကြာ ထပ်စမ်းကြည့်ပါ။'
              : 'Unable to answer right now. Please try again in a moment.')
        );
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
      setMessages((prev) => [
        ...prev,
        {
          id: `herr_${Date.now()}`,
          role: 'assistant',
          text:
            err?.message ||
            (isBurmese
              ? 'ချိတ်ဆက်မှု အခက်အခဲဖြစ်နေပါသည်။ ထပ်စမ်းကြည့်ပါ။'
              : 'Something went wrong. Please try again shortly.'),
          isError: true,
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
          className="fixed bottom-0 right-0 md:bottom-6 md:right-6 z-50 w-full md:w-[395px] h-[78vh] md:h-[590px] max-h-[calc(100dvh-1rem)] bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-t-3xl md:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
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
                      ? 'ဟင်းလျာ၊ ဟာလာလ်/သက်သတ်လွတ် အစားအစာနဲ့ ဆိုင်တွေကို တိုက်ရိုက်ရှာဖွေနိုင်သလို BurMeal မှာ ဆိုင်ဖွင့်နည်း၊ မီနူးတင်နည်းတွေကိုလည်း မေးမြန်းနိုင်ပါတယ်။'
                      : 'Ask me to find Burmese dishes, Halal or Vegetarian meals, and open shops — or ask how to open a shop and post menus.'}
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
                      className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                        isUser
                          ? 'bg-[#7A1A21] text-white rounded-br-sm'
                          : msg.isError
                          ? 'bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-bl-sm'
                          : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-800 dark:text-stone-100 rounded-bl-sm shadow-xs'
                      }`}
                    >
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

                    {/* Live Read-Only Dish Suggestion Cards */}
                    {msg.suggestions?.dishes && msg.suggestions.dishes.length > 0 && (
                      <div className="mt-2 w-full max-w-[92%] space-y-1.5" data-testid="help-dish-suggestions">
                        {msg.suggestions.dishes.map((dish) => (
                          <button
                            key={dish.id}
                            type="button"
                            onClick={() => handleDishClick(dish)}
                            className="w-full text-left flex items-center gap-2.5 p-2 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 hover:border-[#7A1A21]/50 transition-colors cursor-pointer"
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
                              <div className="text-[11px] text-[#7A1A21] dark:text-rose-300 font-semibold">
                                {formatPrice(dish.price, dish.country)}
                              </div>
                              <div className="text-[10px] text-stone-500 dark:text-stone-400 truncate">
                                {[dish.shopName, dish.city].filter(Boolean).join(' · ')}
                                {dish.isHalal ? ' · Halal' : ''}
                                {dish.isVegetarian ? ' · Veg' : ''}
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Live Read-Only Shop Suggestion Cards */}
                    {msg.suggestions?.shops && msg.suggestions.shops.length > 0 && (
                      <div className="mt-2 w-full max-w-[92%] space-y-1.5" data-testid="help-shop-suggestions">
                        {msg.suggestions.shops.map((shop) => (
                          <button
                            key={shop.id}
                            type="button"
                            onClick={() => handleShopClick(shop)}
                            className="w-full text-left flex items-center gap-2.5 p-2 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 hover:border-[#7A1A21]/50 transition-colors cursor-pointer"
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
                        ))}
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
