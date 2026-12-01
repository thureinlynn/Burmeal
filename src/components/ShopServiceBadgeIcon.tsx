import React from 'react';
import {
  ShoppingCart,
  Truck,
  CalendarCheck,
  Store,
  PackageCheck,
  ChefHat,
  Venus,
  ShoppingBasket,
} from 'lucide-react';
import { ShopServiceBadgeId } from '../utils/shopServiceBadges';

interface ShopServiceBadgeIconProps {
  badgeId: ShopServiceBadgeId;
  className?: string;
}

const BADGE_ICON_MAP: Record<ShopServiceBadgeId, React.ComponentType<{ className?: string }>> = {
  ONLINE_ORDER: ShoppingCart,
  DELIVERY: Truck,
  RESERVATION: CalendarCheck,
  PHYSICAL_SHOP: Store,
  TAKE_OUT: PackageCheck,
  CATERING: ChefHat,
  WOMEN_OPERATE: Venus,
  GROCERY: ShoppingBasket,
};

export const BADGE_ACCENT_MAP: Record<ShopServiceBadgeId, string> = {
  ONLINE_ORDER: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50',
  DELIVERY: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50',
  RESERVATION: 'text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50',
  PHYSICAL_SHOP: 'text-stone-700 dark:text-stone-300 bg-stone-100 dark:bg-stone-800',
  TAKE_OUT: 'text-orange-700 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/50',
  CATERING: 'text-yellow-700 dark:text-yellow-400 bg-yellow-50 dark:bg-yellow-950/50',
  WOMEN_OPERATE: 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50',
  GROCERY: 'text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/50',
};

export const ShopServiceBadgeIcon: React.FC<ShopServiceBadgeIconProps> = ({
  badgeId,
  className = 'w-4 h-4',
}) => {
  const Icon = BADGE_ICON_MAP[badgeId] || Store;
  return <Icon className={className} aria-hidden="true" />;
};
