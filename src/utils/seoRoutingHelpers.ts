import { CANONICAL_PUBLIC_ORIGIN, SHARE_LOGO_PATH } from './seoMetaHelpers';
import { buildShopSlug } from './shareHelpers';

export interface SeoRegionRoute {
  path: string;
  countryName: string;
  regionId: string;
  label: string;
  countryLabel: string;
  isCountryRoot: boolean;
  highlight?: boolean;
}

export const SEO_REGION_LANDING_ROUTES: SeoRegionRoute[] = [
  {
    path: '/myanmar',
    countryName: 'Myanmar',
    regionId: 'MM-ALL',
    label: 'Myanmar',
    countryLabel: 'Myanmar',
    isCountryRoot: true,
    highlight: true,
  },
  {
    path: '/myanmar/yangon',
    countryName: 'Myanmar',
    regionId: 'MM-YGN',
    label: 'Yangon',
    countryLabel: 'Myanmar',
    isCountryRoot: false,
    highlight: true,
  },
  {
    path: '/myanmar/mandalay',
    countryName: 'Myanmar',
    regionId: 'MM-MDY',
    label: 'Mandalay',
    countryLabel: 'Myanmar',
    isCountryRoot: false,
    highlight: true,
  },
  {
    path: '/thailand',
    countryName: 'Thailand',
    regionId: 'TH-ALL',
    label: 'Thailand',
    countryLabel: 'Thailand',
    isCountryRoot: true,
  },
  {
    path: '/thailand/bangkok',
    countryName: 'Thailand',
    regionId: 'TH-BKK',
    label: 'Bangkok',
    countryLabel: 'Thailand',
    isCountryRoot: false,
    highlight: true,
  },
  {
    path: '/thailand/chiang-mai',
    countryName: 'Thailand',
    regionId: 'TH-CNX',
    label: 'Chiang Mai',
    countryLabel: 'Thailand',
    isCountryRoot: false,
    highlight: true,
  },
  {
    path: '/singapore',
    countryName: 'Singapore',
    regionId: 'SG-ALL',
    label: 'Singapore',
    countryLabel: 'Singapore',
    isCountryRoot: true,
    highlight: true,
  },
  {
    path: '/malaysia',
    countryName: 'Malaysia',
    regionId: 'MY-ALL',
    label: 'Malaysia',
    countryLabel: 'Malaysia',
    isCountryRoot: true,
  },
  {
    path: '/malaysia/kuala-lumpur',
    countryName: 'Malaysia',
    regionId: 'MY-KL',
    label: 'Kuala Lumpur',
    countryLabel: 'Malaysia',
    isCountryRoot: false,
    highlight: true,
  },
  {
    path: '/united-states',
    countryName: 'United States',
    regionId: 'US-ALL',
    label: 'United States',
    countryLabel: 'United States',
    isCountryRoot: true,
  },
  {
    path: '/united-states/fort-wayne',
    countryName: 'United States',
    regionId: 'US-FW',
    label: 'Fort Wayne & Indiana',
    countryLabel: 'United States',
    isCountryRoot: false,
    highlight: true,
  },
  {
    path: '/united-states/new-york',
    countryName: 'United States',
    regionId: 'US-NYC',
    label: 'New York City',
    countryLabel: 'United States',
    isCountryRoot: false,
    highlight: true,
  },
  {
    path: '/united-states/san-francisco',
    countryName: 'United States',
    regionId: 'US-SF',
    label: 'San Francisco & Bay Area',
    countryLabel: 'United States',
    isCountryRoot: false,
    highlight: true,
  },
  {
    path: '/united-states/los-angeles',
    countryName: 'United States',
    regionId: 'US-LA',
    label: 'Los Angeles & SoCal',
    countryLabel: 'United States',
    isCountryRoot: false,
    highlight: true,
  },
  {
    path: '/united-kingdom',
    countryName: 'United Kingdom',
    regionId: 'GB-ALL',
    label: 'United Kingdom',
    countryLabel: 'United Kingdom',
    isCountryRoot: true,
  },
  {
    path: '/united-kingdom/london',
    countryName: 'United Kingdom',
    regionId: 'GB-LDN',
    label: 'London',
    countryLabel: 'United Kingdom',
    isCountryRoot: false,
    highlight: true,
  },
  {
    path: '/japan',
    countryName: 'Japan',
    regionId: 'JP-ALL',
    label: 'Japan',
    countryLabel: 'Japan',
    isCountryRoot: true,
  },
  {
    path: '/japan/tokyo',
    countryName: 'Japan',
    regionId: 'JP-TYO',
    label: 'Tokyo',
    countryLabel: 'Japan',
    isCountryRoot: false,
    highlight: true,
  },
  {
    path: '/australia',
    countryName: 'Australia',
    regionId: 'AU-ALL',
    label: 'Australia',
    countryLabel: 'Australia',
    isCountryRoot: true,
  },
  {
    path: '/australia/melbourne',
    countryName: 'Australia',
    regionId: 'AU-MEL',
    label: 'Melbourne',
    countryLabel: 'Australia',
    isCountryRoot: false,
    highlight: true,
  },
  {
    path: '/australia/sydney',
    countryName: 'Australia',
    regionId: 'AU-SYD',
    label: 'Sydney',
    countryLabel: 'Australia',
    isCountryRoot: false,
    highlight: true,
  },
  {
    path: '/south-korea',
    countryName: 'South Korea',
    regionId: 'KR-ALL',
    label: 'South Korea',
    countryLabel: 'South Korea',
    isCountryRoot: true,
  },
  {
    path: '/south-korea/seoul',
    countryName: 'South Korea',
    regionId: 'KR-SEL',
    label: 'Seoul',
    countryLabel: 'South Korea',
    isCountryRoot: false,
    highlight: true,
  },
  {
    path: '/european-union',
    countryName: 'European Union',
    regionId: 'EU-ALL',
    label: 'European Union',
    countryLabel: 'European Union',
    isCountryRoot: true,
    highlight: true,
  },
  {
    path: '/uae',
    countryName: 'UAE',
    regionId: 'AE-ALL',
    label: 'UAE',
    countryLabel: 'UAE',
    isCountryRoot: true,
    highlight: true,
  },
  {
    path: '/vietnam',
    countryName: 'Vietnam',
    regionId: 'VN-ALL',
    label: 'Vietnam',
    countryLabel: 'Vietnam',
    isCountryRoot: true,
    highlight: true,
  },
];

