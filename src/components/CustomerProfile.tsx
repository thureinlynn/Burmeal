import React, { useEffect, useState } from 'react';
import { MenuItem, Shop, User } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useLocation } from '../context/LocationContext';
import {
  ArrowRight,
  Bookmark,
  Check,
  Clock,
  Heart,
  LogOut,
  Mail,
  Pencil,
  Store,
  User as UserIcon,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { getShopProfileImage } from '../utils/shopLocationHelpers';
import { formatPrice } from '../utils/filter';
import {
  MAX_PROFILE_PREVIEW_ITEMS,
  ProfileActivityEntry,
  buildCompactActivityFeed,
  capProfilePreviewList,
  formatCompactActivityTime,
  hasMoreProfilePreviewItems,
  validateDisplayName,
} from '../utils/profileHelpers';
import { ProfileFollowedShopsView } from './ProfileFollowedShopsView';
import { ProfileSavedItemsView } from './ProfileSavedItemsView';

export type ProfileSubView = 'overview' | 'followed' | 'saved';

interface CustomerProfileProps {
  user: User | null;
  followedShops: Shop[];
  savedItems: MenuItem[];
  activities?: ProfileActivityEntry[];
  subView?: ProfileSubView;
  isLoading?: boolean;
  onChangeSubView?: (view: ProfileSubView) => void;
  onSelectShop: (shopId: string) => void;
  onSelectItem: (item: MenuItem) => void;
  onToggleFollow: (shopId: string) => void;
  onToggleSave: (item: MenuItem) => void;
  onExploreShops: () => void;
  onExploreFeed: () => void;
  onOpenAuth: () => void;
  onNameUpdated?: (newName: string) => void;
}

const ProfileAvatar: React.FC<{ user: User }> = ({ user }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src =
    user.avatarUrl ||
    `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user.id || 'user')}`;

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  if (imgFailed) {
    const initial = (user.name || user.email || 'U').trim().charAt(0).toUpperCase();
    return (
      <div className="w-16 h-16 rounded-2xl border-2 border-stone-200 dark:border-stone-700 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-bold text-xl flex items-center justify-center shrink-0">
        {initial}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={user.name || user.email || 'Account'}
      onError={() => setImgFailed(true)}
      className="w-16 h-16 rounded-2xl border-2 border-stone-200 dark:border-stone-700 object-cover bg-stone-50 dark:bg-stone-800 shrink-0"
      referrerPolicy="no-referrer"
    />
  );
};

const PreviewShopThumb: React.FC<{ shop: Shop }> = ({ shop }) => {
  const src = getShopProfileImage(shop);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="w-10 h-10 rounded-xl border border-stone-200 dark:border-stone-700 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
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
      onError={() => setFailed(true)}
      className="w-10 h-10 rounded-xl object-cover border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 shrink-0"
      referrerPolicy="no-referrer"
    />
  );
};

const PreviewItemThumb: React.FC<{ item: MenuItem }> = ({ item }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [item.image]);

  if (!item.image || failed) {
    return (
      <div className="w-11 h-11 rounded-xl border border-stone-200 dark:border-stone-700 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
        <UtensilsCrossed className="w-4 h-4" />
      </div>
    );
  }

  return (
    <img
      src={item.image}
      alt={item.title}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="w-11 h-11 rounded-xl object-cover border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 shrink-0"
      referrerPolicy="no-referrer"
    />
  );
};

