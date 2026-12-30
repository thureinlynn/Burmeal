export interface SharePayload {
  title: string;
  text: string;
  url: string;
}

const DEFAULT_PUBLIC_ORIGIN = 'https://burmeal.astronerd.me';

const RESERVED_PATH_SLUGS = new Set([
  'api',
  'assets',
  'src',
  'public',
  'feed',
  'following',
  'shops',
  'saved',
  'profile',
  'settings',
  'admin',
  'shop',
  'menu',
  'login',
  'register',
  'robots.txt',
  'sitemap.xml',
  'sw.js',
  'registersw.js',
  'manifest.webmanifest',
  'manifest.json',
  'index.html',
  'favicon.ico',
  // Country SEO landing routes (single-segment paths reserved for regional feeds)
  'myanmar',
  'thailand',
  'singapore',
  'malaysia',
  'united-states',
  'united-kingdom',
  'japan',
  'australia',
  'south-korea',
  'european-union',
  'uae',
  'vietnam',
]);

const STATIC_EXT_RE =
  /\.(?:html?|js|mjs|cjs|css|json|xml|txt|png|jpe?g|gif|webp|avif|svg|ico|webmanifest|map|woff2?|ttf|eot)$/i;

function safeDecodeURIComponent(value: string): string {
  let current = value;
  for (let i = 0; i < 2; i += 1) {
    try {
      const decoded = decodeURIComponent(current);
      if (decoded === current) break;
      current = decoded;
    } catch {
      break;
    }
  }
  return current.normalize('NFC');
}

