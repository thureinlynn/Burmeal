import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import {
  Home,
  Heart,
  Store,
  Bookmark,
  User,
  Settings as SettingsIcon,
  Sun,
  Moon,
  ChevronDown,
  LogIn,
  Download,
} from 'lucide-react';
import { useLocation } from '../context/LocationContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getInstallReadinessInfo } from '../utils/pwaHelpers';

interface NavbarProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  onOpenAuth: (role?: 'CUSTOMER' | 'SHOP_OWNER') => void;
  hasFollowedShops?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  onSelectTab,
  onOpenAuth,
  hasFollowedShops,
}) => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { selectedCountry, selectedRegionName, selectedFlag, openLocationModal } = useLocation();
  const {
    isInstallable,
    isInstalled,
    isInstalling,
    isInIframe,
    platform,
    browserKind,
    hasWebShare,
    isMacSafari,
    topLevelInstallUrl,
    install,
  } = usePWAInstall();
  const readiness = getInstallReadinessInfo({
    isInstallable,
    platform,
    isInIframe,
    browserKind,
    hasWebShare,
    isMacSafari,
  });

  const handleDirectInstall = async () => {
    await install();
  };

  return (
    <header className="sticky top-0 z-40 bg-gradient-to-r from-orange-400/75 via-yellow-300/65 to-red-400/70 dark:from-orange-950/90 dark:via-amber-950/85 dark:to-red-950/90 backdrop-blur-md border-b border-white/55 dark:border-red-400/20 shadow-[0_4px_18px_rgba(234,88,12,0.10)] dark:shadow-[0_4px_18px_rgba(0,0,0,0.40)]">
      {/* Warm Frosted Glass Tint */}
      <div
        aria-hidden="true"
        className="absolute inset-0 overflow-hidden pointer-events-none bg-gradient-to-b from-white/35 via-white/10 to-transparent dark:from-white/10 dark:via-transparent dark:to-transparent"
      />

      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 relative z-10">
        {/* Specular Top & Bottom Hairline */}
        <div className="absolute inset-x-0 -top-px h-[1.5px] bg-gradient-to-r from-transparent via-white/85 dark:via-red-400/30 to-transparent pointer-events-none" />
        <div className="absolute inset-x-8 -bottom-px h-px bg-gradient-to-r from-transparent via-orange-500/25 dark:via-red-400/20 to-transparent pointer-events-none" />

        <div className="flex items-center justify-between gap-2 sm:gap-3 h-16 min-w-0">
          {/* Zone 1: Brand Wordmark + Location Selector */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
            <button
              onClick={() => onSelectTab(user?.role === 'SHOP_OWNER' ? 'shop_overview' : 'feed')}
              className="flex items-center gap-1.5 sm:gap-2 text-stone-900 dark:text-stone-100 group focus:outline-none shrink-0"
            >
              <div className="w-7 h-7 sm:w-9 sm:h-9 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
                <img
                  src={
                    theme === 'dark'
                      ? '/assets/aistudio/Gemini_Generated_Image_tilhbdtilhbdtilh_33ec15b2.png'
                      : '/assets/aistudio/Gemini_Generated_Image_seoyymseoyymseoy_d7564f40.png'
                  }
                  alt="BurMeal Sacred Lacquer Hsun-ok Stupa Logo"
                  width={36}
                  height={36}
                  decoding="async"
                  className="w-full h-full object-contain"
                />
              </div>
              <span className="text-base sm:text-xl font-bold tracking-tight font-display text-stone-900 dark:text-stone-100 whitespace-nowrap shrink-0">
                {t.brandName}
              </span>
            </button>

            {/* Region & Location Selector Button - Only for Customers/Public, Hidden for Shop Owners */}
            {user?.role !== 'SHOP_OWNER' && (
              <button
                onClick={openLocationModal}
                className="flex items-center gap-1 sm:gap-1.5 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-xl bg-white/75 dark:bg-stone-800/80 hover:bg-white/95 dark:hover:bg-stone-800 border border-white/60 dark:border-stone-700/60 text-stone-800 dark:text-stone-200 text-xs font-semibold transition-colors shadow-2xs active:scale-95 hover:border-amber-400/50 min-w-0 max-w-[116px] sm:max-w-none shrink-0"
                title="Change your dining country and region"
              >
                <span className="text-sm shrink-0">{selectedFlag}</span>
                <span className="hidden lg:inline max-w-[130px] truncate">{selectedRegionName}</span>
                <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
              </button>
            )}
          </div>

          {/* Zone 2: Navigation Links (Desktop) */}
          <nav className="hidden md:flex items-center md:gap-2.5 lg:gap-4 xl:gap-5 text-xs lg:text-sm font-medium text-stone-800 dark:text-stone-100 min-w-0 overflow-x-auto no-scrollbar">
            {user?.role !== 'SHOP_OWNER' && (
              <>
                {[
                  { id: 'feed', label: t.navFeed, icon: Home, badge: false },
                  {
                    id: 'following',
                    label: t.navFollowing,
                    icon: Heart,
                    badge: Boolean(hasFollowedShops),
                  },
                  { id: 'shops', label: t.navShops, icon: Store, badge: false },
                  { id: 'saved', label: t.navSaved, icon: Bookmark, badge: false },
                  ...(user ? [{ id: 'profile', label: t.navProfile, icon: User, badge: false }] : []),
                  { id: 'settings', label: t.navSettings, icon: SettingsIcon, badge: false },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const isActive = currentTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      data-testid={`desktop-nav-${tab.id}`}
                      onClick={() => onSelectTab(tab.id)}
                      className={`relative pb-1.5 flex items-center gap-1 hover:text-stone-950 dark:hover:text-white transition-colors duration-150 active:scale-95 whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive ? 'text-orange-950 dark:text-amber-300 font-bold' : ''
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                      {tab.badge && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 ml-0.5" />
                      )}
                      <span
                        className={`absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-orange-700 dark:bg-amber-400 origin-center transition-transform duration-150 ${
                          isActive ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                        }`}
                      />
                    </button>
                  );
                })}
              </>
            )}

            {user?.role === 'SHOP_OWNER' && (
              <>
                {[
                  { id: 'shop_overview', label: t.shopNavOverview },
                  { id: 'shop_menus', label: t.shopNavMenus },
                  { id: 'shop_profile', label: t.shopNavProfile },
                  { id: 'shop_settings', label: t.shopNavSettings },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onSelectTab(tab.id)}
                    className={`relative pb-1.5 hover:text-stone-950 dark:hover:text-white transition-colors duration-150 active:scale-95 whitespace-nowrap shrink-0 cursor-pointer ${
                      currentTab === tab.id ? 'text-orange-950 dark:text-amber-300 font-bold' : ''
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-orange-700 dark:bg-amber-400 origin-center transition-transform duration-150 ${
                        currentTab === tab.id ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'
                      }`}
                    />
                  </button>
                ))}
              </>
            )}
          </nav>

          {/* Zone 3: Desktop Theme toggle, Direct Install, Mobile Saved button, Auth button */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Dark / Light Mode quick toggle button (Desktop only — replaced by Saved on mobile) */}
            <button
              type="button"
              onClick={toggleTheme}
              className="hidden md:flex p-1.5 sm:p-2 rounded-lg text-stone-800 dark:text-stone-200 hover:bg-white/45 dark:hover:bg-white/10 transition-colors cursor-pointer"
              title={theme === 'dark' ? t.lightMode : t.darkMode}
              aria-label="Toggle dark mode"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-stone-800" />
              )}
            </button>

            {/* Direct One-Click PWA Install button */}
            {!isInstalled && (
              isInIframe && !isInstallable ? (
                <a
                  href={topLevelInstallUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="pwa-install-button"
                  title={readiness.headline}
                  aria-label={readiness.ctaLabel}
                  className="inline-flex items-center gap-1 px-2 py-1.5 sm:px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300 text-[11px] sm:text-xs font-bold transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>Install</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled={isInstalling}
                  data-testid="pwa-install-button"
                  onClick={handleDirectInstall}
                  title={readiness.headline}
                  aria-label={readiness.ctaLabel}
                  className="inline-flex items-center gap-1 px-2 py-1.5 sm:px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300 text-[11px] sm:text-xs font-bold transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>{isInstalling ? 'Installing...' : 'Install'}</span>
                </button>
              )
            )}

            {/* Mobile Saved button (replaces Dark Theme toggle on mobile header) */}
            {user?.role !== 'SHOP_OWNER' && (
              <button
                type="button"
                onClick={() => onSelectTab('saved')}
                className={`md:hidden p-1.5 sm:p-2 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                  currentTab === 'saved'
                    ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
                    : 'bg-stone-50/90 dark:bg-stone-800/80 border-stone-200/80 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
                title={t.navSaved}
                aria-label={t.navSaved}
              >
                <Bookmark className={`w-4 h-4 ${currentTab === 'saved' ? 'fill-current' : ''}`} />
              </button>
            )}

            {/* User Account Badge or Sign In Button */}
            {user ? (
              <button
                type="button"
                data-testid="navbar-user-profile-btn"
                onClick={() => onSelectTab(user.role === 'SHOP_OWNER' ? 'shop_profile' : 'profile')}
                title={user.role === 'SHOP_OWNER' ? t.shopNavProfile : t.navProfile}
                aria-label={`${user.name || 'Account'} — ${user.role === 'SHOP_OWNER' ? t.shopNavProfile : t.navProfile}`}
                className="flex items-center gap-1.5 sm:gap-2 px-1.5 py-1 sm:px-2.5 sm:py-1.5 bg-white/75 hover:bg-white dark:bg-stone-800/85 dark:hover:bg-stone-800 border border-white/60 dark:border-stone-700 rounded-xl shadow-2xs transition-colors active:scale-95 cursor-pointer shrink-0"
              >
                <img
                  src={user.avatarUrl || 'https://api.dicebear.com/7.x/avataaars/svg?seed=user'}
                  alt={user.name}
                  decoding="async"
                  className="w-5 h-5 sm:w-6 sm:h-6 rounded-full object-cover"
                  referrerPolicy="no-referrer"
                />
                <span
                  data-testid="navbar-user-display-name"
                  className="hidden sm:inline text-xs font-semibold text-stone-900 dark:text-stone-100 truncate max-w-[110px]"
                >
                  {user.name}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('CUSTOMER')}
                aria-label={t.signIn}
                title={t.signIn}
                className="flex items-center justify-center gap-1.5 p-1.5 sm:p-2 lg:px-3 lg:py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition-all active:scale-95 cursor-pointer shrink-0"
              >
                <LogIn className="w-4 h-4 lg:w-3.5 lg:h-3.5" />
                <span className="hidden lg:inline">{t.signIn}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
