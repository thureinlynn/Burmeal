import { DailySpecialPost, MenuItem, Shop } from '../types';
import { extractDeletableSupabasePath } from './shopLocationHelpers';

export const DEFAULT_SHOP_DELETE_PHRASE = 'DELETE';

export function getShopDeletionConfirmationPhrase(shopName?: string | null): string {
  const normalized = (shopName || '').trim().replace(/\s+/g, ' ');
  return normalized || DEFAULT_SHOP_DELETE_PHRASE;
}

export function matchesShopDeletionConfirmation(
  input: string,
  shopName?: string | null
): boolean {
  const expected = getShopDeletionConfirmationPhrase(shopName).toLowerCase();
  const actual = (input || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!expected || !actual) return false;
  return actual === expected;
}

export interface ShopDeletionMediaSource {
  shop?: {
    id?: string | null;
    coverImage?: string | null;
    cover_image?: string | null;
    avatarImage?: string | null;
    avatar_image?: string | null;
    profileImageUrl?: string | null;
    profile_image_url?: string | null;
  } | null;
  menuItems?: Array<{
    shopId?: string | null;
    shop_id?: string | null;
    image?: string | null;
    imageStoragePath?: string | null;
    image_storage_path?: string | null;
  }>;
  dailySpecialPosts?: Array<{
    shopId?: string | null;
    shop_id?: string | null;
    image?: string | null;
    imageStoragePath?: string | null;
    image_storage_path?: string | null;
  }>;
}

export function collectDeletableShopMediaPaths(
  source: ShopDeletionMediaSource,
  bucket = 'shop-profiles'
): string[] {
  const targetShopId = source.shop?.id || null;
  const rawCandidates: Array<string | null | undefined> = [];

  if (source.shop) {
    rawCandidates.push(
      source.shop.coverImage,
      source.shop.cover_image,
      source.shop.profileImageUrl,
      source.shop.profile_image_url,
      source.shop.avatarImage,
      source.shop.avatar_image
    );
  }

  for (const item of source.menuItems || []) {
    const itemShopId = item.shopId ?? item.shop_id ?? null;
    if (targetShopId && itemShopId && itemShopId !== targetShopId) continue;
    rawCandidates.push(item.imageStoragePath, item.image_storage_path, item.image);
  }

  for (const post of source.dailySpecialPosts || []) {
    const postShopId = post.shopId ?? post.shop_id ?? null;
    if (targetShopId && postShopId && postShopId !== targetShopId) continue;
    rawCandidates.push(post.imageStoragePath, post.image_storage_path, post.image);
  }

  const seen = new Set<string>();
  const paths: string[] = [];
  for (const candidate of rawCandidates) {
    const extracted = extractDeletableSupabasePath(candidate, bucket);
    if (extracted && !seen.has(extracted)) {
      seen.add(extracted);
      paths.push(extracted);
    }
  }
  return paths;
}

export interface ShopDeletionImpactSummary {
  menuItemCount: number;
  dailySpecialCount: number;
  uploadedMediaCount: number;
}

export function buildShopDeletionSummary(params: {
  shop?: Shop | null;
  menuItems: MenuItem[];
  dailySpecialPosts: DailySpecialPost[];
}): ShopDeletionImpactSummary {
  const shopId = params.shop?.id;
  const scopedItems = shopId
    ? params.menuItems.filter((item) => item.shopId === shopId)
    : params.menuItems;
  const scopedSpecials = shopId
    ? params.dailySpecialPosts.filter((post) => post.shopId === shopId)
    : params.dailySpecialPosts;

  const mediaPaths = collectDeletableShopMediaPaths({
    shop: params.shop || null,
    menuItems: scopedItems,
    dailySpecialPosts: scopedSpecials,
  });

  return {
    menuItemCount: scopedItems.length,
    dailySpecialCount: scopedSpecials.length,
    uploadedMediaCount: mediaPaths.length,
  };
}

export function filterOutDeletedShopEntities<T extends { id: string }>(
  items: T[],
  deletedShopId: string
): T[] {
  return items.filter((entry) => entry.id !== deletedShopId);
}

export function filterOutDeletedShopScopedItems<T extends { shopId: string }>(
  items: T[],
  deletedShopId: string
): T[] {
  return items.filter((entry) => entry.shopId !== deletedShopId);
}

export type ShopDeleteApiClassification =
  | {
      outcome: 'server_deleted';
      deletedMenuItemIds: string[];
      deletedDailySpecialIds: string[];
    }
  | {
      outcome: 'retry_auth';
    }
  | {
      outcome: 'retry_post';
    }
  | {
      outcome: 'static_fallback';
    }
  | {
      outcome: 'error';
      error: string;
    };

export function classifyShopDeleteApiResponse(params: {
  status: number;
  contentType?: string | null;
  body?: Record<string, any> | null;
  method?: 'DELETE' | 'POST';
}): ShopDeleteApiClassification {
  const ct = (params.contentType || '').toLowerCase();
  const isJson = ct.includes('application/json');
  const body = params.body || null;
  const method = params.method || 'DELETE';

  if (isJson) {
    if (params.status >= 200 && params.status < 300 && body?.success) {
      return {
        outcome: 'server_deleted',
        deletedMenuItemIds: Array.isArray(body.deletedMenuItemIds) ? body.deletedMenuItemIds : [],
        deletedDailySpecialIds: Array.isArray(body.deletedDailySpecialIds)
          ? body.deletedDailySpecialIds
          : [],
      };
    }
    if (params.status === 401) {
      return { outcome: 'retry_auth' };
    }
    if (params.status === 405 && method === 'DELETE') {
      return { outcome: 'retry_post' };
    }
    return {
      outcome: 'error',
      error:
        (typeof body?.error === 'string' && body.error.trim()) ||
        `Failed to delete shop account (${params.status}).`,
    };
  }

  // Non-JSON responses (e.g. Vercel / static CDN returning HTML 405 Method Not Allowed or 404/200 index.html)
  if (params.status === 405) {
    return method === 'DELETE' ? { outcome: 'retry_post' } : { outcome: 'static_fallback' };
  }
  if (params.status === 404 || (params.status >= 200 && params.status < 300)) {
    return { outcome: 'static_fallback' };
  }
  return {
    outcome: 'error',
    error: `Failed to delete shop account (${params.status}).`,
  };
}
