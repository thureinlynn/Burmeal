export interface Coordinates {
  lat: number;
  lng: number;
}

export function isValidLatitude(lat: unknown): lat is number {
  return typeof lat === 'number' && Number.isFinite(lat) && lat >= -90 && lat <= 90;
}

export function isValidLongitude(lng: unknown): lng is number {
  return typeof lng === 'number' && Number.isFinite(lng) && lng >= -180 && lng <= 180;
}

export function hasValidCoordinates(lat?: unknown, lng?: unknown): boolean {
  return isValidLatitude(lat) && isValidLongitude(lng);
}

export function parseCoordinateInput(raw: string, type: 'lat' | 'lng'): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return undefined;
  if (type === 'lat' && !isValidLatitude(num)) return undefined;
  if (type === 'lng' && !isValidLongitude(num)) return undefined;
  return Number(num.toFixed(6));
}

export function formatCoordinateValue(val: number): number {
  return Number(val.toFixed(6));
}

export function buildOsmNominatimSearchUrl(query: string, country?: string): string | null {
  const cleanQuery = query.trim();
  if (!cleanQuery) return null;
  const cleanCountry = (country || '').trim();
  const fullQuery =
    cleanCountry && !cleanQuery.toLowerCase().includes(cleanCountry.toLowerCase())
      ? `${cleanQuery}, ${cleanCountry}`
      : cleanQuery;
  return `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(fullQuery)}`;
}

