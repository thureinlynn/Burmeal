import React, { useState, useMemo, useRef, useEffect } from 'react';
import { MenuItem, MenuType, Shop } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { FILTER_CATEGORIES } from '../utils/foodCategories';
import { getCategoryLabel } from '../utils/i18n';
import { getSmartSearchSuggestions, SmartSuggestion } from '../utils/smartSearch';
import {
  SearchPlaceholderTickState,
  computeNextSearchPlaceholderState,
  getAnimatedSearchTextSlice,
  getSearchPlaceholderPrompts,
} from '../utils/searchPlaceholderAnimation';
import {
  Search,
  Leaf,
  ShieldCheck,
  X,
  Utensils,
  Soup,
  Flame,
  ChefHat,
  Salad,
  Cake,
  Coffee,
  Fish,
  Beef,
  ShoppingBag,
  Package,
  Sprout,
  Snowflake,
  Cookie,
  LayoutGrid,
  Sparkles,
  UtensilsCrossed,
  Store,
  Tag,
  TrendingUp,
} from 'lucide-react';

interface FilterBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedMenuType: MenuType;
  onMenuTypeChange: (type: MenuType) => void;
  isVegetarian: boolean;
  onVegetarianToggle: () => void;
  isHalal: boolean;
  onHalalToggle: () => void;
  selectedCategory: string;
  onCategoryChange: (cat: string) => void;
  items?: MenuItem[];
  shops?: Shop[];
}

const CATEGORIES = FILTER_CATEGORIES;

const getCategoryIcon = (cat: string) => {
  const sizeClass = 'w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0';
  switch (cat) {
    case 'ALL':
      return <Utensils className={`${sizeClass} text-amber-600 dark:text-amber-400`} />;
    case 'Noodles & Broth':
      return <Soup className={`${sizeClass} text-amber-600 dark:text-amber-400`} />;
    case 'Shan & Regional Noodles':
      return <Utensils className={`${sizeClass} text-orange-600`} />;
    case 'Burmese Curries & Stews':
      return <Flame className={`${sizeClass} text-red-600`} />;
    case 'Rice & Biryani':
    case 'Rice & Main Dishes':
      return <ChefHat className={`${sizeClass} text-amber-700`} />;
    case 'Salads & Let-Thoke':
    case 'Salads & Snacks':
      return <Salad className={`${sizeClass} text-emerald-600`} />;
    case 'Desserts & Traditional Sweets':
      return <Cake className={`${sizeClass} text-pink-600`} />;
    case 'Tea, Coffee & Beverages':
    case 'Tea, Coffee & Mixes':
      return <Coffee className={`${sizeClass} text-amber-800 dark:text-amber-400`} />;
    case 'Seafood':
      return <Fish className={`${sizeClass} text-blue-600`} />;
    case 'Grilled, BBQ & Roasted':
    case 'Stir-Fry & Wok Dishes':
      return <Beef className={`${sizeClass} text-rose-600`} />;
    case 'Dry Pantry & Spices':
    case 'Rice, Grains & Pulses':
    case 'Sauces, Pastes & Oils':
      return <Package className={`${sizeClass} text-emerald-600 dark:text-emerald-400`} />;
    case 'Fresh Produce & Herbs':
      return <Sprout className={`${sizeClass} text-emerald-600 dark:text-emerald-400`} />;
    case 'Snacks & Dried Goods':
      return <Cookie className={`${sizeClass} text-amber-600 dark:text-amber-400`} />;
    case 'Frozen & Meal Kits':
      return <Snowflake className={`${sizeClass} text-sky-600 dark:text-sky-400`} />;
    case 'Asian Mart & Essentials':
      return <ShoppingBag className={`${sizeClass} text-emerald-700 dark:text-emerald-400`} />;
    default:
      return <Utensils className={`${sizeClass} text-amber-600 dark:text-amber-400`} />;
  }
};

