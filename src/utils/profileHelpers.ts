import { MenuItem, Shop } from '../types';

export const MAX_PROFILE_PREVIEW_ITEMS = 5;
export const MAX_PROFILE_ACTIVITY_ENTRIES = 12;
export const MAX_COMPACT_ACTIVITY_DISPLAY = 4;
export const DISPLAY_NAME_MIN_LENGTH = 2;
export const DISPLAY_NAME_MAX_LENGTH = 60;

export interface DisplayNameValidationResult {
  valid: boolean;
  trimmed: string;
  error?: string;
}

export function validateDisplayName(rawName: string): DisplayNameValidationResult {
  const trimmed = (rawName || '').trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return {
      valid: false,
      trimmed: '',
      error: 'Display name cannot be empty.',
    };
  }
  if (trimmed.length < DISPLAY_NAME_MIN_LENGTH) {
    return {
      valid: false,
      trimmed,
      error: `Display name must be at least ${DISPLAY_NAME_MIN_LENGTH} characters.`,
    };
  }
  if (trimmed.length > DISPLAY_NAME_MAX_LENGTH) {
    return {
      valid: false,
      trimmed,
      error: `Display name must be ${DISPLAY_NAME_MAX_LENGTH} characters or fewer.`,
    };
  }
  return { valid: true, trimmed };
}

export function capProfilePreviewList<T>(
  items: readonly T[],
  limit: number = MAX_PROFILE_PREVIEW_ITEMS
): T[] {
  if (!Array.isArray(items) || limit <= 0) return [];
  return items.slice(0, limit);
}

export function hasMoreProfilePreviewItems(
  totalCount: number,
  limit: number = MAX_PROFILE_PREVIEW_ITEMS
): boolean {
  return totalCount > limit;
}

export function filterProfileFollowedShops(shops: readonly Shop[], query: string): Shop[] {
  const q = (query || '').trim().toLowerCase();
  if (!q) return [...shops];
  return shops.filter((shop) => {
    const haystack = [
      shop.name,
      shop.locationArea,
      shop.city,
      shop.region,
      shop.country,
      shop.cuisineType,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function filterProfileSavedItems(items: readonly MenuItem[], query: string): MenuItem[] {
  const q = (query || '').trim().toLowerCase();
  if (!q) return [...items];
  return items.filter((item) => {
    const haystack = [
      item.title,
      item.shopName,
      item.category,
      item.description,
      item.unitLabel,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export type ProfileActivityType =
  | 'saved_item'
  | 'unsaved_item'
  | 'followed_shop'
  | 'unfollowed_shop'
  | 'updated_name';

export interface ProfileActivityEntry {
  id: string;
  type: ProfileActivityType;
  label: string;
  sublabel?: string;
  targetId?: string;
  createdAt: string;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export function buildActivityStorageKey(userId: string): string {
  return `burmeal_profile_activity:${userId}`;
}

export function loadProfileActivities(
  storage: StorageLike | null | undefined,
  userId?: string | null
): ProfileActivityEntry[] {
  if (!storage || !userId) return [];
  try {
    const raw = storage.getItem(buildActivityStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is ProfileActivityEntry =>
          Boolean(entry && typeof entry.id === 'string' && typeof entry.type === 'string' && typeof entry.label === 'string')
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, MAX_PROFILE_ACTIVITY_ENTRIES);
  } catch {
    return [];
  }
}

export function recordProfileActivity(
  storage: StorageLike | null | undefined,
  userId: string | null | undefined,
  input: Omit<ProfileActivityEntry, 'id' | 'createdAt'> & { createdAt?: string }
): ProfileActivityEntry[] {
  if (!userId) return [];
  const existing = loadProfileActivities(storage, userId);
  const nowIso = input.createdAt || new Date().toISOString();
  const entry: ProfileActivityEntry = {
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type: input.type,
    label: input.label,
    sublabel: input.sublabel,
    targetId: input.targetId,
    createdAt: nowIso,
  };

  // Avoid duplicate back-to-back entries for the exact same action & target within 2 seconds
  const head = existing[0];
  const isImmediateDuplicate =
    head &&
    head.type === entry.type &&
    head.targetId === entry.targetId &&
    head.label === entry.label &&
    Math.abs(new Date(nowIso).getTime() - new Date(head.createdAt).getTime()) < 2000;

  const next = (isImmediateDuplicate ? [entry, ...existing.slice(1)] : [entry, ...existing]).slice(
    0,
    MAX_PROFILE_ACTIVITY_ENTRIES
  );

  if (storage) {
    try {
      storage.setItem(buildActivityStorageKey(userId), JSON.stringify(next));
    } catch {
      // Ignore quota errors on activity cache
    }
  }
  return next;
}

export function buildCompactActivityFeed(params: {
  storedActivities: readonly ProfileActivityEntry[];
  followedShops: readonly Shop[];
  savedItems: readonly MenuItem[];
  limit?: number;
}): ProfileActivityEntry[] {
  const {
    storedActivities,
    followedShops,
    savedItems,
    limit = MAX_COMPACT_ACTIVITY_DISPLAY,
  } = params;

  if (storedActivities.length > 0) {
    return storedActivities.slice(0, limit);
  }

  // Synthesize lightweight baseline entries if user already has followed shops or saved items in synced backend/Firestore
  const derived: ProfileActivityEntry[] = [];
  for (const item of savedItems.slice(0, 2)) {
    derived.push({
      id: `derived_save_${item.id}`,
      type: 'saved_item',
      label: `Saved ${item.title}`,
      sublabel: item.shopName || undefined,
      targetId: item.id,
      createdAt: item.createdAt || new Date().toISOString(),
    });
  }
  for (const shop of followedShops.slice(0, 2)) {
    derived.push({
      id: `derived_follow_${shop.id}`,
      type: 'followed_shop',
      label: `Following ${shop.name}`,
      sublabel: shop.locationArea || shop.city || undefined,
      targetId: shop.id,
      createdAt: shop.createdAt || new Date().toISOString(),
    });
  }
  return derived.slice(0, limit);
}

export function formatCompactActivityTime(isoString: string, nowMs: number = Date.now()): string {
  const ts = new Date(isoString).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