export function parseOsmNominatimResult(
  payload: unknown
): { lat: number; lng: number; displayName: string } | null {
  if (!Array.isArray(payload) || payload.length === 0) return null;
  const first = payload[0] as Record<string, unknown>;
  if (!first || typeof first !== 'object') return null;
  const lat = Number(first.lat);
  const lng = Number(first.lon ?? first.lng);
  if (!isValidLatitude(lat) || !isValidLongitude(lng)) return null;
  const displayName =
    typeof first.display_name === 'string' && first.display_name.trim()
      ? first.display_name.trim()
      : `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  return {
    lat: formatCoordinateValue(lat),
    lng: formatCoordinateValue(lng),
    displayName,
  };
}

const CITY_CENTERS: Array<{ match: string; center: Coordinates }> = [
  { match: 'mandalay', center: { lat: 21.9588, lng: 96.0891 } },
  { match: 'yangon', center: { lat: 16.8409, lng: 96.1735 } },
  { match: 'taunggyi', center: { lat: 20.7888, lng: 97.0337 } },
  { match: 'bangkok', center: { lat: 13.7563, lng: 100.5018 } },
  { match: 'chiang mai', center: { lat: 18.7883, lng: 98.9853 } },
  { match: 'mae sot', center: { lat: 16.7167, lng: 98.5667 } },
  { match: 'singapore', center: { lat: 1.3521, lng: 103.8198 } },
  { match: 'kuala lumpur', center: { lat: 3.139, lng: 101.6869 } },
  { match: 'tokyo', center: { lat: 35.6762, lng: 139.6503 } },
  { match: 'osaka', center: { lat: 34.6937, lng: 135.5023 } },
  { match: 'seoul', center: { lat: 37.5665, lng: 126.978 } },
  { match: 'london', center: { lat: 51.5072, lng: -0.1276 } },
  { match: 'san francisco', center: { lat: 37.7749, lng: -122.4194 } },
  { match: 'los angeles', center: { lat: 34.0522, lng: -118.2437 } },
  { match: 'new york', center: { lat: 40.7128, lng: -74.006 } },
  { match: 'sydney', center: { lat: -33.8688, lng: 151.2093 } },
  { match: 'melbourne', center: { lat: -37.8136, lng: 144.9631 } },
  { match: 'berlin', center: { lat: 52.52, lng: 13.405 } },
  { match: 'dubai', center: { lat: 25.2048, lng: 55.2708 } },
  { match: 'abu dhabi', center: { lat: 24.4539, lng: 54.3773 } },
  { match: 'sharjah', center: { lat: 25.3463, lng: 55.4209 } },
  { match: 'al ain', center: { lat: 24.1302, lng: 55.8023 } },
  { match: 'ho chi minh', center: { lat: 10.8231, lng: 106.6297 } },
  { match: 'saigon', center: { lat: 10.8231, lng: 106.6297 } },
  { match: 'hanoi', center: { lat: 21.0285, lng: 105.8542 } },
  { match: 'da nang', center: { lat: 16.0544, lng: 108.2022 } },
  { match: 'hoi an', center: { lat: 15.8801, lng: 108.338 } },
  { match: 'nha trang', center: { lat: 12.2388, lng: 109.1967 } },
  { match: 'hai phong', center: { lat: 20.8449, lng: 106.6881 } },
];

const COUNTRY_CENTERS: Record<string, Coordinates> = {
  myanmar: { lat: 16.8409, lng: 96.1735 },
  thailand: { lat: 13.7563, lng: 100.5018 },
  singapore: { lat: 1.3521, lng: 103.8198 },
  malaysia: { lat: 3.139, lng: 101.6869 },
  japan: { lat: 35.6762, lng: 139.6503 },
  'united states': { lat: 37.7749, lng: -122.4194 },
  'european union': { lat: 52.52, lng: 13.405 },
  'united kingdom': { lat: 51.5072, lng: -0.1276 },
  'south korea': { lat: 37.5665, lng: 126.978 },
  australia: { lat: -33.8688, lng: 151.2093 },
  uae: { lat: 25.2048, lng: 55.2708 },
  'united arab emirates': { lat: 25.2048, lng: 55.2708 },
  vietnam: { lat: 10.8231, lng: 106.6297 },
};

export function getDefaultCenterForCountry(country?: string, city?: string): Coordinates {
  const cleanCity = (city || '').trim().toLowerCase();
  if (cleanCity) {
    const cityMatch = CITY_CENTERS.find((entry) => cleanCity.includes(entry.match));
    if (cityMatch) return cityMatch.center;
  }

  const cleanCountry = (country || '').trim().toLowerCase();
  if (cleanCountry && COUNTRY_CENTERS[cleanCountry]) {
    return COUNTRY_CENTERS[cleanCountry];
  }

  return COUNTRY_CENTERS.myanmar;
}

export function buildGoogleMapsDirectionsUrl(shop: {
  latitude?: number | null;
  longitude?: number | null;
  address?: string;
  locationArea?: string;
  city?: string;
  region?: string;
  country?: string;
  name?: string;
}): string | null {
  if (hasValidCoordinates(shop.latitude, shop.longitude)) {
    const lat = Number(shop.latitude).toFixed(6);
    const lng = Number(shop.longitude).toFixed(6);
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  }

  const parts = [shop.address, shop.locationArea, shop.city, shop.region, shop.country]
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter(Boolean);

  if (parts.length > 0) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(parts.join(', '))}`;
  }

  if (shop.name && shop.name.trim()) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(shop.name.trim())}`;
  }

  return null;
}

export interface ShopLocationLinks {
  hasCoordinates: boolean;
  coordinates: Coordinates | null;
  formattedAddress: string;
  queryLabel: string;
  googleMapsUrl: string | null;
  appleMapsUrl: string | null;
  openStreetMapUrl: string | null;
}

export function buildShopLocationLinks(shop: {
  latitude?: number | null;
  longitude?: number | null;
  address?: string;
  locationArea?: string;
  city?: string;
  region?: string;
  country?: string;
  name?: string;
}): ShopLocationLinks {
  const hasCoordinates = hasValidCoordinates(shop.latitude, shop.longitude);
  const coordinates = hasCoordinates
    ? {
        lat: formatCoordinateValue(Number(shop.latitude)),
        lng: formatCoordinateValue(Number(shop.longitude)),
      }
    : null;

  const formattedAddress = [
    shop.address,
    shop.locationArea,
    shop.city,
    shop.region,
    shop.country,
  ]
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter(Boolean)
    .join(', ');

  const queryLabel = formattedAddress || (shop.name || '').trim();

  if (coordinates) {
    const lat = coordinates.lat.toFixed(6);
    const lng = coordinates.lng.toFixed(6);
    const pinLabel = (shop.name || '').trim() || formattedAddress || `${lat},${lng}`;
    return {
      hasCoordinates: true,
      coordinates,
      formattedAddress,
      queryLabel,
      googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
      appleMapsUrl: `https://maps.apple.com/?ll=${lat},${lng}&q=${encodeURIComponent(pinLabel)}`,
      openStreetMapUrl: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`,
    };
  }

  if (queryLabel) {
    const encodedQuery = encodeURIComponent(queryLabel);
    return {
      hasCoordinates: false,
      coordinates: null,
      formattedAddress,
      queryLabel,
      googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodedQuery}`,
      appleMapsUrl: `https://maps.apple.com/?q=${encodedQuery}`,
      openStreetMapUrl: `https://www.openstreetmap.org/search?query=${encodedQuery}`,
    };
  }

  return {
    hasCoordinates: false,
    coordinates: null,
    formattedAddress: '',
    queryLabel: '',
    googleMapsUrl: null,
    appleMapsUrl: null,
    openStreetMapUrl: null,
  };
}

