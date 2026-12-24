import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  MAX_MENU_ITEM_IMAGE_BYTES,
  MAX_PROFILE_IMAGE_BYTES,
  buildSupabaseCoverPath,
  buildSupabaseMenuItemPath,
  buildSupabaseProfilePath,
  extractDeletableSupabasePath,
  isPublicHttpUrl,
  isSupabaseStorageUrl,
  normalizeExternalImageUrl,
  resolveImageMimeType,
  validateCoverImageFile,
  validateMenuItemImageFile,
  validateProfileImageFile,
} from '../utils/shopLocationHelpers';
import { buildSupabaseDailySpecialPath } from '../utils/dailySpecialHelpers';
import { compressImageFileForUpload } from '../utils/imageUploadCompression';
import { normalizeSupabaseOriginUrl } from '../utils/shopAssistantHelpers';

export const DEFAULT_SUPABASE_URL = 'https://oiyejybkorjvxsispjkg.supabase.co';
export const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_SC_QZXfTRt-ifQ1DCyT2TQ_hXsQe32t';
export const SHOP_PROFILES_BUCKET = 'shop-profiles';

const envUrl =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_SUPABASE_URL
    : undefined;
const envAnonKey =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
    : undefined;

const supabaseUrl =
  normalizeSupabaseOriginUrl(envUrl) || DEFAULT_SUPABASE_URL;
const supabaseKey = (envAnonKey || DEFAULT_SUPABASE_PUBLISHABLE_KEY).trim().replace(/^['"]|['"]$/g, '');

export function isSupabaseConfigured(): boolean {
  if (!supabaseUrl || !supabaseKey) return false;
  if (
    supabaseKey.includes('...') ||
    supabaseKey.includes('MY_SUPABASE') ||
    supabaseKey.includes('ထည့်ပါ')
  ) {
    return false;
  }
  return true;
}

let cachedClient: SupabaseClient | null = null;
let lastUploadTs = 0;

function nextUploadTimestamp(): number {
  const now = Date.now();
  lastUploadTs = now > lastUploadTs ? now : lastUploadTs + 1;
  return lastUploadTs;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseKey);
  }
  return cachedClient;
}

async function uploadToBucket(
  storagePath: string,
  file: File,
  notConfiguredMessage: string
): Promise<{ publicUrl: string; storagePath: string }> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(notConfiguredMessage);
  }

  const contentType = resolveImageMimeType(file.name, file.type);

  const { error: uploadError } = await client.storage
    .from(SHOP_PROFILES_BUCKET)
    .upload(storagePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType,
    });

  if (uploadError) {
    throw new Error(
      uploadError.message ||
        `Failed to upload image to Supabase bucket "${SHOP_PROFILES_BUCKET}". Verify the bucket exists and allows public uploads.`
    );
  }

  const { data } = client.storage.from(SHOP_PROFILES_BUCKET).getPublicUrl(storagePath);
  if (!data?.publicUrl) {
    throw new Error('Image uploaded, but Supabase did not return a public URL.');
  }

  return { publicUrl: data.publicUrl, storagePath };
}

async function removeStoragePaths(paths: string[]): Promise<void> {
  if (paths.length === 0) return;

  const client = getSupabaseClient();
  let deletedCount = 0;

  if (client) {
    try {
      const { data } = await client.storage.from(SHOP_PROFILES_BUCKET).remove(paths);
      deletedCount = Array.isArray(data) ? data.length : 0;
    } catch (err) {
      // Non-fatal: bucket RLS may forbid public client delete
      console.warn('Supabase storage remove notice:', err);
    }
  }

  // If client anon RLS returned 0 deleted objects, try authenticated server cleanup if available
  if (deletedCount < paths.length && typeof window !== 'undefined' && typeof fetch === 'function') {
    try {
      const token =
        window.localStorage?.getItem('burmeal_token') ||
        window.localStorage?.getItem('burmeal_auth_token');
      if (token) {
        await fetch('/api/storage/cleanup', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ paths }),
        }).catch(() => {});
      }
    } catch {
      // Non-fatal
    }
  }
}

