import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDynamicSeoMetadata,
  buildRegionalLandingPath,
  buildShopFoodEstablishmentJsonLd,
  COUNTRY_SEO_PATH_SLUGS,
  isSearchCrawlerUserAgent,
  parseRegionalLandingPath,
  SEO_REGION_LANDING_ROUTES,
} from './seoRoutingHelpers.ts';

test('parseRegionalLandingPath resolves country and city URLs cleanly without colliding with shops', () => {
  const bkk = parseRegionalLandingPath('/thailand/bangkok');
  assert.ok(bkk);
  assert.equal(bkk.countryName, 'Thailand');
  assert.equal(bkk.regionId, 'TH-BKK');
  assert.equal(bkk.isCountryRoot, false);

  const sg = parseRegionalLandingPath('/singapore/');
  assert.ok(sg);
  assert.equal(sg.countryName, 'Singapore');
  assert.equal(sg.regionId, 'SG-ALL');
  assert.equal(sg.isCountryRoot, true);

  const fw = parseRegionalLandingPath('/United-States/Fort-Wayne');
  assert.ok(fw);
  assert.equal(fw.countryName, 'United States');
  assert.equal(fw.regionId, 'US-FW');

  assert.equal(parseRegionalLandingPath('/shwe-yee-win'), null);
  assert.equal(parseRegionalLandingPath('/'), null);

  assert.equal(COUNTRY_SEO_PATH_SLUGS.has('myanmar'), true);
  assert.equal(COUNTRY_SEO_PATH_SLUGS.has('singapore'), true);
  assert.equal(COUNTRY_SEO_PATH_SLUGS.has('united-states'), true);
});

test('buildRegionalLandingPath maps regionId or falls back to country root path', () => {
  assert.equal(buildRegionalLandingPath('Thailand', 'TH-BKK'), '/thailand/bangkok');
  assert.equal(buildRegionalLandingPath('Thailand', 'TH-PKT'), '/thailand');
  assert.equal(buildRegionalLandingPath('Singapore', 'SG-ALL'), '/singapore');
  assert.equal(buildRegionalLandingPath('Unknown Country', 'XX-ALL'), '/');
  assert.equal(SEO_REGION_LANDING_ROUTES.length, 26);
});

test('isSearchCrawlerUserAgent identifies search and link preview bots while returning false for normal browsers', () => {
  assert.equal(
    isSearchCrawlerUserAgent(
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'
    ),
    true
  );
  assert.equal(
    isSearchCrawlerUserAgent('Google-InspectionTool/1.0'),
    true
  );
  assert.equal(
    isSearchCrawlerUserAgent('Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)'),
    true
  );
  assert.equal(
    isSearchCrawlerUserAgent(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36'
    ),
    false
  );
  assert.equal(isSearchCrawlerUserAgent(''), false);
});

test('buildShopFoodEstablishmentJsonLd outputs valid Schema.org FoodEstablishment JSON-LD', () => {
  const jsonLd = buildShopFoodEstablishmentJsonLd({
    id: 'shop_1',
    name: 'Shwe Yee Win Kitchen',
    bio: 'Authentic Yangon Mohinga and weekly specials.',
    cuisineType: 'Traditional Shan & Bamar',
    city: 'Bangkok',
    country: 'Thailand',
    phoneNumber: '+66812345678',
    coverImage: '/assets/cover.jpg',
  });

  assert.equal(jsonLd['@type'], 'FoodEstablishment');
  assert.equal(jsonLd.name, 'Shwe Yee Win Kitchen');
  assert.equal(jsonLd.url, 'https://burmeal.astronerd.me/shwe-yee-win-kitchen');
  assert.deepEqual(jsonLd.servesCuisine, ['Burmese', 'Myanmar', 'Traditional Shan & Bamar']);
  assert.equal(jsonLd.telephone, '+66812345678');
  assert.equal(jsonLd.image, 'https://burmeal.astronerd.me/assets/cover.jpg');
  assert.equal(jsonLd.hasMenu, 'https://burmeal.astronerd.me/shwe-yee-win-kitchen#menu');
  assert.deepEqual(jsonLd.areaServed, { '@type': 'City', name: 'Bangkok' });
});

test('buildDynamicSeoMetadata tailors title, canonical URL, robots, and JSON-LD per view', () => {
  const regional = buildDynamicSeoMetadata({
    currentTab: 'feed',
    pathname: '/thailand/bangkok?filter=halal',
  });
  assert.equal(
    regional.title,
    'Burmese Home Cooking & Myanmar Food in Bangkok | BurMeal'
  );
  assert.equal(regional.canonicalUrl, 'https://burmeal.astronerd.me/thailand/bangkok');
  assert.ok(regional.robots.startsWith('index, follow'));
  assert.ok(regional.structuredDataJson?.includes('CollectionPage'));

  const shopMeta = buildDynamicSeoMetadata({
    currentTab: 'shop_detail',
    viewedShop: {
      id: 'shp_1',
      name: 'Siam Burmese Kitchen',
      city: 'Bangkok',
      country: 'Thailand',
    },
  });
  assert.equal(shopMeta.title, 'Siam Burmese Kitchen | BurMeal');
  assert.equal(shopMeta.canonicalUrl, 'https://burmeal.astronerd.me/siam-burmese-kitchen');
  assert.ok(shopMeta.structuredDataJson?.includes('FoodEstablishment'));

  const settingsMeta = buildDynamicSeoMetadata({
    currentTab: 'settings',
    pathname: '/thailand/bangkok',
  });
  assert.equal(settingsMeta.robots, 'noindex, nofollow');
});
