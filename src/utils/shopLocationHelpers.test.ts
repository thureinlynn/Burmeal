import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasValidCoordinates,
  parseCoordinateInput,
  getDefaultCenterForCountry,
  buildGoogleMapsDirectionsUrl,
  buildShopLocationLinks,
  buildOsmNominatimSearchUrl,
  parseOsmNominatimResult,
  getShopProfileImage,
  normalizeExternalImageUrl,
  normalizeWebsiteUrl,
  extractSupabaseStoragePath,
  extractDeletableSupabasePath,
  resolveImageMimeType,
  buildSupabaseProfilePath,
  buildSupabaseCoverPath,
  validateProfileImageFile,
  validateCoverImageFile,
  MAX_MENU_ITEM_IMAGE_BYTES,
  buildSupabaseMenuItemPath,
  validateMenuItemImageFile,
  isSupabaseStorageUrl,
  isPublicHttpUrl,
} from './shopLocationHelpers';

test('hasValidCoordinates validates latitude and longitude ranges strictly', () => {
  assert.equal(hasValidCoordinates(16.8409, 96.1735), true);
  assert.equal(hasValidCoordinates(-90, 180), true);
  assert.equal(hasValidCoordinates(91, 96), false);
  assert.equal(hasValidCoordinates(16.8, -181), false);
  assert.equal(hasValidCoordinates(undefined, 96), false);
  assert.equal(hasValidCoordinates(NaN, 96), false);
});

test('parseCoordinateInput parses valid coordinates and rejects invalid inputs', () => {
  assert.equal(parseCoordinateInput(' 16.8409123 ', 'lat'), 16.840912);
  assert.equal(parseCoordinateInput('96.1735', 'lng'), 96.1735);
  assert.equal(parseCoordinateInput('95', 'lat'), undefined);
  assert.equal(parseCoordinateInput('abc', 'lng'), undefined);
  assert.equal(parseCoordinateInput('', 'lat'), undefined);
});

test('getDefaultCenterForCountry prioritizes city then country fallback', () => {
  assert.deepEqual(getDefaultCenterForCountry('Myanmar', 'Mandalay'), { lat: 21.9588, lng: 96.0891 });
  assert.deepEqual(getDefaultCenterForCountry('Thailand', 'Chiang Mai'), { lat: 18.7883, lng: 98.9853 });
  assert.deepEqual(getDefaultCenterForCountry('Singapore', ''), { lat: 1.3521, lng: 103.8198 });
  assert.deepEqual(getDefaultCenterForCountry('UAE', 'Abu Dhabi'), { lat: 24.4539, lng: 54.3773 });
  assert.deepEqual(getDefaultCenterForCountry('UAE', ''), { lat: 25.2048, lng: 55.2708 });
  assert.deepEqual(getDefaultCenterForCountry('Vietnam', 'Hanoi'), { lat: 21.0285, lng: 105.8542 });
  assert.deepEqual(getDefaultCenterForCountry('Vietnam', ''), { lat: 10.8231, lng: 106.6297 });
  assert.deepEqual(getDefaultCenterForCountry('Unknown', ''), { lat: 16.8409, lng: 96.1735 });
});

test('buildGoogleMapsDirectionsUrl prefers exact coordinates and falls back to address', () => {
  assert.equal(
    buildGoogleMapsDirectionsUrl({
      latitude: 16.8409,
      longitude: 96.1735,
      address: '78th Street',
      city: 'Mandalay',
    }),
    'https://www.google.com/maps/dir/?api=1&destination=16.840900,96.173500'
  );

  assert.equal(
    buildGoogleMapsDirectionsUrl({
      address: '111 North Bridge Road',
      city: 'Singapore',
      country: 'Singapore',
    }),
    'https://www.google.com/maps/dir/?api=1&destination=111%20North%20Bridge%20Road%2C%20Singapore%2C%20Singapore'
  );

  assert.equal(buildGoogleMapsDirectionsUrl({}), null);
});

