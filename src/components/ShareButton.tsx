import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  ExternalLink,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  Send,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import {
  buildShareTargets,
  copyTextToClipboard,
  executePopupShare,
  executeShare,
  SharePayload,
  SocialShareTarget,
} from '../utils/shareHelpers';

interface ShareButtonProps {
  getPayload: () => SharePayload;
  ariaLabel: string;
  variant?: 'icon-overlay' | 'icon-box' | 'button' | 'banner-button';
  label?: string;
  className?: string;
  showOptionsPopup?: boolean;
  popupTitle?: string;
}

const TARGET_STYLE_MAP: Record<
  SocialShareTarget['id'],
  { icon: React.ReactNode; badgeClass: string }
> = {
  whatsapp: {
    icon: <MessageCircle className="w-4 h-4" />,
    badgeClass: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400',
  },
  viber: {
    icon: <Phone className="w-4 h-4" />,
    badgeClass: 'bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400',
  },
  line: {
    icon: <MessageCircle className="w-4 h-4" />,
    badgeClass: 'bg-green-50 dark:bg-green-950/60 text-green-600 dark:text-green-400',
  },
  telegram: {
    icon: <Send className="w-4 h-4" />,
    badgeClass: 'bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400',
  },
  facebook: {
    icon: <ExternalLink className="w-4 h-4" />,
    badgeClass: 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400',
  },
  sms: {
    icon: <MessageSquare className="w-4 h-4" />,
    badgeClass: 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400',
  },
  email: {
    icon: <Mail className="w-4 h-4" />,
    badgeClass: 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300',
  },
};

