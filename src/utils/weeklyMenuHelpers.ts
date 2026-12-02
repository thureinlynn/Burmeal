import type { MenuItem } from '../types';

export const WEEKLY_MENU_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours

export type WeeklyExpirableMenuItem = {
  id?: string;
  menuType?: string;
  createdAt?: string;
  expiresAt?: string | null;
};

export function computeWeeklyMenuExpiry(createdAtIso?: string): string {
  const parsed = createdAtIso ? Date.parse(createdAtIso) : NaN;
  const baseMs = Number.isFinite(parsed) ? parsed : Date.now();
  return new Date(baseMs + WEEKLY_MENU_TTL_MS).toISOString();
}

export function getWeeklyMenuExpiryMs(item: WeeklyExpirableMenuItem | null | undefined): number | null {
  if (!item || item.menuType !== 'WEEKLY') return null;

  if (item.expiresAt) {
    const expMs = Date.parse(item.expiresAt);
    if (Number.isFinite(expMs)) {
      return expMs;
    }
  }

  if (item.createdAt) {
    const createdMs = Date.parse(item.createdAt);
    if (Number.isFinite(createdMs)) {
      return createdMs + WEEKLY_MENU_TTL_MS;
    }
  }

  return null;
}

export function isWeeklyMenuItemExpired(
  item: WeeklyExpirableMenuItem | null | undefined,
  nowMs: number = Date.now()
): boolean {
  const expiryMs = getWeeklyMenuExpiryMs(item);
  if (expiryMs === null) return false;
  return nowMs >= expiryMs;
}

export function partitionWeeklyMenuItems<T extends WeeklyExpirableMenuItem>(
  items: T[],
  nowMs: number = Date.now()
): { active: T[]; expired: T[] } {
  const active: T[] = [];
  const expired: T[] = [];

  for (const item of items) {
    if (!item) continue;
    if (isWeeklyMenuItemExpired(item, nowMs)) {
      expired.push(item);
    } else {
      active.push(item);
    }
  }

  return { active, expired };
}

export function formatWeeklyRemainingTime(
  item: WeeklyExpirableMenuItem | null | undefined,
  nowMs: number = Date.now()
): string {
  const expiryMs = getWeeklyMenuExpiryMs(item);
  if (expiryMs === null) return '';

  const diffMs = Math.max(0, expiryMs - nowMs);
  if (diffMs === 0) return 'Expired';

  const totalMinutes = Math.floor(diffMs / (60 * 1000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours >= 1) {
    return `${hours}h ${minutes}m left`;
  }
  return `${Math.max(1, minutes)}m left`;
}

export function resolveMenuItemExpiryOnUpdate(options: {
  existingMenuType?: string;
  existingCreatedAt?: string;
  existingExpiresAt?: string | null;
  nextMenuType?: string;
  requestedExpiresAt?: string | null;
  nowIso?: string;
}): string | null {
  const resolvedType = options.nextMenuType || options.existingMenuType;
  if (resolvedType !== 'WEEKLY') {
    return null;
  }

  if (options.requestedExpiresAt && Number.isFinite(Date.parse(options.requestedExpiresAt))) {
    return new Date(Date.parse(options.requestedExpiresAt)).toISOString();
  }

  // Moving a dish from Regular/Grocery into Weekly starts a fresh 48h window
  if (options.existingMenuType && options.existingMenuType !== 'WEEKLY') {
    return computeWeeklyMenuExpiry(options.nowIso);
  }

  if (options.existingExpiresAt && Number.isFinite(Date.parse(options.existingExpiresAt))) {
    return new Date(Date.parse(options.existingExpiresAt)).toISOString();
  }

  if (options.existingCreatedAt && Number.isFinite(Date.parse(options.existingCreatedAt))) {
    return computeWeeklyMenuExpiry(options.existingCreatedAt);
  }

  return computeWeeklyMenuExpiry(options.nowIso);
}

export function collectMenuItemMediaTargets(
  item:
    | {
        image?: string | null;
        imageStoragePath?: string | null;
        image_storage_path?: string | null;
      }
    | null
    | undefined
): string[] {
  if (!item) return [];
  const raw = [item.imageStoragePath, item.image_storage_path, item.image];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const val of raw) {
    if (typeof val !== 'string') continue;
    const trimmed = val.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}