test('buildShopLocationLinks generates Google Maps, Apple Maps, and OpenStreetMap search/pin URLs without directions routing', () => {
  const withCoords = buildShopLocationLinks({
    name: 'Shwe Yee Win',
    latitude: 16.8409,
    longitude: 96.1735,
    address: 'No. 12 Inya Road',
    city: 'Yangon',
    country: 'Myanmar',
  });
  assert.equal(withCoords.hasCoordinates, true);
  assert.equal(
    withCoords.googleMapsUrl,
    'https://www.google.com/maps/search/?api=1&query=16.840900,96.173500'
  );
  assert.equal(
    withCoords.appleMapsUrl,
    'https://maps.apple.com/?ll=16.840900,96.173500&q=Shwe%20Yee%20Win'
  );
  assert.equal(
    withCoords.openStreetMapUrl,
    'https://www.openstreetmap.org/?mlat=16.840900&mlon=96.173500#map=16/16.840900/96.173500'
  );

  const addressOnly = buildShopLocationLinks({
    name: 'Golden Taste',
    address: '111 North Bridge Road',
    city: 'Singapore',
    country: 'Singapore',
  });
  assert.equal(addressOnly.hasCoordinates, false);
  assert.equal(
    addressOnly.googleMapsUrl,
    'https://www.google.com/maps/search/?api=1&query=111%20North%20Bridge%20Road%2C%20Singapore%2C%20Singapore'
  );
  assert.equal(
    addressOnly.appleMapsUrl,
    'https://maps.apple.com/?q=111%20North%20Bridge%20Road%2C%20Singapore%2C%20Singapore'
  );
  assert.equal(
    addressOnly.openStreetMapUrl,
    'https://www.openstreetmap.org/search?query=111%20North%20Bridge%20Road%2C%20Singapore%2C%20Singapore'
  );

  const empty = buildShopLocationLinks({});
  assert.equal(empty.googleMapsUrl, null);
  assert.equal(empty.appleMapsUrl, null);
  assert.equal(empty.openStreetMapUrl, null);
});

test('getShopProfileImage prefers Supabase profileImageUrl over avatarImage', () => {
  assert.equal(
    getShopProfileImage({
      profileImageUrl: 'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/public/u1-123.png',
      avatarImage: 'https://api.dicebear.com/7.x/identicon/svg?seed=shop',
    }),
    'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/public/u1-123.png'
  );

  assert.equal(
    getShopProfileImage({
      profileImageUrl: '',
      avatarImage: 'https://api.dicebear.com/7.x/identicon/svg?seed=shop',
    }),
    'https://api.dicebear.com/7.x/identicon/svg?seed=shop'
  );

  assert.equal(
    getShopProfileImage({
      profileImageUrl: '',
      avatarImage: '',
    }),
    ''
  );
});

test('normalizeExternalImageUrl cleans external website addresses, unwraps Google/NextJS links, and blocks unsafe schemes', () => {
  assert.equal(
    normalizeExternalImageUrl('  "https://example.com/photo.jpg"  '),
    'https://example.com/photo.jpg'
  );
  assert.equal(
    normalizeExternalImageUrl('//cdn.example.com/banner.webp'),
    'https://cdn.example.com/banner.webp'
  );
  assert.equal(
    normalizeExternalImageUrl(
      'https://www.google.com/imgres?imgurl=https%3A%2F%2Fupload.wikimedia.org%2Fdish.jpg&tbnid=123'
    ),
    'https://upload.wikimedia.org/dish.jpg'
  );
  assert.equal(
    normalizeExternalImageUrl(
      'https://foodsite.com/_next/image?url=https%3A%2F%2Fimages.foodsite.com%2Fhero.png&w=1200'
    ),
    'https://images.foodsite.com/hero.png'
  );
  assert.equal(normalizeExternalImageUrl('javascript:alert(1)'), '');
});

test('normalizeWebsiteUrl normalizes website domains and rejects unsafe or invalid URLs', () => {
  assert.equal(normalizeWebsiteUrl('  "https://burmeal.com/menu"  '), 'https://burmeal.com/menu');
  assert.equal(normalizeWebsiteUrl('mykitchen.com'), 'https://mykitchen.com/');
  assert.equal(normalizeWebsiteUrl('http://shop.example.org/about'), 'http://shop.example.org/about');
  assert.equal(normalizeWebsiteUrl('//partner.example.com'), 'https://partner.example.com/');
  assert.equal(normalizeWebsiteUrl('javascript:alert(1)'), null);
  assert.equal(normalizeWebsiteUrl('data:text/html,hi'), null);
  assert.equal(normalizeWebsiteUrl('   '), null);
  assert.equal(normalizeWebsiteUrl('not a domain'), null);
});

