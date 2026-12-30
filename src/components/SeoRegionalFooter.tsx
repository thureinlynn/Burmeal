import React from 'react';
import { Globe, MapPin, UtensilsCrossed } from 'lucide-react';
import {
  SEO_REGION_LANDING_ROUTES,
  SeoRegionRoute,
} from '../utils/seoRoutingHelpers';

interface SeoRegionalFooterProps {
  selectedCountry: string;
  selectedRegionId: string;
  onNavigateRegion: (route: SeoRegionRoute) => void;
}

export const SeoRegionalFooter: React.FC<SeoRegionalFooterProps> = ({
  selectedCountry,
  selectedRegionId,
  onNavigateRegion,
}) => {
  return (
    <footer
      data-testid="seo-regional-footer"
      className="mt-10 border-t border-stone-200/80 dark:border-stone-800/90 bg-white/75 dark:bg-stone-900/75 backdrop-blur-xs"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-2.5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400">
              <UtensilsCrossed className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>BurMeal · Authentic Myanmar Food Discovery</span>
            </div>
            <h2 className="text-base sm:text-lg font-extrabold font-display text-stone-900 dark:text-stone-100 leading-snug">
              Burmese Home Kitchens, Weekly Specials &amp; Groceries Worldwide
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
              Connect directly with verified Burmese home cooks and local Myanmar food shops for fresh Mohinga (မုန့်ဟင်းခါး), Shan Noodles (ရှမ်းခေါက်ဆွဲ), Tea Leaf Salad (လက်ဖက်သုပ်), curries, Halal &amp; Vegetarian menus, and Myanmar pantry staples.
            </p>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Built by{' '}
              <a
                href="https://www.astronerd.me/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-amber-800 dark:text-amber-400 hover:underline"
              >
                AstroNerd
              </a>{' '}
              · Contact:{' '}
              <a
                href="mailto:contact@burmeal.com"
                className="font-medium text-stone-700 dark:text-stone-300 hover:underline"
              >
                contact@burmeal.com
              </a>
            </p>
          </div>

          <nav
            aria-label="BurMeal regional Burmese food directories"
            className="lg:col-span-7 space-y-3"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-stone-700 dark:text-stone-200">
              <Globe className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" aria-hidden="true" />
              <span>Explore Burmese Home Cooking by Country &amp; City</span>
            </div>
            <ul className="flex flex-wrap gap-2">
              {SEO_REGION_LANDING_ROUTES.map((route) => {
                const isActive =
                  route.regionId === selectedRegionId ||
                  (route.isCountryRoot &&
                    !SEO_REGION_LANDING_ROUTES.some((r) => r.regionId === selectedRegionId) &&
                    route.countryName.toLowerCase() === selectedCountry.toLowerCase());

                return (
                  <li key={route.path}>
                    <a
                      href={route.path}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigateRegion(route);
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        isActive
                          ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-500 text-amber-900 dark:text-amber-200 font-semibold'
                          : 'bg-stone-50/80 dark:bg-stone-800/60 border-stone-200/80 dark:border-stone-700/80 text-stone-700 dark:text-stone-300 hover:border-amber-400 hover:text-amber-900 dark:hover:text-amber-200'
                      }`}
                    >
                      <MapPin className="w-3 h-3 shrink-0 opacity-70" aria-hidden="true" />
                      <span>{route.label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </div>
    </footer>
  );
};