export async function uploadShopProfilePicture(file: File, uid: string): Promise<string> {
  const preCheck = validateProfileImageFile({ size: Math.min(file.size, MAX_PROFILE_IMAGE_BYTES), type: file.type, name: file.name });
  if (!preCheck.valid && file.size > 0) {
    throw new Error(preCheck.error || 'Invalid profile image file.');
  }

  const preparedFile = await compressImageFileForUpload(file, {
    maxBytes: MAX_PROFILE_IMAGE_BYTES,
    maxWidth: 1200,
    maxHeight: 1200,
  });

  const validation = validateProfileImageFile(preparedFile);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid profile image file.');
  }

  const filePath = buildSupabaseProfilePath(
    uid,
    preparedFile.name,
    nextUploadTimestamp(),
    preparedFile.type
  );
  const uploaded = await uploadToBucket(
    filePath,
    preparedFile,
    'Supabase Publishable/Anon key is not configured yet. Add your full key to VITE_SUPABASE_ANON_KEY in your environment settings to enable profile picture uploads.'
  );
  return uploaded.publicUrl;
}

export async function removeShopProfilePicture(url?: string | null): Promise<void> {
  const path = extractDeletableSupabasePath(url, SHOP_PROFILES_BUCKET);
  if (!path) return;
  await removeStoragePaths([path]);
}

export async function uploadShopCoverImage(
  file: File,
  shopOrOwnerId: string
): Promise<{ publicUrl: string; storagePath: string }> {
  const preCheck = validateCoverImageFile({ size: Math.min(file.size, MAX_PROFILE_IMAGE_BYTES), type: file.type, name: file.name });
  if (!preCheck.valid && file.size > 0) {
    throw new Error(preCheck.error || 'Invalid cover image file.');
  }

  const preparedFile = await compressImageFileForUpload(file, {
    maxBytes: MAX_PROFILE_IMAGE_BYTES,
    maxWidth: 1920,
    maxHeight: 1080,
  });

  const validation = validateCoverImageFile(preparedFile);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid cover image file.');
  }

  const storagePath = buildSupabaseCoverPath(
    shopOrOwnerId,
    preparedFile.name,
    nextUploadTimestamp(),
    preparedFile.type
  );
  return uploadToBucket(
    storagePath,
    preparedFile,
    'Supabase storage is not configured yet. Please check your Supabase configuration to upload shop cover photos.'
  );
}

export async function removeShopCoverImage(urlOrPath?: string | null): Promise<void> {
  const resolvedPath = extractDeletableSupabasePath(urlOrPath, SHOP_PROFILES_BUCKET);
  if (!resolvedPath) return;
  await removeStoragePaths([resolvedPath]);
}

export async function uploadDailySpecialImage(
  file: File,
  shopOrOwnerId: string
): Promise<{ publicUrl: string; storagePath: string }> {
  const preCheck = validateProfileImageFile({ size: Math.min(file.size, MAX_PROFILE_IMAGE_BYTES), type: file.type, name: file.name });
  if (!preCheck.valid && file.size > 0) {
    throw new Error(preCheck.error || 'Invalid Daily Special image file.');
  }

  const preparedFile = await compressImageFileForUpload(file, {
    maxBytes: MAX_PROFILE_IMAGE_BYTES,
    maxWidth: 1600,
    maxHeight: 1600,
  });

  const validation = validateProfileImageFile(preparedFile);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid Daily Special image file.');
  }

  const storagePath = buildSupabaseDailySpecialPath(
    shopOrOwnerId,
    preparedFile.name,
    nextUploadTimestamp(),
    preparedFile.type
  );
  return uploadToBucket(
    storagePath,
    preparedFile,
    'Supabase storage is not configured yet. Please check your Supabase configuration to upload Daily Special photos.'
  );
}

export async function removeDailySpecialImage(urlOrPath?: string | null): Promise<void> {
  const resolvedPath = extractDeletableSupabasePath(urlOrPath, SHOP_PROFILES_BUCKET);
  if (!resolvedPath) return;
  await removeStoragePaths([resolvedPath]);
}