test('extractSupabaseStoragePath extracts user-uploaded profile paths and protects regional covers', () => {
  assert.equal(
    extractSupabaseStoragePath(
      'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/public/usr_owner_04-1700000.png?t=123'
    ),
    'public/usr_owner_04-1700000.png'
  );
  assert.equal(
    extractSupabaseStoragePath(
      'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/regional-covers/country_cover_th_1794569770140.jpg'
    ),
    null
  );
  assert.equal(extractSupabaseStoragePath('https://example.com/avatar.png'), null);
});

test('buildSupabaseProfilePath formats public/${uid}-${timestamp}.${ext} safely', () => {
  assert.equal(
    buildSupabaseProfilePath('uid:abc/123', 'my photo.JPEG', 1700000000000, 'image/jpeg'),
    'public/uid_abc_123-1700000000000.jpg'
  );
  assert.equal(
    buildSupabaseProfilePath('usr_123', 'avatar.webp', 1700000000001),
    'public/usr_123-1700000000001.webp'
  );
});

test('validateProfileImageFile checks mime type and max size', () => {
  assert.equal(validateProfileImageFile({ size: 1024, type: 'image/png', name: 'pic.png' }).valid, true);
  assert.equal(validateProfileImageFile({ size: 1024, type: 'application/pdf', name: 'doc.pdf' }).valid, false);
  assert.equal(validateProfileImageFile({ size: 6 * 1024 * 1024, type: 'image/jpeg', name: 'big.jpg' }).valid, false);
  assert.equal(validateProfileImageFile({ size: 0, type: 'image/png', name: 'empty.png' }).valid, false);
});

test('buildOsmNominatimSearchUrl builds encoded OpenStreetMap Nominatim queries cleanly', () => {
  assert.equal(buildOsmNominatimSearchUrl('   '), null);
  assert.equal(
    buildOsmNominatimSearchUrl('Sule Pagoda', 'Myanmar'),
    'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=Sule%20Pagoda%2C%20Myanmar'
  );
  assert.equal(
    buildOsmNominatimSearchUrl('Peninsula Plaza, Singapore', 'Singapore'),
    'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=Peninsula%20Plaza%2C%20Singapore'
  );
});

test('parseOsmNominatimResult validates and rounds OSM search coordinates', () => {
  assert.deepEqual(
    parseOsmNominatimResult([
      {
        lat: '16.77451234',
        lon: '96.15887654',
        display_name: 'Sule Pagoda Road, Yangon, Myanmar',
      },
    ]),
    {
      lat: 16.774512,
      lng: 96.158877,
      displayName: 'Sule Pagoda Road, Yangon, Myanmar',
    }
  );
  assert.equal(parseOsmNominatimResult([]), null);
  assert.equal(parseOsmNominatimResult([{ lat: '999', lon: '96.1' }]), null);
});

test('buildSupabaseMenuItemPath formats public/menu-item-${id}-${timestamp}.${ext} safely', () => {
  assert.equal(
    buildSupabaseMenuItemPath('shp:ygn/1', 'mohinga.PNG', 1700000000000, 'image/png'),
    'public/menu-item-shp_ygn_1-1700000000000.png'
  );
  assert.equal(
    buildSupabaseMenuItemPath('shp_2', 'salad.webp', 1700000000005),
    'public/menu-item-shp_2-1700000000005.webp'
  );
});

