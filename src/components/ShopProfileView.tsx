import React, { useState, useEffect } from 'react';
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
import { ShopLocationModal } from './ShopLocationModal';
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
                <span className="tabular-nums">{shop.followerCount || 0} {t.followers}</span>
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
          <div className="relative overflow-hidden p-3.5 map-glass-surface rounded-xl border border-stone-300/70 dark:border-stone-700/80 shadow-xs text-xs text-stone-700 dark:text-stone-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            {/* Frosted Glass Blur Layer */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 backdrop-blur-[3.5px] bg-white/55 dark:bg-stone-900/58 bg-gradient-to-br from-white/50 via-white/20 to-amber-50/25 dark:from-white/[0.08] dark:via-stone-900/20 dark:to-amber-950/20 ring-1 ring-inset ring-white/70 dark:ring-white/10 rounded-[inherit]"
            />

            <div className="relative z-10 flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-50/90 dark:bg-amber-950/75 border border-amber-200/70 dark:border-amber-700/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 backdrop-blur-xs shadow-2xs">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <p className="font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                  <span>{shop.address || shop.locationArea}</span>
                  <span className="text-sm">{countryFlag}</span>
                </p>
                <p className="text-[11px] text-stone-600 dark:text-stone-300 mt-0.5">
                  {[shop.city, shop.region, shop.country].filter(Boolean).join(', ')}
                </p>
                {hasPinnedCoords && (
                  <p className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 mt-0.5">
                    Map Pin: {Number(shop.latitude).toFixed(5)}, {Number(shop.longitude).toFixed(5)}
                  </p>
                )}
              </div>
            </div>

            <div className="relative z-10 flex items-center gap-2 self-end sm:self-auto flex-wrap">
              {websiteUrl && (
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="shop-website-button"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 dark:hover:bg-stone-600 text-stone-800 dark:text-stone-100 border border-stone-200 dark:border-stone-600 text-xs font-bold rounded-lg transition-colors shadow-xs"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{t.website || 'Website'}</span>
                </a>
              )}

              {hasLocationTarget && (
                <button
                  type="button"
                  onClick={() => setIsLocationModalOpen(true)}
                  data-testid="shop-location-button"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg transition-colors shadow-xs cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Location</span>
                </button>
              )}
            </div>
          </div>

          <ShopLocationModal
            shop={shop}
            isOpen={isLocationModalOpen}
            onClose={() => setIsLocationModalOpen(false)}
          />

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
                className="flex items-center justify-center gap-2 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp</span>
              </a>
            ) : (
              <div className="py-2.5 px-3 bg-stone-100 dark:bg-stone-800 text-stone-400 dark:text-stone-600 rounded-xl text-xs text-center border border-stone-200 dark:border-stone-700 font-medium select-none">
                WhatsApp N/A
              </div>
            )}

            {contact.viberUrl ? (
              <a
                href={contact.viberUrl}
                className="flex items-center justify-center gap-2 py-2.5 px-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
              >
                <span>Viber Chat</span>
              </a>
            ) : (
              <div className="py-2.5 px-3 bg-stone-100 dark:bg-stone-800 text-stone-400 dark:text-stone-600 rounded-xl text-xs text-center border border-stone-200 dark:border-stone-700 font-medium select-none">
                Viber N/A
              </div>
            )}

            {contact.telUrl ? (
              <a
                href={contact.telUrl}
                className="flex items-center justify-center gap-2 py-2.5 px-3 bg-stone-900 dark:bg-stone-700 hover:bg-black dark:hover:bg-stone-600 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>{t.phoneCall || 'Direct Call'}</span>
              </a>
            ) : (
              <div className="py-2.5 px-3 bg-stone-100 dark:bg-stone-800 text-stone-400 dark:text-stone-600 rounded-xl text-xs text-center border border-stone-200 dark:border-stone-700 font-medium select-none">
                Phone N/A
              </div>
            )}

            {contact.fbUrl ? (
              <a
                href={contact.fbUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-2 py-2.5 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
              >
                <span>Facebook</span>
              </a>
            ) : (
              <div className="py-2.5 px-3 bg-stone-100 dark:bg-stone-800 text-stone-400 dark:text-stone-600 rounded-xl text-xs text-center border border-stone-200 dark:border-stone-700 font-medium select-none">
                Facebook N/A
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
          className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full bg-stone-100/90 dark:bg-stone-800/90 p-1.5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-2xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedMenuType === 'ALL'}
            onClick={() => setSelectedMenuType('ALL')}
            className={`w-full min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold rounded-xl border transition-all duration-150 cursor-pointer active:scale-[0.98] ${
              selectedMenuType === 'ALL'
                ? 'bg-white dark:bg-black border-stone-300 dark:border-stone-700 text-black dark:text-white shadow-sm ring-2 ring-stone-900/10 dark:ring-stone-100/10'
                : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 shadow-2xs hover:border-stone-400 dark:hover:border-stone-600 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <LayoutGrid className={`w-3.5 h-3.5 shrink-0 ${selectedMenuType === 'ALL' ? 'text-black dark:text-white' : 'text-neutral-900 dark:text-stone-200'}`} />
            <span className="truncate">{t.allItems}</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums shrink-0 ${
                selectedMenuType === 'ALL'
                  ? 'bg-stone-200/80 dark:bg-white/20 text-stone-900 dark:text-white'
                  : 'bg-stone-200/80 dark:bg-stone-700 text-stone-800 dark:text-stone-200'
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
            className={`w-full min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold rounded-xl border transition-all duration-150 cursor-pointer active:scale-[0.98] ${
              selectedMenuType === 'WEEKLY'
                ? 'bg-orange-600 border-orange-600 text-white shadow-sm ring-2 ring-orange-500/25'
                : 'bg-orange-50/75 dark:bg-orange-950/30 border-orange-200/90 dark:border-orange-800/60 text-orange-800 dark:text-orange-300 shadow-2xs hover:border-orange-500 hover:bg-orange-100/80 dark:hover:bg-orange-950/50'
            }`}
          >
            <Sparkles className={`w-3.5 h-3.5 shrink-0 ${selectedMenuType === 'WEEKLY' ? 'text-white' : 'text-orange-600 dark:text-orange-400'}`} />
            <span className="truncate">{t.weeklyMenus}</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums shrink-0 ${
                selectedMenuType === 'WEEKLY'
                  ? 'bg-white/20 text-white'
                  : 'bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300'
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
            className={`w-full min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold rounded-xl border transition-all duration-150 cursor-pointer active:scale-[0.98] ${
              selectedMenuType === 'PERMANENT'
                ? 'bg-amber-900 border-amber-900 dark:border-amber-700 text-white shadow-sm ring-2 ring-amber-900/25'
                : 'bg-[#FBF6F0] dark:bg-amber-950/25 border-[#D6BFA8] dark:border-amber-900/60 text-amber-950 dark:text-amber-300 shadow-2xs hover:border-amber-800 dark:hover:border-amber-600 hover:bg-[#F5EADC] dark:hover:bg-amber-950/45'
            }`}
          >
            <UtensilsCrossed className={`w-3.5 h-3.5 shrink-0 ${selectedMenuType === 'PERMANENT' ? 'text-white' : 'text-amber-900 dark:text-amber-400'}`} />
            <span className="truncate">{t.regularMaster}</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums shrink-0 ${
                selectedMenuType === 'PERMANENT'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#F0E2D0] dark:bg-amber-950/60 text-amber-950 dark:text-amber-300'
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
            className={`w-full min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 text-[11px] sm:text-xs font-bold rounded-xl border transition-all duration-150 cursor-pointer active:scale-[0.98] ${
              selectedMenuType === 'GROCERY'
                ? 'bg-green-700 border-green-700 text-white shadow-sm ring-2 ring-green-600/25'
                : 'bg-green-50/75 dark:bg-green-950/30 border-green-200/90 dark:border-green-800/60 text-green-800 dark:text-green-300 shadow-2xs hover:border-green-600 hover:bg-green-100/80 dark:hover:bg-green-950/50'
            }`}
          >
            <ShoppingBag className={`w-3.5 h-3.5 shrink-0 ${selectedMenuType === 'GROCERY' ? 'text-white' : 'text-green-700 dark:text-green-400'}`} />
            <span className="truncate">{t.groceryMenu}</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums shrink-0 ${
                selectedMenuType === 'GROCERY'
                  ? 'bg-white/20 text-white'
                  : 'bg-green-100 dark:bg-green-950/60 text-green-800 dark:text-green-300'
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
