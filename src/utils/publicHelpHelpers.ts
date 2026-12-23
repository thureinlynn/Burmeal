export const PUBLIC_HELP_MAX_MESSAGE_LEN = 500;
export const PUBLIC_HELP_MAX_HISTORY = 10;
export const PUBLIC_HELP_RATE_LIMIT_MAX = 20;
export const PUBLIC_HELP_RATE_LIMIT_WINDOW_MS = 60_000;

export const PUBLIC_HELP_STARTER_CHIPS = [
  {
    id: 'open_shop_my',
    text: 'ဆိုင်ဘယ်လိုဖွင့်ရမလဲ?',
  },
  {
    id: 'menu_types_my',
    text: 'ဘယ်လို Menu တွေ တင်လို့ရလဲ?',
  },
  {
    id: 'order_contact_my',
    text: 'ဆိုင်နဲ့ ဘယ်လို ဆက်သွယ်ဝယ်ရမလဲ?',
  },
  {
    id: 'one_day_special_en',
    text: 'How do I post a One-Day Special?',
  },
] as const;

export interface PublicHelpHistoryMessage {
  role: 'user' | 'assistant';
  text: string;
}

export function validatePublicHelpMessage(
  raw: unknown
): { ok: true; text: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Please type a question before sending.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please type a question before sending.' };
  }
  if (trimmed.length > PUBLIC_HELP_MAX_MESSAGE_LEN) {
    return {
      ok: false,
      error: `Messages must be ${PUBLIC_HELP_MAX_MESSAGE_LEN} characters or fewer.`,
    };
  }
  return { ok: true, text: trimmed };
}

export function normalizePublicHelpHistory(raw: unknown): PublicHelpHistoryMessage[] {
  if (!Array.isArray(raw)) return [];
  const out: PublicHelpHistoryMessage[] = [];
  for (const entry of raw.slice(-PUBLIC_HELP_MAX_HISTORY)) {
    if (!entry || typeof entry !== 'object') continue;
    const role = (entry as any).role;
    const rawText = (entry as any).text;
    if ((role !== 'user' && role !== 'assistant') || typeof rawText !== 'string') continue;
    const text = rawText.trim().slice(0, PUBLIC_HELP_MAX_MESSAGE_LEN);
    if (!text) continue;
    out.push({ role, text });
  }
  return out;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

export function createSlidingWindowRateLimiter(
  maxRequests: number = PUBLIC_HELP_RATE_LIMIT_MAX,
  windowMs: number = PUBLIC_HELP_RATE_LIMIT_WINDOW_MS,
  nowFn: () => number = () => Date.now()
) {
  const buckets = new Map<string, number[]>();

  return {
    check(key: string): RateLimitResult {
      const safeKey = (key || 'unknown').trim().slice(0, 128) || 'unknown';
      const now = nowFn();
      const windowStart = now - windowMs;

      const existing = buckets.get(safeKey) || [];
      const active = existing.filter((ts) => ts > windowStart);

      if (active.length >= maxRequests) {
        const oldest = active[0];
        const retryAfterMs = Math.max(1000, oldest + windowMs - now);
        buckets.set(safeKey, active);
        return {
          allowed: false,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
          remaining: 0,
        };
      }

      active.push(now);
      buckets.set(safeKey, active);

      // Periodic lightweight pruning to avoid unbounded memory growth
      if (buckets.size > 500) {
        for (const [k, list] of buckets.entries()) {
          if (list.length === 0 || list[list.length - 1] <= windowStart) {
            buckets.delete(k);
          }
        }
      }

      return {
        allowed: true,
        retryAfterSeconds: 0,
        remaining: Math.max(0, maxRequests - active.length),
      };
    },
  };
}