test('validateMenuItemImageFile enforces 1.5 MB eco size limit and image mime types', () => {
  assert.equal(MAX_MENU_ITEM_IMAGE_BYTES, Math.round(1.5 * 1024 * 1024));
  assert.equal(
    validateMenuItemImageFile({ size: 512 * 1024, type: 'image/webp', name: 'dish.webp' }).valid,
    true
  );
  assert.equal(
    validateMenuItemImageFile({ size: MAX_MENU_ITEM_IMAGE_BYTES, type: 'image/jpeg', name: 'exact.jpg' }).valid,
    true
  );
  const oversized = validateMenuItemImageFile({
    size: MAX_MENU_ITEM_IMAGE_BYTES + 1,
    type: 'image/jpeg',
    name: 'too-big.jpg',
  });
  assert.equal(oversized.valid, false);
  assert.match(oversized.error || '', /1\.5 MB/);
  assert.equal(validateMenuItemImageFile({ size: 0, type: 'image/png', name: 'empty.png' }).valid, false);
  assert.equal(
    validateMenuItemImageFile({ size: 1024, type: 'application/pdf', name: 'menu.pdf' }).valid,
    false
  );
});

test('extractDeletableSupabasePath resolves full URLs and raw public paths while protecting regional covers', () => {
  assert.equal(
    extractDeletableSupabasePath(
      'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/public/cover-shp_1-1700000.webp?v=1'
    ),
    'public/cover-shp_1-1700000.webp'
  );
  assert.equal(extractDeletableSupabasePath('public/cover-shp_1-1700000.webp'), 'public/cover-shp_1-1700000.webp');
  assert.equal(extractDeletableSupabasePath('public/menu-item-shp_1-1700000.jpg'), 'public/menu-item-shp_1-1700000.jpg');
  assert.equal(extractDeletableSupabasePath('public/daily-special-shp_1-1700000.png'), 'public/daily-special-shp_1-1700000.png');
  assert.equal(extractDeletableSupabasePath('public/usr_owner-1700000.png'), 'public/usr_owner-1700000.png');
  assert.equal(extractDeletableSupabasePath('public/regional-covers/mm.jpg'), null);
  assert.equal(
    extractDeletableSupabasePath(
      'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/regional-covers/mm.jpg'
    ),
    null
  );
  assert.equal(extractDeletableSupabasePath('https://cdn.example.com/photo.jpg'), null);
  assert.equal(extractDeletableSupabasePath(''), null);
});

test('resolveImageMimeType returns canonical image MIME types even when browser file.type is empty', () => {
  assert.equal(resolveImageMimeType('dish.jpg', ''), 'image/jpeg');
  assert.equal(resolveImageMimeType('dish.jpeg', 'image/jpg'), 'image/jpeg');
  assert.equal(resolveImageMimeType('banner.webp', ''), 'image/webp');
  assert.equal(resolveImageMimeType('logo', ''), 'image/png');
  assert.equal(resolveImageMimeType('avatar.avif', 'image/avif'), 'image/avif');
});

test('buildSupabaseCoverPath and validateCoverImageFile handle cover uploads properly', () => {
  assert.equal(
    buildSupabaseCoverPath('shp:ygn/1', 'cover banner.webp', 1700000000000, 'image/webp'),
    'public/cover-shp_ygn_1-1700000000000.webp'
  );
  assert.equal(validateCoverImageFile({ size: 2 * 1024 * 1024, type: 'image/jpeg', name: 'cover.jpg' }).valid, true);
  const bigCover = validateCoverImageFile({ size: 6 * 1024 * 1024, type: 'image/jpeg', name: 'big.jpg' });
  assert.equal(bigCover.valid, false);
  assert.match(bigCover.error || '', /Cover image must be 5 MB or smaller/);
});

test('isSupabaseStorageUrl and isPublicHttpUrl accurately classify image URLs', () => {
  assert.equal(
    isSupabaseStorageUrl(
      'https://oiyejybkorjvxsispjkg.supabase.co/storage/v1/object/public/shop-profiles/public/menu-item-1.webp'
    ),
    true
  );
  assert.equal(isSupabaseStorageUrl('https://cdn.example.com/photo.jpg'), false);
  assert.equal(isSupabaseStorageUrl('/src/assets/images/burmeal_mohinga_dish_1793906770254.jpg'), false);
  assert.equal(isPublicHttpUrl('https://cdn.example.com/photo.jpg'), true);
  assert.equal(isPublicHttpUrl('//cdn.example.com/photo.jpg'), true);
  assert.equal(isPublicHttpUrl('javascript:alert(1)'), false);
  assert.equal(isPublicHttpUrl('/src/assets/images/burmeal_mohinga_dish_1793906770254.jpg'), false);
});