export function getShopProfileImage(shop: {
  profileImageUrl?: string | null;
  avatarImage?: string | null;
}): string {
  const uploaded = normalizeExternalImageUrl(shop.profileImageUrl);
  if (uploaded) return uploaded;
  const avatar = normalizeExternalImageUrl(shop.avatarImage);
  return avatar;
}

export function normalizeExternalImageUrl(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  let trimmed = raw.trim();
  if (!trimmed) return '';

  // Strip accidental surrounding quotes
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  if (!trimmed) return '';

  // Block unsafe schemes
  if (/^(javascript|vbscript|file):/i.test(trimmed)) {
    return '';
  }

  // Convert protocol-relative URLs (//cdn.example.com/...) to https://
  if (trimmed.startsWith('//')) {
    trimmed = `https:${trimmed}`;
  }

  // Unwrap Google Images redirect links (imgres?imgurl=... or url?url=...) and Next.js proxy URLs
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (host.includes('google.') && (parsed.pathname === '/imgres' || parsed.pathname === '/url')) {
        const inner =
          parsed.searchParams.get('imgurl') ||
          parsed.searchParams.get('url') ||
          parsed.searchParams.get('q');
        if (inner && /^https?:\/\//i.test(inner.trim())) {
          return inner.trim();
        }
      }
      if (parsed.pathname === '/_next/image') {
        const inner = parsed.searchParams.get('url');
        if (inner && /^https?:\/\//i.test(inner.trim())) {
          return inner.trim();
        }
      }
    } catch {
      // Keep original trimmed string if URL constructor rejects unusual characters
    }
  }

  return trimmed;
}