export const COUNTRY_SEO_PATH_SLUGS = new Set(
  SEO_REGION_LANDING_ROUTES.filter((r) => r.isCountryRoot).map((r) =>
    r.path.replace(/^\/+/, '').toLowerCase()
  )
);

const ROUTE_BY_PATH = new Map<string, SeoRegionRoute>(
  SEO_REGION_LANDING_ROUTES.map((r) => [r.path.toLowerCase(), r])
);

const ROUTE_BY_REGION_ID = new Map<string, SeoRegionRoute>(
  SEO_REGION_LANDING_ROUTES.map((r) => [r.regionId.toUpperCase(), r])
);

const ROUTE_BY_COUNTRY_NAME = new Map<string, SeoRegionRoute>(
  SEO_REGION_LANDING_ROUTES.filter((r) => r.isCountryRoot).map((r) => [
    r.countryName.toLowerCase(),
    r,
  ])
);

export function parseRegionalLandingPath(pathname: string): SeoRegionRoute | null {
  if (!pathname || typeof pathname !== 'string') return null;
  const clean = pathname.split('?')[0].split('#')[0].trim().replace(/\/+$/, '').toLowerCase();
  if (!clean) return null;
  const normalized = clean.startsWith('/') ? clean : `/${clean}`;
  return ROUTE_BY_PATH.get(normalized) ?? null;
}

export function buildRegionalLandingPath(countryName?: string, regionId?: string): string {
  const cleanRegion = (regionId || '').trim().toUpperCase();
  if (cleanRegion) {
    const byRegion = ROUTE_BY_REGION_ID.get(cleanRegion);
    if (byRegion) return byRegion.path;
  }
  const cleanCountry = (countryName || '').trim().toLowerCase();
  if (cleanCountry) {
    const byCountry = ROUTE_BY_COUNTRY_NAME.get(cleanCountry);
    if (byCountry) return byCountry.path;
  }
  return '/';
}

const CRAWLER_USER_AGENT_RE =
  /googlebot|google-inspectiontool|storebot-google|adsbot-google|apis-google|mediapartners-google|bingbot|applebot|duckduckbot|baiduspider|yandexbot|slurp|sogou|exabot|facebookexternalhit|facebot|twitterbot|linkedinbot|slackbot|telegrambot|discordbot|pinterest|screaming\s*frog|chrome-lighthouse/i;

export function isSearchCrawlerUserAgent(userAgent?: string): boolean {
  if (!userAgent || typeof userAgent !== 'string') return false;
  return CRAWLER_USER_AGENT_RE.test(userAgent);
}

function toAbsoluteUrl(value: string | undefined, origin: string): string {
  const cleanOrigin = (origin || CANONICAL_PUBLIC_ORIGIN).replace(/\/+$/, '');
  const trimmed = (value || '').trim();
  if (!trimmed) return `${cleanOrigin}${SHARE_LOGO_PATH}`;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return `${cleanOrigin}${trimmed}`;
  return `${cleanOrigin}/${trimmed}`;
}

