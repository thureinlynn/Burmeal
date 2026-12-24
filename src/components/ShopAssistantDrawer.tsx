import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ImagePlus,
  Layers,
  Loader2,
  Megaphone,
  RotateCcw,
  Send,
  Sparkles,
  Store,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { Shop } from '../types';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { auth } from '../firebase';
import { AnimatedBotButton } from './AnimatedBotButton';
import { formatPrice } from '../utils/filter';
import { compressImageFileForUpload } from '../utils/imageUploadCompression';
import {
  ALLOWED_ASSISTANT_UPLOAD_MIME_TYPES,
  AssistantActionCard,
  AssistantHistoryMessage,
  MAX_ASSISTANT_UPLOAD_BYTES,
  SHOP_ASSISTANT_QUICK_PROMPTS,
  formatShopChangeFieldLabel,
  selectAssistantBearerToken,
} from '../utils/shopAssistantHelpers';

const REAUTH_ERROR_CODES = new Set([
  'AUTH_REQUIRED',
  'LEGACY_TOKEN_NOT_SUPPORTED',
  'EXPIRED_FIREBASE_TOKEN',
  'INVALID_FIREBASE_TOKEN',
]);

async function waitForFirebaseAuthReady(timeoutMs = 2500): Promise<void> {
  if (auth.currentUser) return;
  if (typeof auth.authStateReady !== 'function') return;
  try {
    await Promise.race([
      auth.authStateReady(),
      new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  } catch {
    // Ignore readiness errors and let callers fall back cleanly
  }
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imageUrl?: string;
  actions?: AssistantActionCard[];
  isError?: boolean;
  needsReauth?: boolean;
  retryPayload?: {
    text: string;
    image?: { publicUrl: string; storagePath: string; fileName: string } | null;
  };
  createdAt: string;
}

interface ShopAssistantDrawerProps {
  shop: Shop;
  onDataChanged: () => void;
}

function getStoredBearerToken(): string | null {
  try {
    return (
      window.localStorage.getItem('burmeal_token') ||
      window.localStorage.getItem('burmeal_auth_token') ||
      null
    );
  } catch {
    return null;
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read image file.'));
    };
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

function formatActionFieldValue(field: string, value: unknown, lang: 'en' | 'my'): string {
  if (field === 'isOpen') {
    if (lang === 'my') return value ? 'ဖွင့်ထားသည်' : 'ပိတ်ထားသည်';
    return value ? 'Open' : 'Closed';
  }
  if (field === 'isHalal' || field === 'isVegetarian') {
    if (lang === 'my') return value ? 'ပါဝင်သည်' : 'မပါဝင်ပါ';
    return value ? 'Yes' : 'No';
  }
  if (Array.isArray(value)) {
    return value.join(', ');
  }
  if (value === null || value === undefined) return '—';
  return String(value);
}

function renderInlineFormatted(text: string): React.ReactNode {
  const segments = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
  return segments.map((seg, segIdx) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return (
        <strong key={segIdx} className="font-semibold">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    if (seg.startsWith('*') && seg.endsWith('*') && seg.length > 2) {
      return (
        <em key={segIdx} className="italic">
          {seg.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={segIdx}>{seg}</React.Fragment>;
  });
}

function renderFormattedMessageText(text: string): React.ReactNode {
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

export const ShopAssistantDrawer: React.FC<ShopAssistantDrawerProps> = ({
  shop,
  onDataChanged,
}) => {
  const { lang } = useLanguage();
  const { token: authToken, logout } = useAuth();
  const isBurmese = lang === 'my';

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);

  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [attachedImage, setAttachedImage] = useState<{
    publicUrl: string;
    storagePath: string;
    fileName: string;
  } | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [confirmingActionId, setConfirmingActionId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const copyText = (key: string, value: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [inputText, isOpen]);

  useEffect(() => {
    if (isOpen) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages, isSending]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  useEffect(() => {
    // Reset conversation when switching active shop profile
    setMessages([]);
    setAttachedImage(null);
    setUploadError('');
    setInputText('');
  }, [shop.id]);

  const resolveBearerToken = async (forceRefresh = false): Promise<string | null> => {
    await waitForFirebaseAuthReady();

    // 1. Always prefer a live Firebase Auth ID token for server-side RS256 verification.
    if (auth.currentUser) {
      try {
        const idToken = await auth.currentUser.getIdToken(forceRefresh);
        if (idToken) return idToken;
      } catch {
        // Retry once with force-refresh if the initial read failed transiently
        if (!forceRefresh) {
          try {
            const refreshed = await auth.currentUser.getIdToken(true);
            if (refreshed) return refreshed;
          } catch {
            // Fall through to cached token check below
          }
        }
      }
    }

    const picked = selectAssistantBearerToken({
      firebaseIdToken: null,
      contextToken: authToken,
      storedToken: getStoredBearerToken(),
    });
    return picked.token;
  };

  const fetchAssistantWithAuthRetry = async (
    url: string,
    payload: Record<string, unknown>
  ): Promise<Response> => {
    const firstToken = await resolveBearerToken(false);
    if (!firstToken) {
      const missingAuthErr = new Error(
        isBurmese
          ? 'သင့်အကောင့်ဝင်ချိန် သက်တမ်းကုန်သွားပါသည်။ AI ဆိုင်အကူအညီ သုံးရန် ပြန်လည်ဝင်ရောက်ပေးပါ။'
          : 'Your sign-in session needs a refresh. Please sign out and sign in again to use the AI Shop Assistant.'
      ) as Error & { needsReauth?: boolean };
      missingAuthErr.needsReauth = true;
      throw missingAuthErr;
    }

    const postWithToken = (bearer: string) =>
      fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearer}`,
        },
        body: JSON.stringify(payload),
      });

    const firstRes = await postWithToken(firstToken);
    if (firstRes.status !== 401) return firstRes;

    // On 401, force-refresh a real Firebase ID token once and retry.
    await waitForFirebaseAuthReady();
    if (auth.currentUser) {
      try {
        const freshToken = await auth.currentUser.getIdToken(true);
        if (freshToken && freshToken !== firstToken) {
          return await postWithToken(freshToken);
        }
      } catch {
        // Fall through to returning the original 401 response
      }
    }

    return firstRes;
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    e.target.value = '';
    if (!rawFile) return;

    const rawMime = (rawFile.type || '').toLowerCase();
    if (rawMime && !rawMime.startsWith('image/')) {
      setUploadError(
        isBurmese
          ? 'JPEG, PNG, WebP သို့မဟုတ် GIF ပုံများသာ တင်နိုင်ပါသည်။'
          : 'Please attach a JPEG, PNG, WebP, or GIF image.'
      );
      return;
    }

    setUploadError('');
    setIsUploadingImage(true);
    try {
      const preparedFile = await compressImageFileForUpload(rawFile, {
        maxBytes: Math.round(1.5 * 1024 * 1024),
        maxWidth: 1400,
        maxHeight: 1400,
      });

      const mime = (preparedFile.type || rawMime || '').toLowerCase();
      if (!ALLOWED_ASSISTANT_UPLOAD_MIME_TYPES.has(mime)) {
        throw new Error(
          isBurmese
            ? 'JPEG, PNG, WebP သို့မဟုတ် GIF ပုံများသာ တင်နိုင်ပါသည်။'
            : 'Please attach a JPEG, PNG, WebP, or GIF image.'
        );
      }
      if (preparedFile.size > MAX_ASSISTANT_UPLOAD_BYTES) {
        throw new Error(
          isBurmese
            ? 'ဓာတ်ပုံအရွယ်အစား 5 MB အောက် ဖြစ်ရပါမည်။'
            : 'Image must be 5 MB or smaller.'
        );
      }

      const dataBase64 = await readFileAsDataUrl(preparedFile);
      const res = await fetchAssistantWithAuthRetry('/api/assistant/upload', {
        shopId: shop.id,
        filename: preparedFile.name,
        mimeType: mime,
        dataBase64,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.publicUrl) {
        const sizeErr =
          res.status === 413
            ? isBurmese
              ? 'ဓာတ်ပုံအရွယ်အစား ကြီးလွန်းပါသည်။ ပိုသေးသည့်ပုံကို ရွေးချယ်ပေးပါ။'
              : 'Image file is too large to upload. Please choose a smaller photo.'
            : '';
        throw new Error(
          data?.error ||
            sizeErr ||
            (isBurmese
              ? 'ပုံတင်၍မရပါ။ နောက်တစ်ကြိမ် ထပ်စမ်းကြည့်ပါ။'
              : 'Could not upload image to storage. Please try again.')
        );
      }

      setAttachedImage({
        publicUrl: data.publicUrl,
        storagePath: data.storagePath || '',
        fileName: rawFile.name,
      });
    } catch (err: any) {
      setUploadError(
        err?.message ||
          (isBurmese
            ? 'ပုံတင်၍မရပါ။ နောက်တစ်ကြိမ် ထပ်စမ်းကြည့်ပါ။'
            : 'Could not upload image to storage. Please try again.')
      );
    } finally {
      setIsUploadingImage(false);
    }
  };

  const buildHistoryPayload = (currentMessages: ChatMessage[]): AssistantHistoryMessage[] => {
    return currentMessages
      .filter((m) => !m.isError)
      .slice(-10)
      .map((m) => ({
        role: m.role,
        text: m.text,
        ...(m.imageUrl ? { imageUrl: m.imageUrl } : {}),
      }));
  };

  const sendMessage = async (
    overrideText?: string,
    overrideImage?: { publicUrl: string; storagePath: string; fileName: string } | null
  ) => {
    if (isSending || isUploadingImage) return;
    const textToSend = (overrideText ?? inputText).trim();
    const imageToSend = overrideImage !== undefined ? overrideImage : attachedImage;

    if (!textToSend && !imageToSend) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text:
        textToSend ||
        (isBurmese
          ? 'ဒီဓာတ်ပုံကို ကြည့်ပြီး မီနူးအသစ်အနေနဲ့ ထည့်ကူညီပေးပါ။'
          : 'Please identify this dish photo and help me add it to my menu.'),
      ...(imageToSend ? { imageUrl: imageToSend.publicUrl } : {}),
      createdAt: new Date().toISOString(),
    };

    const historyPayload = buildHistoryPayload(messages);
    setMessages((prev) => [...prev, userMsg]);
    if (overrideText === undefined) setInputText('');
    if (overrideImage === undefined) setAttachedImage(null);
    setUploadError('');
    setIsSending(true);

    try {
      const res = await fetchAssistantWithAuthRetry('/api/assistant/chat', {
        shopId: shop.id,
        message: userMsg.text,
        history: historyPayload,
        imageUrl: imageToSend?.publicUrl,
        imageStoragePath: imageToSend?.storagePath,
        lang: isBurmese ? 'my' : 'en',
      });

      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json') ? await res.json().catch(() => ({})) : {};
      if (!res.ok) {
        const statusHint =
          res.status === 404 || res.status === 405
            ? isBurmese
              ? `AI Assistant API လမ်းကြောင်းကို ရှာမတွေ့ပါ (HTTP ${res.status})။ ခဏအကြာ ထပ်စမ်းကြည့်ပါ။`
              : `Shop AI Assistant endpoint returned HTTP ${res.status}. Please redeploy or try again shortly.`
            : res.status === 502 || res.status === 503 || res.status === 504
            ? isBurmese
              ? `AI အကူအညီစနစ် ယာယီမအားလပ်ပါ (HTTP ${res.status})။ ခဏအကြာ ထပ်စမ်းကြည့်ပါ။`
              : `Shop AI Assistant is temporarily unavailable (HTTP ${res.status}). Please try again shortly.`
            : '';
        const err = new Error(
          data?.error ||
            statusHint ||
            (isBurmese
              ? 'AI အကူအညီစနစ်မှ ပြန်ဖြေ၍မရပါ။'
              : 'The AI Shop Assistant could not complete that request.')
        ) as Error & { needsReauth?: boolean };
        if (res.status === 401 || (typeof data?.code === 'string' && REAUTH_ERROR_CODES.has(data.code))) {
          err.needsReauth = true;
        }
        throw err;
      }

      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        text: data.reply || '',
        actions: Array.isArray(data.actions) ? data.actions : [],
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (data.didMutateShop || data.didMutateMenu || data.didMutateSpecials) {
        onDataChanged();
      }
    } catch (err: any) {
      // Preserve attached image so the owner never has to re-upload after a hiccup
      if (imageToSend && overrideImage === undefined) {
        setAttachedImage(imageToSend);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          text:
            err?.message ||
            (isBurmese
              ? 'တစ်ခုခုမှားယွင်းသွားပါသည်။ ခဏအကြာ ထပ်စမ်းကြည့်ပါ။'
              : 'Something went wrong. Please try again in a moment.'),
          isError: true,
          needsReauth: Boolean(err?.needsReauth),
          retryPayload: { text: userMsg.text, image: imageToSend || null },
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const updateActionResolution = (
    messageId: string,
    actionId: string,
    resolution: 'confirmed' | 'cancelled',
    replacement?: AssistantActionCard
  ) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId || !m.actions) return m;
        return {
          ...m,
          actions: m.actions.map((act) => {
            if (act.id !== actionId) return act;
            if (replacement) return replacement;
            return { ...act, resolution };
          }),
        };
      })
    );
  };

  const handleConfirmDelete = async (messageId: string, action: AssistantActionCard) => {
    if (!action.item?.id || confirmingActionId) return;
    setConfirmingActionId(action.id);

    try {
      const res = await fetchAssistantWithAuthRetry('/api/assistant/confirm-delete', {
        shopId: shop.id,
        itemId: action.item.id,
        confirmed: true,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(
          data?.error ||
            (isBurmese ? 'မီနူးဖျက်၍မရပါ။' : 'Failed to delete menu item.')
        ) as Error & { needsReauth?: boolean };
        if (res.status === 401 || (typeof data?.code === 'string' && REAUTH_ERROR_CODES.has(data.code))) {
          err.needsReauth = true;
        }
        throw err;
      }

      updateActionResolution(messageId, action.id, 'confirmed', data.action);
      setMessages((prev) => [
        ...prev,
        {
          id: `del_ok_${Date.now()}`,
          role: 'assistant',
          text: isBurmese
            ? `"${action.item?.title || ''}" ကို မီနူးစာရင်းမှ အောင်မြင်စွာ ဖျက်လိုက်ပါပြီ။`
            : `Deleted "${action.item?.title || ''}" from your menu.`,
          createdAt: new Date().toISOString(),
        },
      ]);
      onDataChanged();
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `del_err_${Date.now()}`,
          role: 'assistant',
          text: err?.message || (isBurmese ? 'မီနူးဖျက်၍မရပါ။' : 'Could not delete menu item.'),
          isError: true,
          needsReauth: Boolean(err?.needsReauth),
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setConfirmingActionId(null);
    }
  };

  const handleCancelDelete = (messageId: string, action: AssistantActionCard) => {
    updateActionResolution(messageId, action.id, 'cancelled');
    setMessages((prev) => [
      ...prev,
      {
        id: `del_cancel_${Date.now()}`,
        role: 'assistant',
        text: isBurmese
          ? `"${action.item?.title || ''}" ကို မဖျက်ဘဲ ဆက်ထားလိုက်ပါပြီ။`
          : `Cancelled — "${action.item?.title || ''}" was kept on your menu.`,
        createdAt: new Date().toISOString(),
      },
    ]);
  };

  const renderActionCard = (messageId: string, action: AssistantActionCard) => {
    if (action.type === 'SHOP_UPDATED') {
      const entries = Object.entries(action.shopChanges || {});
      return (
        <div
          key={action.id}
          data-testid="assistant-action-shop-updated"
          className="mt-2 rounded-2xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/90 dark:bg-emerald-950/40 p-3 text-xs"
        >
          <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300 mb-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <Store className="w-3.5 h-3.5 shrink-0" />
            <span>{isBurmese ? 'ဆိုင်အချက်အလက် ပြင်ဆင်ပြီး' : 'Shop Profile Updated'}</span>
          </div>
          <dl className="space-y-1 text-stone-700 dark:text-stone-200">
            {entries.map(([field, val]) => (
              <div key={field} className="flex items-start justify-between gap-3">
                <dt className="text-stone-500 dark:text-stone-400 shrink-0">
                  {formatShopChangeFieldLabel(field, isBurmese ? 'my' : 'en')}
                </dt>
                <dd className="font-medium text-right break-words">
                  {formatActionFieldValue(field, val, isBurmese ? 'my' : 'en')}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      );
    }

    if (action.type === 'ITEM_ADDED' && action.item) {
      return (
        <div
          key={action.id}
          data-testid="assistant-action-item-added"
          className="mt-2 rounded-2xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/90 dark:bg-emerald-950/40 p-3 text-xs"
        >
          <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300 mb-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <UtensilsCrossed className="w-3.5 h-3.5 shrink-0" />
            <span>{isBurmese ? 'မီနူးအသစ် ထည့်သွင်းပြီး' : 'Menu Item Added'}</span>
          </div>
          <div className="flex gap-2.5 items-start">
            {action.item.image && (
              <img
                src={action.item.image}
                alt={action.item.title}
                className="w-14 h-14 rounded-xl object-cover shrink-0 border border-emerald-200 dark:border-emerald-800"
              />
            )}
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                {action.item.title}
              </div>
              <div className="text-[#7A1A21] dark:text-rose-300 font-semibold">
                {typeof action.item.price === 'number'
                  ? formatPrice(action.item.price, shop.country)
                  : action.item.price}
              </div>
              <div className="text-[11px] text-stone-600 dark:text-stone-300">
                {[action.item.menuType, action.item.category].filter(Boolean).join(' • ')}
              </div>
              {(action.item.isHalal || action.item.isVegetarian || action.item.availableDays?.length) && (
                <div className="flex flex-wrap gap-1 pt-0.5 text-[10px] font-medium text-stone-600 dark:text-stone-300">
                  {action.item.isHalal && (
                    <span className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
                      Halal
                    </span>
                  )}
                  {action.item.isVegetarian && (
                    <span className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
                      Veg
                    </span>
                  )}
                  {action.item.availableDays?.length ? (
                    <span className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
                      {action.item.availableDays.join(', ')}
                    </span>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    if (action.type === 'ITEM_UPDATED' && action.item) {
      const updatedEntries = Object.entries(action.updatedFields || {});
      return (
        <div
          key={action.id}
          data-testid="assistant-action-item-updated"
          className="mt-2 rounded-2xl border border-[#7A1A21]/25 dark:border-rose-900/70 bg-[#7A1A21]/5 dark:bg-rose-950/35 p-3 text-xs"
        >
          <div className="flex items-center gap-1.5 font-semibold text-[#7A1A21] dark:text-rose-300 mb-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{isBurmese ? 'မီနူး ပြင်ဆင်ပြီး' : 'Menu Item Updated'}</span>
          </div>
          <div className="font-semibold text-stone-900 dark:text-stone-100 mb-1.5">
            {action.item.title}
          </div>
          {updatedEntries.length > 0 && (
            <dl className="space-y-1 text-stone-700 dark:text-stone-200">
              {updatedEntries.map(([field, val]) => (
                <div key={field} className="flex items-start justify-between gap-3">
                  <dt className="text-stone-500 dark:text-stone-400 shrink-0">
                    {formatShopChangeFieldLabel(field, isBurmese ? 'my' : 'en')}
                  </dt>
                  <dd className="font-medium text-right break-words">
                    {field === 'price' && typeof val === 'number'
                      ? formatPrice(val, shop.country)
                      : field === 'image'
                      ? isBurmese
                        ? 'ဓာတ်ပုံအသစ်'
                        : 'Updated photo'
                      : formatActionFieldValue(field, val, isBurmese ? 'my' : 'en')}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      );
    }

    if (action.type === 'ITEM_DELETED' && action.item) {
      return (
        <div
          key={action.id}
          data-testid="assistant-action-item-deleted"
          className="mt-2 rounded-2xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/90 dark:bg-rose-950/40 p-3 text-xs"
        >
          <div className="flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-300">
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>
              {isBurmese ? `"${action.item.title}" ဖျက်ပြီးပါပြီ` : `Deleted "${action.item.title}"`}
            </span>
          </div>
        </div>
      );
    }

    if (action.type === 'CONFIRM_DELETE_REQUIRED' && action.item) {
      const isPending = action.resolution === 'pending';
      const isBusy = confirmingActionId === action.id;
      return (
        <div
          key={action.id}
          data-testid="assistant-action-confirm-delete"
          className="mt-2 rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/45 p-3 text-xs space-y-2.5"
        >
          <div className="flex items-center gap-1.5 font-semibold text-rose-800 dark:text-rose-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{isBurmese ? 'ဖျက်ရန် အတည်ပြုပါ' : 'Confirm Deletion'}</span>
          </div>
          <div className="flex gap-2.5 items-center">
            {action.item.image && (
              <img
                src={action.item.image}
                alt={action.item.title}
                className="w-12 h-12 rounded-xl object-cover shrink-0 border border-rose-200 dark:border-rose-800"
              />
            )}
            <div className="min-w-0">
              <div className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                {action.item.title}
              </div>
              <div className="text-[11px] text-stone-600 dark:text-stone-300">
                {[
                  action.item.menuType,
                  typeof action.item.price === 'number'
                    ? formatPrice(action.item.price, shop.country)
                    : '',
                ]
                  .filter(Boolean)
                  .join(' • ')}
              </div>
            </div>
          </div>

          {isPending ? (
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                data-testid="assistant-confirm-delete-btn"
                disabled={isBusy}
                onClick={() => handleConfirmDelete(messageId, action)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>{isBurmese ? 'ဖျက်မည်' : 'Confirm Delete'}</span>
              </button>
              <button
                type="button"
                data-testid="assistant-cancel-delete-btn"
                disabled={isBusy}
                onClick={() => handleCancelDelete(messageId, action)}
                className="px-3 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 font-semibold hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors cursor-pointer"
              >
                {isBurmese ? 'မဖျက်တော့ပါ' : 'Cancel'}
              </button>
            </div>
          ) : (
            <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              {action.resolution === 'cancelled'
                ? isBurmese
                  ? 'ဖျက်ခြင်းကို ပယ်ဖျက်လိုက်ပါပြီ'
                  : 'Cancelled — item kept'
                : isBurmese
                ? 'ဖျက်ပြီးပါပြီ'
                : 'Confirmed & deleted'}
            </div>
          )}
        </div>
      );
    }

    if (action.type === 'SHOP_INSIGHTS' && action.insights) {
      const ins = action.insights;
      const scoreColor =
        ins.completenessScore >= 85
          ? 'bg-emerald-500'
          : ins.completenessScore >= 60
          ? 'bg-amber-500'
          : 'bg-rose-500';
      return (
        <div
          key={action.id}
          data-testid="assistant-action-shop-insights"
          className="mt-2 rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-3 text-xs space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-stone-900 dark:text-stone-100">
              <Activity className="w-4 h-4 text-[#7A1A21] dark:text-rose-400 shrink-0" />
              <span>{isBurmese ? 'ဆိုင်အခြေအနေ စစ်ဆေးချက်' : 'Shop Health Audit'}</span>
            </div>
            <span className="font-bold text-[#7A1A21] dark:text-rose-300">
              {ins.completenessScore}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${scoreColor}`}
              style={{ width: `${Math.min(100, Math.max(0, ins.completenessScore))}%` }}
            />
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div className="rounded-xl bg-stone-50 dark:bg-stone-800/80 p-2">
              <div className="font-bold text-stone-900 dark:text-stone-100">{ins.totalItems}</div>
              <div className="text-[10px] text-stone-500 dark:text-stone-400">
                {isBurmese ? 'မီနူး' : 'Items'}
              </div>
            </div>
            <div className="rounded-xl bg-stone-50 dark:bg-stone-800/80 p-2">
              <div className="font-bold text-stone-900 dark:text-stone-100">{ins.followerCount}</div>
              <div className="text-[10px] text-stone-500 dark:text-stone-400">
                {isBurmese ? 'နောက်လိုက်' : 'Followers'}
              </div>
            </div>
            <div className="rounded-xl bg-stone-50 dark:bg-stone-800/80 p-2">
              <div className="font-bold text-stone-900 dark:text-stone-100">
                {ins.activeDailySpecialCount}/1
              </div>
              <div className="text-[10px] text-stone-500 dark:text-stone-400">
                {isBurmese ? 'အထူးပို့စ်' : 'Daily Post'}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px] text-stone-600 dark:text-stone-300">
            <span className="px-2 py-0.5 rounded-lg bg-stone-100 dark:bg-stone-800">
              Regular: {ins.byMenuType.PERMANENT}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-stone-100 dark:bg-stone-800">
              Weekly: {ins.byMenuType.WEEKLY}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-stone-100 dark:bg-stone-800">
              Special: {ins.byMenuType.SPECIAL}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-stone-100 dark:bg-stone-800">
              Grocery: {ins.byMenuType.GROCERY}
            </span>
          </div>
          {(ins.missingProfileFields.length > 0 || ins.lowOrOutOfStockCount > 0 || ins.missingDescriptionCount > 0) && (
            <div className="pt-1 border-t border-stone-100 dark:border-stone-800 space-y-1 text-[11px] text-amber-800 dark:text-amber-300">
              {ins.missingProfileFields.length > 0 && (
                <div>
                  <span className="font-semibold">
                    {isBurmese ? 'ဖြည့်ရန်ကျန်:' : 'Missing:'}
                  </span>{' '}
                  {ins.missingProfileFields.join(', ')}
                </div>
              )}
              {ins.missingDescriptionCount > 0 && (
                <div>
                  {isBurmese
                    ? `အသေးစိတ်ဖော်ပြချက် မပါသေးသည့် မီနူး ${ins.missingDescriptionCount} ခု`
                    : `${ins.missingDescriptionCount} item(s) missing descriptions`}
                </div>
              )}
              {ins.lowOrOutOfStockCount > 0 && (
                <div>
                  {isBurmese
                    ? `လက်ကျန်နည်း/ကုန်နေသည့် ပစ္စည်း ${ins.lowOrOutOfStockCount} ခု`
                    : `${ins.lowOrOutOfStockCount} low or out-of-stock item(s)`}
                </div>
              )}
            </div>
          )}
        </div>
      );
    }

    if (action.type === 'BULK_UPDATED' && action.bulkSummary) {
      return (
        <div
          key={action.id}
          data-testid="assistant-action-bulk-updated"
          className="mt-2 rounded-2xl border border-[#7A1A21]/25 dark:border-rose-900/70 bg-[#7A1A21]/5 dark:bg-rose-950/35 p-3 text-xs space-y-1.5"
        >
          <div className="flex items-center gap-1.5 font-semibold text-[#7A1A21] dark:text-rose-300">
            <Layers className="w-4 h-4 shrink-0" />
            <span>
              {isBurmese
                ? `မီနူး ${action.bulkSummary.updatedCount} ခုကို တစ်ပြိုင်တည်း ပြင်ဆင်ပြီး`
                : `Bulk Updated ${action.bulkSummary.updatedCount} Item(s)`}
            </span>
          </div>
          <div className="font-medium text-stone-800 dark:text-stone-100">
            {action.bulkSummary.changesDescription}
          </div>
          <div className="text-[11px] text-stone-600 dark:text-stone-300 leading-relaxed">
            {action.bulkSummary.itemTitles.slice(0, 8).join(', ')}
            {action.bulkSummary.itemTitles.length > 8
              ? ` +${action.bulkSummary.itemTitles.length - 8} more`
              : ''}
          </div>
        </div>
      );
    }

    if (action.type === 'SPECIAL_POST_CREATED' && action.specialPost) {
      return (
        <div
          key={action.id}
          data-testid="assistant-action-special-created"
          className="mt-2 rounded-2xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/90 dark:bg-emerald-950/40 p-3 text-xs space-y-2"
        >
          <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
            <Megaphone className="w-4 h-4 shrink-0" />
            <span>{isBurmese ? 'Daily Special ပို့စ် တင်ပြီးပါပြီ (48h)' : 'Daily Special Published (48h)'}</span>
          </div>
          <div className="flex gap-2.5 items-start">
            {action.specialPost.image && (
              <img
                src={action.specialPost.image}
                alt={action.specialPost.title}
                className="w-12 h-12 rounded-xl object-cover shrink-0 border border-emerald-200 dark:border-emerald-800"
              />
            )}
            <div className="min-w-0 space-y-0.5">
              <div className="font-semibold text-stone-900 dark:text-stone-100">
                {action.specialPost.title}
              </div>
              <p className="text-[11px] text-stone-700 dark:text-stone-300 leading-relaxed">
                {action.specialPost.post}
              </p>
            </div>
          </div>
        </div>
      );
    }

    if (action.type === 'PROMO_DRAFTED' && action.promoDraft) {
      const promo = action.promoDraft;
      return (
        <div
          key={action.id}
          data-testid="assistant-action-promo-draft"
          className="mt-2 rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 p-3 text-xs space-y-2.5"
        >
          <div className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-300">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="truncate">{promo.title}</span>
          </div>
          {promo.captionMy && (
            <div className="rounded-xl bg-white dark:bg-stone-900 border border-amber-200/70 dark:border-stone-700 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-stone-500 dark:text-stone-400">
                  မြန်မာ · {promo.channel}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(`${action.id}_my`, promo.captionMy)}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#7A1A21] dark:text-rose-300 hover:underline cursor-pointer"
                >
                  {copiedKey === `${action.id}_my` ? (
                    <>
                      <Check className="w-3 h-3" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> Copy
                    </>
                  )}
                </button>
              </div>
              <p className="text-[11px] text-stone-800 dark:text-stone-100 whitespace-pre-wrap leading-relaxed">
                {promo.captionMy}
              </p>
            </div>
          )}
          {promo.captionEn && (
            <div className="rounded-xl bg-white dark:bg-stone-900 border border-amber-200/70 dark:border-stone-700 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-stone-500 dark:text-stone-400">
                  English · {promo.channel}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(`${action.id}_en`, promo.captionEn)}
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#7A1A21] dark:text-rose-300 hover:underline cursor-pointer"
                >
                  {copiedKey === `${action.id}_en` ? (
                    <>
                      <Check className="w-3 h-3" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> Copy
                    </>
                  )}
                </button>
              </div>
              <p className="text-[11px] text-stone-800 dark:text-stone-100 whitespace-pre-wrap leading-relaxed">
                {promo.captionEn}
              </p>
            </div>
          )}
        </div>
      );
    }

    return null;
  };

  return (
    <>
      {/* Live Animated Mascot AI Assistant Trigger Button */}
      {!isOpen && (
        <AnimatedBotButton
          variant="shop"
          testId="open-shop-assistant-btn"
          ariaLabel={isBurmese ? 'AI ဆိုင်အကူအညီ ဖွင့်မည်' : 'Open AI Shop Assistant'}
          onClick={() => {
            setIsOpen(true);
            setTimeout(() => textareaRef.current?.focus(), 120);
          }}
        />
      )}

      {/* Floating Drawer / Panel */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={isBurmese ? 'AI ဆိုင်စီမံခန့်ခွဲရေး အကူအညီ' : 'AI Shop Assistant'}
          data-testid="shop-assistant-drawer"
          className="fixed bottom-0 right-0 md:bottom-6 md:right-6 z-50 w-full md:w-[410px] h-[82vh] md:h-[620px] max-h-[calc(100dvh-1rem)] bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-t-3xl md:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-[#7A1A21] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-white border border-white/80 shadow-sm flex items-center justify-center shrink-0 overflow-hidden p-0.5">
                <img
                  src="/assets/aistudio/Gemini_Generated_Image_64bd73a263bd4941_21beaae4.png"
                  alt="BurMeal AI Bot"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold leading-tight truncate">
                  {isBurmese ? 'AI ဆိုင်အကူအညီ' : 'AI Shop Assistant'}
                </div>
                <div className="text-[11px] text-rose-100 truncate">
                  {shop.name} · EN / မြန်မာ
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  title={isBurmese ? 'စကားပြောခန်းအသစ်' : 'Clear chat'}
                  onClick={() => {
                    setMessages([]);
                    setAttachedImage(null);
                    setUploadError('');
                  }}
                  className="p-1.5 rounded-xl hover:bg-white/20 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                data-testid="close-shop-assistant-btn"
                aria-label={isBurmese ? 'ပိတ်မည်' : 'Close assistant'}
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-xl hover:bg-white/20 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Message List */}
          <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3 bg-stone-50 dark:bg-stone-950/50">
            {messages.length === 0 ? (
              <div className="space-y-4 py-2">
                <div className="rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 p-4 space-y-1.5">
                  <div className="text-sm font-bold text-stone-900 dark:text-stone-100">
                    {isBurmese
                      ? `မင်္ဂလာပါ ${shop.name}!`
                      : `Hi ${shop.name}!`}
                  </div>
                  <p className="text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                    {isBurmese
                      ? 'မြန်မာလိုဖြစ်စေ၊ အင်္ဂလိပ်လိုဖြစ်စေ ဆိုင်ဖွင့်ချိန်၊ ဆိုင်အချက်အလက်နဲ့ မီနူးအသစ်ထည့်ခြင်း/ပြင်ခြင်း/ဖျက်ခြင်းများကို ပြောပြီး စီမံနိုင်ပါတယ်။ ဓာတ်ပုံပါ ပူးတွဲပို့နိုင်ပါတယ်။'
                      : 'Manage your shop profile and menu items naturally in English or Burmese. You can also attach a dish photo to upload it directly to your menu.'}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400 px-1">
                    {isBurmese ? 'ဥပမာ စာသားများ' : 'Quick examples'}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {SHOP_ASSISTANT_QUICK_PROMPTS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`assistant-quick-${item.id}`}
                        onClick={() => sendMessage(item.prompt)}
                        className="text-left px-3.5 py-2.5 rounded-2xl bg-white dark:bg-stone-900 hover:bg-[#7A1A21]/5 dark:hover:bg-stone-800 border border-stone-200 dark:border-stone-800 hover:border-[#7A1A21]/40 dark:hover:border-rose-700 transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-semibold text-stone-800 dark:text-stone-100">
                          {item.label}
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                          {item.prompt}
                        </div>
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
                      {msg.imageUrl && (
                        <img
                          src={msg.imageUrl}
                          alt="Uploaded dish"
                          className="w-full max-w-[200px] h-28 object-cover rounded-xl mb-2 border border-white/25"
                        />
                      )}
                      {renderFormattedMessageText(msg.text)}
                      {msg.isError && (msg.retryPayload || msg.needsReauth) && (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {msg.retryPayload && (
                            <button
                              type="button"
                              onClick={() => void sendMessage(msg.retryPayload!.text, msg.retryPayload!.image)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>{isBurmese ? 'ပြန်ကြိုးစားမည်' : 'Retry'}</span>
                            </button>
                          )}
                          {msg.needsReauth && (
                            <button
                              type="button"
                              data-testid="assistant-reauth-btn"
                              onClick={() => {
                                setIsOpen(false);
                                void logout();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-stone-800 border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-stone-700 text-[11px] font-semibold transition-colors cursor-pointer"
                            >
                              <span>{isBurmese ? 'ပြန်လည်ဝင်ရောက်မည်' : 'Sign in again'}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    {msg.actions && msg.actions.length > 0 && (
                      <div className="w-full max-w-[92%]">
                        {msg.actions.map((action) => renderActionCard(msg.id, action))}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {isSending && (
              <div className="flex items-start" data-testid="assistant-typing-indicator">
                <div className="rounded-2xl rounded-bl-sm bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 px-3.5 py-2.5 inline-flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7A1A21] dark:text-rose-400" />
                  <span>{isBurmese ? 'ဆောင်ရွက်နေပါသည်...' : 'Working on it...'}</span>
                </div>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Composer */}
          <div className="px-3 py-3 bg-white dark:bg-stone-900 border-t border-stone-200 dark:border-stone-800 shrink-0 space-y-2">
            {(attachedImage || isUploadingImage || uploadError) && (
              <div className="flex items-center gap-2 px-2">
                {isUploadingImage && (
                  <div className="inline-flex items-center gap-2 text-xs text-[#7A1A21] dark:text-rose-300 bg-[#7A1A21]/8 dark:bg-rose-950/40 border border-[#7A1A21]/20 dark:border-rose-800 rounded-xl px-2.5 py-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{isBurmese ? 'ဓာတ်ပုံတင်နေပါသည်...' : 'Uploading photo...'}</span>
                  </div>
                )}
                {attachedImage && !isUploadingImage && (
                  <div
                    data-testid="assistant-attached-image-preview"
                    className="flex items-center gap-2 bg-stone-100 dark:bg-stone-800 rounded-xl p-1.5 pr-2 border border-stone-200 dark:border-stone-700 max-w-full"
                  >
                    <img
                      src={attachedImage.publicUrl}
                      alt={attachedImage.fileName}
                      className="w-9 h-9 rounded-lg object-cover shrink-0"
                    />
                    <span className="text-[11px] font-medium text-stone-700 dark:text-stone-200 truncate max-w-[180px]">
                      {attachedImage.fileName}
                    </span>
                    <button
                      type="button"
                      aria-label="Remove attached photo"
                      onClick={() => setAttachedImage(null)}
                      className="p-0.5 rounded-lg text-stone-500 hover:text-stone-800 dark:hover:text-stone-100 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {uploadError && (
                  <span className="text-[11px] text-rose-600 dark:text-rose-400">{uploadError}</span>
                )}
              </div>
            )}

            <div className="flex items-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                data-testid="assistant-image-input"
                className="hidden"
                onChange={handleImagePick}
              />
              <button
                type="button"
                title={isBurmese ? 'ဓာတ်ပုံ ပူးတွဲတင်ရန်' : 'Attach dish image'}
                aria-label={isBurmese ? 'ဓာတ်ပုံ ပူးတွဲတင်ရန်' : 'Attach dish image'}
                disabled={isUploadingImage || isSending}
                onClick={() => fileInputRef.current?.click()}
                className="w-10 h-10 rounded-2xl bg-stone-100 dark:bg-stone-800 hover:bg-[#7A1A21]/10 dark:hover:bg-stone-700 border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:text-[#7A1A21] dark:hover:text-rose-300 flex items-center justify-center shrink-0 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isUploadingImage ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#7A1A21] dark:text-rose-400" />
                ) : (
                  <ImagePlus className="w-4 h-4" />
                )}
              </button>

              <textarea
                ref={textareaRef}
                data-testid="assistant-message-input"
                rows={1}
                value={inputText}
                disabled={isSending}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder={
                  isBurmese
                    ? 'မြန်မာလို သို့မဟုတ် အင်္ဂလိပ်လို ရိုက်ထည့်ပါ...'
                    : 'Ask in English or Burmese...'
                }
                className="flex-1 resize-none max-h-24 text-xs sm:text-sm px-3.5 py-2.5 rounded-2xl bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-[#7A1A21]"
              />

              <button
                type="button"
                data-testid="assistant-send-btn"
                aria-label={isBurmese ? 'ပို့မည်' : 'Send message'}
                disabled={isSending || isUploadingImage || (!inputText.trim() && !attachedImage)}
                onClick={() => void sendMessage()}
                className="w-10 h-10 rounded-2xl bg-[#7A1A21] hover:bg-[#5F1319] text-white flex items-center justify-center shrink-0 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                {isSending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
