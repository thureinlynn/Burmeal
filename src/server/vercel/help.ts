import { runPublicHelpTurn } from '../publicHelpAssistant';
import {
  PUBLIC_HELP_RATE_LIMIT_MAX,
  PUBLIC_HELP_RATE_LIMIT_WINDOW_MS,
  createSlidingWindowRateLimiter,
  filterAndRankPublicDishes,
  filterAndRankPublicShops,
} from '../../utils/publicHelpHelpers';
import {
  ensurePostJson,
  loadPublicCatalogFromFirestore,
  readJsonBody,
} from './assistantShared';

const rateLimiter = createSlidingWindowRateLimiter(
  PUBLIC_HELP_RATE_LIMIT_MAX,
  PUBLIC_HELP_RATE_LIMIT_WINDOW_MS
);

export default async function handler(req: any, res: any) {
  if (!ensurePostJson(req, res)) return;

  try {
    const fwd = req.headers?.['x-forwarded-for'];
    const clientIp =
      (typeof fwd === 'string' ? fwd.split(',')[0].trim() : '') ||
      req.socket?.remoteAddress ||
      'unknown';

    const limit = rateLimiter.check(clientIp);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      return res.status(429).json({
        error: `Too many questions sent too quickly. Please wait ${limit.retryAfterSeconds} seconds and try again.`,
        code: 'RATE_LIMITED',
      });
    }

    const body = await readJsonBody(req);
    const { message, history } = body || {};

    let cachedCatalog: Awaited<ReturnType<typeof loadPublicCatalogFromFirestore>> | null = null;
    const ensureCatalog = async () => {
      if (!cachedCatalog) cachedCatalog = await loadPublicCatalogFromFirestore();
      return cachedCatalog;
    };
    // Preload once per request so the synchronous read-only tool executors stay instant.
    const catalog = await ensureCatalog();

    const result = await runPublicHelpTurn({
      message,
      history,
      executors: {
        searchDishes: (filters) => filterAndRankPublicDishes(catalog.dishes, filters, 6),
        searchShops: (filters) => filterAndRankPublicShops(catalog.shops, filters, 5),
        getOverview: () => {
          const locationCounts = new Map<string, number>();
          for (const s of catalog.shops) {
            const label = [s.city, s.country].filter(Boolean).join(', ');
            if (label) locationCounts.set(label, (locationCounts.get(label) || 0) + 1);
          }
          const topLocations = Array.from(locationCounts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([label]) => label);
          return {
            totalShops: catalog.shops.length,
            openShops: catalog.shops.filter((s) => s.isOpen).length,
            totalItems: catalog.dishes.length,
            activeDailySpecials: catalog.activeDailySpecials,
            topLocations,
          };
        },
      },
    });

    return res.status(200).json({
      success: true,
      reply: result.reply,
      suggestions: result.suggestions,
    });
  } catch (err: any) {
    console.error('Vercel Public Help error:', err);
    const status =
      typeof err?.statusCode === 'number'
        ? err.statusCode
        : typeof err?.status === 'number'
        ? err.status
        : 500;
    const safeStatus = status >= 400 && status < 600 ? status : 500;
    const code =
      typeof err?.code === 'string' && err.code
        ? err.code
        : safeStatus === 429
        ? 'RATE_LIMITED'
        : safeStatus === 400
        ? 'INVALID_REQUEST'
        : safeStatus === 503
        ? 'AI_UNAVAILABLE'
        : 'HELP_ERROR';
    const message =
      safeStatus === 429
        ? 'Help assistant is busy right now. Please wait a moment and try again.'
        : safeStatus === 503
        ? 'Live AI help is temporarily unavailable. Please try again shortly.'
        : err?.message || 'Unable to answer right now. Please try again shortly.';
    return res.status(safeStatus).json({ error: message, code });
  }
}