export const CustomerProfile: React.FC<CustomerProfileProps> = ({
  user,
  followedShops,
  savedItems,
  activities = [],
  subView: controlledSubView,
  isLoading = false,
  onChangeSubView,
  onSelectShop,
  onSelectItem,
  onToggleFollow,
  onToggleSave,
  onExploreShops,
  onExploreFeed,
  onOpenAuth,
  onNameUpdated,
}) => {
  const { t } = useLanguage();
  const { logout, updateDisplayName } = useAuth();
  const { selectedCountry } = useLocation();
  const [internalSubView, setInternalSubView] = useState<ProfileSubView>('overview');

  const activeSubView = controlledSubView ?? internalSubView;
  const navigateSubView = (view: ProfileSubView) => {
    if (onChangeSubView) {
      onChangeSubView(view);
    } else {
      setInternalSubView(view);
    }
  };

  // Inline display name editing state
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameSavedBanner, setNameSavedBanner] = useState(false);

  useEffect(() => {
    if (!isEditingName) {
      setDraftName(user?.name || '');
      setNameError(null);
    }
  }, [user?.name, isEditingName]);

  useEffect(() => {
    if (!nameSavedBanner) return;
    const timer = window.setTimeout(() => setNameSavedBanner(false), 3000);
    return () => window.clearTimeout(timer);
  }, [nameSavedBanner]);

  const handleStartEditName = () => {
    setDraftName(user?.name || '');
    setNameError(null);
    setNameSavedBanner(false);
    setIsEditingName(true);
  };

  const handleCancelEditName = () => {
    setDraftName(user?.name || '');
    setNameError(null);
    setIsEditingName(false);
  };

  const handleSaveName = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const check = validateDisplayName(draftName);
    if (!check.valid) {
      setNameError(check.error || 'Please enter a valid display name.');
      return;
    }

    setIsSavingName(true);
    setNameError(null);
    try {
      const result = await updateDisplayName(check.trimmed);
      if (!result.success) {
        setNameError(result.error || 'Could not update display name.');
        return;
      }
      setIsEditingName(false);
      setNameSavedBanner(true);
      onNameUpdated?.(check.trimmed);
    } catch {
      setNameError('Could not update display name. Please try again.');
    } finally {
      setIsSavingName(false);
    }
  };

  if (activeSubView === 'followed') {
    return (
      <ProfileFollowedShopsView
        user={user}
        followedShops={followedShops}
        isLoading={isLoading}
        onBack={() => navigateSubView('overview')}
        onSelectShop={onSelectShop}
        onToggleFollow={onToggleFollow}
        onExploreShops={onExploreShops}
        onOpenAuth={onOpenAuth}
      />
    );
  }

  if (activeSubView === 'saved') {
    return (
      <ProfileSavedItemsView
        user={user}
        savedItems={savedItems}
        isLoading={isLoading}
        onBack={() => navigateSubView('overview')}
        onSelectItem={onSelectItem}
        onSelectShop={onSelectShop}
        onToggleSave={onToggleSave}
        onExploreFeed={onExploreFeed}
        onOpenAuth={onOpenAuth}
      />
    );
  }

  if (isLoading && !user) {
    return (
      <div className="max-w-2xl mx-auto space-y-5" data-testid="profile-loading-skeleton">
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-stone-200 dark:bg-stone-800 animate-pulse shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-5 w-44 rounded bg-stone-200 dark:bg-stone-800 animate-pulse" />
            <div className="h-3.5 w-56 rounded bg-stone-100 dark:bg-stone-800/70 animate-pulse" />
          </div>
        </div>
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 space-y-2.5">
          <div className="h-4 w-32 rounded bg-stone-200 dark:bg-stone-800 animate-pulse" />
          <div className="h-12 rounded-xl bg-stone-100 dark:bg-stone-800/70 animate-pulse" />
        </div>
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 space-y-2.5">
          <div className="h-4 w-40 rounded bg-stone-200 dark:bg-stone-800 animate-pulse" />
          <div className="h-14 rounded-xl bg-stone-100 dark:bg-stone-800/70 animate-pulse" />
          <div className="h-14 rounded-xl bg-stone-100 dark:bg-stone-800/70 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div
        data-testid="profile-signed-out-card"
        className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 text-center max-w-md mx-auto my-8 space-y-3"
      >
        <UserIcon className="w-12 h-12 text-stone-300 dark:text-stone-600 mx-auto" />
        <h2 className="text-lg font-bold font-display text-stone-900 dark:text-stone-100">{t.signIn}</h2>
        <p className="text-xs text-stone-500 dark:text-stone-400">
          Sign in or create a customer account to save your favorite dishes and follow food kitchens.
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

  const previewFollowedShops = capProfilePreviewList(followedShops, MAX_PROFILE_PREVIEW_ITEMS);
  const hasMoreFollowed = hasMoreProfilePreviewItems(followedShops.length, MAX_PROFILE_PREVIEW_ITEMS);
  const previewSavedItems = capProfilePreviewList(savedItems, MAX_PROFILE_PREVIEW_ITEMS);
  const hasMoreSaved = hasMoreProfilePreviewItems(savedItems.length, MAX_PROFILE_PREVIEW_ITEMS);
  const compactActivityFeed = buildCompactActivityFeed({
    storedActivities: activities,
    followedShops,
    savedItems,
  });

  return (
    <div className="max-w-2xl mx-auto space-y-5" data-testid="customer-profile-overview">
      {/* Section 1: Account Header & Editable Display Name */}
      <section className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 sm:p-6 shadow-xs">
        <div className="flex items-start sm:items-center gap-4">
          <ProfileAvatar user={user} />

          <div className="flex-1 min-w-0">
            {isEditingName ? (
              <form onSubmit={handleSaveName} className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => {
                      setDraftName(e.target.value);
                      if (nameError) setNameError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        handleCancelEditName();
                      }
                    }}
                    maxLength={60}
                    disabled={isSavingName}
                    autoFocus
                    aria-label="Display name"
                    data-testid="profile-edit-name-input"
                    placeholder="Enter your display name"
                    className="flex-1 min-w-[160px] px-3 py-1.5 text-sm font-semibold bg-stone-50 dark:bg-stone-800 border border-stone-300 dark:border-stone-600 rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 disabled:opacity-60"
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="submit"
                      disabled={isSavingName}
                      data-testid="profile-save-name-btn"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isSavingName ? 'Saving...' : t.save}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSavingName}
                      onClick={handleCancelEditName}
                      data-testid="profile-cancel-name-btn"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-700 text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{t.cancel}</span>
                    </button>
                  </div>
                </div>
                {nameError && (
                  <p
                    role="alert"
                    data-testid="profile-name-error"
                    className="text-xs font-medium text-rose-600 dark:text-rose-400"
                  >
                    {nameError}
                  </p>
                )}
              </form>
            ) : (
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1
                    data-testid="profile-display-name"
                    className="text-lg font-bold font-display text-stone-900 dark:text-stone-100 truncate"
                  >
                    {user.name || user.email || 'Google Account'}
                  </h1>
                  <button
                    type="button"
                    onClick={handleStartEditName}
                    data-testid="profile-edit-name-btn"
                    aria-label="Edit display name"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold text-stone-600 dark:text-stone-300 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-stone-200 dark:border-stone-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>{t.edit}</span>
                  </button>
                  <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-wide">
                    · {user.role === 'CUSTOMER' ? t.customerRole : user.role}
                  </span>
                </div>
                {nameSavedBanner && (
                  <p
                    data-testid="profile-name-success"
                    className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mt-1"
                  >
                    Display name updated.
                  </p>
                )}
              </div>
            )}

            <p className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1.5 mt-1">
              <Mail className="w-3.5 h-3.5 text-stone-400 dark:text-stone-500 shrink-0" />
              <span className="truncate">{user.email || 'Connected Account'}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => logout()}
            className="p-2.5 text-stone-500 dark:text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors border border-stone-200 dark:border-stone-700 shrink-0 cursor-pointer"
            title={t.signOut}
            aria-label={t.signOut}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Compact User Activity Summary */}
      <section
        data-testid="profile-activity-summary"
        className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 px-5 py-4 shadow-xs space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xs font-bold text-stone-900 dark:text-stone-100 uppercase tracking-wider">
            Activity Summary
          </h2>
          <div className="flex items-center gap-4 text-xs">
            <button
              type="button"
              onClick={() => navigateSubView('followed')}
              className="inline-flex items-center gap-1.5 text-stone-600 dark:text-stone-300 hover:text-amber-700 dark:hover:text-amber-400 transition-colors cursor-pointer"
            >
              <Heart className="w-3.5 h-3.5 text-rose-500" />
              <span className="font-bold text-stone-900 dark:text-stone-100 tabular-nums" data-testid="activity-followed-count">
                {followedShops.length}
              </span>
              <span>Followed</span>
            </button>
            <span className="text-stone-300 dark:text-stone-700" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => navigateSubView('saved')}
              className="inline-flex items-center gap-1.5 text-stone-600 dark:text-stone-300 hover:text-amber-700 dark:hover:text-amber-400 transition-colors cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5 text-amber-600" />
              <span className="font-bold text-stone-900 dark:text-stone-100 tabular-nums" data-testid="activity-saved-count">
                {savedItems.length}
              </span>
              <span>Saved</span>
            </button>
          </div>
        </div>

        {compactActivityFeed.length === 0 ? (
          <p
            data-testid="profile-activity-empty"
            className="text-xs text-stone-400 dark:text-stone-500 pt-1 border-t border-stone-100 dark:border-stone-800"
          >
            No recent activity yet — follow a kitchen or save a dish to see quick updates here.
          </p>
        ) : (
          <ul className="divide-y divide-stone-100 dark:divide-stone-800 border-t border-stone-100 dark:border-stone-800 pt-1">
            {compactActivityFeed.map((act) => {
              const Icon =
                act.type === 'saved_item' || act.type === 'unsaved_item'
                  ? Bookmark
                  : act.type === 'followed_shop' || act.type === 'unfollowed_shop'
                  ? Heart
                  : Pencil;
              const iconColor =
                act.type === 'saved_item'
                  ? 'text-amber-600 dark:text-amber-400'
                  : act.type === 'followed_shop'
                  ? 'text-rose-500 dark:text-rose-400'
                  : 'text-stone-400 dark:text-stone-500';

              return (
                <li
                  key={act.id}
                  className="py-2 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${iconColor}`} />
                    <span className="text-stone-800 dark:text-stone-200 font-medium truncate">
                      {act.label}
                    </span>
                    {act.sublabel && (
                      <span className="hidden sm:inline text-stone-400 dark:text-stone-500 truncate">
                        · {act.sublabel}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-stone-400 dark:text-stone-500 whitespace-nowrap shrink-0 inline-flex items-center gap-1 tabular-nums">
                    <Clock className="w-3 h-3" />
                    <span>{formatCompactActivityTime(act.createdAt)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Section 2: Followed Shops Preview (Max 5 + See All) */}
      <section
        data-testid="profile-followed-preview-section"
        className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-xs"
      >
        <div className="p-4 bg-stone-50/70 dark:bg-stone-800/70 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-stone-900 dark:text-stone-100 uppercase tracking-wider flex items-center gap-1.5">
            <Heart className="w-4 h-4 text-rose-500" />
            <span>
              Followed Shops (<span className="tabular-nums">{followedShops.length}</span>)
            </span>
          </h2>
          {followedShops.length > 0 && (
            <button
              type="button"
              onClick={() => navigateSubView('followed')}
              data-testid="profile-see-all-followed"
              className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{hasMoreFollowed ? `See all (${followedShops.length})` : 'View all'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {followedShops.length === 0 ? (
          <div className="p-6 text-center space-y-2.5">
            <p className="text-xs text-stone-400 dark:text-stone-500">{t.noFollowedShops}</p>
            <button
              type="button"
              onClick={onExploreShops}
              className="px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Browse Shops
            </button>
          </div>
        ) : (
          <div className="divide-y divide-stone-100 dark:divide-stone-800">
            {previewFollowedShops.map((shop) => (
              <div
                key={shop.id}
                data-testid={`profile-followed-preview-row-${shop.id}`}
                onClick={() => onSelectShop(shop.id)}
                className="p-3.5 flex items-center justify-between gap-3 hover:bg-stone-50 dark:hover:bg-stone-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <PreviewShopThumb shop={shop} />
                  <div className="min-w-0">
                    <h3 className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100 truncate">
                      {shop.name}
                    </h3>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                      {[shop.city || shop.locationArea, shop.cuisineType].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFollow(shop.id);
                    }}
                    aria-label={`Unfollow ${shop.name}`}
                    title={`Unfollow ${shop.name}`}
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                  >
                    <Heart className="w-3.5 h-3.5 fill-current" />
                  </button>
                  <span className="hidden sm:inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400 font-semibold whitespace-nowrap">
                    <span>{t.viewShopProfile}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 3: Saved Items Preview (Max 5 + See All) */}
      <section
        data-testid="profile-saved-preview-section"
        className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-xs"
      >
        <div className="p-4 bg-stone-50/70 dark:bg-stone-800/70 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-stone-900 dark:text-stone-100 uppercase tracking-wider flex items-center gap-1.5">
            <Bookmark className="w-4 h-4 text-amber-600" />
            <span>
              Saved Items (<span className="tabular-nums">{savedItems.length}</span>)
            </span>
          </h2>
          {savedItems.length > 0 && (
            <button
              type="button"
              onClick={() => navigateSubView('saved')}
              data-testid="profile-see-all-saved"
              className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{hasMoreSaved ? `See all (${savedItems.length})` : 'View all'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {savedItems.length === 0 ? (
          <div className="p-6 text-center space-y-2.5">
            <p className="text-xs text-stone-400 dark:text-stone-500">{t.noSavedItems}</p>
            <button
              type="button"
              onClick={onExploreFeed}
              className="px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Browse Dishes
            </button>
          </div>
        ) : (
          <div className="divide-y divide-stone-100 dark:divide-stone-800">
            {previewSavedItems.map((item) => {
              const currencyCountry = item.shopCountry || item.country || selectedCountry;
              const hasPrice = typeof item.price === 'number' && Number.isFinite(item.price) && item.price > 0;
              const priceLabel = hasPrice ? formatPrice(item.price, currencyCountry) : '';

              return (
                <div
                  key={item.id}
                  data-testid={`profile-saved-preview-row-${item.id}`}
                  onClick={() => onSelectItem(item)}
                  className="p-3.5 flex items-center justify-between gap-3 hover:bg-stone-50 dark:hover:bg-stone-800/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <PreviewItemThumb item={item} />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100 truncate">
                        {item.title}
                      </h3>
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
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectShop(item.shopId);
                            }}
                            className="hover:text-amber-700 dark:hover:text-amber-300 truncate max-w-[180px] text-left cursor-pointer"
                          >
                            {item.shopName}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSave(item);
                      }}
                      data-testid={`profile-preview-unsave-${item.id}`}
                      aria-label={`Remove ${item.title} from saved`}
                      title="Remove from saved"
                      className="p-1.5 rounded-lg text-amber-600 dark:text-amber-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                    >
                      <Bookmark className="w-3.5 h-3.5 fill-current" />
                    </button>
                    <ArrowRight className="w-3.5 h-3.5 text-stone-400" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
