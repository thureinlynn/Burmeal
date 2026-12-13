import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COUNTRY_COVER_DESIGNS,
  DEFAULT_PLACEHOLDER_COVER,
  LOCAL_COUNTRY_COVER_DESIGNS,
  SUPABASE_REGIONAL_COVER_BASE,
  getCountryCoverDesign,
  getLocalCountryCoverDesign,
  isDefaultCoverImage,
  resolveCountryCode,
  resolveCoverDesign,
} from './coverDesigns.ts';

test('isDefaultCoverImage detects empty, legacy hero spread, local country covers, and removed food covers', () => {
  assert.equal(isDefaultCoverImage(undefined), true);
  assert.equal(isDefaultCoverImage(''), true);
  assert.equal(isDefaultCoverImage('   '), true);
  assert.equal(isDefaultCoverImage(DEFAULT_PLACEHOLDER_COVER), true);
  assert.equal(isDefaultCoverImage('/src/assets/images/food_cover_kitchen_1794568119889.jpg'), true);
  assert.equal(isDefaultCoverImage('/src/assets/images/country_cover_mm_1794569770146.jpg'), true);
  assert.equal(isDefaultCoverImage('/custom/shop-banner.jpg'), false);
});

test('COUNTRY_COVER_DESIGNS maps each of the 12 supported regions/countries to a unique Supabase Storage URL', () => {
  const values = Object.values(COUNTRY_COVER_DESIGNS);
  assert.equal(values.length, 12);
  assert.equal(new Set(values).size, 12);
  for (const url of values) {
    assert.ok(url.startsWith(`${SUPABASE_REGIONAL_COVER_BASE}/country_cover_`));
    assert.match(url, /\/country_cover_[a-z]{2}_\d+\.jpg$/);
  }
});

test('resolveCountryCode, getCountryCoverDesign, and getLocalCountryCoverDesign resolve countries and fallbacks', () => {
  assert.equal(resolveCountryCode('Myanmar'), 'MM');
  assert.equal(resolveCountryCode('Thailand'), 'TH');
  assert.equal(resolveCountryCode('Singapore'), 'SG');
  assert.equal(resolveCountryCode('Malaysia'), 'MY');
  assert.equal(resolveCountryCode('Japan'), 'JP');
  assert.equal(resolveCountryCode('United States'), 'US');
  assert.equal(resolveCountryCode('European Union'), 'EU');
  assert.equal(resolveCountryCode('Germany'), 'EU');
  assert.equal(resolveCountryCode('United Kingdom'), 'GB');
  assert.equal(resolveCountryCode('UK'), 'GB');
  assert.equal(resolveCountryCode('South Korea'), 'KR');
  assert.equal(resolveCountryCode('Australia'), 'AU');
  assert.equal(resolveCountryCode('UAE'), 'AE');
  assert.equal(resolveCountryCode('United Arab Emirates'), 'AE');
  assert.equal(resolveCountryCode('Vietnam'), 'VN');
  assert.equal(resolveCountryCode(undefined, 'AE-DXB'), 'AE');
  assert.equal(resolveCountryCode(undefined, 'VN-SGN'), 'VN');
  assert.equal(resolveCountryCode(undefined, 'JP-TYO'), 'JP');
  assert.equal(getCountryCoverDesign('Japan'), COUNTRY_COVER_DESIGNS.JP);
  assert.equal(getCountryCoverDesign('UAE'), COUNTRY_COVER_DESIGNS.AE);
  assert.equal(getCountryCoverDesign('Vietnam'), COUNTRY_COVER_DESIGNS.VN);
  assert.equal(getCountryCoverDesign('Unknown Country'), COUNTRY_COVER_DESIGNS.MM);
  assert.equal(getLocalCountryCoverDesign('Japan'), LOCAL_COUNTRY_COVER_DESIGNS.JP);
  assert.equal(getLocalCountryCoverDesign('UAE'), LOCAL_COUNTRY_COVER_DESIGNS.AE);
  assert.equal(getLocalCountryCoverDesign('Vietnam'), LOCAL_COUNTRY_COVER_DESIGNS.VN);
});

test('resolveCoverDesign applies Supabase regional flat design for default covers and preserves custom covers', () => {
  const custom = 'https://example.com/custom-shop.jpg';
  assert.equal(resolveCoverDesign(custom, 'Thailand', 'Bangkok'), custom);

  assert.equal(
    resolveCoverDesign(DEFAULT_PLACEHOLDER_COVER, 'Thailand', 'Bangkok'),
    COUNTRY_COVER_DESIGNS.TH
  );
  assert.equal(
    resolveCoverDesign(DEFAULT_PLACEHOLDER_COVER, 'Vietnam', 'Ho Chi Minh City'),
    COUNTRY_COVER_DESIGNS.VN
  );
  assert.equal(
    resolveCoverDesign(DEFAULT_PLACEHOLDER_COVER, 'UAE', 'Dubai'),
    COUNTRY_COVER_DESIGNS.AE
  );
  assert.equal(
    resolveCoverDesign(LOCAL_COUNTRY_COVER_DESIGNS.MM, 'Myanmar', 'Yangon Region'),
    COUNTRY_COVER_DESIGNS.MM
  );
  assert.equal(
    resolveCoverDesign('/src/assets/images/food_cover_wok_1794568120622.jpg', 'Japan', 'Tokyo'),
    COUNTRY_COVER_DESIGNS.JP
  );
  assert.equal(isDefaultCoverImage(COUNTRY_COVER_DESIGNS.TH), true);
  assert.equal(isDefaultCoverImage(COUNTRY_COVER_DESIGNS.VN), true);
  assert.equal(isDefaultCoverImage(COUNTRY_COVER_DESIGNS.AE), true);
  assert.equal(
    resolveCoverDesign(
      'https://www.google.com/imgres?imgurl=https%3A%2F%2Fcdn.example.com%2Fmy-cover.jpg',
      'Thailand',
      'Bangkok'
    ),
    'https://cdn.example.com/my-cover.jpg'
  );
});
