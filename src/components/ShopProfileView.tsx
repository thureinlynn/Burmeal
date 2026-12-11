import React, { useState, useEffect, Suspense } from 'react';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { Shop, MenuItem, MenuType, DailySpecialPost } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { buildContactLinks } from '../utils/filter';
import { getCountryFlag } from '../utils/countries';
import { resolveCoverDesign, getLocalCountryCoverDesign } from '../utils/coverDesigns';
import {
  buildShopLocationLinks,
  getShopProfileImage,
  hasValidCoordinates,
  normalizeWebsiteUrl,
} from '../utils/shopLocationHelpers';
import { partitionDailySpecialPosts } from '../utils/dailySpecialHelpers';
import { PAGE_LIMITS } from '../utils/paginationHelpers';
import { useInfiniteScrollLimit } from '../hooks/useInfiniteScrollLimit';
import { buildShopSharePayload } from '../utils/shareHelpers';
import { LightboxImageData } from '../utils/imageLightboxHelpers';
import {
  getShopServiceBadgeLabel,
  normalizeShopServiceBadges,
} from '../utils/shopServiceBadges';
import { BADGE_ACCENT_MAP, ShopServiceBadgeIcon } from './ShopServiceBadgeIcon';
import { ShareButton } from './ShareButton';
import { MenuCard } from './MenuCard';
import { DailySpecialFeedCard } from './DailySpecialFeedCard';
import { ScrollLoadMoreSentinel } from './ScrollLoadMoreSentinel';

const ShopLocationModal = lazyWithRetry(() =>
  import('./ShopLocationModal').then((m) => ({ default: m.ShopLocationModal }))
);
import {
  MapPin,
  Clock,
  Heart,
  MessageCircle,
  Phone,
  Store,
  ArrowLeft,
  Sparkles,
  Megaphone,
  LayoutGrid,
  UtensilsCrossed,
  ShoppingBag,
  Globe,
} from 'lucide-react';

interface ShopProfileViewProps {
  shop: Shop;
  knownShops?: Array<{ id: string; name: string }>;
  menuItems: MenuItem[];
  dailySpecialPosts?: DailySpecialPost[];
  onBack: () => void;
  onFollowToggle: (shopId: string) => void;
  onToggleSave: (item: MenuItem) => void;
  onSelectItem: (item: MenuItem) => void;
  onViewImage?: (image: LightboxImageData) => void;
}

