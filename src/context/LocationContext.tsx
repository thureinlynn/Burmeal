import React, { createContext, useContext, useEffect, useState } from 'react';
import { COUNTRIES, REGIONS, RegionOption } from '../utils/countries';
import { shouldForceRegionOnboarding } from '../utils/locationOnboardingHelpers';
import { parseShareTargetFromLocation } from '../utils/shareHelpers';
import {
  isSearchCrawlerUserAgent,
  parseRegionalLandingPath,
} from '../utils/seoRoutingHelpers';

export type { RegionOption };
export { REGIONS };

interface LocationContextType {
  selectedCountry: string; // e.g. "Myanmar"
  selectedRegionId: string; // e.g. "MM-YGN" or "MM-ALL"
  selectedRegionName: string;
  selectedFlag: string;
  hasChosenLocation: boolean;
  isLocationModalOpen: boolean;
  openLocationModal: () => void;
  closeLocationModal: () => void;
  setLocation: (countryName: string, regionId?: string) => void;
}

const LocationContext = createContext<LocationContextType | undefined>(undefined);

const hasInitialDeepLink = () => {
  if (typeof window === 'undefined') return false;
  const target = parseShareTargetFromLocation(
    window.location.search,
    window.location.pathname,
    window.location.hash
  );
  return Boolean(target.itemId || target.shopId || target.shopSlug);
};

const getInitialRegionalRoute = () => {
  if (typeof window === 'undefined') return null;
  return parseRegionalLandingPath(window.location.pathname);
};

const getInitialSearch = () => (typeof window !== 'undefined' ? window.location.search : '');
const getInitialPathname = () => (typeof window !== 'undefined' ? window.location.pathname : '');
const getInitialHash = () => (typeof window !== 'undefined' ? window.location.hash : '');
const getInitialUserAgent = () => (typeof navigator !== 'undefined' ? navigator.userAgent : '');

export const LocationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [selectedCountry, setSelectedCountry] = useState<string>(() => {
    const route = getInitialRegionalRoute();
    if (route) return route.countryName;
    const stored = localStorage.getItem('burmeal_country');
    if (stored) return stored;
    if (hasInitialDeepLink() || isSearchCrawlerUserAgent(getInitialUserAgent())) {
      return 'Myanmar';
    }
    return '';
  });

  const [selectedRegionId, setSelectedRegionId] = useState<string>(() => {
    const route = getInitialRegionalRoute();
    if (route) return route.regionId;
    const stored = localStorage.getItem('burmeal_region_id');
    if (stored) return stored;
    if (hasInitialDeepLink() || isSearchCrawlerUserAgent(getInitialUserAgent())) {
      return 'MM-ALL';
    }
    return '';
  });

  const [hasChosenLocation, setHasChosenLocation] = useState<boolean>(() => {
    const c = localStorage.getItem('burmeal_country');
    const r = localStorage.getItem('burmeal_region_id');
    return Boolean((c?.trim() && r?.trim()) || getInitialRegionalRoute());
  });

  // Enforce onboarding alert + country/region selection for first-time users (skip when arriving via shared deep link, regional SEO path, or crawler)
  const [isLocationModalOpen, setIsLocationModalOpen] = useState<boolean>(() => {
    return shouldForceRegionOnboarding(
      localStorage.getItem('burmeal_country'),
      localStorage.getItem('burmeal_region_id'),
      getInitialSearch(),
      getInitialPathname(),
      getInitialHash(),
      getInitialUserAgent()
    );
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const route = parseRegionalLandingPath(window.location.pathname);
      if (route) {
        setSelectedCountry(route.countryName);
        setSelectedRegionId(route.regionId);
        setHasChosenLocation(true);
        setIsLocationModalOpen(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const setLocation = (countryName: string, regionId?: string) => {
    const matchedCountry = COUNTRIES.find(
      (c) => c.name.toLowerCase() === countryName.toLowerCase() || c.code.toLowerCase() === countryName.toLowerCase()
    );
    const cName = matchedCountry ? matchedCountry.name : countryName;
    const cCode = matchedCountry ? matchedCountry.code : 'MM';

    let rId = regionId;
    if (!rId) {
      const firstReg = REGIONS.find((r) => r.countryName.toLowerCase() === cName.toLowerCase() || r.countryCode === cCode);
      rId = firstReg ? firstReg.id : `${cCode}-ALL`;
    }

    setSelectedCountry(cName);
    setSelectedRegionId(rId);
    setHasChosenLocation(true);
    localStorage.setItem('burmeal_country', cName);
    localStorage.setItem('burmeal_region_id', rId);
    setIsLocationModalOpen(false);
  };

  const openLocationModal = () => setIsLocationModalOpen(true);

  const closeLocationModal = () => {
    // Only allow dismissing without confirmation if the user has already chosen a location once
    if (
      hasChosenLocation ||
      hasInitialDeepLink() ||
      Boolean(getInitialRegionalRoute()) ||
      isSearchCrawlerUserAgent(getInitialUserAgent())
    ) {
      setIsLocationModalOpen(false);
    }
  };

  // Derive region display name and flag
  const currentRegion = REGIONS.find((r) => r.id === selectedRegionId);
  const selectedRegionName = currentRegion ? currentRegion.name : selectedCountry || 'Select Region';
  const selectedFlag = currentRegion ? currentRegion.flag : '🇲🇲';

  return (
    <LocationContext.Provider
      value={{
        selectedCountry: selectedCountry || 'Myanmar',
        selectedRegionId: selectedRegionId || 'MM-ALL',
        selectedRegionName,
        selectedFlag,
        hasChosenLocation,
        isLocationModalOpen,
        openLocationModal,
        closeLocationModal,
        setLocation,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
};

export const useLocation = () => {
  const context = useContext(LocationContext);
  if (!context) throw new Error('useLocation must be used within a LocationProvider');
  return context;
};
