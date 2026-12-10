import React, { useEffect, useState } from 'react';
import { Shop, User } from '../types';
import { useLanguage } from '../context/LanguageContext';
import {
  ArrowLeft,
  ArrowRight,
  Heart,
  MapPin,
  Search,
  Store,
  User as UserIcon,
  X,
} from 'lucide-react';
import { getShopProfileImage } from '../utils/shopLocationHelpers';
import { filterProfileFollowedShops } from '../utils/profileHelpers';
import { PAGE_LIMITS } from '../utils/paginationHelpers';
import { useInfiniteScrollLimit } from '../hooks/useInfiniteScrollLimit';
import { ScrollLoadMoreSentinel } from './ScrollLoadMoreSentinel';

interface ProfileFollowedShopsViewProps {
  user: User | null;
  followedShops: Shop[];
  isLoading?: boolean;
  onBack: () => void;
  onSelectShop: (shopId: string) => void;
  onToggleFollow: (shopId: string) => void;
  onExploreShops: () => void;
  onOpenAuth: () => void;
}

const ShopThumb: React.FC<{ shop: Shop }> = ({ shop }) => {
  const src = getShopProfileImage(shop);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="w-11 h-11 rounded-xl border border-stone-200 dark:border-stone-700 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
        <Store className="w-5 h-5" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={shop.name}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-11 h-11 rounded-xl object-cover border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 shrink-0"
    />
  );
};

export const ProfileFollowedShopsView: React.FC<ProfileFollowedShopsViewProps> = ({
  user,
  followedShops,
  isLoading = false,
  onBack,
  onSelectShop,
  onToggleFollow,
  onExploreShops,
  onOpenAuth,
}) => {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');

  const filteredShops = React.useMemo(
    () => filterProfileFollowedShops(followedShops, query),
    [followedShops, query]
  );

  const paginated = useInfiniteScrollLimit(
    filteredShops,
    PAGE_LIMITS.FOLLOWED_SHOPS,
    `profile-all-followed:${user?.id || 'anon'}:${query}`,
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
          Sign in to view and manage your followed food shops.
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
    <div className="max-w-2xl mx-auto space-y-4" data-testid="profile-followed-full-view">
      {/* Header with Back Navigation */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            data-testid="profile-followed-back-btn"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t.back}</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold font-display text-stone-900 dark:text-stone-100 truncate">
              Followed Shops{' '}
              <span className="text-stone-400 dark:text-stone-500 font-semibold tabular-nums">
                ({followedShops.length})
              </span>
            </h1>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      {followedShops.length > 0 && (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-3">
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search followed shops by name, neighborhood, or cuisine..."
              aria-label="Search followed shops"
              data-testid="profile-followed-search-input"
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
        {followedShops.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <Heart className="w-9 h-9 text-stone-300 dark:text-stone-600 mx-auto" />
            <p className="text-xs text-stone-500 dark:text-stone-400 max-w-sm mx-auto">
              {t.noFollowedShops}
            </p>
            <button
              type="button"
              onClick={onExploreShops}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              Browse Shops
            </button>
          </div>
        ) : filteredShops.length === 0 ? (
          <div className="p-8 text-center space-y-2.5">
            <p className="text-xs font-semibold text-stone-700 dark:text-stone-300">
              No followed shops matching &ldquo;{query.trim()}&rdquo;.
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
            {paginated.visibleItems.map((shop) => (
              <div
                key={shop.id}
                data-testid={`profile-full-followed-row-${shop.id}`}
                className="p-3.5 sm:p-4 flex items-center justify-between gap-3 hover:bg-stone-50/80 dark:hover:bg-stone-800/50 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectShop(shop.id)}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <ShopThumb shop={shop} />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100 truncate">
                      {shop.name}
                    </h2>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 flex items-center gap-1 truncate mt-0.5">
                      <MapPin className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span className="truncate">
                        {[shop.city || shop.locationArea, shop.country].filter(Boolean).join(', ')}
                        {shop.cuisineType ? ` · ${shop.cuisineType}` : ''}
                      </span>
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleFollow(shop.id)}
                    data-testid={`profile-unfollow-${shop.id}`}
                    aria-label={`Unfollow ${shop.name}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Heart className="w-3 h-3 fill-current" />
                    <span>Unfollow</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectShop(shop.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-stone-900 dark:bg-stone-800 text-white dark:text-stone-100 hover:bg-amber-600 dark:hover:bg-amber-600 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>Visit</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
            <ScrollLoadMoreSentinel
              sentinelRef={paginated.sentinelRef}
              visibleCount={paginated.visibleCount}
              totalCount={paginated.totalCount}
              pageSize={PAGE_LIMITS.FOLLOWED_SHOPS}
              hasMore={paginated.hasMore}
              onLoadMore={paginated.loadMore}
              itemLabel="shops"
            />
          </div>
        )}
      </div>
    </div>
  );
};
