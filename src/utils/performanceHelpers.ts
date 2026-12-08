export const CLEANUP_MIN_INTERVAL_MS = 60 * 1000;

export function shouldRunThrottledTask(
  lastRunMs: number,
  nowMs: number = Date.now(),
  minIntervalMs: number = CLEANUP_MIN_INTERVAL_MS
): boolean {
  if (!Number.isFinite(lastRunMs) || lastRunMs <= 0) return true;
  if (!Number.isFinite(nowMs)) return false;
  return nowMs - lastRunMs >= Math.max(0, minIntervalMs);
}

export interface FeedFetchScopeInput {
  currentTab: string;
  selectedShopId: string | null;
  country: string;
  regionId: string;
  menuType: string;
  category: string;
  isVegetarian: boolean;
  isHalal: boolean;
  query: string;
  token?: string | null;
}

/**
 * Produces a stable scope key for menu-item & daily-special API fetches so
 * switching between consumer tabs (e.g. feed <-> shops <-> saved <-> settings)
 * does not trigger redundant network reloads when the underlying query scope is unchanged.
 */
export function buildMenuFetchScopeKey(input: FeedFetchScopeInput): string {
  const scopeMode = input.selectedShopId
    ? `shop:${input.selectedShopId}`
    : input.currentTab === 'following'
    ? 'following'
    : 'region';

  const regionPart =
    scopeMode === 'region' ? `${input.country}|${input.regionId}` : 'global';

  return [
    scopeMode,
    regionPart,
    input.selectedShopId ? 'ALL' : input.menuType,
    input.category,
    input.isVegetarian ? '1' : '0',
    input.isHalal ? '1' : '0',
    input.query.trim().toLowerCase(),
    input.token || 'anon',
  ].join('::');
}

export function buildShopFetchScopeKey(input: {
  country: string;
  regionId: string;
  token?: string | null;
}): string {
  return `${input.country}|${input.regionId}|${input.token || 'anon'}`;
}