export function normalizeWebsiteUrl(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  let trimmed = raw.trim();
  if (!trimmed) return null;

  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  if (!trimmed) return null;

  if (/^(javascript|vbscript|data|file):/i.test(trimmed)) {
    return null;
  }

  if (trimmed.startsWith('//')) {
    trimmed = `https:${trimmed}`;
  } else if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function extractSupabaseStoragePath(
  url?: string | null,
  bucket = 'shop-profiles'
): string | null {
  const clean = normalizeExternalImageUrl(url);
  if (!clean || !clean.includes('/storage/v1/object/public/')) return null;

  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = clean.indexOf(marker);
  if (idx === -1) return null;

  const rawPath = clean.slice(idx + marker.length).split('?')[0].trim();
  if (!rawPath || rawPath.startsWith('regional-covers/')) {
    return null;
  }

  try {
    return decodeURIComponent(rawPath);
  } catch {
    return rawPath;
  }
}

export function extractDeletableSupabasePath(
  urlOrPath?: string | null,
  bucket = 'shop-profiles'
): string | null {
  if (!urlOrPath || typeof urlOrPath !== 'string') return null;
  const fromUrl = extractSupabaseStoragePath(urlOrPath, bucket);
  if (fromUrl) return fromUrl;

  const trimmed = urlOrPath.trim().split('?')[0];
  if (
    trimmed.startsWith('public/') &&
    !trimmed.startsWith('public/regional-covers/') &&
    trimmed.length > 'public/'.length
  ) {
    return trimmed;
  }
  return null;
}

export function isSupabaseStorageUrl(
  url?: string | null,
  bucket = 'shop-profiles'
): boolean {
  const clean = normalizeExternalImageUrl(url);
  if (!clean) return false;
  return clean.includes(`/storage/v1/object/public/${bucket}/`);
}

export function isPublicHttpUrl(url?: string | null): boolean {
  const clean = normalizeExternalImageUrl(url);
  return /^https?:\/\//i.test(clean);
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
};

const ALLOWED_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif']);

export function sanitizeFileExtension(fileName: string, mimeType?: string): string {
  if (mimeType && MIME_TO_EXT[mimeType.toLowerCase()]) {
    return MIME_TO_EXT[mimeType.toLowerCase()];
  }
  const parts = fileName.split('.');
  if (parts.length > 1) {
    const ext = parts[parts.length - 1].toLowerCase().replace(/[^a-z0-9]/g, '');
    if (ALLOWED_EXTS.has(ext)) {
      return ext === 'jpeg' ? 'jpg' : ext;
    }
  }
  return 'png';
}

export function resolveImageMimeType(fileName: string, mimeType?: string): string {
  const cleanMime = (mimeType || '').trim().toLowerCase();
  if (cleanMime && cleanMime.startsWith('image/')) {
    return cleanMime === 'image/jpg' ? 'image/jpeg' : cleanMime;
  }
  const ext = sanitizeFileExtension(fileName, cleanMime);
  return EXT_TO_MIME[ext] || 'image/png';
}

export function buildSupabaseProfilePath(
  uid: string,
  fileName: string,
  timestamp = Date.now(),
  mimeType?: string
): string {
  const safeUid = (uid || 'shop').replace(/[^a-zA-Z0-9_-]/g, '_');
  const ext = sanitizeFileExtension(fileName, mimeType);
  return `public/${safeUid}-${timestamp}.${ext}`;
}

export function buildSupabaseCoverPath(
  shopOrOwnerId: string,
  fileName: string,
  timestamp = Date.now(),
  mimeType?: string
): string {
  const safeId = (shopOrOwnerId || 'shop').replace(/[^a-zA-Z0-9_-]/g, '_');
  const ext = sanitizeFileExtension(fileName, mimeType);
  return `public/cover-${safeId}-${timestamp}.${ext}`;
}

export const MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024;

export function validateProfileImageFile(file: {
  size: number;
  type?: string;
  name?: string;
}): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: 'Please choose an image file to upload.' };
  }
  if (file.type && !file.type.startsWith('image/')) {
    return { valid: false, error: 'Only image files (JPG, PNG, WEBP, GIF) are supported.' };
  }
  if (!file.type && file.name) {
    const parts = file.name.split('.');
    const ext = parts.length > 1 ? parts[parts.length - 1].toLowerCase() : '';
    if (!ALLOWED_EXTS.has(ext)) {
      return { valid: false, error: 'Only image files (JPG, PNG, WEBP, GIF) are supported.' };
    }
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The selected image file is empty.' };
  }
  if (file.size > MAX_PROFILE_IMAGE_BYTES) {
    return { valid: false, error: 'Profile image must be 5 MB or smaller.' };
  }
  return { valid: true };
}

export function validateCoverImageFile(file: {
  size: number;
  type?: string;
  name?: string;
}): { valid: boolean; error?: string } {
  const res = validateProfileImageFile(file);
  if (!res.valid && res.error?.includes('Profile image')) {
    return { valid: false, error: 'Cover image must be 5 MB or smaller.' };
  }
  return res;
}

export const MAX_MENU_ITEM_IMAGE_BYTES = Math.round(1.5 * 1024 * 1024); // 1.5 MB eco limit
export const MAX_MENU_ITEM_IMAGE_MB_LABEL = '1.5 MB';

export function buildSupabaseMenuItemPath(
  shopOrOwnerId: string,
  fileName: string,
  timestamp = Date.now(),
  mimeType?: string
): string {
  const safeId = (shopOrOwnerId || 'shop').replace(/[^a-zA-Z0-9_-]/g, '_');
  const ext = sanitizeFileExtension(fileName, mimeType);
  return `public/menu-item-${safeId}-${timestamp}.${ext}`;
}

export function validateMenuItemImageFile(file: {
  size: number;
  type?: string;
  name?: string;
}): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: 'Please choose an image file to upload.' };
  }
  if (file.type && !file.type.startsWith('image/')) {
    return { valid: false, error: 'Only image files (JPG, PNG, WEBP, GIF) are supported.' };
  }
  if (!file.type && file.name) {
    const parts = file.name.split('.');
    const ext = parts.length > 1 ? parts[parts.length - 1].toLowerCase() : '';
    if (!ALLOWED_EXTS.has(ext)) {
      return { valid: false, error: 'Only image files (JPG, PNG, WEBP, GIF) are supported.' };
    }
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The selected image file is empty.' };
  }
  if (file.size > MAX_MENU_ITEM_IMAGE_BYTES) {
    return {
      valid: false,
      error: `Menu item image must be ${MAX_MENU_ITEM_IMAGE_MB_LABEL} or smaller (eco storage limit). Please choose or compress a smaller photo.`,
    };
  }
  return { valid: true };
}

