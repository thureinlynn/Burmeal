import { parseShareTargetFromLocation } from './shareHelpers';
import {
  isSearchCrawlerUserAgent,
  parseRegionalLandingPath,
} from './seoRoutingHelpers';

export type LocationOnboardingStep = 'intro' | 'select';

export function shouldForceRegionOnboarding(
  storedCountry: string | null | undefined,
  storedRegionId: string | null | undefined,
  search: string,
  pathname = '',
  hash = '',
  userAgent = ''
): boolean {
  if (isSearchCrawlerUserAgent(userAgent)) {
    return false;
  }
  if (parseRegionalLandingPath(pathname)) {
    return false;
  }
  const target = parseShareTargetFromLocation(search, pathname, hash);
  if (target.itemId || target.shopId || target.shopSlug) {
    return false;
  }
  const hasCountry = Boolean(storedCountry && storedCountry.trim().length > 0);
  const hasRegion = Boolean(storedRegionId && storedRegionId.trim().length > 0);
  return !(hasCountry && hasRegion);
}

export function canConfirmLocationSelection(country: string, regionId: string): boolean {
  return Boolean(country.trim().length > 0 && regionId.trim().length > 0);
}

export function getInitialOnboardingStep(hasChosenLocation: boolean): LocationOnboardingStep {
  return hasChosenLocation ? 'select' : 'intro';
}

export function getLocationSelectionStatus(
  activeCountry: string,
  activeRegionName: string | undefined,
  canConfirm: boolean
): string {
  if (!activeCountry.trim()) {
    return 'Select a country first, then pick your region.';
  }
  if (!canConfirm || !activeRegionName) {
    return `${activeCountry} selected — choose a region to continue.`;
  }
  return `${activeCountry} · ${activeRegionName}`;
}