export const ShareButton: React.FC<ShareButtonProps> = ({
  getPayload,
  ariaLabel,
  variant = 'icon-overlay',
  label = 'Share',
  className = '',
  showOptionsPopup = false,
  popupTitle,
}) => {
  const [status, setStatus] = useState<'idle' | 'done'>('idle');
  const [shareDialogPayload, setShareDialogPayload] = useState<SharePayload | null>(null);
  const [nativeShareNotice, setNativeShareNotice] = useState<string>('');
  const timerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const shareTargets = useMemo(
    () => (shareDialogPayload ? buildShareTargets(shareDialogPayload) : []),
    [shareDialogPayload]
  );

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!shareDialogPayload) return;
    if (inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        setShareDialogPayload(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [shareDialogPayload]);

  const markDone = () => {
    setStatus('done');
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setStatus('idle');
      timerRef.current = null;
    }, 2000);
  };

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const payload = getPayload();
    setNativeShareNotice('');

    if (showOptionsPopup) {
      const result = await executePopupShare(payload);
      if (result.mode === 'native') {
        markDone();
        return;
      }
      if (result.mode === 'cancelled') {
        return;
      }
      setShareDialogPayload(payload);
      if (result.copied) {
        markDone();
      }
      return;
    }

    const outcome = await executeShare(payload);
    if (outcome === 'shared' || outcome === 'copied') {
      markDone();
    } else if (outcome === 'failed') {
      setShareDialogPayload(payload);
    }
  };

  const handleManualCopy = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!shareDialogPayload) return;
    const copied = await copyTextToClipboard(shareDialogPayload.url);
    if (copied) {
      markDone();
    }
  };

  const handleNativeShare = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!shareDialogPayload || !canNativeShare) return;
    setNativeShareNotice('');
    try {
      await navigator.share(shareDialogPayload);
      markDone();
      setShareDialogPayload(null);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setNativeShareNotice('System share sheet is unavailable here — choose an app above or copy the link.');
    }
  };

  const isDone = status === 'done';

  const shareModal =
    shareDialogPayload && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-modal-backdrop-in"
            onClick={(e) => {
              e.stopPropagation();
              setShareDialogPayload(null);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Share link"
              data-testid="share-options-modal"
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl max-w-md w-full max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden animate-modal-card-in"
            >
              {/* Header */}
              <div className="px-4 py-3.5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <Share2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
                      {popupTitle ? `Share ${popupTitle}` : 'Share link'}
                    </h3>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                      {isDone ? 'Link copied — share via another app or copy again' : 'Copy the page link or choose a sharing option'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShareDialogPayload(null)}
                  aria-label="Close share dialog"
                  className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body */}
              <div className="p-4 space-y-4 overflow-y-auto">
                {/* Copy URL Section */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Page Link
                    </span>
                    {isDone && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <Check className="w-3 h-3" />
                        Copied to clipboard
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={inputRef}
                      type="text"
                      readOnly
                      value={shareDialogPayload.url}
                      aria-label="Shareable page URL"
                      onFocus={(e) => e.currentTarget.select()}
                      className="flex-1 min-w-0 px-3 py-2 text-xs rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-100 select-all focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <button
                      type="button"
                      onClick={handleManualCopy}
                      data-testid="copy-share-link-btn"
                      className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-white text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
                        isDone ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-amber-600 hover:bg-amber-700'
                      }`}
                    >
                      {isDone ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{isDone ? 'Copied!' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                {/* Other Ways to Share */}
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Share via App
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {shareTargets.map((target) => {
                      const style = TARGET_STYLE_MAP[target.id];
                      const isExternalHttp = target.href.startsWith('http');
                      return (
                        <a
                          key={target.id}
                          href={target.href}
                          target={isExternalHttp ? '_blank' : undefined}
                          rel={isExternalHttp ? 'noopener noreferrer' : undefined}
                          data-testid={`share-via-${target.id}`}
                          className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800/80 hover:border-amber-400 hover:bg-amber-50/60 dark:hover:bg-amber-950/30 transition-colors min-h-[44px]"
                        >
                          <span
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${style.badgeClass}`}
                          >
                            {style.icon}
                          </span>
                          <span className="text-xs font-semibold text-stone-800 dark:text-stone-100 truncate">
                            {target.label}
                          </span>
                        </a>
                      );
                    })}

                    {canNativeShare && (
                      <button
                        type="button"
                        onClick={handleNativeShare}
                        data-testid="share-via-native"
                        className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800/80 hover:border-amber-400 hover:bg-amber-50/60 dark:hover:bg-amber-950/30 transition-colors min-h-[44px] cursor-pointer text-left"
                      >
                        <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
                          <Smartphone className="w-4 h-4" />
                        </span>
                        <span className="text-xs font-semibold text-stone-800 dark:text-stone-100 truncate">
                          More Apps
                        </span>
                      </button>
                    )}
                  </div>
                  {nativeShareNotice && (
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 pt-1">
                      {nativeShareNotice}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  if (variant === 'icon-overlay') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          aria-label={ariaLabel}
          title={isDone ? 'Link copied!' : ariaLabel}
          className={`p-1.5 sm:p-2 rounded-full transition-all duration-150 active:scale-90 cursor-pointer ${
            isDone
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-black/45 text-white hover:bg-black/65'
          } ${className}`}
        >
          {isDone ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
        </button>
        {shareModal}
      </>
    );
  }

  if (variant === 'icon-box') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          aria-label={ariaLabel}
          title={isDone ? 'Link copied!' : ariaLabel}
          className={`p-2 rounded-xl border transition-colors shrink-0 cursor-pointer ${
            isDone
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-600 dark:text-emerald-400'
              : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-500 hover:text-stone-900 dark:hover:text-stone-200'
          } ${className}`}
        >
          {isDone ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
        </button>
        {shareModal}
      </>
    );
  }

  if (variant === 'banner-button') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          aria-label={ariaLabel}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all shadow-md backdrop-blur cursor-pointer ${
            isDone
              ? 'bg-emerald-600 text-white'
              : 'bg-white/90 dark:bg-stone-900/90 text-stone-900 dark:text-stone-100 hover:bg-white dark:hover:bg-stone-800 dark:border dark:border-stone-700'
          } ${className}`}
        >
          {isDone ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
          <span>{isDone ? 'Copied!' : label}</span>
        </button>
        {shareModal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label={ariaLabel}
        className={`flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
          isDone
            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
            : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-700'
        } ${className}`}
      >
        {isDone ? <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : <Share2 className="w-4 h-4" />}
        <span>{isDone ? 'Copied!' : label}</span>
      </button>
      {shareModal}
    </>
  );
};
