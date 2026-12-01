import React, { useState } from 'react';
import { MenuType } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { FILTER_CATEGORIES } from '../utils/foodCategories';
import { getCategoryLabel } from '../utils/i18n';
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
  ChevronDown,
  ShoppingBag,
  Package,
  Sprout,
  Snowflake,
  Cookie,
  LayoutGrid,
  Sparkles,
  UtensilsCrossed,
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
}

const CATEGORIES = FILTER_CATEGORIES;

const getCategoryIcon = (cat: string) => {
  switch (cat) {
    case 'ALL':
      return <Utensils className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />;
    case 'Noodles & Broth':
      return <Soup className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />;
    case 'Shan & Regional Noodles':
      return <Utensils className="w-4 h-4 text-orange-600 shrink-0" />;
    case 'Burmese Curries & Stews':
      return <Flame className="w-4 h-4 text-red-600 shrink-0" />;
    case 'Rice & Biryani':
    case 'Rice & Main Dishes':
      return <ChefHat className="w-4 h-4 text-amber-700 shrink-0" />;
    case 'Salads & Let-Thoke':
    case 'Salads & Snacks':
      return <Salad className="w-4 h-4 text-emerald-600 shrink-0" />;
    case 'Desserts & Traditional Sweets':
      return <Cake className="w-4 h-4 text-pink-600 shrink-0" />;
    case 'Tea, Coffee & Beverages':
    case 'Tea, Coffee & Mixes':
      return <Coffee className="w-4 h-4 text-amber-800 dark:text-amber-400 shrink-0" />;
    case 'Seafood':
      return <Fish className="w-4 h-4 text-blue-600 shrink-0" />;
    case 'Grilled, BBQ & Roasted':
    case 'Stir-Fry & Wok Dishes':
      return <Beef className="w-4 h-4 text-rose-600 shrink-0" />;
    case 'Dry Pantry & Spices':
    case 'Rice, Grains & Pulses':
    case 'Sauces, Pastes & Oils':
      return <Package className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    case 'Fresh Produce & Herbs':
      return <Sprout className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    case 'Snacks & Dried Goods':
      return <Cookie className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />;
    case 'Frozen & Meal Kits':
      return <Snowflake className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />;
    case 'Asian Mart & Essentials':
      return <ShoppingBag className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />;
    default:
      return <Utensils className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />;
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
}) => {
  const { lang, t } = useLanguage();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  return (
    <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200/80 dark:border-stone-800/90 p-3 sm:p-4 shadow-[0_1px_3px_rgba(0,0,0,0.03)] transition-colors relative z-40">
      <div className="space-y-3">
        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.searchPlaceholder}
            className={`w-full pl-10 pr-9 bg-stone-50/70 dark:bg-stone-800/80 border rounded-xl text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-3 focus:ring-amber-500/20 focus:border-amber-500 focus:bg-white dark:focus:bg-stone-900 transition-all duration-150 ${
              searchQuery.length > 0
                ? 'py-3 sm:py-3.5 text-sm sm:text-base shadow-md border-amber-500 scale-[1.01] bg-white'
                : 'py-2 text-xs sm:text-sm shadow-2xs border-stone-200/80 dark:border-stone-700/80'
            }`}
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Menu Sections & Badges: Symmetric Menu Tabs row + Categories, Vegetarian and Halal row */}
        <div className="flex flex-col gap-2.5 pt-2.5 border-t border-stone-200/60 dark:border-stone-700/60">
          <div
            role="tablist"
            aria-label="Menu type filters"
            className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full bg-stone-100/90 dark:bg-stone-800/90 p-1.5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-2xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedMenuType === 'ALL'}
              onClick={() => onMenuTypeChange('ALL')}
              className={`w-full min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold rounded-xl border transition-all duration-150 cursor-pointer active:scale-[0.98] ${
                selectedMenuType === 'ALL'
                  ? 'bg-neutral-950 dark:bg-black border-neutral-950 dark:border-neutral-500 text-white shadow-sm ring-2 ring-neutral-900/25 dark:ring-neutral-400/25'
                  : 'bg-neutral-100/80 dark:bg-stone-900 border-neutral-300/90 dark:border-stone-700 text-neutral-900 dark:text-stone-100 shadow-2xs hover:border-neutral-900 dark:hover:border-neutral-400 hover:bg-neutral-200/70 dark:hover:bg-stone-800'
              }`}
            >
              <LayoutGrid className={`w-3.5 h-3.5 shrink-0 ${selectedMenuType === 'ALL' ? 'text-white' : 'text-neutral-900 dark:text-stone-200'}`} />
              <span className="truncate">{t.allMenus}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={selectedMenuType === 'WEEKLY'}
              onClick={() => onMenuTypeChange('WEEKLY')}
              className={`w-full min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold rounded-xl border transition-all duration-150 cursor-pointer active:scale-[0.98] ${
                selectedMenuType === 'WEEKLY'
                  ? 'bg-orange-600 border-orange-600 text-white shadow-sm ring-2 ring-orange-500/25'
                  : 'bg-orange-50/75 dark:bg-orange-950/30 border-orange-200/90 dark:border-orange-800/60 text-orange-800 dark:text-orange-300 shadow-2xs hover:border-orange-500 hover:bg-orange-100/80 dark:hover:bg-orange-950/50'
              }`}
            >
              <Sparkles className={`w-3.5 h-3.5 shrink-0 ${selectedMenuType === 'WEEKLY' ? 'text-white' : 'text-orange-600 dark:text-orange-400'}`} />
              <span className="truncate">{t.weeklyMenus}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={selectedMenuType === 'PERMANENT'}
              onClick={() => onMenuTypeChange('PERMANENT')}
              className={`w-full min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold rounded-xl border transition-all duration-150 cursor-pointer active:scale-[0.98] ${
                selectedMenuType === 'PERMANENT'
                  ? 'bg-amber-900 border-amber-900 dark:border-amber-700 text-white shadow-sm ring-2 ring-amber-900/25'
                  : 'bg-[#FBF6F0] dark:bg-amber-950/25 border-[#D6BFA8] dark:border-amber-900/60 text-amber-950 dark:text-amber-300 shadow-2xs hover:border-amber-800 dark:hover:border-amber-600 hover:bg-[#F5EADC] dark:hover:bg-amber-950/45'
              }`}
            >
              <UtensilsCrossed className={`w-3.5 h-3.5 shrink-0 ${selectedMenuType === 'PERMANENT' ? 'text-white' : 'text-amber-900 dark:text-amber-400'}`} />
              <span className="truncate">{t.regularMaster}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={selectedMenuType === 'GROCERY'}
              data-testid="filter-menu-type-grocery"
              onClick={() => onMenuTypeChange('GROCERY')}
              className={`w-full min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold rounded-xl border transition-all duration-150 cursor-pointer active:scale-[0.98] ${
                selectedMenuType === 'GROCERY'
                  ? 'bg-green-700 border-green-700 text-white shadow-sm ring-2 ring-green-600/25'
                  : 'bg-green-50/75 dark:bg-green-950/30 border-green-200/90 dark:border-green-800/60 text-green-800 dark:text-green-300 shadow-2xs hover:border-green-600 hover:bg-green-100/80 dark:hover:bg-green-950/50'
              }`}
            >
              <ShoppingBag className={`w-3.5 h-3.5 shrink-0 ${selectedMenuType === 'GROCERY' ? 'text-white' : 'text-green-700 dark:text-green-400'}`} />
              <span className="truncate">{t.groceryMenu}</span>
            </button>
          </div>

          {/* Exposed Category Buttons + Vegetarian & Halal */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 w-full">
            {/* Exposed Category Pills (Horizontal Scrollable on Mobile for Focus Layout) */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none flex-1 min-w-0 max-w-full">
              {CATEGORIES.map((cat) => {
                const isActive = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onCategoryChange(cat)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer shadow-2xs shrink-0 ${
                      isActive
                        ? 'bg-amber-600 text-white shadow-xs ring-2 ring-amber-600/30 font-bold'
                        : 'bg-stone-50 dark:bg-stone-800/80 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-stone-200/90 dark:border-stone-700/80 text-stone-700 dark:text-stone-300'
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