export const ShopProfileView: React.FC<ShopProfileViewProps> = ({
  shop,
  knownShops,
  menuItems,
  dailySpecialPosts = [],
  onBack,
  onFollowToggle,
  onToggleSave,
  onSelectItem,
  onViewImage,
}) => {
  const { t, lang } = useLanguage();
  const [selectedMenuType, setSelectedMenuType] = useState<MenuType>('ALL');
  const [coverSrc, setCoverSrc] = useState<string>(() =>
    resolveCoverDesign(shop.coverImage, shop.country, shop.region)
  );
  const [profileImgFailed, setProfileImgFailed] = useState(false);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);

  const profileImageSrc = getShopProfileImage(shop);

  useEffect(() => {
    setCoverSrc(resolveCoverDesign(shop.coverImage, shop.country, shop.region));
  }, [shop.coverImage, shop.country, shop.region]);

  useEffect(() => {
    setProfileImgFailed(false);
  }, [profileImageSrc]);

  const contact = buildContactLinks({
    whatsappPhone: shop.whatsappPhone,
    viberPhone: shop.viberPhone,
    lineId: shop.lineId,
    facebookUrl: shop.facebookUrl,
    phoneNumber: shop.phoneNumber,
    shopName: shop.name,
  });

  const singleActiveSpecialPost = React.useMemo(() => {
    const shopOnly = dailySpecialPosts.filter((p) => p.shopId === shop.id);
    const active = partitionDailySpecialPosts(shopOnly).active;
    if (active.length === 0) return null;
    const p = active[0];
    return {
      ...p,
      shopName: p.shopName || shop.name,
      shopAvatarImage: p.shopAvatarImage || profileImageSrc,
      shopCountry: p.shopCountry || shop.country,
      shopRegion: p.shopRegion || shop.region,
      shopCity: p.shopCity || shop.city,
    };
  }, [dailySpecialPosts, shop, profileImageSrc]);

  const weeklyItems = React.useMemo(
    () => menuItems.filter((i) => i.menuType === 'WEEKLY'),
    [menuItems]
  );
  const regularItems = React.useMemo(
    () => menuItems.filter((i) => i.menuType === 'PERMANENT'),
    [menuItems]
  );
  const groceryItems = React.useMemo(
    () => menuItems.filter((i) => i.menuType === 'GROCERY'),
    [menuItems]
  );
  const allMenuItems = React.useMemo(
    () =>
      menuItems.filter(
        (i) => i.menuType === 'WEEKLY' || i.menuType === 'PERMANENT' || i.menuType === 'GROCERY'
      ),
    [menuItems]
  );
  const filteredItems =
    selectedMenuType === 'WEEKLY'
      ? weeklyItems
      : selectedMenuType === 'PERMANENT'
      ? regularItems
      : selectedMenuType === 'GROCERY'
      ? groceryItems
      : allMenuItems;

  const paginatedDishes = useInfiniteScrollLimit(
    filteredItems,
    PAGE_LIMITS.WEEKLY_AND_MASTER,
    `${shop.id}:${selectedMenuType}`,
    true
  );

  const countryFlag = getCountryFlag(shop.country);
  const websiteUrl = normalizeWebsiteUrl(shop.website);
  const locationLinks = buildShopLocationLinks(shop);
  const hasLocationTarget = Boolean(
    locationLinks.googleMapsUrl || locationLinks.appleMapsUrl || locationLinks.openStreetMapUrl
  );
  const hasPinnedCoords = hasValidCoordinates(shop.latitude, shop.longitude);
  const enabledServiceBadges = React.useMemo(
    () => normalizeShopServiceBadges(shop.serviceBadges ?? (shop as any).service_badges),
    [shop.serviceBadges, (shop as any).service_badges]
  );

  return (
    <div
      key={shop.id}
      data-testid="shop-profile-view"
      className="space-y-6 animate-shop-expand"
    >
      {/* Top back button */}
      <div>
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-semibold text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition-colors py-1"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.back}</span>
        </button>
      </div>

      {/* Shop Cover & Profile Banner */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-xs transition-colors">
        <div className="relative h-44 sm:h-64 w-full bg-stone-900 overflow-hidden">
          <img
            src={coverSrc}
            alt={shop.name}
            className="w-full h-full object-cover opacity-85"
            referrerPolicy="no-referrer"
            onError={() => {
              const fallback = getLocalCountryCoverDesign(shop.country, shop.region);
              if (coverSrc !== fallback) setCoverSrc(fallback);
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

          {/* Share & Follow buttons in top right */}
          <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
            <ShareButton
              variant="banner-button"
              showOptionsPopup
              popupTitle={shop.name}
              ariaLabel={`Share ${shop.name}`}
              getPayload={() => {
                const catalog =
                  knownShops && knownShops.length > 0
                    ? knownShops.some((s) => s.id === shop.id)
                      ? knownShops
                      : [...knownShops, { id: shop.id, name: shop.name }]
                    : [{ id: shop.id, name: shop.name }];
                return buildShopSharePayload(
                  { id: shop.id, name: shop.name, city: shop.city, country: shop.country },
                  typeof window !== 'undefined' ? window.location.href : 'https://burmeal.astronerd.me/',
                  catalog
                );
              }}
            />
            <button
              onClick={() => onFollowToggle(shop.id)}
              data-testid="shop-profile-follow-btn"
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all shadow-md backdrop-blur ${
                (shop as any).isFollowed
                  ? 'bg-rose-600 text-white'
                  : 'bg-white/90 dark:bg-stone-900/90 text-stone-900 dark:text-stone-100 hover:bg-white dark:hover:bg-stone-800 dark:border dark:border-stone-700'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${(shop as any).isFollowed ? 'fill-current' : ''}`} />
              <span>{(shop as any).isFollowed ? t.following : t.follow}</span>
            </button>
          </div>

          {/* Bottom Title & Details */}
          <div className="absolute bottom-4 left-4 right-4 flex items-end gap-3 text-white">
            {profileImageSrc && !profileImgFailed ? (
              <img
                src={profileImageSrc}
                alt={shop.name}
                onError={() => setProfileImgFailed(true)}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl border-2 border-white dark:border-stone-700 object-cover bg-stone-800 shadow-md shrink-0"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl border-2 border-white/90 dark:border-stone-700 bg-amber-600/90 text-white flex items-center justify-center shadow-md shrink-0">
                <Store className="w-7 h-7" />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <span className="text-[11px] font-semibold text-amber-300 uppercase tracking-widest block truncate">
                {shop.cuisineType}
              </span>
              <h1 className="text-xl sm:text-3xl font-bold font-display text-white truncate">
                {shop.name}
              </h1>
              <div className="flex items-center gap-x-2 gap-y-0.5 text-xs text-stone-200 mt-0.5 flex-wrap">
                <span className="flex items-center flex-wrap gap-x-1 font-medium max-w-full">
                  <span className="text-sm" role="img" aria-label={shop.country || 'Country'}>
                    {countryFlag}
                  </span>
                  <span>{shop.city || shop.locationArea}</span>
                  {shop.region && <span className="opacity-80">· {shop.region}</span>}
                  {shop.country && <span className="opacity-90">({shop.country})</span>}
                </span>
                <span>·</span>
                {(() => {
                  const followerCount =
                    typeof shop.followerCount === 'number' && Number.isFinite(shop.followerCount)
                      ? Math.max(0, Math.floor(shop.followerCount))
                      : 0;
                  return (
                    <span data-testid="shop-profile-follower-count" className="tabular-nums">
                      {followerCount} {followerCount === 1 ? t.followerSingular : t.followers}
                    </span>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>

        {/* Bio & Full Address Section */}
        <div className="p-4 sm:p-6 bg-stone-50/50 dark:bg-stone-950/60 border-b border-stone-200 dark:border-stone-800 space-y-3">
          <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed max-w-3xl">
            {shop.bio}
          </p>

          {/* Location & Address Display with Country, Flag, and Location Button */}
          <div className="p-3.5 bg-white dark:bg-stone-800 rounded-xl border border-stone-200 dark:border-stone-700 text-xs text-stone-700 dark:text-stone-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <p className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                  <span>{shop.address || shop.locationArea}</span>
                  <span className="text-sm">{countryFlag}</span>
                </p>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                  {[shop.city, shop.region, shop.country].filter(Boolean).join(', ')}
                </p>
                {hasPinnedCoords && (
                  <p className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 mt-0.5">
                    Map Pin: {Number(shop.latitude).toFixed(5)}, {Number(shop.longitude).toFixed(5)}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto flex-wrap">
              {websiteUrl && (
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="shop-website-button"
                  className="group inline-flex items-center gap-2 min-h-[38px] px-3 py-1.5 bg-white/85 dark:bg-stone-800/85 hover:bg-white dark:hover:bg-stone-700/95 text-stone-800 dark:text-stone-100 border border-stone-200/90 dark:border-stone-600/80 backdrop-blur-sm text-xs font-bold tracking-[-0.01em] rounded-xl transition-all duration-200 ease-out shadow-[0_2px_8px_-2px_rgba(0,0,0,0.06)] hover:shadow-[0_4px_12px_-2px_rgba(0,0,0,0.10)] active:scale-[0.98]"
                >
                  <span className="w-5 h-5 rounded-md bg-stone-100 dark:bg-stone-700 text-stone-700 dark:text-stone-200 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                    <Globe className="w-3.5 h-3.5" />
                  </span>
                  <span>{t.website || 'Website'}</span>
                </a>
              )}

              {hasLocationTarget && (
                <button
                  type="button"
                  onClick={() => setIsLocationModalOpen(true)}
                  data-testid="shop-location-button"
                  className="group inline-flex items-center gap-2 min-h-[38px] px-3.5 py-1.5 bg-gradient-to-br from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white border border-amber-500/80 text-xs font-bold tracking-[-0.01em] rounded-xl transition-all duration-200 ease-out shadow-[0_4px_14px_-3px_rgba(217,119,6,0.42)] ring-1 ring-inset ring-white/20 active:scale-[0.98] cursor-pointer"
                >
                  <span className="w-5 h-5 rounded-md bg-white/20 text-white flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                    <MapPin className="w-3.5 h-3.5" />
                  </span>
                  <span>Location</span>
                </button>
              )}
            </div>
          </div>

          {isLocationModalOpen && (
            <Suspense fallback={null}>
              <ShopLocationModal
                shop={shop}
                isOpen={isLocationModalOpen}
                onClose={() => setIsLocationModalOpen(false)}
              />
            </Suspense>
          )}

          {/* Operating Hours & Shop Service Badges */}
          <div
            data-testid="shop-operating-hours-section"
            className="p-3.5 bg-white dark:bg-stone-800 rounded-xl border border-stone-200 dark:border-stone-700 space-y-3"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400">
                  {t.operatingHours}
                </p>
                <p className="text-xs font-bold text-stone-900 dark:text-stone-100 mt-0.5">
                  {shop.operatingHours?.trim() || '8:00 AM - 8:00 PM'}
                </p>
              </div>
            </div>

            {enabledServiceBadges.length > 0 && (
              <div
                data-testid="shop-service-badges-section"
                className="pt-3 border-t border-stone-100 dark:border-stone-700/80"
              >
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
                  {enabledServiceBadges.map((badgeId) => (
                    <div
                      key={badgeId}
                      data-testid={`shop-profile-badge-${badgeId}`}
                      className="inline-flex items-center gap-2 select-none"
                    >
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ring-1 ring-black/5 dark:ring-white/10 shadow-2xs ${BADGE_ACCENT_MAP[badgeId]}`}
                      >
                        <ShopServiceBadgeIcon badgeId={badgeId} className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-xs font-medium text-stone-700 dark:text-stone-300 tracking-tight">
                        {getShopServiceBadgeLabel(badgeId, lang)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Direct Contact & Kitchen Pick-Up Insight Banner */}
          <div className="p-3.5 bg-amber-500/10 dark:bg-amber-950/40 rounded-xl border border-amber-300/60 dark:border-amber-800/60 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="text-xs">
              <h4 className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <span>Direct Contact &bull; Kitchen Pick-Up Model</span>
              </h4>
              <p className="text-stone-600 dark:text-stone-300 text-[11px] leading-relaxed mt-0.5">
                BurMeal connects you directly with authentic Burmese home cooks. Reach out via WhatsApp, Viber, or phone to place your order, confirm availability, and pick up fresh homemade motherland food directly at this kitchen address.
              </p>
            </div>
          </div>
        </div>

        {/* SECTION 4: DEDICATED CONTACT & DIRECT ORDERING SECTION */}
        <div id="contact-channels" className="p-4 sm:p-6 bg-amber-50/40 dark:bg-amber-950/20">
          <div className="flex items-center gap-2 mb-2">
            <Store className="w-4 h-4 text-amber-700 dark:text-amber-400" />
            <h2 className="text-sm font-bold font-display text-stone-900 dark:text-stone-100 uppercase tracking-wide">
              {t.contactChannels}
            </h2>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-400 mb-4">
            {t.orderNote}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {contact.whatsappUrl ? (
              <a
                href={contact.whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="group flex items-center justify-center sm:justify-start gap-2.5 min-h-[44px] py-2 px-3 bg-gradient-to-br from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white border border-emerald-500/80 rounded-xl text-xs font-bold tracking-[-0.01em] transition-all duration-200 ease-out shadow-[0_4px_14px_-3px_rgba(5,150,105,0.38)] ring-1 ring-inset ring-white/20 active:scale-[0.98]"
              >
                <span className="w-6 h-6 rounded-lg bg-white/20 text-white flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                  <MessageCircle className="w-3.5 h-3.5" />
                </span>
                <span className="truncate">WhatsApp</span>
              </a>
            ) : (
              <div className="flex items-center justify-center sm:justify-start gap-2 min-h-[44px] py-2 px-3 bg-stone-100/80 dark:bg-stone-800/60 text-stone-400 dark:text-stone-500 rounded-xl text-xs border border-stone-200/70 dark:border-stone-700/60 font-medium select-none">
                <span className="w-6 h-6 rounded-lg bg-stone-200/75 dark:bg-stone-700/55 flex items-center justify-center shrink-0">
                  <MessageCircle className="w-3.5 h-3.5 opacity-60" />
                </span>
                <span className="truncate">WhatsApp N/A</span>
              </div>
            )}

            {contact.viberUrl ? (
              <a
                href={contact.viberUrl}
                className="group flex items-center justify-center sm:justify-start gap-2.5 min-h-[44px] py-2 px-3 bg-gradient-to-br from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white border border-purple-500/80 rounded-xl text-xs font-bold tracking-[-0.01em] transition-all duration-200 ease-out shadow-[0_4px_14px_-3px_rgba(147,51,234,0.38)] ring-1 ring-inset ring-white/20 active:scale-[0.98]"
              >
                <span className="w-6 h-6 rounded-lg bg-white/20 text-white flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                  <Phone className="w-3.5 h-3.5" />
                </span>
                <span className="truncate">Viber Chat</span>
              </a>
            ) : (
              <div className="flex items-center justify-center sm:justify-start gap-2 min-h-[44px] py-2 px-3 bg-stone-100/80 dark:bg-stone-800/60 text-stone-400 dark:text-stone-500 rounded-xl text-xs border border-stone-200/70 dark:border-stone-700/60 font-medium select-none">
                <span className="w-6 h-6 rounded-lg bg-stone-200/75 dark:bg-stone-700/55 flex items-center justify-center shrink-0">
                  <Phone className="w-3.5 h-3.5 opacity-60" />
                </span>
                <span className="truncate">Viber N/A</span>
              </div>
            )}

            {contact.telUrl ? (
              <a
                href={contact.telUrl}
                className="group flex items-center justify-center sm:justify-start gap-2.5 min-h-[44px] py-2 px-3 bg-gradient-to-br from-stone-800 to-stone-950 dark:from-stone-700 dark:to-stone-800 hover:from-stone-900 hover:to-black dark:hover:from-stone-600 dark:hover:to-stone-700 text-white border border-stone-700/80 dark:border-stone-600/80 rounded-xl text-xs font-bold tracking-[-0.01em] transition-all duration-200 ease-out shadow-[0_4px_14px_-3px_rgba(28,25,23,0.34)] ring-1 ring-inset ring-white/15 active:scale-[0.98]"
              >
                <span className="w-6 h-6 rounded-lg bg-white/15 text-white flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                  <Phone className="w-3.5 h-3.5" />
                </span>
                <span className="truncate">{t.phoneCall || 'Direct Call'}</span>
              </a>
            ) : (
              <div className="flex items-center justify-center sm:justify-start gap-2 min-h-[44px] py-2 px-3 bg-stone-100/80 dark:bg-stone-800/60 text-stone-400 dark:text-stone-500 rounded-xl text-xs border border-stone-200/70 dark:border-stone-700/60 font-medium select-none">
                <span className="w-6 h-6 rounded-lg bg-stone-200/75 dark:bg-stone-700/55 flex items-center justify-center shrink-0">
                  <Phone className="w-3.5 h-3.5 opacity-60" />
                </span>
                <span className="truncate">Phone N/A</span>
              </div>
            )}

            {contact.fbUrl ? (
              <a
                href={contact.fbUrl}
                target="_blank"
                rel="noreferrer"
                className="group flex items-center justify-center sm:justify-start gap-2.5 min-h-[44px] py-2 px-3 bg-gradient-to-br from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white border border-blue-500/80 rounded-xl text-xs font-bold tracking-[-0.01em] transition-all duration-200 ease-out shadow-[0_4px_14px_-3px_rgba(37,99,235,0.38)] ring-1 ring-inset ring-white/20 active:scale-[0.98]"
              >
                <span className="w-6 h-6 rounded-lg bg-white/20 text-white flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                  <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M13.5 22v-8.25h2.77l.41-3.22H13.5V8.48c0-.93.26-1.57 1.6-1.57h1.71V4.03c-.3-.04-1.31-.13-2.49-.13-2.46 0-4.15 1.5-4.15 4.26v2.37H7.38v3.22h2.79V22h3.33z" />
                  </svg>
                </span>
                <span className="truncate">Facebook</span>
              </a>
            ) : (
              <div className="flex items-center justify-center sm:justify-start gap-2 min-h-[44px] py-2 px-3 bg-stone-100/80 dark:bg-stone-800/60 text-stone-400 dark:text-stone-500 rounded-xl text-xs border border-stone-200/70 dark:border-stone-700/60 font-medium select-none">
                <span className="w-6 h-6 rounded-lg bg-stone-200/75 dark:bg-stone-700/55 flex items-center justify-center shrink-0">
                  <svg className="w-3.5 h-3.5 fill-current opacity-60" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M13.5 22v-8.25h2.77l.41-3.22H13.5V8.48c0-.93.26-1.57 1.6-1.57h1.71V4.03c-.3-.04-1.31-.13-2.49-.13-2.46 0-4.15 1.5-4.15 4.26v2.37H7.38v3.22h2.79V22h3.33z" />
                  </svg>
                </span>
                <span className="truncate">Facebook N/A</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Single Active Daily Special Post (Moved out of menu tabs: shown at end of contact, before All Item / Weekly Highlights / Regular Menu) */}
      {singleActiveSpecialPost && (
        <section aria-label={t.dailySpecialButton} className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold font-display text-stone-900 dark:text-stone-100 flex items-center gap-2 uppercase tracking-wide">
              <Megaphone className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>{t.dailySpecialButton}</span>
            </h2>
            <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              48h update
            </span>
          </div>
          <DailySpecialFeedCard
            post={singleActiveSpecialPost}
            knownShops={knownShops}
            onViewImage={onViewImage}
            hideVisitShopAction
          />
        </section>
      )}

      {/* Menu Tabs (All Item default, Weekly Highlights, Regular Menu, Grocery) */}
      <div className="flex flex-col gap-2">
        <div
          role="tablist"
          aria-label="Shop menu categories"
          className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 w-full p-1 rounded-2xl bg-stone-100/90 dark:bg-stone-900/95 border border-stone-200/75 dark:border-stone-800/90 shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedMenuType === 'ALL'}
            onClick={() => setSelectedMenuType('ALL')}
            className={`group w-full min-h-[42px] flex items-center justify-between gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold tracking-[-0.01em] transition-all duration-200 ease-out cursor-pointer active:scale-[0.98] ${
              selectedMenuType === 'ALL'
                ? 'bg-white dark:bg-stone-800 text-stone-950 dark:text-white border-stone-200/90 dark:border-stone-600/80 shadow-[0_4px_14px_-3px_rgba(28,25,23,0.12)] dark:shadow-[0_4px_14px_-3px_rgba(0,0,0,0.45)] font-bold'
                : 'bg-white/60 dark:bg-stone-800/45 border-transparent text-stone-700 dark:text-stone-300 hover:bg-white dark:hover:bg-stone-800/85 hover:border-stone-200/80 dark:hover:border-stone-700/80 hover:shadow-[0_2px_8px_-2px_rgba(0,0,0,0.06)]'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                  selectedMenuType === 'ALL'
                    ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 shadow-2xs'
                    : 'bg-stone-200/75 dark:bg-stone-700/70 text-stone-700 dark:text-stone-300'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
              </span>
              <span className="truncate">{t.allItems}</span>
            </span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums shrink-0 ${
                selectedMenuType === 'ALL'
                  ? 'bg-stone-100 dark:bg-white/15 text-stone-800 dark:text-white'
                  : 'bg-stone-200/70 dark:bg-stone-700/70 text-stone-700 dark:text-stone-300'
              }`}
            >
              {allMenuItems.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={selectedMenuType === 'WEEKLY'}
            onClick={() => setSelectedMenuType('WEEKLY')}
            className={`group w-full min-h-[42px] flex items-center justify-between gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold tracking-[-0.01em] transition-all duration-200 ease-out cursor-pointer active:scale-[0.98] ${
              selectedMenuType === 'WEEKLY'
                ? 'bg-gradient-to-br from-orange-500 to-orange-600 text-white border-orange-500/80 shadow-[0_4px_14px_-3px_rgba(234,88,12,0.42)] ring-1 ring-inset ring-white/20 font-bold'
                : 'bg-white/60 dark:bg-stone-800/45 border-transparent text-stone-700 dark:text-stone-300 hover:bg-orange-50/90 dark:hover:bg-orange-950/35 hover:text-orange-900 dark:hover:text-orange-200 hover:border-orange-200/80 dark:hover:border-orange-800/60 hover:shadow-[0_2px_8px_-2px_rgba(234,88,12,0.12)]'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                  selectedMenuType === 'WEEKLY'
                    ? 'bg-white/20 text-white'
                    : 'bg-orange-100/90 dark:bg-orange-950/70 text-orange-600 dark:text-orange-400'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
              </span>
              <span className="truncate">{t.weeklyMenus}</span>
            </span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums shrink-0 ${
                selectedMenuType === 'WEEKLY'
                  ? 'bg-white/20 text-white'
                  : 'bg-orange-100/80 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300'
              }`}
            >
              {weeklyItems.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={selectedMenuType === 'PERMANENT'}
            onClick={() => setSelectedMenuType('PERMANENT')}
            className={`group w-full min-h-[42px] flex items-center justify-between gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold tracking-[-0.01em] transition-all duration-200 ease-out cursor-pointer active:scale-[0.98] ${
              selectedMenuType === 'PERMANENT'
                ? 'bg-gradient-to-br from-amber-500 to-amber-600 text-white border-amber-500/80 shadow-[0_4px_14px_-3px_rgba(217,119,6,0.40)] ring-1 ring-inset ring-white/20 font-bold'
                : 'bg-white/60 dark:bg-stone-800/45 border-transparent text-stone-700 dark:text-stone-300 hover:bg-amber-50/90 dark:hover:bg-amber-950/35 hover:text-amber-900 dark:hover:text-amber-200 hover:border-amber-200/80 dark:hover:border-amber-800/60 hover:shadow-[0_2px_8px_-2px_rgba(217,119,6,0.12)]'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                  selectedMenuType === 'PERMANENT'
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-100/90 dark:bg-amber-950/70 text-amber-700 dark:text-amber-400'
                }`}
              >
                <UtensilsCrossed className="w-3.5 h-3.5 shrink-0" />
              </span>
              <span className="truncate">{t.regularMaster}</span>
            </span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums shrink-0 ${
                selectedMenuType === 'PERMANENT'
                  ? 'bg-white/20 text-white'
                  : 'bg-amber-100/80 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
              }`}
            >
              {regularItems.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={selectedMenuType === 'GROCERY'}
            data-testid="shop-tab-grocery"
            onClick={() => setSelectedMenuType('GROCERY')}
            className={`group w-full min-h-[42px] flex items-center justify-between gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-semibold tracking-[-0.01em] transition-all duration-200 ease-out cursor-pointer active:scale-[0.98] ${
              selectedMenuType === 'GROCERY'
                ? 'bg-gradient-to-br from-emerald-500 to-emerald-600 text-white border-emerald-500/80 shadow-[0_4px_14px_-3px_rgba(5,150,105,0.38)] ring-1 ring-inset ring-white/20 font-bold'
                : 'bg-white/60 dark:bg-stone-800/45 border-transparent text-stone-700 dark:text-stone-300 hover:bg-emerald-50/90 dark:hover:bg-emerald-950/35 hover:text-emerald-900 dark:hover:text-emerald-200 hover:border-emerald-200/80 dark:hover:border-emerald-800/60 hover:shadow-[0_2px_8px_-2px_rgba(5,150,105,0.12)]'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                  selectedMenuType === 'GROCERY'
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-100/90 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
              </span>
              <span className="truncate">{t.groceryMenu}</span>
            </span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums shrink-0 ${
                selectedMenuType === 'GROCERY'
                  ? 'bg-white/20 text-white'
                  : 'bg-emerald-100/80 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
              }`}
            >
              {groceryItems.length}
            </span>
          </button>
        </div>

        <div className="flex items-center justify-end px-1">
          <span className="text-xs font-medium text-stone-500 dark:text-stone-400 tabular-nums">
            {filteredItems.length} {t.dishes}
          </span>
        </div>
      </div>

      {/* Dish Grid for All Item / Weekly Highlights / Regular Menu */}
      <div key={selectedMenuType} className="animate-tab-enter">
        {filteredItems.length === 0 ? (
          <div className="bg-white dark:bg-stone-900 rounded-xl border border-stone-200 dark:border-stone-800 p-8 text-center text-xs text-stone-400">
            {t.noDishesFound}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-6">
              {paginatedDishes.visibleItems.map((item) => (
                <MenuCard
                  key={item.id}
                  item={{
                    ...item,
                    shopCountry: item.shopCountry || shop.country,
                    shopName: item.shopName || shop.name,
                  }}
                  knownShops={knownShops}
                  onToggleSave={onToggleSave}
                  onSelectItem={onSelectItem}
                  onViewImage={onViewImage}
                />
              ))}
            </div>
            <ScrollLoadMoreSentinel
              sentinelRef={paginatedDishes.sentinelRef}
              visibleCount={paginatedDishes.visibleCount}
              totalCount={paginatedDishes.totalCount}
              pageSize={PAGE_LIMITS.WEEKLY_AND_MASTER}
              hasMore={paginatedDishes.hasMore}
              onLoadMore={paginatedDishes.loadMore}
              itemLabel="dishes"
            />
          </div>
        )}
      </div>
    </div>
  );
};
