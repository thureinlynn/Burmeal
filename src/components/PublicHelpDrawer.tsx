import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle, Loader2, RotateCcw, Send, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { AnimatedBotButton } from './AnimatedBotButton';
import {
  PUBLIC_HELP_MAX_MESSAGE_LEN,
  PUBLIC_HELP_STARTER_CHIPS,
  PublicHelpHistoryMessage,
} from '../utils/publicHelpHelpers';

interface HelpChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
}

function renderFormattedText(text: string): React.ReactNode {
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

/**
 * Public read-only FAQ & onboarding Help Assistant ("BurMeal Help").
 * Strictly separated from the authenticated Shop Owner Management Assistant:
 * text-only Q&A, no image uploads, no write/update/delete tools.
 */
export const PublicHelpDrawer: React.FC = () => {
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
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.reply) {
        throw new Error(
          data?.error ||
            (isBurmese
              ? 'လက်ရှိတွင် ပြန်ဖြေ၍မရပါ။ ခဏအကြာ ထပ်စမ်းကြည့်ပါ။'
              : 'Unable to answer right now. Please try again in a moment.')
        );
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `ha_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          text: String(data.reply),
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
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const remainingChars = PUBLIC_HELP_MAX_MESSAGE_LEN - inputText.length;

  return (
    <>
      {!isOpen && (
        <AnimatedBotButton
          variant="help"
          testId="open-public-help-btn"
          label={isBurmese ? 'အကူအညီ' : 'BurMeal Help'}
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
          className="fixed bottom-0 right-0 md:bottom-6 md:right-6 z-50 w-full md:w-[390px] h-[76vh] md:h-[560px] max-h-[calc(100dvh-1rem)] bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-t-3xl md:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Distinct Minimalist Header */}
          <div className="px-4 py-3.5 bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-[#7A1A21]/10 dark:bg-rose-950/60 text-[#7A1A21] dark:text-rose-300 flex items-center justify-center shrink-0">
                <HelpCircle className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-stone-900 dark:text-stone-100 leading-tight truncate">
                  BurMeal Help
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                  {isBurmese ? 'မေးခွန်းများနှင့် လမ်းညွှန် · EN / မြန်မာ' : 'FAQ & Onboarding Guide · EN / မြန်မာ'}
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
                      ? 'BurMeal မှာ ဆိုင်ဖွင့်နည်း၊ မီနူးတင်နည်း၊ ဆိုင်တွေနဲ့ ဆက်သွယ်ဝယ်ယူနည်းတွေကို မြန်မာလို သို့မဟုတ် အင်္ဂလိပ်လို မေးမြန်းနိုင်ပါတယ်။'
                      : 'Ask anything about discovering Burmese home kitchens, contacting shops to order, opening your own shop, or posting menus.'}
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
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                        isUser
                          ? 'bg-[#7A1A21] text-white rounded-br-sm'
                          : msg.isError
                          ? 'bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-bl-sm'
                          : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-800 dark:text-stone-100 rounded-bl-sm shadow-xs'
                      }`}
                    >
                      {renderFormattedText(msg.text)}
                    </div>
                  </div>
                );
              })
            )}

            {isSending && (
              <div className="flex items-start" data-testid="public-help-typing-indicator">
                <div className="rounded-2xl rounded-bl-sm bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 px-3.5 py-2.5 inline-flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7A1A21] dark:text-rose-400" />
                  <span>{isBurmese ? 'အဖြေရှာနေပါသည်...' : 'Thinking...'}</span>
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
                    ? 'BurMeal အကြောင်း မေးချင်တာ ရိုက်ပါ...'
                    : 'Ask about BurMeal in EN or မြန်မာ...'
                }
                className="flex-1 resize-none max-h-24 text-xs sm:text-sm px-3.5 py-2.5 rounded-2xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-[#7A1A21]"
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