export const FilterBar: React.FC<FilterBarProps> = ({
  searchQuery,
  onSearchChange,
  selectedMenuType,
  onMenuTypeChange,
  isVegetarian,
  onVegetarianToggle,
  isHalal,
  onHalalToggle,
  selectedCategory,
  onCategoryChange,
  items = [],
  shops = [],
}) => {
  const { lang, t } = useLanguage();
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [placeholderState, setPlaceholderState] = useState<SearchPlaceholderTickState>({
    phraseIndex: 0,
    visibleChars: 0,
    phase: 'appearing',
    opacity: 1,
  });
  const searchContainerRef = useRef<HTMLDivElement>(null);

  const animatedPrompts = useMemo(() => getSearchPlaceholderPrompts(lang), [lang]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    setPrefersReducedMotion(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    setPlaceholderState({
      phraseIndex: 0,
      visibleChars: 0,
      phase: 'appearing',
      opacity: 1,
    });
  }, [lang]);

  useEffect(() => {
    if (prefersReducedMotion || searchQuery.length > 0) return;
    const { next, delayMs } = computeNextSearchPlaceholderState(placeholderState, animatedPrompts);
    const timer = window.setTimeout(() => {
      setPlaceholderState(next);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [prefersReducedMotion, searchQuery.length, placeholderState, animatedPrompts]);

  const animatedPlaceholderText = useMemo(
    () =>
      getAnimatedSearchTextSlice(
        animatedPrompts,
        placeholderState.phraseIndex,
        placeholderState.visibleChars
      ),
    [animatedPrompts, placeholderState.phraseIndex, placeholderState.visibleChars]
  );

  const suggestions = useMemo(
    () => (isSearchFocused ? getSmartSearchSuggestions(searchQuery, items, shops, 6) : []),
    [isSearchFocused, searchQuery, items, shops]
  );

  useEffect(() => {
    setActiveSuggestionIdx(-1);
  }, [searchQuery, isSearchFocused]);

  useEffect(() => {
    const handleDocClick = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleDocClick);
    return () => document.removeEventListener('mousedown', handleDocClick);
  }, []);

  const applySuggestion = (sug: SmartSuggestion) => {
    onSearchChange(sug.text);
    setIsSearchFocused(false);
    setActiveSuggestionIdx(-1);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isSearchFocused || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSuggestionIdx((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSuggestionIdx((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeSuggestionIdx >= 0 && suggestions[activeSuggestionIdx]) {
      e.preventDefault();
      applySuggestion(suggestions[activeSuggestionIdx]);
    } else if (e.key === 'Escape') {
      setIsSearchFocused(false);
      setActiveSuggestionIdx(-1);
    }
  };

  const showSuggestionsDropdown = isSearchFocused && suggestions.length > 0;

  return (
    <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200/80 dark:border-stone-800/90 p-3 sm:p-4 shadow-[0_1px_3px_rgba(0,0,0,0.03)] transition-colors relative z-40">
      <div className="space-y-3">
        {/* Smart Search Input with Animated Placeholder & Instant Suggestions */}
        <div className="relative" ref={searchContainerRef}>
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setIsSearchFocused(true)}
            onChange={(e) => {
              onSearchChange(e.target.value);
              if (!isSearchFocused) setIsSearchFocused(true);
            }}
            onKeyDown={handleSearchKeyDown}
            placeholder={prefersReducedMotion ? t.searchPlaceholder : ''}
            aria-label={t.searchPlaceholder}
            aria-expanded={showSuggestionsDropdown}
            aria-autocomplete="list"
            data-testid="smart-search-input"
            className={`w-full min-h-[42px] sm:min-h-[44px] pl-10 pr-9 bg-stone-50/75 dark:bg-stone-800/80 border rounded-xl text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-3 focus:ring-amber-500/20 focus:border-amber-500 focus:bg-white dark:focus:bg-stone-900 transition-[border-color,box-shadow,background-color,padding] duration-200 ${
              searchQuery.length > 0
                ? 'py-3 sm:py-3.5 text-sm sm:text-base shadow-md border-amber-500 bg-white dark:bg-stone-900'
                : 'py-2.5 text-xs sm:text-sm shadow-2xs border-stone-200/80 dark:border-stone-700/80'
            }`}
          />
          {!prefersReducedMotion && searchQuery.length === 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute left-10 right-9 top-1/2 -translate-y-1/2 overflow-hidden"
            >
              <div
                data-testid="animated-search-placeholder"
                data-phase={placeholderState.phase}
                className={`flex items-center transition-[opacity,transform] duration-300 ease-out ${
                  placeholderState.phase === 'disappearing'
                    ? 'opacity-0 -translate-y-1.5'
                    : placeholderState.phase === 'switching'
                    ? 'opacity-0 translate-y-1.5'
                    : isSearchFocused
                    ? 'opacity-65 translate-y-0'
                    : 'opacity-100 translate-y-0'
                }`}
              >
                <span className="truncate text-xs sm:text-sm text-stone-400 dark:text-stone-400/90 tracking-[-0.005em]">
                  {animatedPlaceholderText}
                </span>
                {(placeholderState.phase === 'appearing' || placeholderState.phase === 'holding') && (
                  <span className="ml-0.5 inline-block w-[1.5px] h-3.5 sm:h-4 rounded-full bg-amber-500/80 dark:bg-amber-400/80 shrink-0 search-caret-blink" />
                )}
              </div>
            </div>
          )}
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 p-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {showSuggestionsDropdown && (
            <div
              role="listbox"
              aria-label={t.suggestedSearches}
              data-testid="smart-search-suggestions"
              className="absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-2xl shadow-xl overflow-hidden z-50"
            >
              <div className="px-3.5 py-2 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  <span>{t.suggestedSearches}</span>
                </span>
                <span className="hidden sm:inline text-[10px] text-stone-400">
                  Use "exact" or -exclude
                </span>
              </div>
              <div className="divide-y divide-stone-100/80 dark:divide-stone-800/80 max-h-88 overflow-y-auto">
                {suggestions.map((sug, idx) => {
                  const isActive = idx === activeSuggestionIdx;
                  const kindLabel =
                    sug.kind === 'dish'
                      ? 'Dish'
                      : sug.kind === 'shop'
                      ? 'Shop'
                      : sug.kind === 'category'
                      ? 'Category'
                      : sug.kind === 'keyword'
                      ? 'Ingredient'
                      : 'Popular';
                  return (
                    <button
                      key={sug.id}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applySuggestion(sug);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-amber-50 dark:bg-amber-950/50'
                          : 'hover:bg-stone-50 dark:hover:bg-stone-800/70'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {sug.kind === 'shop' ? (
                          <Store className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        ) : sug.kind === 'category' ? (
                          <Tag className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : sug.kind === 'trending' ? (
                          <TrendingUp className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                        ) : (
                          <Search className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                            {sug.text}
                          </p>
                          {sug.subtitle && (
                            <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                              {sug.subtitle}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 dark:text-stone-500 shrink-0">
                        {kindLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Menu Type Filters + Exposed Category Buttons & Dietary Toggles */}
        <div className="rounded-xl border border-stone-200/80 dark:border-stone-800/90 bg-stone-50/50 dark:bg-stone-950/35 p-2 space-y-2">
          {/* Menu Type Tablist */}
          <div
            role="tablist"
            aria-label="Menu type filters"
            className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-2xl bg-stone-100/90 dark:bg-stone-900/95 border border-stone-200/75 dark:border-stone-800/90 shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)]"
          >
            {(
              [
                {
                  id: 'ALL' as MenuType,
                  label: t.allMenus || 'All Menu',
                  icon: LayoutGrid,
                  activeClass:
                    'bg-white dark:bg-stone-800 text-stone-950 dark:text-white border-stone-200/90 dark:border-stone-600/80 shadow-[0_4px_14px_-3px_rgba(28,25,23,0.12)] dark:shadow-[0_4px_14px_-3px_rgba(0,0,0,0.45)] font-bold',
                  inactiveClass:
                    'bg-white/60 dark:bg-stone-800/45 border-transparent text-stone-700 dark:text-stone-300 hover:bg-white dark:hover:bg-stone-800/85 hover:border-stone-200/80 dark:hover:border-stone-700/80 hover:shadow-[0_2px_8px_-2px_rgba(0,0,0,0.06)]',
                  activeBadgeClass:
                    'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 shadow-2xs',
                  inactiveBadgeClass:
                    'bg-stone-200/75 dark:bg-stone-700/70 text-stone-700 dark:text-stone-300',
                },
                {
                  id: 'WEEKLY' as MenuType,
                  label: t.weeklyMenus || 'Weekly Menu',
                  icon: Sparkles,
                  activeClass:
                    'bg-gradient-to-br from-orange-500 to-orange-600 text-white border-orange-500/80 shadow-[0_4px_14px_-3px_rgba(234,88,12,0.42)] ring-1 ring-inset ring-white/20 font-bold',
                  inactiveClass:
                    'bg-white/60 dark:bg-stone-800/45 border-transparent text-stone-700 dark:text-stone-300 hover:bg-orange-50/90 dark:hover:bg-orange-950/35 hover:text-orange-900 dark:hover:text-orange-200 hover:border-orange-200/80 dark:hover:border-orange-800/60 hover:shadow-[0_2px_8px_-2px_rgba(234,88,12,0.12)]',
                  activeBadgeClass: 'bg-white/20 text-white',
                  inactiveBadgeClass:
                    'bg-orange-100/90 dark:bg-orange-950/70 text-orange-600 dark:text-orange-400',
                },
                {
                  id: 'PERMANENT' as MenuType,
                  label: t.regularMaster || 'Regular Menu',
                  icon: UtensilsCrossed,
                  activeClass:
                    'bg-gradient-to-br from-amber-500 to-amber-600 text-white border-amber-500/80 shadow-[0_4px_14px_-3px_rgba(217,119,6,0.40)] ring-1 ring-inset ring-white/20 font-bold',
                  inactiveClass:
                    'bg-white/60 dark:bg-stone-800/45 border-transparent text-stone-700 dark:text-stone-300 hover:bg-amber-50/90 dark:hover:bg-amber-950/35 hover:text-amber-900 dark:hover:text-amber-200 hover:border-amber-200/80 dark:hover:border-amber-800/60 hover:shadow-[0_2px_8px_-2px_rgba(217,119,6,0.12)]',
                  activeBadgeClass: 'bg-white/20 text-white',
                  inactiveBadgeClass:
                    'bg-amber-100/90 dark:bg-amber-950/70 text-amber-700 dark:text-amber-400',
                },
                {
                  id: 'GROCERY' as MenuType,
                  label: t.groceryMenu || 'Grocery',
                  icon: ShoppingBag,
                  activeClass:
                    'bg-gradient-to-br from-emerald-500 to-emerald-600 text-white border-emerald-500/80 shadow-[0_4px_14px_-3px_rgba(5,150,105,0.38)] ring-1 ring-inset ring-white/20 font-bold',
                  inactiveClass:
                    'bg-white/60 dark:bg-stone-800/45 border-transparent text-stone-700 dark:text-stone-300 hover:bg-emerald-50/90 dark:hover:bg-emerald-950/35 hover:text-emerald-900 dark:hover:text-emerald-200 hover:border-emerald-200/80 dark:hover:border-emerald-800/60 hover:shadow-[0_2px_8px_-2px_rgba(5,150,105,0.12)]',
                  activeBadgeClass: 'bg-white/20 text-white',
                  inactiveBadgeClass:
                    'bg-emerald-100/90 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400',
                },
              ]
            ).map((mt) => {
              const Icon = mt.icon;
              const isSelected = selectedMenuType === mt.id;
              return (
                <button
                  key={mt.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  data-testid={`menu-type-filter-${mt.id.toLowerCase()}`}
                  onClick={() => onMenuTypeChange(mt.id)}
                  className={`group flex items-center justify-center sm:justify-start gap-2 min-h-[40px] sm:min-h-[42px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold tracking-[-0.01em] transition-colors duration-150 ease-out cursor-pointer active:scale-[0.98] ${
                    isSelected ? mt.activeClass : mt.inactiveClass
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                      isSelected ? mt.activeBadgeClass : mt.inactiveBadgeClass
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                  </span>
                  <span className="truncate">{mt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Exposed Category Buttons + Vegetarian & Halal */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 w-full pt-0.5">
            {/* Exposed Category Pills (Horizontal Scrollable on Mobile for Focus Layout) */}
            <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none flex-1 min-w-0 max-w-full">
              {CATEGORIES.map((cat) => {
                const isActive = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onCategoryChange(cat)}
                    className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shadow-2xs shrink-0 ${
                      isActive
                        ? 'bg-amber-600 text-white shadow-xs ring-2 ring-amber-600/30 font-bold'
                        : 'bg-white dark:bg-stone-800/80 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-stone-200/90 dark:border-stone-700/80 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    {getCategoryIcon(cat)}
                    <span>{cat === 'ALL' ? (t.allCategories || 'All Categories') : getCategoryLabel(cat, lang)}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-stone-200/60 dark:border-stone-700/60">
              {/* Vegetarian Badge */}
              <button
                type="button"
                onClick={onVegetarianToggle}
                className={`flex items-center gap-1 px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isVegetarian
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-bold'
                    : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-emerald-300'
                }`}
              >
                <Leaf className={`w-3 h-3 ${isVegetarian ? 'text-emerald-600' : 'text-stone-400'}`} />
                <span>{t.vegetarian}</span>
              </button>

              {/* Halal Badge */}
              <button
                type="button"
                onClick={onHalalToggle}
                className={`flex items-center gap-1 px-2.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isHalal
                    ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-300 dark:border-sky-800 text-sky-800 dark:text-sky-300 font-bold'
                    : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-sky-300'
                }`}
              >
                <ShieldCheck className={`w-3 h-3 ${isHalal ? 'text-sky-600' : 'text-stone-400'}`} />
                <span>{t.halal}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