export function shortShopSuffix(shopId: string): string {
  const cleaned = (shopId || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  if (!cleaned) return 'shop';
  return cleaned.length > 6 ? cleaned.slice(-6) : cleaned;
}

export function slugifyShopName(name: string): string {
  if (!name || typeof name !== 'string') return '';
  return name
    .normalize('NFC')
    .trim()
    .replace(/['’`]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildShopSlug(
  shop: { id: string; name: string },
  knownShops?: Array<{ id: string; name: string }>
): string {
  const base = slugifyShopName(shop.name);
  if (!base) {
    return (shop.id || '').trim() || 'shop';
  }
  const suffix = shortShopSuffix(shop.id);
  if (RESERVED_PATH_SLUGS.has(base.toLowerCase())) {
    return `${base}-${suffix}`;
  }
  if (knownShops && knownShops.length > 1) {
    const lowerBase = base.toLowerCase();
    const collidingIds = new Set(
      knownShops
        .filter((s) => slugifyShopName(s.name).toLowerCase() === lowerBase)
        .map((s) => s.id)
    );
    if (collidingIds.size > 1) {
      return `${base}-${suffix}`;
    }
  }
  return base;
}

export function buildShareUrl(
  currentHref: string,
  target: {
    type: 'item' | 'shop';
    id: string;
    name?: string;
    slug?: string;
    shopId?: string;
    shopName?: string;
    shopSlug?: string;
  }
): string {
  const cleanId = (target.id || '').trim();
  const explicitShopSlug =
    target.type === 'shop' && (target.slug || target.name)
      ? (target.slug || buildShopSlug({ id: cleanId, name: target.name || '' })).trim()
      : '';
  const explicitItemShopSlug =
    target.type === 'item' && (target.shopSlug || target.shopName)
      ? (
          target.shopSlug ||
          buildShopSlug({ id: (target.shopId || '').trim(), name: target.shopName || '' })
        ).trim()
      : '';

  try {
    const parsed = new URL(currentHref || DEFAULT_PUBLIC_ORIGIN);
    parsed.hash = '';
    if (explicitShopSlug) {
      parsed.search = '';
      parsed.pathname = `/${encodeURIComponent(explicitShopSlug)}`;
      return parsed.toString();
    }
    parsed.searchParams.delete('item');
    parsed.searchParams.delete('shop');
    if (target.type === 'item') {
      if (explicitItemShopSlug) {
        parsed.pathname = `/${encodeURIComponent(explicitItemShopSlug)}`;
      } else {
        const currentSlug = parseShopSlugFromPathname(parsed.pathname);
        parsed.pathname = currentSlug ? `/${encodeURIComponent(currentSlug)}` : '/';
      }
    }
    if (cleanId) {
      parsed.searchParams.set(target.type, cleanId);
    }
    return parsed.toString();
  } catch {
    if (explicitShopSlug) {
      return `${DEFAULT_PUBLIC_ORIGIN}/${encodeURIComponent(explicitShopSlug)}`;
    }
    const base = explicitItemShopSlug
      ? `${DEFAULT_PUBLIC_ORIGIN}/${encodeURIComponent(explicitItemShopSlug)}`
      : (currentHref || '/').split('?')[0].split('#')[0] || '/';
    return cleanId ? `${base}?${target.type}=${encodeURIComponent(cleanId)}` : base;
  }
}

export function parseShareTargetFromSearch(search: string): {
  itemId?: string;
  shopId?: string;
} {
  if (!search) return {};
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const itemId = params.get('item')?.trim() || undefined;
  const shopId = params.get('shop')?.trim() || undefined;
  return { itemId, shopId };
}

export function parseShopSlugFromPathname(pathname: string): string | undefined {
  if (!pathname || typeof pathname !== 'string') return undefined;
  const trimmed = pathname.split('?')[0].split('#')[0].replace(/^\/+|\/+$/g, '');
  if (!trimmed || trimmed.includes('/')) return undefined;
  const decoded = safeDecodeURIComponent(trimmed).trim();
  if (!decoded) return undefined;
  if (RESERVED_PATH_SLUGS.has(decoded.toLowerCase())) return undefined;
  if (STATIC_EXT_RE.test(decoded)) return undefined;
  return decoded;
}

export function parseShareTargetFromLocation(
  search: string,
  pathname = '',
  hash = ''
): {
  itemId?: string;
  shopId?: string;
  shopSlug?: string;
} {
  const fromSearch = parseShareTargetFromSearch(search);
  let shopSlug = parseShopSlugFromPathname(pathname);
  let hashSearchTargets: { itemId?: string; shopId?: string } = {};

  if (!shopSlug && hash && typeof hash === 'string') {
    const cleanHash = hash.replace(/^#/, '');
    if (cleanHash.startsWith('/')) {
      const [hashPath, hashQuery] = cleanHash.split('?');
      shopSlug = parseShopSlugFromPathname(hashPath);
      if (hashQuery) {
        hashSearchTargets = parseShareTargetFromSearch(`?${hashQuery}`);
      }
    }
  }

  const resolvedItemId = fromSearch.itemId || hashSearchTargets.itemId;
  const resolvedShopId = fromSearch.shopId || hashSearchTargets.shopId;

  return {
    ...(resolvedItemId ? { itemId: resolvedItemId } : {}),
    ...(resolvedShopId ? { shopId: resolvedShopId } : {}),
    ...(shopSlug ? { shopSlug } : {}),
  };
}

export function findShopBySlug<T extends { id: string; name: string }>(
  slug: string,
  shops: T[]
): T | undefined {
  if (!slug || !Array.isArray(shops) || shops.length === 0) return undefined;
  const clean = safeDecodeURIComponent(slug).normalize('NFC').trim().replace(/^\/+|\/+$/g, '');
  if (!clean) return undefined;
  const lowerClean = clean.toLowerCase();

  const byId = shops.find((s) => s.id === clean);
  if (byId) return byId;

  const byCanonicalSlug = shops.find(
    (s) => buildShopSlug(s, shops).normalize('NFC').toLowerCase() === lowerClean
  );
  if (byCanonicalSlug) return byCanonicalSlug;

  const byBaseSlug = shops.find(
    (s) => slugifyShopName(s.name).normalize('NFC').toLowerCase() === lowerClean
  );
  if (byBaseSlug) return byBaseSlug;

  const bySuffixedSlug = shops.find((s) => {
    const base = slugifyShopName(s.name).normalize('NFC').toLowerCase();
    return base ? `${base}-${shortShopSuffix(s.id)}` === lowerClean : false;
  });
  return bySuffixedSlug;
}

export function buildItemSharePayload(
  item: {
    id: string;
    title: string;
    shopId?: string;
    shopName?: string;
    shopSlug?: string;
  },
  currentHref: string,
  knownShops?: Array<{ id: string; name: string }>
): SharePayload {
  const matchedShop =
    item.shopId && knownShops?.length
      ? knownShops.find((s) => s.id === item.shopId)
      : undefined;
  const resolvedShopId = (matchedShop?.id || item.shopId || '').trim();
  const resolvedShopName = (matchedShop?.name || item.shopName || '').trim();
  const resolvedShopSlug =
    (item.shopSlug || '').trim() ||
    (resolvedShopName
      ? buildShopSlug({ id: resolvedShopId, name: resolvedShopName }, knownShops)
      : '');

  const url = buildShareUrl(currentHref, {
    type: 'item',
    id: item.id,
    shopId: resolvedShopId || undefined,
    shopName: resolvedShopName || undefined,
    shopSlug: resolvedShopSlug || undefined,
  });
  const title = resolvedShopName
    ? `${item.title} — ${resolvedShopName} | BurMeal`
    : `${item.title} | BurMeal`;
  const text = resolvedShopName
    ? `Check out "${item.title}" from ${resolvedShopName} on BurMeal!`
    : `Check out "${item.title}" on BurMeal!`;
  return { title, text, url };
}

export function buildShopSharePayload(
  shop: { id: string; name: string; city?: string; country?: string },
  currentHref: string,
  knownShops?: Array<{ id: string; name: string }>
): SharePayload {
  const matchedShop = knownShops?.find((s) => s.id === shop.id);
  const canonicalName = matchedShop?.name || shop.name;
  const slug = buildShopSlug({ id: shop.id, name: canonicalName }, knownShops);
  const url = buildShareUrl(currentHref, {
    type: 'shop',
    id: shop.id,
    name: canonicalName,
    slug,
  });
  const place = [shop.city, shop.country].filter(Boolean).join(', ');
  const title = `${shop.name} | BurMeal`;
  const text = place
    ? `Discover ${shop.name} (${place}) on BurMeal!`
    : `Discover ${shop.name} on BurMeal!`;
  return { title, text, url };
}

export function buildDailySpecialSharePayload(
  post: { shopId: string; shopName: string; title: string },
  currentHref: string,
  knownShops?: Array<{ id: string; name: string }>
): SharePayload {
  const matchedShop = knownShops?.find((s) => s.id === post.shopId);
  const canonicalName = matchedShop?.name || post.shopName;
  const slug = buildShopSlug({ id: post.shopId, name: canonicalName }, knownShops);
  const url = buildShareUrl(currentHref, {
    type: 'shop',
    id: post.shopId,
    name: canonicalName,
    slug,
  });
  const title = `${post.title} — ${post.shopName} | BurMeal`;
  const text = `Daily Special from ${post.shopName}: "${post.title}" on BurMeal!`;
  return { title, text, url };
}


export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

function runSyncExecCopy(text: string, execCopyFallback?: (value: string) => boolean): boolean {
  if (execCopyFallback) {
    try {
      return Boolean(execCopyFallback(text));
    } catch {
      return false;
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const prevActive = document.activeElement as HTMLElement | null;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    textarea.style.fontSize = '16px';
    document.body.appendChild(textarea);
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    if (prevActive && typeof prevActive.focus === 'function') {
      try {
        prevActive.focus({ preventScroll: true });
      } catch {
        // ignore
      }
    }
    return ok;
  } catch {
    return false;
  }
}

export async function copyTextToClipboard(
  text: string,
  deps?: {
    writeText?: (value: string) => Promise<void>;
    execCopyFallback?: (value: string) => boolean;
  }
): Promise<boolean> {
  // Run synchronous copy BEFORE awaiting async clipboard so iframes keep user activation
  const syncCopied = runSyncExecCopy(text, deps?.execCopyFallback);

  const writeTextFn =
    deps?.writeText ??
    (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function'
      ? (value: string) => navigator.clipboard.writeText(value)
      : undefined);

  if (writeTextFn) {
    try {
      await writeTextFn(text);
      return true;
    } catch {
      // Fall through to synchronous copy outcome
    }
  }

  return syncCopied;
}

export interface SocialShareTarget {
  id: 'whatsapp' | 'viber' | 'line' | 'telegram' | 'facebook' | 'sms' | 'email';
  label: string;
  href: string;
}

export function buildShareTargets(payload: SharePayload): SocialShareTarget[] {
  const url = (payload.url || '').trim();
  const title = (payload.title || '').trim();
  const text = (payload.text || '').trim();
  const combined = text ? `${text} ${url}` : url;
  const emailBody = text ? `${text}\n\n${url}` : url;

  return [
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      href: `https://wa.me/?text=${encodeURIComponent(combined)}`,
    },
    {
      id: 'viber',
      label: 'Viber',
      href: `viber://forward?text=${encodeURIComponent(combined)}`,
    },
    {
      id: 'line',
      label: 'LINE',
      href: `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
    },
    {
      id: 'telegram',
      label: 'Telegram',
      href: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
    },
    {
      id: 'facebook',
      label: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(text)}`,
    },
    {
      id: 'sms',
      label: 'Messages',
      href: `sms:?&body=${encodeURIComponent(combined)}`,
    },
    {
      id: 'email',
      label: 'Email',
      href: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(emailBody)}`,
    },
  ];
}

export async function executeShare(
  payload: SharePayload,
  deps?: {
    share?: (data: SharePayload) => Promise<void>;
    writeText?: (text: string) => Promise<void>;
    execCopyFallback?: (text: string) => boolean;
    isInIframe?: boolean;
  }
): Promise<ShareOutcome> {
  const inIframe =
    deps?.isInIframe ??
    (typeof window !== 'undefined' &&
      (() => {
        try {
          return window.self !== window.top;
        } catch {
          return true;
        }
      })());

  const shareFn =
    deps?.share ??
    (!inIframe && typeof navigator !== 'undefined' && typeof navigator.share === 'function'
      ? (data: SharePayload) => navigator.share(data)
      : undefined);

  if (shareFn) {
    try {
      await shareFn(payload);
      return 'shared';
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to clipboard copy when Web Share fails or is unsupported
    }
  }

  const copied = await copyTextToClipboard(payload.url, {
    writeText: deps?.writeText,
    execCopyFallback: deps?.execCopyFallback,
  });

  return copied ? 'copied' : 'failed';
}

export type PopupShareResult =
  | { mode: 'native'; copied: false }
  | { mode: 'cancelled'; copied: false }
  | { mode: 'popup'; copied: boolean };

export async function executePopupShare(
  payload: SharePayload,
  deps?: {
    share?: (data: SharePayload) => Promise<void>;
    writeText?: (text: string) => Promise<void>;
    execCopyFallback?: (text: string) => boolean;
    isInIframe?: boolean;
  }
): Promise<PopupShareResult> {
  const inIframe =
    deps?.isInIframe ??
    (typeof window !== 'undefined' &&
      (() => {
        try {
          return window.self !== window.top;
        } catch {
          return true;
        }
      })());

  const shareFn =
    deps?.share ??
    (!inIframe && typeof navigator !== 'undefined' && typeof navigator.share === 'function'
      ? (data: SharePayload) => navigator.share(data)
      : undefined);

  if (shareFn) {
    try {
      await shareFn(payload);
      return { mode: 'native', copied: false };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { mode: 'cancelled', copied: false };
      }
      // Fall through to copy + multi-channel popup when native share is blocked or unsupported
    }
  }

  const copied = await copyTextToClipboard(payload.url, {
    writeText: deps?.writeText,
    execCopyFallback: deps?.execCopyFallback,
  });

  return { mode: 'popup', copied };
}
