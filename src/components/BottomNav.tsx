import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  buildBottomNavNotchPath,
  getBottomNavTabCenterX,
} from '../utils/bottomNavGeometry';

interface BottomNavProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  role: 'CUSTOMER' | 'SHOP_OWNER';
  hasFollowedShops?: boolean;
}

const SLIDE_CLASSES_5 = [
  'translate-x-0',
  'translate-x-full',
  'translate-x-[200%]',
  'translate-x-[300%]',
  'translate-x-[400%]',
] as const;

const SLIDE_CLASSES_4 = [
  'translate-x-0',
  'translate-x-full',
  'translate-x-[200%]',
  'translate-x-[300%]',
] as const;

const NAV_HEIGHT = 64;
const NAV_PADDING_X = 16;

export const BottomNav: React.FC<BottomNavProps> = ({
  currentTab,
  onSelectTab,
  role,
  hasFollowedShops,
}) => {
  const { t } = useLanguage();
  const navRef = useRef<HTMLElement | null>(null);
  const [navWidth, setNavWidth] = useState<number>(368);

  const tabs = useMemo(() => {
    if (role === 'CUSTOMER') {
      return [
        { id: 'feed', label: t.navFeed, icon: Home, badge: false },
        { id: 'following', label: t.navFollowing, icon: Heart, badge: Boolean(hasFollowedShops) },
        { id: 'shops', label: t.navShops, icon: Store, badge: false },
        { id: 'profile', label: t.navProfile, icon: User, badge: false },
        { id: 'settings', label: t.navSettings, icon: SettingsIcon, badge: false },
      ];
    }
    return [
      { id: 'shop_overview', label: t.shopNavOverview, icon: LayoutDashboard, badge: false },
      { id: 'shop_menus', label: t.shopNavMenus, icon: UtensilsCrossed, badge: false },
      { id: 'shop_profile', label: t.shopNavProfile, icon: Store, badge: false },
      { id: 'shop_settings', label: t.shopNavSettings, icon: SettingsIcon, badge: false },
    ];
  }, [role, t, hasFollowedShops]);

  const activeIndex = tabs.findIndex((tab) => tab.id === currentTab);
  const activeTab = activeIndex >= 0 ? tabs[activeIndex] : null;
  const targetCenterX = getBottomNavTabCenterX(navWidth, NAV_PADDING_X, tabs.length, activeIndex);

  const [animatedCenterX, setAnimatedCenterX] = useState<number | null>(targetCenterX);
  const animatedCenterRef = useRef<number | null>(targetCenterX);

  useEffect(() => {
    const el = navRef.current;
    if (!el) return;

    const updateSize = () => {
      const nextW = Math.round(el.getBoundingClientRect().width);
      if (nextW > 0) setNavWidth(nextW);
    };

    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (targetCenterX === null) {
      animatedCenterRef.current = null;
      setAnimatedCenterX(null);
      return;
    }

    const startX = animatedCenterRef.current;
    if (startX === null || Math.abs(targetCenterX - startX) < 0.5) {
      animatedCenterRef.current = targetCenterX;
      setAnimatedCenterX(targetCenterX);
      return;
    }

    let frameId = 0;
    const duration = 240;
    const startTime = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      // Cubic ease-out matching CSS cubic-bezier(0.22, 1, 0.36, 1)
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextX = startX + (targetCenterX - startX) * eased;
      animatedCenterRef.current = nextX;
      setAnimatedCenterX(nextX);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [targetCenterX]);

  const notchPath = useMemo(
    () =>
      buildBottomNavNotchPath({
        width: navWidth,
        height: NAV_HEIGHT,
        centerX: animatedCenterX,
      }),
    [navWidth, animatedCenterX]
  );

  const isFiveTabs = tabs.length === 5;
  const gridColsClass = isFiveTabs ? 'grid-cols-5' : 'grid-cols-4';
  const orbTrackWidthClass = isFiveTabs ? 'w-1/5' : 'w-1/4';
  const slideClass = isFiveTabs
    ? SLIDE_CLASSES_5[activeIndex] || 'translate-x-0'
    : SLIDE_CLASSES_4[activeIndex] || 'translate-x-0';

  const ActiveIcon = activeTab ? activeTab.icon : null;

  return (
    <nav
      ref={navRef}
      aria-label={role === 'SHOP_OWNER' ? 'Shop Owner Navigation' : 'Mobile Navigation'}
      className="md:hidden fixed bottom-4 left-1/2 -translate-x-1/2 w-[92%] max-w-md z-40 h-16 select-none"
    >
      {/* Floating Active Circular Orb nestled above the concave cradle */}
      {activeTab && ActiveIcon && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-[19px] inset-x-0 px-4 z-20"
        >
          <div
            className={`transition-transform duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] ${orbTrackWidthClass} ${slideClass} flex justify-center`}
          >
            <div className="relative w-10 h-10 rounded-full bg-gradient-to-br from-red-500/88 via-orange-500/85 to-amber-500/85 dark:from-red-600/88 dark:via-orange-500/85 dark:to-amber-500/82 backdrop-blur-xl backdrop-saturate-150 border border-white/70 dark:border-orange-200/40 shadow-[0_8px_22px_rgba(220,38,38,0.42)] flex items-center justify-center text-white">
              <div className="absolute inset-0 rounded-full bg-gradient-to-b from-white/35 via-transparent to-transparent pointer-events-none" />
              <ActiveIcon className="w-[18px] h-[18px] relative z-10 drop-shadow-xs" />
              {activeTab.badge && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 absolute top-1.5 right-1.5 ring-2 ring-red-600/80 z-10" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Clipped Translucent Red-Orange Frosted Glass Body */}
      <div className="absolute inset-0 [clip-path:url(#bottom-nav-notch-clip)] backdrop-blur-xl backdrop-saturate-150 bg-gradient-to-r from-red-600/76 via-red-500/72 to-orange-500/74 dark:from-red-800/78 dark:via-orange-700/70 dark:to-orange-600/72 transition-colors">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_15%_30%,rgba(239,68,68,0.38),transparent_55%),radial-gradient(ellipse_at_85%_65%,rgba(249,115,22,0.40),transparent_55%)] pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-b from-white/32 via-white/8 to-transparent dark:from-white/16 dark:via-transparent dark:to-transparent pointer-events-none" />
      </div>

      {/* SVG ClipPath Definition & Curved Glass Specular Rim */}
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${navWidth} ${NAV_HEIGHT}`}
        className="pointer-events-none absolute inset-0 w-full h-full overflow-visible drop-shadow-[0_10px_24px_rgba(220,38,38,0.26)] dark:drop-shadow-[0_12px_28px_rgba(0,0,0,0.65)]"
      >
        <defs>
          <clipPath id="bottom-nav-notch-clip" clipPathUnits="userSpaceOnUse">
            <path d={notchPath} />
          </clipPath>
          <linearGradient id="bottom-nav-glass-stroke" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.68)" />
            <stop offset="50%" stopColor="rgba(254,215,170,0.48)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.58)" />
          </linearGradient>
        </defs>
        <path
          d={notchPath}
          fill="none"
          stroke="url(#bottom-nav-glass-stroke)"
          strokeWidth="1.5"
        />
      </svg>

      {/* Interactive Tab Buttons */}
      <div className={`relative z-10 h-full px-4 grid ${gridColsClass} items-stretch`}>
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = currentTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`bottom-nav-${tab.id}`}
              onClick={() => onSelectTab(tab.id)}
              className={`relative flex flex-col items-center cursor-pointer active:scale-95 transition-all duration-150 ${
                isActive
                  ? 'justify-end pb-2 text-white font-bold'
                  : 'justify-center text-white/82 hover:text-white font-medium'
              }`}
            >
              {!isActive && (
                <div className="relative mb-0.5">
                  <Icon className="w-[17px] h-[17px] drop-shadow-2xs" />
                  {tab.badge && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 absolute -top-0.5 -right-0.5 ring-2 ring-red-600/80" />
                  )}
                </div>
              )}
              <span
                className={`leading-tight truncate drop-shadow-2xs ${
                  isFiveTabs ? 'text-[10px] max-w-[58px]' : 'text-[10px] max-w-[68px]'
                }`}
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
