export const CANONICAL_PUBLIC_ORIGIN = 'https://burmeal.astronerd.me';
export const SHARE_LOGO_PATH = '/assets/aistudio/BurMeal_logo_d7564f40.png';

const SAFE_HOST_RE = /^[a-zA-Z0-9.-]+(?::\d{1,5})?$/;

function readFirstHeaderValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return (value[0] || '').split(',')[0].trim();
  }
  if (typeof value === 'string') {
    return value.split(',')[0].trim();
  }
  return '';
}

export function resolveRequestOrigin(
  headers: Record<string, string | string[] | undefined> | undefined,
  fallbackOrigin = CANONICAL_PUBLIC_ORIGIN
): string {
  if (!headers) return fallbackOrigin;

  const forwardedHost = readFirstHeaderValue(headers['x-forwarded-host']);
  const directHost = readFirstHeaderValue(headers.host);
  const rawHost = forwardedHost || directHost;

  if (!rawHost || !SAFE_HOST_RE.test(rawHost)) {
    return fallbackOrigin;
  }

  const lowerHost = rawHost.toLowerCase();
  if (lowerHost === 'burmeal.astronerd.me' || lowerHost === 'www.burmeal.astronerd.me') {
    return CANONICAL_PUBLIC_ORIGIN;
  }

  const forwardedProto = readFirstHeaderValue(headers['x-forwarded-proto']).toLowerCase();
  const isLocal =
    lowerHost.startsWith('localhost') ||
    lowerHost.startsWith('127.0.0.1') ||
    lowerHost.startsWith('0.0.0.0');
  const proto = forwardedProto === 'http' || forwardedProto === 'https'
    ? forwardedProto
    : isLocal
    ? 'http'
    : 'https';

  return `${proto}://${rawHost}`;
}

export function rewriteHtmlShareMetaForOrigin(html: string, origin: string): string {
  const cleanOrigin = (origin || '').replace(/\/+$/, '');
  if (!cleanOrigin || cleanOrigin === CANONICAL_PUBLIC_ORIGIN) {
    return html;
  }

  const targetShareLogo = `${cleanOrigin}${SHARE_LOGO_PATH}`;
  const canonicalShareLogo = `${CANONICAL_PUBLIC_ORIGIN}${SHARE_LOGO_PATH}`;

  return html
    .split(canonicalShareLogo)
    .join(targetShareLogo)
    .split(`content="${CANONICAL_PUBLIC_ORIGIN}/"`)
    .join(`content="${cleanOrigin}/"`);
}