export async function deleteSupabaseStorageObjects(
  urlsOrPaths: Array<string | null | undefined>
): Promise<void> {
  const paths = Array.from(
    new Set(
      urlsOrPaths
        .map((val) => extractDeletableSupabasePath(val, SHOP_PROFILES_BUCKET))
        .filter((p): p is string => Boolean(p))
    )
  );
  await removeStoragePaths(paths);
}

export async function uploadMenuItemImage(
  file: File,
  shopOrOwnerId: string
): Promise<{ publicUrl: string; storagePath: string }> {
  const preCheck = validateMenuItemImageFile({ size: Math.min(file.size, MAX_MENU_ITEM_IMAGE_BYTES), type: file.type, name: file.name });
  if (!preCheck.valid && file.size > 0) {
    throw new Error(preCheck.error || 'Invalid menu item image file.');
  }

  const preparedFile = await compressImageFileForUpload(file, {
    maxBytes: MAX_MENU_ITEM_IMAGE_BYTES,
    maxWidth: 1400,
    maxHeight: 1400,
  });

  const validation = validateMenuItemImageFile(preparedFile);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid menu item image file.');
  }

  const storagePath = buildSupabaseMenuItemPath(
    shopOrOwnerId,
    preparedFile.name,
    nextUploadTimestamp(),
    preparedFile.type
  );
  return uploadToBucket(
    storagePath,
    preparedFile,
    'Supabase storage is not configured yet. Please check your Supabase configuration to upload menu item photos.'
  );
}

export async function removeMenuItemImage(urlOrPath?: string | null): Promise<void> {
  const resolvedPath = extractDeletableSupabasePath(urlOrPath, SHOP_PROFILES_BUCKET);
  if (!resolvedPath) return;
  await removeStoragePaths([resolvedPath]);
}

export async function mirrorExternalImageToSupabase(
  rawUrl: string | null | undefined,
  kind: 'menu-item' | 'profile' | 'cover' | 'daily-special',
  scopeId: string
): Promise<string> {
  const cleanUrl = normalizeExternalImageUrl(rawUrl);
  if (!cleanUrl) return '';
  if (isSupabaseStorageUrl(cleanUrl, SHOP_PROFILES_BUCKET)) return cleanUrl;
  if (!isPublicHttpUrl(cleanUrl) || cleanUrl.includes('api.dicebear.com')) {
    return cleanUrl;
  }

  // 1. Try authenticated server-side mirroring first (bypasses browser CORS cleanly)
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    try {
      const token =
        window.localStorage?.getItem('burmeal_token') ||
        window.localStorage?.getItem('burmeal_auth_token');
      if (token) {
        const res = await fetch('/api/storage/mirror-url', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ url: cleanUrl, kind, scopeId }),
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data?.publicUrl && isSupabaseStorageUrl(data.publicUrl, SHOP_PROFILES_BUCKET)) {
            return data.publicUrl;
          }
        }
      }
    } catch {
      // Fallback to direct client CORS fetch below
    }

    // 2. Client-side CORS fallback: fetch external image blob and upload to Supabase
    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 4000);
      const response = await fetch(cleanUrl, { mode: 'cors', signal: controller.signal }).finally(() =>
        window.clearTimeout(timeoutId)
      );
      if (response.ok) {
        const blob = await response.blob();
        if (blob.type.startsWith('image/') && blob.size > 0 && blob.size <= 10 * 1024 * 1024) {
          const ext = blob.type.split('/')[1]?.split(';')[0] || 'jpg';
          const file = new File([blob], `mirrored.${ext}`, { type: blob.type });
          if (kind === 'menu-item') {
            const uploaded = await uploadMenuItemImage(file, scopeId);
            return uploaded.publicUrl;
          }
          if (kind === 'profile') {
            return await uploadShopProfilePicture(file, scopeId);
          }
          if (kind === 'cover') {
            const uploaded = await uploadShopCoverImage(file, scopeId);
            return uploaded.publicUrl;
          }
          if (kind === 'daily-special') {
            const uploaded = await uploadDailySpecialImage(file, scopeId);
            return uploaded.publicUrl;
          }
        }
      }
    } catch {
      // Non-fatal: remote site blocked CORS or link already unreachable
    }
  }

  return cleanUrl;
}