export interface SeoShopInput {
  id: string;
  name: string;
  bio?: string;
  cuisineType?: string;
  city?: string;
  region?: string;
  country?: string;
  phoneNumber?: string;
  whatsappPhone?: string;
  coverImage?: string;
  profileImageUrl?: string;
  avatarImage?: string;
}

export interface SeoItemInput {
  id: string;
  title: string;
  description?: string;
  image?: string;
}

export function buildShopFoodEstablishmentJsonLd(
  shop: SeoShopInput,
  knownShops?: Array<{ id: string; name: string }>,
  origin = CANONICAL_PUBLIC_ORIGIN
): Record<string, unknown> {
  const cleanOrigin = (origin || CANONICAL_PUBLIC_ORIGIN).replace(/\/+$/, '');
  const slug = buildShopSlug({ id: shop.id, name: shop.name }, knownShops);
  const shopUrl = `${cleanOrigin}/${encodeURIComponent(slug)}`;

  const cuisines = ['Burmese', 'Myanmar'];
  const extraCuisine = (shop.cuisineType || '').trim();
  if (
    extraCuisine &&
    !cuisines.some((c) => c.toLowerCase() === extraCuisine.toLowerCase())
  ) {
    cuisines.push(extraCuisine);
  }

  const areaName =
    (shop.city || '').trim() ||
    (shop.region || '').trim() ||
    (shop.country || '').trim() ||
    'Myanmar';

  const telephone = (shop.phoneNumber || shop.whatsappPhone || '').trim();
  const imageUrl = toAbsoluteUrl(
    shop.coverImage || shop.profileImageUrl || shop.avatarImage,
    cleanOrigin
  );

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'FoodEstablishment',
    '@id': `${shopUrl}#foodestablishment`,
    name: shop.name,
    url: shopUrl,
    servesCuisine: cuisines,
    image: imageUrl,
    areaServed: {
      '@type': shop.city ? 'City' : 'AdministrativeArea',
      name: areaName,
    },
    hasMenu: `${shopUrl}#menu`,
    isPartOf: { '@id': `${CANONICAL_PUBLIC_ORIGIN}/#website` },
  };

  if (shop.bio?.trim()) {
    schema.description = shop.bio.trim().slice(0, 300);
  }
  if (telephone) {
    schema.telephone = telephone;
  }

  return schema;
}

export function buildRegionalCollectionJsonLd(
  route: SeoRegionRoute,
  origin = CANONICAL_PUBLIC_ORIGIN
): Record<string, unknown> {
  const cleanOrigin = (origin || CANONICAL_PUBLIC_ORIGIN).replace(/\/+$/, '');
  const pageUrl = `${cleanOrigin}${route.path}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${pageUrl}#webpage`,
    url: pageUrl,
    name: `Burmese Home Cooking & Myanmar Food in ${route.label} | BurMeal`,
    description: `Explore verified Burmese home kitchens, weekly menus, Mohinga, Shan noodles, Tea Leaf Salad, and Myanmar groceries in ${route.label}.`,
    inLanguage: ['en', 'my'],
    about: {
      '@type': route.isCountryRoot ? 'Country' : 'City',
      name: route.label,
    },
    isPartOf: { '@id': `${CANONICAL_PUBLIC_ORIGIN}/#website` },
  };
}

export interface DynamicSeoMetadata {
  title: string;
  description: string;
  canonicalUrl: string;
  ogUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  robots: string;
  structuredDataJson: string | null;
}

const DEFAULT_INDEX_ROBOTS =
  'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';
const NOINDEX_ROBOTS = 'noindex, nofollow';

const PRIVATE_TABS = new Set([
  'settings',
  'saved',
  'following',
  'profile',
  'shop_overview',
  'shop_menus',
  'shop_profile',
  'shop_settings',
  'admin',
]);

