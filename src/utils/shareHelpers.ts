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
  pathname = ''
): {
  itemId?: string;
  shopId?: string;
  shopSlug?: string;
} {
  const fromSearch = parseShareTargetFromSearch(search);
  const shopSlug = parseShopSlugFromPathname(pathname);
  return {
    ...fromSearch,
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

export async function executeShare(
  payload: SharePayload,
  deps?: {
    share?: (data: SharePayload) => Promise<void>;
    writeText?: (text: string) => Promise<void>;
    execCopyFallback?: (text: string) => boolean;
  }
): Promise<ShareOutcome> {
  const shareFn =
    deps?.share ??
    (typeof navigator !== 'undefined' && typeof navigator.share === 'function'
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
      // Fall through to clipboard copy when Web Share fails or is unsupported in iframe
    }
  }

  const writeTextFn =
    deps?.writeText ??
    (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function'
      ? (text: string) => navigator.clipboard.writeText(text)
      : undefined);

  if (writeTextFn) {
    try {
      await writeTextFn(payload.url);
      return 'copied';
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (deps?.execCopyFallback) {
    return deps.execCopyFallback(payload.url) ? 'copied' : 'failed';
  }

  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = payload.url;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok ? 'copied' : 'failed';
    } catch {
      return 'failed';
    }
  }

  return 'failed';
}
