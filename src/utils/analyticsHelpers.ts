import type { CookieConsentPreferences } from './cookieConsentHelpers';

export interface AnalyticsTabContext {
  tab: string;
  country?: string;
  region?: string;
  pagePath?: string;
  pageLocation?: string;
}

export interface AnalyticsItemInput {
  id: string;
  title: string;
  category?: string;
  menuType?: string;
  price?: number;
  shopName?: string;
}

export function shouldEnableFirebaseAnalytics(
  consent: CookieConsentPreferences | null | undefined
): boolean {
  return consent?.analytics !== false;
}

export function getGaDisableKey(measurementId: string): string {
  return `ga-disable-${measurementId.trim()}`;
}

export function buildAnalyticsConsentState(enabled: boolean): {
  analytics_storage: 'granted' | 'denied';
  ad_storage: 'denied';
  ad_user_data: 'denied';
  ad_personalization: 'denied';
} {
  return {
    analytics_storage: enabled ? 'granted' : 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  };
}

export function buildGtagEventParams(
  measurementId: string,
  eventParams?: Record<string, unknown>
): Record<string, unknown> {
  return {
    ...(eventParams || {}),
    send_to: measurementId,
    transport_type: 'beacon',
  };
}

export function createPageViewFingerprint(params: Record<string, string>): string {
  return [
    params.screen_name || '',
    params.page_path || '',
    params.region_country || '',
    params.region_name || '',
  ].join('|');
}

export function buildPageViewAnalyticsParams(context: AnalyticsTabContext): Record<string, string> {
  const safeTab = (context.tab || 'feed').trim().slice(0, 80);
  const params: Record<string, string> = {
    page_title: `BurMeal - ${safeTab}`,
    screen_name: safeTab,
  };

  if (context.pagePath) {
    params.page_path = context.pagePath.slice(0, 200);
  }
  if (context.pageLocation) {
    params.page_location = context.pageLocation.slice(0, 500);
  }
  if (context.country) {
    params.region_country = context.country.trim().slice(0, 80);
  }
  if (context.region) {
    params.region_name = context.region.trim().slice(0, 120);
  }

  return params;
}

export function buildItemViewAnalyticsParams(item: AnalyticsItemInput): Record<string, unknown> {
  const numericPrice = typeof item.price === 'number' && Number.isFinite(item.price) && item.price >= 0
    ? item.price
    : 0;

  return {
    value: numericPrice,
    items: [
      {
        item_id: String(item.id || '').slice(0, 100),
        item_name: String(item.title || '').slice(0, 100),
        item_category: String(item.category || item.menuType || 'Dish').slice(0, 100),
        item_brand: String(item.shopName || 'BurMeal Kitchen').slice(0, 100),
        price: numericPrice,
      },
    ],
  };
}

