import React from 'react';
import { useLanguage } from '../context/LanguageContext';
import {
  Home,
  Heart,
  User,
  LayoutDashboard,
  UtensilsCrossed,
  Store,
  Settings as SettingsIcon,
} from 'lucide-react';

interface BottomNavProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  role: 'CUSTOMER' | 'SHOP_OWNER';
  hasFollowedShops?: boolean;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  currentTab,
  onSelectTab,
  role,
  hasFollowedShops,
}) => {
  const { t } = useLanguage();

  const tabs =
    role === 'CUSTOMER'
      ? [
          { id: 'feed', label: t.navFeed, icon: Home, badge: false },
          { id: 'following', label: t.navFollowing, icon: Heart, badge: Boolean(hasFollowedShops) },
          { id: 'shops', label: t.navShops, icon: Store, badge: false },
          { id: 'profile', label: t.navProfile, icon: User, badge: false },
          { id: 'settings', label: t.navSettings, icon: SettingsIcon, badge: false },
        ]
      : [
          { id: 'shop_overview', label: t.shopNavOverview, icon: LayoutDashboard, badge: false },
          { id: 'shop_menus', label: t.shopNavMenus, icon: UtensilsCrossed, badge: false },
          { id: 'shop_profile', label: t.shopNavProfile, icon: Store, badge: false },
          { id: 'shop_settings', label: t.shopNavSettings, icon: SettingsIcon, badge: false },
        ];

  const isFiveTabs = tabs.length === 5;
  const gridColsClass = isFiveTabs ? 'grid-cols-5' : 'grid-cols-4';

  return (
    <nav
      aria-label={role === 'SHOP_OWNER' ? 'Shop Owner Navigation' : 'Mobile Navigation'}
      className="md:hidden fixed bottom-4 left-1/2 -translate-x-1/2 w-[92%] max-w-md z-40 rounded-full backdrop-blur-xl backdrop-saturate-150 bg-gradient-to-r from-red-600/76 via-red-500/72 to-orange-500/74 dark:from-red-800/78 dark:via-orange-700/70 dark:to-orange-600/72 border border-white/55 dark:border-orange-200/25 px-2.5 py-1.5 shadow-[0_10px_28px_rgba(220,38,38,0.28)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.6)] transition-colors select-none overflow-hidden"
    >
      {/* Translucent Glass Highlight & Radial Warmth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_15%_30%,rgba(239,68,68,0.35),transparent_55%),radial-gradient(ellipse_at_85%_65%,rgba(249,115,22,0.38),transparent_55%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/30 via-white/8 to-transparent dark:from-white/14 dark:via-transparent dark:to-transparent"
      />

      <div className={`relative z-10 grid ${gridColsClass} items-center`}>
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = currentTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`bottom-nav-${tab.id}`}
              onClick={() => onSelectTab(tab.id)}
              className={`relative z-10 flex flex-col items-center justify-center py-1.5 rounded-full transition-colors duration-150 active:scale-90 cursor-pointer ${
                isActive
                  ? 'text-white font-bold'
                  : 'text-white/75 hover:text-white font-medium'
              }`}
            >
              <div
                className={`relative flex items-center justify-center transition-transform duration-150 mb-0.5 ${
                  isActive ? 'scale-115 -translate-y-0.5' : ''
                }`}
              >
                <Icon
                  className={
                    isActive
                      ? 'w-5 h-5 text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.95)] transition-all duration-150'
                      : 'w-4 h-4 transition-all duration-150'
                  }
                />
                {tab.badge && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 absolute -top-0.5 -right-0.5 ring-2 ring-red-600/80" />
                )}
              </div>
              <span
                className={`text-[10px] leading-tight truncate ${
                  isActive ? 'drop-shadow-[0_0_6px_rgba(255,255,255,0.55)]' : 'drop-shadow-2xs'
                } ${isFiveTabs ? 'max-w-[55px]' : 'max-w-[65px]'}`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
