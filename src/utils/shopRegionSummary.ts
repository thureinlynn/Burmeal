export interface ShopRegionSummaryParts {
  countLabel: string;
  regionName: string;
  prefix: string;
  suffix: string;
  fullText: string;
}

export function formatShopRegionSummary(
  totalShopsInRegion: number,
  visibleMatchingCount: number,
  regionName: string,
  searchQuery: string = ''
): ShopRegionSummaryParts {
  const safeTotal = Math.max(0, Math.floor(totalShopsInRegion));
  const safeMatched = Math.max(0, Math.floor(visibleMatchingCount));
  const cleanRegion = regionName.trim() || 'your region';
  const cleanQuery = searchQuery.trim();
  const shopNoun = safeTotal === 1 ? 'shop' : 'shops';

  if (cleanQuery) {
    const countLabel = `${safeMatched} of ${safeTotal} ${shopNoun}`;
    const prefix = 'Showing ';
    const suffix = ` matching "${cleanQuery}".`;
    return {
      countLabel,
      regionName: cleanRegion,
      prefix,
      suffix,
      fullText: `${prefix}${countLabel} in ${cleanRegion}${suffix}`,
    };
  }

  const countLabel = `${safeTotal} ${shopNoun}`;
  const suffix =
    safeTotal === 0
      ? ' yet — explore nearby regions or register your kitchen.'
      : ' — explore approved culinary artisans, read shop stories, and follow your favorites.';

  return {
    countLabel,
    regionName: cleanRegion,
    prefix: '',
    suffix,
    fullText: `${countLabel} in ${cleanRegion}${suffix}`,
  };
}
