import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  buildSupabaseCoverPath,
  buildSupabaseMenuItemPath,
  buildSupabaseProfilePath,
  extractDeletableSupabasePath,
  resolveImageMimeType,
  validateCoverImageFile,
  validateMenuItemImageFile,
  validateProfileImageFile,
} from '../utils/shopLocationHelpers';
import { buildSupabaseDailySpecialPath } from '../utils/dailySpecialHelpers';

export const DEFAULT_SUPABASE_URL = 'https://oiyejybkorjvxsispjkg.supabase.co';
export const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_SC_QZXfTRt-ifQ1DCyT2TQ_hXsQe32t';
export const SHOP_PROFILES_BUCKET = 'shop-profiles';

const viteEnv =
  typeof import.meta !== 'undefined' && (import.meta as any).env
    ? ((import.meta as any).env as Record<string, string | undefined>)
    : undefined;

const supabaseUrl = (viteEnv?.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).trim();
const supabaseKey = (
  viteEnv?.VITE_SUPABASE_ANON_KEY ||
  viteEnv?.VITE_SUPABASE_PUBLISHABLE_KEY ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY
).trim();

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
      const token = window.localStorage?.getItem('burmeal_auth_token');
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
  const validation = validateProfileImageFile(file);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid profile image file.');
  }

  const filePath = buildSupabaseProfilePath(uid, file.name, nextUploadTimestamp(), file.type);
  const uploaded = await uploadToBucket(
    filePath,
    file,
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
  const validation = validateCoverImageFile(file);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid cover image file.');
  }

  const storagePath = buildSupabaseCoverPath(
    shopOrOwnerId,
    file.name,
    nextUploadTimestamp(),
    file.type
  );
  return uploadToBucket(
    storagePath,
    file,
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
  const validation = validateProfileImageFile(file);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid Daily Special image file.');
  }

  const storagePath = buildSupabaseDailySpecialPath(
    shopOrOwnerId,
    file.name,
    nextUploadTimestamp(),
    file.type
  );
  return uploadToBucket(
    storagePath,
    file,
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
  const validation = validateMenuItemImageFile(file);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid menu item image file.');
  }

  const storagePath = buildSupabaseMenuItemPath(
    shopOrOwnerId,
    file.name,
    nextUploadTimestamp(),
    file.type
  );
  return uploadToBucket(
    storagePath,
    file,
    'Supabase storage is not configured yet. Please check your Supabase configuration to upload menu item photos.'
  );
}

export async function removeMenuItemImage(urlOrPath?: string | null): Promise<void> {
  const resolvedPath = extractDeletableSupabasePath(urlOrPath, SHOP_PROFILES_BUCKET);
  if (!resolvedPath) return;
  await removeStoragePaths([resolvedPath]);
}
