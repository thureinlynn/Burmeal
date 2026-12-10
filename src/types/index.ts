import type { ShopServiceBadgeId } from '../utils/shopServiceBadges';
export type { ShopServiceBadgeId };

export type UserRole = 'CUSTOMER' | 'SHOP_OWNER' | 'ADMIN';

export type ShopApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type MenuType = 'ALL' | 'SPECIAL' | 'WEEKLY' | 'PERMANENT' | 'GROCERY';

export type GroceryStockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatarUrl?: string;
  createdAt: string;
}

export interface Shop {
  id: string;
  ownerId: string;
  ownerEmail?: string;
  name: string;
  bio: string;
  coverImage: string;
  avatarImage: string;
  profileImageUrl?: string;
  status: ShopApprovalStatus;
  cuisineType: string;
  locationArea: string;
  // Detailed Address Fields
  address?: string;
  city?: string;
  region?: string;
  country?: string; // e.g. "Myanmar", "Thailand", "Singapore", "United States", "United Kingdom", "Japan"
  latitude?: number;
  longitude?: number;
  // Contact & Direct ordering links
  facebookUrl?: string;
  website?: string;
  whatsappPhone?: string; // e.g. "95912345678" -> https://wa.me/95912345678
  viberPhone?: string;    // e.g. "viber://chat?number=..."
  lineId?: string;        // e.g. "https://line.me/ti/p/~..." or LINE ID
  phoneNumber?: string;   // e.g. "+95912345678" -> tel:+95912345678
  createdAt: string;
  isOpen?: boolean;
  isPremium?: boolean;
  operatingHours?: string;
  serviceBadges?: ShopServiceBadgeId[];
  itemCount?: number;
  followerCount?: number;
  isFollowed?: boolean;
}

export interface MenuItem {
  id: string;
  shopId: string;
  shopName?: string;
  shopCountry?: string;
  shopRegion?: string;
  shopCity?: string;
  country?: string;
  title: string;
  description: string;
  image: string;
  imageStoragePath?: string;
  price: number;
  category: string;
  menuType: MenuType; // 'SPECIAL' | 'WEEKLY' | 'PERMANENT' | 'GROCERY'
  isVegetarian: boolean;
  isHalal: boolean;
  // Specific availability fields
  specialDate?: string; // YYYY-MM-DD for SPECIAL (One-day menu)
  availableDays?: string[]; // e.g. ['Mon', 'Wed', 'Fri'] for WEEKLY
  // Grocery marketplace fields
  unitLabel?: string; // e.g. "500g pack", "1 bottle", "1 kg"
  stockStatus?: GroceryStockStatus;
  createdAt: string;
  expiresAt?: string;
  isSaved?: boolean;
  saveCount?: number;
  contactLinks?: {
    whatsappPhone?: string;
    viberPhone?: string;
    lineId?: string;
    facebookUrl?: string;
    phoneNumber?: string;
  };
}

export interface DailySpecialPost {
  id: string;
  shopId: string;
  shopName: string;
  shopAvatarImage?: string;
  shopCountry?: string;
  shopRegion?: string;
  shopCity?: string;
  title: string;
  post: string;
  image?: string;
  imageStoragePath?: string;
  createdAt: string;
  expiresAt: string;
}

export interface AuthSession {
  user: User;
  token: string;
}