export function buildDynamicSeoMetadata(params: {
  currentTab: string;
  viewedShop?: SeoShopInput;
  selectedItem?: SeoItemInput | null;
  knownShops?: Array<{ id: string; name: string }>;
  pathname?: string;
  selectedCountry?: string;
  selectedRegionId?: string;
  origin?: string;
}): DynamicSeoMetadata {
  const cleanOrigin = (params.origin || CANONICAL_PUBLIC_ORIGIN).replace(/\/+$/, '');
  const defaultImage = `${cleanOrigin}${SHARE_LOGO_PATH}`;

  if (params.viewedShop) {
    const slug = buildShopSlug(
      { id: params.viewedShop.id, name: params.viewedShop.name },
      params.knownShops
    );
    const shopCanonical = `${CANONICAL_PUBLIC_ORIGIN}/${encodeURIComponent(slug)}`;
    const place = [params.viewedShop.city, params.viewedShop.country]
      .filter(Boolean)
      .join(', ');

    if (params.selectedItem) {
      const itemCanonical = `${shopCanonical}?item=${encodeURIComponent(params.selectedItem.id)}`;
      const title = `${params.selectedItem.title} — ${params.viewedShop.name} | BurMeal`;
      const description =
        (params.selectedItem.description || '').trim().slice(0, 160) ||
        `Order ${params.selectedItem.title} from ${params.viewedShop.name}${place ? ` in ${place}` : ''} on BurMeal.`;
      const ogImage = toAbsoluteUrl(
        params.selectedItem.image || params.viewedShop.coverImage || params.viewedShop.avatarImage,
        cleanOrigin
      );
      return {
        title,
        description,
        canonicalUrl: itemCanonical,
        ogUrl: `${cleanOrigin}/${encodeURIComponent(slug)}?item=${encodeURIComponent(params.selectedItem.id)}`,
        ogTitle: title,
        ogDescription: description,
        ogImage,
        robots: DEFAULT_INDEX_ROBOTS,
        structuredDataJson: JSON.stringify(
          buildShopFoodEstablishmentJsonLd(params.viewedShop, params.knownShops, CANONICAL_PUBLIC_ORIGIN)
        ),
      };
    }

    const title = `${params.viewedShop.name} | BurMeal`;
    const description =
      (params.viewedShop.bio || '').trim().slice(0, 160) ||
      `Browse menus, weekly specials, and direct contact info for ${params.viewedShop.name}${place ? ` in ${place}` : ''} on BurMeal.`;
    const ogImage = toAbsoluteUrl(
      params.viewedShop.coverImage ||
        params.viewedShop.profileImageUrl ||
        params.viewedShop.avatarImage,
      cleanOrigin
    );

    return {
      title,
      description,
      canonicalUrl: shopCanonical,
      ogUrl: `${cleanOrigin}/${encodeURIComponent(slug)}`,
      ogTitle: title,
      ogDescription: description,
      ogImage,
      robots: DEFAULT_INDEX_ROBOTS,
      structuredDataJson: JSON.stringify(
        buildShopFoodEstablishmentJsonLd(params.viewedShop, params.knownShops, CANONICAL_PUBLIC_ORIGIN)
      ),
    };
  }

  if (params.selectedItem) {
    const title = `${params.selectedItem.title} | BurMeal`;
    const description =
      (params.selectedItem.description || '').trim().slice(0, 160) ||
      `Discover authentic Burmese dish ${params.selectedItem.title} on BurMeal.`;
    const ogImage = toAbsoluteUrl(params.selectedItem.image, cleanOrigin);
    return {
      title,
      description,
      canonicalUrl: `${CANONICAL_PUBLIC_ORIGIN}/?item=${encodeURIComponent(params.selectedItem.id)}`,
      ogUrl: `${cleanOrigin}/?item=${encodeURIComponent(params.selectedItem.id)}`,
      ogTitle: title,
      ogDescription: description,
      ogImage,
      robots: DEFAULT_INDEX_ROBOTS,
      structuredDataJson: null,
    };
  }

  const regionalRoute = parseRegionalLandingPath(params.pathname || '');
  const isPrivate = PRIVATE_TABS.has(params.currentTab);

  if (regionalRoute && !isPrivate) {
    const title = `Burmese Home Cooking & Myanmar Food in ${regionalRoute.label} | BurMeal`;
    const description = `Connect with verified Burmese home cooks and Myanmar food shops in ${regionalRoute.label}. Browse Mohinga, Shan noodles, curries, Halal & Vegetarian menus, and Burmese groceries.`;
    return {
      title,
      description,
      canonicalUrl: `${CANONICAL_PUBLIC_ORIGIN}${regionalRoute.path}`,
      ogUrl: `${cleanOrigin}${regionalRoute.path}`,
      ogTitle: title,
      ogDescription: description,
      ogImage: defaultImage,
      robots: DEFAULT_INDEX_ROBOTS,
      structuredDataJson: JSON.stringify(
        buildRegionalCollectionJsonLd(regionalRoute, CANONICAL_PUBLIC_ORIGIN)
      ),
    };
  }

  const title = 'BurMeal – Authentic Burmese Home Cooking, Weekly Menus & Grocery';
  const description =
    'Connect with verified Burmese home cooks and Myanmar food shops near you. Browse Mohinga, Shan noodles, curries, Halal & Vegetarian menus, and groceries.';
  return {
    title,
    description,
    canonicalUrl: `${CANONICAL_PUBLIC_ORIGIN}/`,
    ogUrl: `${cleanOrigin}/`,
    ogTitle: 'BurMeal – Authentic Burmese Home Cooking & Motherland Food',
    ogDescription:
      'Discover verified Burmese home kitchens, rotating weekly specials, Mohinga, Shan noodles, and Myanmar pantry staples near you.',
    ogImage: defaultImage,
    robots: isPrivate ? NOINDEX_ROBOTS : DEFAULT_INDEX_ROBOTS,
    structuredDataJson: null,
  };
}
