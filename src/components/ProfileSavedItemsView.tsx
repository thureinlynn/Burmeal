import React, { useEffect, useState } from 'react';
import { MenuItem, User } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useLocation } from '../context/LocationContext';
import {
  ArrowLeft,
  Bookmark,
  Search,
  Store,
  Trash2,
  User as UserIcon,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { formatPrice } from '../utils/filter';
import { filterProfileSavedItems } from '../utils/profileHelpers';
import { PAGE_LIMITS } from '../utils/paginationHelpers';
import { useInfiniteScrollLimit } from '../hooks/useInfiniteScrollLimit';
import { ScrollLoadMoreSentinel } from './ScrollLoadMoreSentinel';

interface ProfileSavedItemsViewProps {
  user: User | null;
  savedItems: MenuItem[];
  isLoading?: boolean;
  onBack: () => void;
  onSelectItem: (item: MenuItem) => void;
  onSelectShop: (shopId: string) => void;
  onToggleSave: (item: MenuItem) => void;
  onExploreFeed: () => void;
  onOpenAuth: () => void;
}

const DishThumb: React.FC<{ item: MenuItem }> = ({ item }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [item.image]);

  if (!item.image || failed) {
    return (
      <div className="w-12 h-12 rounded-xl border border-stone-200 dark:border-stone-700 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
        <UtensilsCrossed className="w-5 h-5" />
      </div>
    );
  }

  return (
    <img
      src={item.image}
      alt={item.title}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-12 h-12 rounded-xl object-cover border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 shrink-0"
    />
  );
};

export const ProfileSavedItemsView: React.FC<ProfileSavedItemsViewProps> = ({
  user,
  savedItems,
  isLoading = false,
  onBack,
  onSelectItem,
  onSelectShop,
  onToggleSave,
  onExploreFeed,
  onOpenAuth,
}) => {
  const { t } = useLanguage();
  const { selectedCountry } = useLocation();
  const [query, setQuery] = useState('');

  const filteredItems = React.useMemo(
    () => filterProfileSavedItems(savedItems, query),
    [savedItems, query]
  );

  const paginated = useInfiniteScrollLimit(
    filteredItems,
    PAGE_LIMITS.SAVED_ITEMS,
    `profile-all-saved:${user?.id || 'anon'}:${query}`,
    Boolean(user)
  );

  if (isLoading && !user) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="h-10 w-44 rounded-xl bg-stone-200/70 dark:bg-stone-800 animate-pulse" />
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-16 rounded-xl bg-stone-100 dark:bg-stone-800 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 text-center max-w-md mx-auto my-8 space-y-3">
        <UserIcon className="w-12 h-12 text-stone-300 dark:text-stone-600 mx-auto" />
        <h2 className="text-lg font-bold font-display text-stone-900 dark:text-stone-100">
          {t.signIn}
        </h2>
        <p className="text-xs text-stone-500 dark:text-stone-400">
          Sign in to view and manage your saved dishes and menu items.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="px-5 py-2.5 bg-amber-600 text-white text-xs font-bold rounded-xl shadow-xs hover:bg-amber-700 transition-colors cursor-pointer"
        >
          {t.signIn} / {t.signUp}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4" data-testid="profile-saved-full-view">
      {/* Header with Back Navigation */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            data-testid="profile-saved-back-btn"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t.back}</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold font-display text-stone-900 dark:text-stone-100 truncate">
              Saved Items{' '}
              <span className="text-stone-400 dark:text-stone-500 font-semibold tabular-nums">
                ({savedItems.length})
              </span>
            </h1>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      {savedItems.length > 0 && (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-3">
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search saved dishes, kitchens, or categories..."
              aria-label="Search saved items"
              data-testid="profile-saved-search-input"
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-stone-50/70 dark:bg-stone-800/80 border border-stone-200/80 dark:border-stone-700 rounded-xl text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-amber-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* List Container */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-xs">
        {savedItems.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <Bookmark className="w-9 h-9 text-stone-300 dark:text-stone-600 mx-auto" />
            <p className="text-xs text-stone-500 dark:text-stone-400 max-w-sm mx-auto">
              {t.noSavedItems}
            </p>
            <button
              type="button"
              onClick={onExploreFeed}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              Browse Dishes
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-8 text-center space-y-2.5">
            <p className="text-xs font-semibold text-stone-700 dark:text-stone-300">
              No saved items matching &ldquo;{query.trim()}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setQuery('')}
              className="px-3.5 py-1.5 rounded-xl bg-stone-100 dark:bg-stone-800 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors cursor-pointer"
            >
              Clear Search
            </button>
          </div>
        ) : (
          <div className="divide-y divide-stone-100 dark:divide-stone-800">
            {paginated.visibleItems.map((item) => {
              const currencyCountry = item.shopCountry || item.country || selectedCountry;
              const hasPrice = typeof item.price === 'number' && Number.isFinite(item.price) && item.price > 0;
              const priceLabel = hasPrice ? formatPrice(item.price, currencyCountry) : '';

              return (
                <div
                  key={item.id}
                  data-testid={`profile-full-saved-row-${item.id}`}
                  className="p-3.5 sm:p-4 flex items-center justify-between gap-3 hover:bg-stone-50/80 dark:hover:bg-stone-800/50 transition-colors"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectItem(item)}
                      className="shrink-0 cursor-pointer focus:outline-none"
                      aria-label={`Open ${item.title}`}
                    >
                      <DishThumb item={item} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onSelectItem(item)}
                        className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100 hover:text-amber-700 dark:hover:text-amber-400 truncate block max-w-full text-left cursor-pointer transition-colors"
                      >
                        {item.title}
                      </button>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                        {priceLabel && (
                          <span className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                            {priceLabel}
                          </span>
                        )}
                        {priceLabel && item.shopName && <span aria-hidden="true">·</span>}
                        {item.shopName && (
                          <button
                            type="button"
                            onClick={() => onSelectShop(item.shopId)}
                            className="inline-flex items-center gap-1 hover:text-amber-700 dark:hover:text-amber-300 truncate max-w-[180px] cursor-pointer"
                          >
                            <Store className="w-3 h-3 shrink-0" />
                            <span className="truncate">{item.shopName}</span>
                          </button>
                        )}
                        {(priceLabel || item.shopName) && <span aria-hidden="true">·</span>}
                        <span className="inline-flex items-center gap-1 text-stone-500 dark:text-stone-400 tabular-nums">
                          <Bookmark className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>
                            {Math.max(0, Math.floor(item.saveCount ?? 1))}{' '}
                            {Math.max(0, Math.floor(item.saveCount ?? 1)) === 1 ? t.saveSingular : t.saves}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleSave(item)}
                      data-testid={`profile-unsave-${item.id}`}
                      aria-label={`Remove ${item.title} from saved items`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-200 dark:hover:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span className="hidden sm:inline">Remove</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectItem(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-stone-900 dark:bg-stone-800 text-white dark:text-stone-100 hover:bg-amber-600 dark:hover:bg-amber-600 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>Open</span>
                    </button>
                  </div>
                </div>
              );
            })}
            <ScrollLoadMoreSentinel
              sentinelRef={paginated.sentinelRef}
              visibleCount={paginated.visibleCount}
              totalCount={paginated.totalCount}
              pageSize={PAGE_LIMITS.SAVED_ITEMS}
              hasMore={paginated.hasMore}
              onLoadMore={paginated.loadMore}
              itemLabel="saved items"
            />
          </div>
        )}
      </div>
    </div>
  );
};
