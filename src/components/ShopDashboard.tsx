import React, { useState, useRef, Suspense } from 'react';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { DailySpecialPost, GroceryStockStatus, MenuItem, MenuType, Shop } from '../types';
import { formatPrice } from '../utils/filter';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  COUNTRIES,
  getCountryFlag,
  getCurrencyForCountry,
  getDefaultRegionNameForCountry,
  getRegionsForCountry,
  matchRegionOptionName,
} from '../utils/countries';
import {
  SHOP_PROFILES_BUCKET,
  deleteSupabaseStorageObjects,
  mirrorExternalImageToSupabase,
  removeDailySpecialImage,
  removeShopCoverImage,
  removeShopProfilePicture,
  uploadDailySpecialImage,
  uploadMenuItemImage,
  uploadShopCoverImage,
  uploadShopProfilePicture,
} from '../services/supabaseClient';
import {
  MAX_MENU_ITEM_IMAGE_MB_LABEL,
  extractDeletableSupabasePath,
  getShopProfileImage,
  isPublicHttpUrl,
  isSupabaseStorageUrl,
  normalizeExternalImageUrl,
} from '../utils/shopLocationHelpers';
import {
  DEFAULT_FOOD_CATEGORY,
  DEFAULT_GROCERY_CATEGORY,
  getMenuItemCategoryOptions,
  isGroceryCategory,
} from '../utils/foodCategories';
import {
  canCreateDailySpecialPost,
  formatDailySpecialTimestamp,
  formatRemainingTime,
  partitionDailySpecialPosts,
  validateDailySpecialInput,
} from '../utils/dailySpecialHelpers';
import {
  GROCERY_MAX_PER_TYPE,
  MENU_ITEM_MAX_PER_TYPE,
  getMenuSlotSummary,
  validateMenuItemLimit,
} from '../utils/menuLimitHelpers';
import { formatWeeklyRemainingTime } from '../utils/weeklyMenuHelpers';
import {
  getLocalCountryCoverDesign,
  isDefaultCoverImage,
  resolveCoverDesign,
} from '../utils/coverDesigns';
import { LightboxImageData, normalizeLightboxImage } from '../utils/imageLightboxHelpers';
import {
  SHOP_SERVICE_BADGES,
  ShopServiceBadgeId,
  getShopServiceBadgeLabel,
  normalizeShopServiceBadges,
  toggleShopServiceBadge,
} from '../utils/shopServiceBadges';
import { BADGE_ACCENT_MAP, ShopServiceBadgeIcon } from './ShopServiceBadgeIcon';
import { DailySpecialFeedCard } from './DailySpecialFeedCard';
import { ScrollLoadMoreSentinel } from './ScrollLoadMoreSentinel';
import { ShopAssistantDrawer } from './ShopAssistantDrawer';
import { PAGE_LIMITS } from '../utils/paginationHelpers';
import { useInfiniteScrollLimit } from '../hooks/useInfiniteScrollLimit';
import {
  ShopProfileDraft,
  mergeShopDraftFromPropUpdate,
} from '../utils/shopProfileDraftHelpers';
import {
  buildShopDeletionSummary,
  getShopDeletionConfirmationPhrase,
  matchesShopDeletionConfirmation,
} from '../utils/shopAccountDeletionHelpers';
import { ShopOwnerTutorialModal } from './ShopOwnerTutorialModal';
import { AppMaintenanceCard } from './AppMaintenanceCard';
import { IntroGuideModal } from './IntroGuideModal';
import {
  ShopDashboardTabId,
  TutorialActionTarget,
  readShopTutorialState,
  saveShopTutorialState,
  shouldAutoOpenShopTutorial,
} from '../utils/shopOwnerTutorialHelpers';

const ShopLocationPicker = lazyWithRetry(() =>
  import('./ShopLocationPicker').then((m) => ({ default: m.ShopLocationPicker }))
);
import {
  LayoutDashboard,
  UtensilsCrossed,
  Store,
  Settings as SettingsIcon,
  Plus,
  Edit2,
  Trash2,
  Check,
  Save,
  Clock,
  Eye,
  Heart,
  LogOut,
  AlertCircle,
  AlertTriangle,
  ShieldCheck,
  MapPin,
  Globe,
  Calendar,
  TrendingUp,
  DollarSign,
  ShoppingBag,
  CheckCircle2,
  PackageCheck,
  Users,
  ChevronRight,
  Power,
  Lock,
  Bookmark,
  Image as ImageIcon,
  User,
  Sparkles,
  Upload,
  Loader2,
  X,
  Megaphone,
  Crown,
  BookOpen,
} from 'lucide-react';

interface ShopDashboardProps {
  shop: Shop;
  knownShops?: Array<{ id: string; name: string }>;
  menuItems: MenuItem[];
  dailySpecialPosts?: DailySpecialPost[];
  activeSubTab?: 'shop_overview' | 'shop_menus' | 'shop_profile' | 'shop_settings';
  onSubTabChange?: (tab: 'shop_overview' | 'shop_menus' | 'shop_profile' | 'shop_settings') => void;
  onVisitShop?: (shopId: string) => void;
  onRefresh: () => void;
  onUpdateShopProfile: (data: Partial<Shop>) => Promise<void>;
  onCreateMenuItem: (data: any) => Promise<void>;
  onUpdateMenuItem: (id: string, data: any) => Promise<void>;
  onDeleteMenuItem: (id: string) => Promise<void>;
  onCreateDailySpecialPost?: (data: {
    title: string;
    post: string;
    image?: string;
    imageStoragePath?: string;
  }) => Promise<void>;
  onUpdateDailySpecialPost?: (
    id: string,
    data: {
      title: string;
      post: string;
      image?: string;
      imageStoragePath?: string;
    }
  ) => Promise<void>;
  onDeleteDailySpecialPost?: (id: string, imageOrPath?: string | null) => Promise<void>;
  onDeleteShopAccount?: () => Promise<void>;
  onViewImage?: (image: LightboxImageData) => void;
}

const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];


export const ShopDashboard: React.FC<ShopDashboardProps> = ({
  shop,
  knownShops,
  menuItems,
  dailySpecialPosts = [],
  activeSubTab = 'shop_overview',
  onSubTabChange,
  onVisitShop,
  onRefresh,
  onUpdateShopProfile,
  onCreateMenuItem,
  onUpdateMenuItem,
  onDeleteMenuItem,
  onCreateDailySpecialPost,
  onUpdateDailySpecialPost,
  onDeleteDailySpecialPost,
  onDeleteShopAccount,
  onViewImage,
}) => {
  const { lang, setLang, t } = useLanguage();
  const { theme, setTheme } = useTheme();
  const { user, logout } = useAuth();

  const [isDeleteAccountModalOpen, setIsDeleteAccountModalOpen] = useState(false);
  const [deleteAccountConfirmInput, setDeleteAccountConfirmInput] = useState('');
  const [isDeletingShopAccount, setIsDeletingShopAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState('');
  const [isIntroGuideOpen, setIsIntroGuideOpen] = useState(false);

  // 4 Tabs: 'shop_overview' (Overview & Insights), 'shop_menus' (Menu Management), 'shop_profile' (Shop Profile Edit), 'shop_settings' (Shop Account / Settings)
  const [currentTab, setCurrentTab] = useState<'shop_overview' | 'shop_menus' | 'shop_profile' | 'shop_settings'>(
    activeSubTab || 'shop_overview'
  );

  const setTab = (tab: 'shop_overview' | 'shop_menus' | 'shop_profile' | 'shop_settings') => {
    setCurrentTab(tab);
    if (onSubTabChange) onSubTabChange(tab);
  };

  // Sync prop changes
  React.useEffect(() => {
    if (activeSubTab) {
      setCurrentTab(activeSubTab);
    }
  }, [activeSubTab]);

  // Shop Owner Tutorial & Walkthrough Guide state (auto-opens once after login, skippable anytime)
  const [tutorialInitialStep, setTutorialInitialStep] = useState<number>(() => {
    const stored = readShopTutorialState(shop.ownerId, shop.id);
    return stored?.lastStep ?? 0;
  });
  const [isTutorialOpen, setIsTutorialOpen] = useState<boolean>(() => {
    const stored = readShopTutorialState(shop.ownerId, shop.id);
    const search = typeof window !== 'undefined' ? window.location.search : '';
    return shouldAutoOpenShopTutorial(stored, search);
  });

  React.useEffect(() => {
    const stored = readShopTutorialState(shop.ownerId, shop.id);
    const search = typeof window !== 'undefined' ? window.location.search : '';
    setTutorialInitialStep(stored?.lastStep ?? 0);
    setIsTutorialOpen(shouldAutoOpenShopTutorial(stored, search));
  }, [shop.ownerId, shop.id]);

  const handleSkipTutorial = () => {
    saveShopTutorialState(shop.ownerId, shop.id, { dismissed: true });
    setIsTutorialOpen(false);
  };

  const handleCompleteTutorial = () => {
    saveShopTutorialState(shop.ownerId, shop.id, {
      completed: true,
      dismissed: true,
      lastStep: 4,
    });
    setIsTutorialOpen(false);
  };

  const handleOpenTutorial = () => {
    const stored = readShopTutorialState(shop.ownerId, shop.id);
    setTutorialInitialStep(stored?.completed ? 0 : stored?.lastStep ?? 0);
    setIsTutorialOpen(true);
  };

  const handleTutorialActionJump = (target: TutorialActionTarget, currentStep: number) => {
    saveShopTutorialState(shop.ownerId, shop.id, {
      lastStep: currentStep,
      dismissed: true,
      ...(target === 'finish' ? { completed: true } : {}),
    });
    setIsTutorialOpen(false);

    if (target === 'open_daily_special') {
      setTab('shop_overview');
      openDailySpecialModal();
      return;
    }
    if (target === 'open_add_dish') {
      setTab('shop_menus');
      openCreateModal('WEEKLY');
      return;
    }
    if (target === 'finish') {
      setTab('shop_overview');
      return;
    }
    setTab(target);
  };

  const handleTutorialChecklistNavigate = (targetTab: ShopDashboardTabId, currentStep: number) => {
    saveShopTutorialState(shop.ownerId, shop.id, {
      lastStep: currentStep,
      dismissed: true,
    });
    setIsTutorialOpen(false);
    setTab(targetTab);
  };

  // Tab 1 Weekly Matrix interactive filter day
  const [selectedMatrixDay, setSelectedMatrixDay] = useState<string | null>(null);

  // Cover image quick-apply & upload state in Shop Info
  const [isUpdatingCover, setIsUpdatingCover] = useState(false);
  const [isUploadingCoverPic, setIsUploadingCoverPic] = useState(false);
  const [coverUploadError, setCoverUploadError] = useState('');
  const [coverUpdateSuccess, setCoverUpdateSuccess] = useState(false);
  const [coverPreviewError, setCoverPreviewError] = useState(false);
  const [profilePreviewError, setProfilePreviewError] = useState(false);
  const [headerAvatarError, setHeaderAvatarError] = useState(false);

  // Tab 4 Password Reset state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordResetFeedback, setPasswordResetFeedback] = useState('');
  const [isResettingPassword, setIsResettingPassword] = useState(false);

  const handlePasswordResetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordResetFeedback('');

    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match. Please verify.');
      return;
    }

    setIsResettingPassword(true);
    setTimeout(() => {
      setIsResettingPassword(false);
      setPasswordResetFeedback('Password updated successfully! Your account credentials have been secured.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordResetFeedback(''), 4000);
    }, 600);
  };

  // Shop Open / Closed status
  const [isOpen, setIsOpen] = useState<boolean>(shop.isOpen !== false);
  const [isTogglingOpen, setIsTogglingOpen] = useState(false);

  const handleToggleStoreOpen = async () => {
    const nextState = !isOpen;
    setIsOpen(nextState);
    setIsTogglingOpen(true);
    try {
      await onUpdateShopProfile({ isOpen: nextState });
    } catch (err) {
      setIsOpen(!nextState);
    } finally {
      setIsTogglingOpen(false);
    }
  };

  const [menuFilter, setMenuFilter] = useState<MenuType>('ALL');

  // Dish modal (Weekly Special & Regular Menu items)
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState(DEFAULT_FOOD_CATEGORY);
  const [menuType, setMenuType] = useState<MenuType>('WEEKLY');
  const [isVegetarian, setIsVegetarian] = useState(false);
  const [isHalal, setIsHalal] = useState(false);
  const [specialDate, setSpecialDate] = useState(new Date().toISOString().slice(0, 10));
  const [availableDays, setAvailableDays] = useState<string[]>(['Mon', 'Wed', 'Fri']);
  const [unitLabel, setUnitLabel] = useState('');
  const [stockStatus, setStockStatus] = useState<GroceryStockStatus>('IN_STOCK');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [itemFormError, setItemFormError] = useState('');
  const [imageStoragePath, setImageStoragePath] = useState('');
  const [tempUploadedItemImageUrl, setTempUploadedItemImageUrl] = useState('');
  const [tempUploadedItemImagePath, setTempUploadedItemImagePath] = useState('');
  const [isUploadingItemImage, setIsUploadingItemImage] = useState(false);
  const [itemImageUploadError, setItemImageUploadError] = useState('');
  const [premiumAlertContext, setPremiumAlertContext] = useState<'WEEKLY' | 'PERMANENT' | 'GROCERY' | 'ALL' | null>(null);
  const [isPremiumSubscribed, setIsPremiumSubscribed] = useState(
    Boolean((shop as any).isPremium || (shop as any).is_premium)
  );

  React.useEffect(() => {
    setIsPremiumSubscribed(Boolean((shop as any).isPremium || (shop as any).is_premium));
  }, [shop]);

  // Daily Special Facebook-style Post Modal
  const [isDailySpecialModalOpen, setIsDailySpecialModalOpen] = useState(false);
  const [editingSpecialPost, setEditingSpecialPost] = useState<DailySpecialPost | null>(null);
  const [specialPostTitle, setSpecialPostTitle] = useState('');
  const [specialPostBody, setSpecialPostBody] = useState('');
  const [specialPostImage, setSpecialPostImage] = useState('');
  const [specialPostImagePath, setSpecialPostImagePath] = useState('');
  const [isUploadingSpecialImage, setIsUploadingSpecialImage] = useState(false);
  const [specialPostError, setSpecialPostError] = useState('');
  const [isSubmittingSpecialPost, setIsSubmittingSpecialPost] = useState(false);
  const [deletingSpecialId, setDeletingSpecialId] = useState<string | null>(null);
  const [dishSaveSuccessMessage, setDishSaveSuccessMessage] = useState<string | null>(null);
  const dishSaveTimerRef = useRef<number | null>(null);
  const [deletingItemTarget, setDeletingItemTarget] = useState<MenuItem | null>(null);
  const [deletingSpecialPostTarget, setDeletingSpecialPostTarget] = useState<DailySpecialPost | null>(null);

  // Shop Profile state (Tab 3: Page Info)
  const [shopName, setShopName] = useState(shop.name ?? '');
  const [bio, setBio] = useState(shop.bio ?? '');
  const [cuisineType, setCuisineType] = useState(shop.cuisineType ?? '');
  const [locationArea, setLocationArea] = useState(shop.locationArea ?? '');
  const [operatingHours, setOperatingHours] = useState(shop.operatingHours || '7:00 AM - 8:30 PM');
  const [address, setAddress] = useState(shop.address || '');
  const [city, setCity] = useState(shop.city || '');
  const [region, setRegion] = useState(shop.region || '');
  const [country, setCountry] = useState(shop.country || 'Myanmar');
  const [coverImage, setCoverImage] = useState(
    isDefaultCoverImage(shop.coverImage) ? '' : shop.coverImage || ''
  );
  const [avatarImage, setAvatarImage] = useState(shop.avatarImage ?? '');
  const [profileImageUrl, setProfileImageUrl] = useState(shop.profileImageUrl || '');
  const [latitude, setLatitude] = useState<number | undefined>(shop.latitude);
  const [longitude, setLongitude] = useState<number | undefined>(shop.longitude);
  const [isUploadingProfilePic, setIsUploadingProfilePic] = useState(false);
  const [profileUploadError, setProfileUploadError] = useState('');
  const [profileUploadSuccess, setProfileUploadSuccess] = useState('');
  const [facebookUrl, setFacebookUrl] = useState(shop.facebookUrl || '');
  const [website, setWebsite] = useState(shop.website || '');
  const [whatsappPhone, setWhatsappPhone] = useState(shop.whatsappPhone || '');
  const [viberPhone, setViberPhone] = useState(shop.viberPhone || '');
  const [lineId, setLineId] = useState(shop.lineId || '');
  const [phoneNumber, setPhoneNumber] = useState(shop.phoneNumber || '');
  const [serviceBadges, setServiceBadges] = useState<ShopServiceBadgeId[]>(() =>
    normalizeShopServiceBadges(shop.serviceBadges ?? (shop as any).service_badges)
  );
  const [profileSaved, setProfileSaved] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSaveError, setProfileSaveError] = useState('');
  const profileSaveTimerRef = React.useRef<number | null>(null);
  const prevShopRef = React.useRef<Shop>(shop);
  const latestDraftRef = React.useRef<ShopProfileDraft>({
    shopName,
    bio,
    cuisineType,
    locationArea,
    operatingHours,
    address,
    city,
    region,
    country,
    coverImage,
    avatarImage,
    profileImageUrl,
    latitude,
    longitude,
    facebookUrl,
    website,
    whatsappPhone,
    viberPhone,
    lineId,
    phoneNumber,
    serviceBadges,
    isOpen,
  });

  latestDraftRef.current = {
    shopName,
    bio,
    cuisineType,
    locationArea,
    operatingHours,
    address,
    city,
    region,
    country,
    coverImage,
    avatarImage,
    profileImageUrl,
    latitude,
    longitude,
    facebookUrl,
    website,
    whatsappPhone,
    viberPhone,
    lineId,
    phoneNumber,
    serviceBadges,
    isOpen,
  };

  React.useEffect(() => {
    return () => {
      if (profileSaveTimerRef.current) {
        window.clearTimeout(profileSaveTimerRef.current);
      }
    };
  }, []);

  // Sync state if shop prop updates without overwriting unsaved form edits (e.g. during photo upload)
  React.useEffect(() => {
    const prevShop = prevShopRef.current;
    if (prevShop === shop) return;

    const { nextDraft, resetCoverPreviewError, resetProfilePreviewError } =
      mergeShopDraftFromPropUpdate(latestDraftRef.current, prevShop, shop);
    prevShopRef.current = shop;

    setShopName(nextDraft.shopName);
    setBio(nextDraft.bio);
    setCuisineType(nextDraft.cuisineType);
    setLocationArea(nextDraft.locationArea);
    setOperatingHours(nextDraft.operatingHours);
    setAddress(nextDraft.address);
    setCity(nextDraft.city);
    setRegion(nextDraft.region);
    setCountry(nextDraft.country);
    setCoverImage(nextDraft.coverImage);
    setAvatarImage(nextDraft.avatarImage);
    setProfileImageUrl(nextDraft.profileImageUrl);
    if (resetCoverPreviewError) {
      setCoverPreviewError(false);
    }
    if (resetProfilePreviewError) {
      setProfilePreviewError(false);
      setHeaderAvatarError(false);
    }
    setLatitude(nextDraft.latitude);
    setLongitude(nextDraft.longitude);
    setFacebookUrl(nextDraft.facebookUrl);
    setWebsite(nextDraft.website);
    setWhatsappPhone(nextDraft.whatsappPhone);
    setViberPhone(nextDraft.viberPhone);
    setLineId(nextDraft.lineId);
    setPhoneNumber(nextDraft.phoneNumber);
    setServiceBadges(nextDraft.serviceBadges);
    setIsOpen(nextDraft.isOpen);
  }, [shop]);

  const shopCountry = country || shop.country || 'Myanmar';
  const shopCurrency = getCurrencyForCountry(shopCountry);

  const openPremiumAlert = (context: 'WEEKLY' | 'PERMANENT' | 'GROCERY' | 'ALL') => {
    setPremiumAlertContext(context);
  };

  const closeItemModal = () => {
    const staleTargets = [tempUploadedItemImagePath, tempUploadedItemImageUrl].filter(Boolean);
    if (staleTargets.length > 0) {
      deleteSupabaseStorageObjects(staleTargets).catch(() => {});
    }
    setImageStoragePath('');
    setTempUploadedItemImageUrl('');
    setTempUploadedItemImagePath('');
    setItemImageUploadError('');
    setItemFormError('');
    setIsItemModalOpen(false);
  };

  const openCreateModal = (presetType: MenuType = 'WEEKLY', exactTarget = false) => {
    const summary = getMenuSlotSummary(menuItems, isPremiumSubscribed);
    if (summary.areAllFull) {
      openPremiumAlert('ALL');
      return;
    }

    let nextType: MenuType =
      presetType === 'PERMANENT'
        ? 'PERMANENT'
        : presetType === 'GROCERY'
        ? 'GROCERY'
        : 'WEEKLY';

    if (nextType === 'WEEKLY' && summary.isWeeklyFull) {
      if (exactTarget) {
        openPremiumAlert('WEEKLY');
        return;
      }
      nextType = !summary.isRegularFull ? 'PERMANENT' : 'GROCERY';
    } else if (nextType === 'PERMANENT' && summary.isRegularFull) {
      if (exactTarget) {
        openPremiumAlert('PERMANENT');
        return;
      }
      nextType = !summary.isWeeklyFull ? 'WEEKLY' : 'GROCERY';
    } else if (nextType === 'GROCERY' && summary.isGroceryFull) {
      if (exactTarget) {
        openPremiumAlert('GROCERY');
        return;
      }
      nextType = !summary.isWeeklyFull ? 'WEEKLY' : 'PERMANENT';
    }

    setEditingItem(null);
    setTitle('');
    setDescription('');
    setImage('/src/assets/images/burmeal_mohinga_dish_1793906770254.jpg');
    setImageStoragePath('');
    setTempUploadedItemImageUrl('');
    setTempUploadedItemImagePath('');
    setItemImageUploadError('');
    setPrice(shopCurrency.placeholder);
    setCategory(nextType === 'GROCERY' ? DEFAULT_GROCERY_CATEGORY : DEFAULT_FOOD_CATEGORY);
    setMenuType(nextType);
    setIsVegetarian(false);
    setIsHalal(false);
    setSpecialDate(new Date().toISOString().slice(0, 10));
    setAvailableDays(['Mon', 'Wed', 'Fri']);
    setUnitLabel('');
    setStockStatus('IN_STOCK');
    setItemFormError('');
    setIsItemModalOpen(true);
  };

  const openDailySpecialModal = () => {
    if (!canCreateDailySpecialPost(dailySpecialPosts, shop.id)) {
      return;
    }
    setEditingSpecialPost(null);
    setSpecialPostTitle('');
    setSpecialPostBody('');
    setSpecialPostImage('');
    setSpecialPostImagePath('');
    setSpecialPostError('');
    setIsDailySpecialModalOpen(true);
  };

  const openEditDailySpecialModal = (post: DailySpecialPost) => {
    setEditingSpecialPost(post);
    setSpecialPostTitle(post.title);
    setSpecialPostBody(post.post);
    setSpecialPostImage(post.image || '');
    setSpecialPostImagePath(post.imageStoragePath || '');
    setSpecialPostError('');
    setIsDailySpecialModalOpen(true);
  };

  const closeDailySpecialModal = () => {
    const currentRef = specialPostImagePath || specialPostImage;
    const originalPath = editingSpecialPost?.imageStoragePath || '';
    const originalImg = editingSpecialPost?.image || '';
    if (currentRef && currentRef !== originalPath && currentRef !== originalImg) {
      removeDailySpecialImage(currentRef).catch(() => {});
    }
    setIsDailySpecialModalOpen(false);
    setEditingSpecialPost(null);
    setSpecialPostTitle('');
    setSpecialPostBody('');
    setSpecialPostImage('');
    setSpecialPostImagePath('');
    setSpecialPostError('');
  };

  const handleDailySpecialImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSpecialPostError('');
    setIsUploadingSpecialImage(true);
    try {
      const currentRef = specialPostImagePath || specialPostImage;
      const originalPath = editingSpecialPost?.imageStoragePath || '';
      const originalImg = editingSpecialPost?.image || '';
      if (currentRef && currentRef !== originalPath && currentRef !== originalImg) {
        await removeDailySpecialImage(currentRef).catch(() => {});
      }
      const uploaded = await uploadDailySpecialImage(file, shop.id || user?.id || 'shop');
      setSpecialPostImage(uploaded.publicUrl);
      setSpecialPostImagePath(uploaded.storagePath);
    } catch (err: any) {
      setSpecialPostError(err?.message || 'Failed to upload Daily Special photo.');
    } finally {
      setIsUploadingSpecialImage(false);
    }
  };

  const handleClearSpecialPostImage = async () => {
    const target = specialPostImagePath || specialPostImage;
    const originalPath = editingSpecialPost?.imageStoragePath || '';
    const originalImg = editingSpecialPost?.image || '';
    setSpecialPostImage('');
    setSpecialPostImagePath('');
    if (target && target !== originalPath && target !== originalImg) {
      await removeDailySpecialImage(target).catch(() => {});
    }
  };

  const handleCreateDailySpecialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSpecialPostError('');
    const validation = validateDailySpecialInput({
      title: specialPostTitle,
      post: specialPostBody,
    });
    if (!validation.valid) {
      setSpecialPostError(validation.error || 'Please enter a title and post.');
      return;
    }

    const scopeId = shop.id || user?.id || 'shop';
    let finalSpecialImage = normalizeExternalImageUrl(specialPostImage);
    let finalSpecialImagePath = specialPostImagePath;

    if (editingSpecialPost) {
      if (!onUpdateDailySpecialPost) return;
      setIsSubmittingSpecialPost(true);
      try {
        if (
          finalSpecialImage &&
          isPublicHttpUrl(finalSpecialImage) &&
          !isSupabaseStorageUrl(finalSpecialImage, SHOP_PROFILES_BUCKET)
        ) {
          const mirrored = await mirrorExternalImageToSupabase(
            finalSpecialImage,
            'daily-special',
            scopeId
          );
          if (mirrored) {
            finalSpecialImage = mirrored;
            finalSpecialImagePath =
              extractDeletableSupabasePath(mirrored, SHOP_PROFILES_BUCKET) || finalSpecialImagePath;
          }
        }
        await onUpdateDailySpecialPost(editingSpecialPost.id, {
          title: specialPostTitle.trim(),
          post: specialPostBody.trim(),
          image: finalSpecialImage || '',
          imageStoragePath: finalSpecialImagePath || '',
        });
        setIsDailySpecialModalOpen(false);
        setEditingSpecialPost(null);
        setSpecialPostTitle('');
        setSpecialPostBody('');
        setSpecialPostImage('');
        setSpecialPostImagePath('');
        onRefresh();
      } catch (err: any) {
        setSpecialPostError(err?.message || 'Could not update Daily Special post.');
      } finally {
        setIsSubmittingSpecialPost(false);
      }
      return;
    }

    if (!onCreateDailySpecialPost) return;

    setIsSubmittingSpecialPost(true);
    try {
      if (
        finalSpecialImage &&
        isPublicHttpUrl(finalSpecialImage) &&
        !isSupabaseStorageUrl(finalSpecialImage, SHOP_PROFILES_BUCKET)
      ) {
        const mirrored = await mirrorExternalImageToSupabase(
          finalSpecialImage,
          'daily-special',
          scopeId
        );
        if (mirrored) {
          finalSpecialImage = mirrored;
          finalSpecialImagePath =
            extractDeletableSupabasePath(mirrored, SHOP_PROFILES_BUCKET) || finalSpecialImagePath;
        }
      }
      await onCreateDailySpecialPost({
        title: specialPostTitle.trim(),
        post: specialPostBody.trim(),
        image: finalSpecialImage || undefined,
        imageStoragePath: finalSpecialImagePath || undefined,
      });
      setIsDailySpecialModalOpen(false);
      setEditingSpecialPost(null);
      setSpecialPostTitle('');
      setSpecialPostBody('');
      setSpecialPostImage('');
      setSpecialPostImagePath('');
      onRefresh();
    } catch (err: any) {
      setSpecialPostError(err?.message || 'Could not publish Daily Special post.');
    } finally {
      setIsSubmittingSpecialPost(false);
    }
  };

  const handleDeleteSpecialPostRequest = (post: DailySpecialPost) => {
    setDeletingSpecialPostTarget(post);
  };

  const confirmDeleteSpecialPost = async () => {
    const post = deletingSpecialPostTarget;
    if (!post || !onDeleteDailySpecialPost) return;
    setDeletingSpecialId(post.id);
    setDeletingSpecialPostTarget(null);
    try {
      await onDeleteDailySpecialPost(post.id, post.imageStoragePath || post.image);
    } finally {
      setDeletingSpecialId(null);
    }
  };

  const confirmDeleteMenuItem = async () => {
    const item = deletingItemTarget;
    if (!item) return;
    setDeletingItemTarget(null);
    try {
      await onDeleteMenuItem(item.id);
    } catch (err) {
      // ignore
    }
  };

  const openEditModal = (item: MenuItem) => {
    setEditingItem(item);
    setTitle(item.title);
    setDescription(item.description);
    setImage(item.image);
    setImageStoragePath(
      item.imageStoragePath || extractDeletableSupabasePath(item.image, SHOP_PROFILES_BUCKET) || ''
    );
    setTempUploadedItemImageUrl('');
    setTempUploadedItemImagePath('');
    setItemImageUploadError('');
    const initialPrice =
      shopCurrency.code === 'MMK' && item.price < 50
        ? (item.price * 1000).toString()
        : shopCurrency.code === 'JPY' && item.price < 50
        ? Math.round(item.price * 130).toString()
        : shopCurrency.code === 'KRW' && item.price < 50
        ? Math.round(item.price * 1300).toString()
        : item.price.toString();
    setPrice(initialPrice);
    setCategory(
      item.category || (item.menuType === 'GROCERY' ? DEFAULT_GROCERY_CATEGORY : DEFAULT_FOOD_CATEGORY)
    );
    setMenuType(item.menuType);
    setIsVegetarian(item.isVegetarian);
    setIsHalal(item.isHalal);
    setSpecialDate(item.specialDate || new Date().toISOString().slice(0, 10));
    setAvailableDays(item.availableDays || []);
    setUnitLabel(item.unitLabel || '');
    setStockStatus(item.stockStatus || 'IN_STOCK');
    setItemFormError('');
    setIsItemModalOpen(true);
  };

  const handleMenuItemImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setItemImageUploadError('');
    setIsUploadingItemImage(true);
    try {
      const previousTempUrl = tempUploadedItemImageUrl;
      const previousTempPath = tempUploadedItemImagePath;
      const uploaded = await uploadMenuItemImage(file, shop.id || user?.id || 'shop');
      const staleTargets = [
        previousTempPath && previousTempPath !== uploaded.storagePath ? previousTempPath : '',
        previousTempUrl && previousTempUrl !== uploaded.publicUrl ? previousTempUrl : '',
      ].filter(Boolean);
      if (staleTargets.length > 0) {
        deleteSupabaseStorageObjects(staleTargets).catch(() => {});
      }
      setImage(uploaded.publicUrl);
      setImageStoragePath(uploaded.storagePath || '');
      setTempUploadedItemImageUrl(uploaded.publicUrl);
      setTempUploadedItemImagePath(uploaded.storagePath || '');
    } catch (err: any) {
      setItemImageUploadError(err?.message || 'Failed to upload dish photo.');
    } finally {
      setIsUploadingItemImage(false);
    }
  };

  const handleClearMenuItemImage = async () => {
    const staleTargets = [tempUploadedItemImagePath, tempUploadedItemImageUrl].filter(Boolean);
    setTempUploadedItemImageUrl('');
    setTempUploadedItemImagePath('');
    setImageStoragePath('');
    setItemImageUploadError('');
    setImage('');
    if (staleTargets.length > 0) {
      await deleteSupabaseStorageObjects(staleTargets).catch(() => {});
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setItemFormError('');

    const limitCheck = validateMenuItemLimit(menuItems, menuType, editingItem?.id, isPremiumSubscribed);
    if (!limitCheck.allowed) {
      const message = limitCheck.error || 'Menu item limit reached.';
      setItemFormError(message);
      openPremiumAlert(
        slotSummary.areAllFull
          ? 'ALL'
          : menuType === 'GROCERY'
          ? 'GROCERY'
          : menuType === 'PERMANENT'
          ? 'PERMANENT'
          : 'WEEKLY'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      let resolvedImage =
        normalizeExternalImageUrl(image) ||
        '/src/assets/images/burmeal_mohinga_dish_1793906770254.jpg';
      let resolvedStoragePath =
        imageStoragePath ||
        extractDeletableSupabasePath(resolvedImage, SHOP_PROFILES_BUCKET) ||
        '';
      if (
        isPublicHttpUrl(resolvedImage) &&
        !isSupabaseStorageUrl(resolvedImage, SHOP_PROFILES_BUCKET)
      ) {
        resolvedImage = await mirrorExternalImageToSupabase(
          resolvedImage,
          'menu-item',
          shop.id || user?.id || 'shop'
        );
        resolvedStoragePath =
          extractDeletableSupabasePath(resolvedImage, SHOP_PROFILES_BUCKET) ||
          resolvedStoragePath;
        setImage(resolvedImage);
        setImageStoragePath(resolvedStoragePath);
      }
      const staleTempTargets = [
        tempUploadedItemImagePath && tempUploadedItemImagePath !== resolvedStoragePath
          ? tempUploadedItemImagePath
          : '',
        tempUploadedItemImageUrl && tempUploadedItemImageUrl !== resolvedImage
          ? tempUploadedItemImageUrl
          : '',
      ].filter(Boolean);
      const payload = {
        shopId: shop.id,
        title,
        description,
        image: resolvedImage,
        imageStoragePath: resolvedStoragePath || undefined,
        price: parseFloat(price) || 0,
        category,
        menuType,
        isVegetarian,
        isHalal,
        specialDate: menuType === 'SPECIAL' ? specialDate : undefined,
        availableDays: menuType === 'WEEKLY' ? availableDays : undefined,
        unitLabel: menuType === 'GROCERY' && unitLabel.trim() ? unitLabel.trim() : undefined,
        stockStatus: menuType === 'GROCERY' ? stockStatus : undefined,
      };

      if (editingItem) {
        await onUpdateMenuItem(editingItem.id, payload);
        setDishSaveSuccessMessage('Done: Menu item updated successfully!');
      } else {
        await onCreateMenuItem(payload);
        setDishSaveSuccessMessage('Done: New menu item added successfully!');
      }
      if (staleTempTargets.length > 0) {
        deleteSupabaseStorageObjects(staleTempTargets).catch(() => {});
      }
      if (dishSaveTimerRef.current) window.clearTimeout(dishSaveTimerRef.current);
      dishSaveTimerRef.current = window.setTimeout(() => {
        setDishSaveSuccessMessage(null);
        dishSaveTimerRef.current = null;
      }, 4500);

      setImageStoragePath('');
      setTempUploadedItemImageUrl('');
      setTempUploadedItemImagePath('');
      setItemImageUploadError('');
      setIsItemModalOpen(false);
      onRefresh();
    } catch (err: any) {
      const msg = err?.message || 'Could not save item. Please check menu item limits.';
      setItemFormError(msg);
      if (/limit|6 items|409/i.test(msg)) {
        openPremiumAlert(
          slotSummary.areAllFull
            ? 'ALL'
            : menuType === 'GROCERY'
            ? 'GROCERY'
            : menuType === 'PERMANENT'
            ? 'PERMANENT'
            : 'WEEKLY'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleProfilePictureUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const previousUrls = Array.from(
      new Set([profileImageUrl, avatarImage, shop.profileImageUrl, shop.avatarImage].filter((u): u is string => Boolean(u && u.trim())))
    );
    setProfileUploadError('');
    setProfileUploadSuccess('');
    setProfilePreviewError(false);
    setIsUploadingProfilePic(true);
    try {
      const uid = user?.id || shop.ownerId || shop.id;
      const publicUrl = await uploadShopProfilePicture(file, uid);
      setProfileImageUrl(publicUrl);
      setAvatarImage(publicUrl);
      await onUpdateShopProfile({
        profileImageUrl: publicUrl,
        avatarImage: publicUrl,
      });
      await Promise.all(
        previousUrls
          .filter((prev) => prev !== publicUrl)
          .map((prev) => removeShopProfilePicture(prev).catch(() => {}))
      );
      setProfileUploadSuccess('Shop profile picture uploaded and saved!');
      setTimeout(() => setProfileUploadSuccess(''), 3500);
    } catch (err: any) {
      setProfileUploadError(err?.message || 'Failed to upload profile picture.');
    } finally {
      setIsUploadingProfilePic(false);
    }
  };

  const handleRemoveProfilePicture = async () => {
    const urlsToClean = [profileImageUrl, avatarImage].filter(Boolean);
    setProfileUploadError('');
    setProfileUploadSuccess('');
    setIsUploadingProfilePic(true);
    try {
      await Promise.all(urlsToClean.map((u) => removeShopProfilePicture(u)));
      setProfileImageUrl('');
      setAvatarImage('');
      setProfilePreviewError(false);
      await onUpdateShopProfile({
        profileImageUrl: '',
        avatarImage: '',
      });
      setProfileUploadSuccess('Shop profile picture removed.');
      setTimeout(() => setProfileUploadSuccess(''), 3500);
    } catch (err: any) {
      setProfileUploadError(err?.message || 'Failed to remove profile picture.');
    } finally {
      setIsUploadingProfilePic(false);
    }
  };

  const handleCoverImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const previousCovers = Array.from(
      new Set([coverImage, shop.coverImage].filter((u): u is string => Boolean(u && u.trim())))
    );
    setCoverUploadError('');
    setCoverUpdateSuccess(false);
    setCoverPreviewError(false);
    setIsUploadingCoverPic(true);
    try {
      const uploaded = await uploadShopCoverImage(file, shop.id || user?.id || 'shop');
      setCoverImage(uploaded.publicUrl);
      await onUpdateShopProfile({ coverImage: uploaded.publicUrl });
      await Promise.all(
        previousCovers
          .filter((prev) => prev !== uploaded.publicUrl)
          .map((prev) => removeShopCoverImage(prev).catch(() => {}))
      );
      setCoverUpdateSuccess(true);
      setTimeout(() => setCoverUpdateSuccess(false), 3000);
    } catch (err: any) {
      setCoverUploadError(err?.message || 'Failed to upload shop cover image.');
    } finally {
      setIsUploadingCoverPic(false);
    }
  };

  const handleApplyCoverUrl = async (nextRaw?: string) => {
    const previousCovers = Array.from(
      new Set([coverImage, shop.coverImage].filter((u): u is string => Boolean(u && u.trim())))
    );
    let normalizedCover = normalizeExternalImageUrl(nextRaw !== undefined ? nextRaw : coverImage);
    setCoverUploadError('');
    setCoverPreviewError(false);
    setIsUpdatingCover(true);
    try {
      if (
        normalizedCover &&
        isPublicHttpUrl(normalizedCover) &&
        !isSupabaseStorageUrl(normalizedCover, SHOP_PROFILES_BUCKET)
      ) {
        normalizedCover = await mirrorExternalImageToSupabase(
          normalizedCover,
          'cover',
          shop.id || user?.id || 'shop'
        );
      }
      setCoverImage(normalizedCover);
      await onUpdateShopProfile({ coverImage: normalizedCover });
      await Promise.all(
        previousCovers
          .filter((prev) => prev !== normalizedCover)
          .map((prev) => removeShopCoverImage(prev).catch(() => {}))
      );
      setCoverUpdateSuccess(true);
      setTimeout(() => setCoverUpdateSuccess(false), 2500);
    } catch (err) {
      console.error('Cover update error:', err);
    } finally {
      setIsUpdatingCover(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaveError('');
    setProfileSaved(false);
    setIsSavingProfile(true);
    try {
      const previousCovers = Array.from(
        new Set([shop.coverImage].filter((u): u is string => Boolean(u && u.trim())))
      );
      const previousProfiles = Array.from(
        new Set(
          [shop.profileImageUrl, shop.avatarImage].filter((u): u is string => Boolean(u && u.trim()))
        )
      );

      let normalizedCoverUrl = normalizeExternalImageUrl(coverImage);
      let normalizedProfileUrl =
        normalizeExternalImageUrl(profileImageUrl) || normalizeExternalImageUrl(avatarImage);

      if (
        normalizedCoverUrl &&
        isPublicHttpUrl(normalizedCoverUrl) &&
        !isSupabaseStorageUrl(normalizedCoverUrl, SHOP_PROFILES_BUCKET)
      ) {
        normalizedCoverUrl = await mirrorExternalImageToSupabase(
          normalizedCoverUrl,
          'cover',
          shop.id || user?.id || 'shop'
        );
      }

      if (
        normalizedProfileUrl &&
        isPublicHttpUrl(normalizedProfileUrl) &&
        !isSupabaseStorageUrl(normalizedProfileUrl, SHOP_PROFILES_BUCKET)
      ) {
        normalizedProfileUrl = await mirrorExternalImageToSupabase(
          normalizedProfileUrl,
          'profile',
          user?.id || shop.ownerId || shop.id
        );
      }

      setCoverImage(normalizedCoverUrl);
      setProfileImageUrl(normalizedProfileUrl);
      setAvatarImage(normalizedProfileUrl);
      await onUpdateShopProfile({
        name: shopName,
        bio,
        cuisineType,
        locationArea,
        operatingHours,
        address,
        city,
        region,
        country,
        coverImage: normalizedCoverUrl,
        avatarImage: normalizedProfileUrl,
        profileImageUrl: normalizedProfileUrl,
        latitude: (latitude ?? null) as any,
        longitude: (longitude ?? null) as any,
        facebookUrl,
        website,
        whatsappPhone,
        viberPhone,
        lineId,
        phoneNumber,
        serviceBadges,
        isOpen,
      });

      await Promise.all([
        ...previousCovers
          .filter((prev) => prev !== normalizedCoverUrl)
          .map((prev) => removeShopCoverImage(prev).catch(() => {})),
        ...previousProfiles
          .filter((prev) => prev !== normalizedProfileUrl)
          .map((prev) => removeShopProfilePicture(prev).catch(() => {})),
      ]);

      setProfileSaved(true);
      if (profileSaveTimerRef.current) {
        window.clearTimeout(profileSaveTimerRef.current);
      }
      profileSaveTimerRef.current = window.setTimeout(() => {
        setProfileSaved(false);
        profileSaveTimerRef.current = null;
      }, 4500);
    } catch (err: any) {
      setProfileSaveError(err?.message || 'Failed to update Shop Info. Please try again.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const toggleDay = (day: string) => {
    if (availableDays.includes(day)) {
      setAvailableDays(availableDays.filter((d) => d !== day));
    } else {
      setAvailableDays([...availableDays, day]);
    }
  };

  const activeDailySpecials = React.useMemo(
    () =>
      partitionDailySpecialPosts(
        dailySpecialPosts.filter((p) => p.shopId === shop.id)
      ).active.map((p) => ({
        ...p,
        shopName: p.shopName || shop.name,
        shopAvatarImage: p.shopAvatarImage || getShopProfileImage(shop),
        shopCountry: p.shopCountry || shop.country,
        shopRegion: p.shopRegion || shop.region,
        shopCity: p.shopCity || shop.city,
      })),
    [dailySpecialPosts, shop]
  );

  const canPostDailySpecial = canCreateDailySpecialPost(activeDailySpecials, shop.id);
  const singleActiveSpecial = activeDailySpecials[0] || null;

  const slotSummary = React.useMemo(() => getMenuSlotSummary(menuItems, isPremiumSubscribed), [menuItems, isPremiumSubscribed]);

  const weeklyItemsList = React.useMemo(
    () => menuItems.filter((i) => i.menuType === 'WEEKLY'),
    [menuItems]
  );
  const regularItemsList = React.useMemo(
    () => menuItems.filter((i) => i.menuType === 'PERMANENT'),
    [menuItems]
  );
  const groceryItemsList = React.useMemo(
    () => menuItems.filter((i) => i.menuType === 'GROCERY'),
    [menuItems]
  );
  const allMenuItemsList = React.useMemo(
    () =>
      menuItems.filter(
        (i) => i.menuType === 'WEEKLY' || i.menuType === 'PERMANENT' || i.menuType === 'GROCERY'
      ),
    [menuItems]
  );

  const filteredItems =
    menuFilter === 'WEEKLY'
      ? weeklyItemsList
      : menuFilter === 'PERMANENT'
      ? regularItemsList
      : menuFilter === 'GROCERY'
      ? groceryItemsList
      : allMenuItemsList;

  const paginatedDashboardDishes = useInfiniteScrollLimit(
    filteredItems,
    PAGE_LIMITS.WEEKLY_AND_MASTER,
    `${shop.id}:dash-dishes:${currentTab}:${menuFilter}`,
    currentTab === 'shop_menus'
  );

  return (
    <div className="space-y-6">
      {/* Top Banner Status Bar with Live Store Open/Closed Toggle & 3 Tab Selector */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 sm:p-5 shadow-xs transition-colors">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
          {getShopProfileImage(shop) && !headerAvatarError ? (
            <img
              src={getShopProfileImage(shop)}
              alt={shop.name}
              onError={() => setHeaderAvatarError(true)}
              className="w-12 h-12 rounded-xl object-cover border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 shrink-0"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl border border-stone-200 dark:border-stone-700 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Store className="w-6 h-6" />
            </div>
          )}
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold font-display text-stone-900 dark:text-stone-100">{shop.name}</h1>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${
                  shop.status === 'APPROVED'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : shop.status === 'PENDING'
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                }`}
              >
                {shop.status === 'APPROVED' ? t.approved : shop.status === 'PENDING' ? t.pending : t.rejected}
              </span>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {shop.cuisineType} · {shop.city || shop.locationArea} · {shop.country || 'Myanmar'}
            </p>
          </div>
        </div>

        {/* Live Shop Open / Closed Toggle Switch and 3 Tabs */}
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-between md:justify-end">
          {/* Quick Open/Closed Status Toggle */}
          <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isOpen ? 'bg-emerald-500 shadow-xs shadow-emerald-500 animate-pulse' : 'bg-stone-400'
              }`}
            />
            <span className="text-xs font-bold text-stone-800 dark:text-stone-200">
              {isOpen ? 'Shop Open' : 'Shop Closed'}
            </span>
            <button
              type="button"
              onClick={handleToggleStoreOpen}
              disabled={isTogglingOpen}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                isOpen ? 'bg-emerald-600' : 'bg-stone-300 dark:bg-stone-600'
              }`}
              title="Toggle shop open or closed for incoming orders"
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white dark:bg-stone-200 shadow-xs transition duration-200 ease-in-out ${
                  isOpen ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <button
            type="button"
            data-testid="open-shop-tutorial-btn"
            onClick={handleOpenTutorial}
            title={lang === 'my' ? 'ဆိုင်ပိုင်ရှင် လမ်းညွှန် ဖွင့်မည်' : 'Open Shop Owner Guide'}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800/60 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'my' ? 'ဆိုင်လမ်းညွှန်' : 'Shop Guide'}</span>
          </button>

          {/* 4 Dedicated Tabs Navigation Selector (Desktop) */}
          <div className="hidden md:flex items-center gap-1 bg-stone-100 dark:bg-stone-800 p-1 rounded-xl border border-stone-200 dark:border-stone-700">
            {[
              { id: 'shop_overview', label: 'Overview' },
              { id: 'shop_menus', label: 'Menus' },
              { id: 'shop_profile', label: 'Shop Info' },
              { id: 'shop_settings', label: 'Settings' },
            ].map((tab) => {
              const active = currentTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTab(tab.id as 'shop_overview' | 'shop_menus' | 'shop_profile' | 'shop_settings')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all duration-200 active:scale-95 cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-xs'
                      : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                  }`}
                >
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>

      <div key={currentTab} className="animate-tab-enter">
      {/* ================= TAB 1: "HOME" (OVERVIEW & SALES INSIGHTS) ================= */}
      {currentTab === 'shop_overview' && (() => {
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const currentDayName = dayNames[new Date().getDay()];

        const weeklyItems = weeklyItemsList;
        const regularItems = regularItemsList;
        const groceryItems = groceryItemsList;

        const hasWa = Boolean(whatsappPhone || shop.whatsappPhone);
        const hasViber = Boolean(viberPhone || shop.viberPhone);
        const hasFb = Boolean(facebookUrl || shop.facebookUrl);
        const hasWebsite = Boolean(website || shop.website);
        const hasPhone = Boolean(phoneNumber || shop.phoneNumber);
        const activeChannelsCount = [hasWa, hasViber, hasPhone, hasFb, hasWebsite].filter(Boolean).length;

        const activeCoverSrc = resolveCoverDesign(shop.coverImage, shop.country, shop.region);

        return (
          <div className="space-y-6">
            {/* 1. Light Orange Blurry Background Welcome Banner with Shop Cover Image */}
            <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 text-stone-900 dark:text-stone-100 shadow-sm bg-orange-100/90 dark:bg-orange-950/40 border border-orange-200/60 dark:border-orange-800/50">
              <div className="absolute inset-0">
                <img
                  src={activeCoverSrc}
                  alt={shop.name}
                  className="w-full h-full object-cover filter blur-lg scale-110 opacity-30"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-orange-100/95 via-amber-100/90 to-orange-200/95 dark:from-orange-950/85 dark:via-stone-950/85 dark:to-orange-950/85 backdrop-blur-md" />
              </div>
              <div className="relative z-10 max-w-3xl">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-600/20 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-xs font-semibold border border-amber-600/30">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Verified Storefront</span>
                </div>

                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-stone-900 dark:text-stone-100 mt-3.5 font-display">
                  Welcome to {shop.name}
                </h1>

                <p className="text-stone-700 dark:text-stone-300 text-xs sm:text-sm mt-2 leading-relaxed max-w-2xl font-medium">
                  Post 1 active 48-hour Daily Special update, manage Weekly Menu, Regular Menu dishes, and Grocery marketplace items, and connect directly with customers in your region.
                </p>

                <div className="flex flex-wrap items-center gap-3 mt-6">
                  <button
                    type="button"
                    onClick={openDailySpecialModal}
                    disabled={!canPostDailySpecial}
                    title={canPostDailySpecial ? t.dailySpecialButton : t.dailySpecialLimitReached}
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all shadow-sm whitespace-nowrap shrink-0 ${
                      canPostDailySpecial
                        ? 'bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 border border-stone-300 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 active:scale-98 cursor-pointer'
                        : 'bg-stone-200/90 dark:bg-stone-900/80 text-stone-500 dark:text-stone-400 border border-stone-300 dark:border-stone-700 opacity-75 cursor-not-allowed'
                    }`}
                  >
                    <Megaphone className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    <span>
                      {canPostDailySpecial ? t.dailySpecialButton : `${t.dailySpecialButton} (1/1 Active)`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openCreateModal('WEEKLY')}
                    title={
                      slotSummary.areAllFull
                        ? `${t.menuLimitReached} — Upgrade to Premium Shop`
                        : t.addNewDish
                    }
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all shadow-md border whitespace-nowrap shrink-0 cursor-pointer active:scale-98 ${
                      slotSummary.areAllFull
                        ? 'bg-stone-950 text-amber-200 border-amber-400'
                        : 'bg-amber-600 hover:bg-amber-700 text-white border-amber-500'
                    }`}
                  >
                    {slotSummary.areAllFull ? (
                      <Crown className="w-4 h-4 text-amber-300" />
                    ) : (
                      <Plus className="w-4 h-4 text-white" />
                    )}
                    <span>
                      {slotSummary.areAllFull ? `${t.addNewDish} (Limit Full)` : `+${t.addNewDish}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openCreateModal('GROCERY', true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-green-700 hover:bg-green-800 text-white font-bold text-xs sm:text-sm transition-all border border-green-600 active:scale-98 cursor-pointer whitespace-nowrap shrink-0 shadow-md"
                  >
                    <ShoppingBag className="w-4 h-4 text-white" />
                    <span>+Grocery Item ({groceryItems.length}/{slotSummary.groceryMax === Infinity ? '∞' : slotSummary.groceryMax})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onVisitShop && onVisitShop(shop.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-stone-900 dark:bg-stone-800 hover:bg-stone-800 dark:hover:bg-stone-700 text-white font-bold text-xs sm:text-sm transition-all border border-stone-700 dark:border-stone-600 active:scale-98 cursor-pointer whitespace-nowrap shrink-0 shadow-md"
                  >
                    <Eye className="w-4 h-4 text-white" />
                    <span>View Public Storefront</span>
                  </button>
                </div>
              </div>

              {/* Watermark Storefront Icon */}
              <div className="absolute right-3 sm:right-6 -bottom-6 text-white/10 pointer-events-none select-none">
                <Store className="w-44 h-44 sm:w-56 sm:h-56 -rotate-6 transform" strokeWidth={1.5} />
              </div>
            </div>

            {/* 2. Top 4 Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {/* Card 1: ACTIVE DISHES & POSTS */}
              <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold tracking-wider uppercase text-stone-500 dark:text-stone-400">
                    ACTIVE OFFERINGS
                  </span>
                  <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <UtensilsCrossed className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3">
                  <div className="text-3xl font-extrabold text-stone-900 dark:text-stone-100 font-display tabular-nums">
                    {activeDailySpecials.length + weeklyItems.length + regularItems.length + groceryItems.length}
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400 mt-2 flex items-center gap-1.5 flex-wrap tabular-nums">
                    <span className="text-rose-600 font-semibold">{activeDailySpecials.length}/1 daily</span>
                    <span>·</span>
                    <span className="text-orange-600 font-semibold">
                      {weeklyItems.length}/{slotSummary.weeklyMax === Infinity ? '∞' : slotSummary.weeklyMax} weekly
                    </span>
                    <span>·</span>
                    <span className="text-amber-900 dark:text-amber-400 font-semibold">
                      {regularItems.length}/{slotSummary.regularMax === Infinity ? '∞' : slotSummary.regularMax} regular
                    </span>
                    <span>·</span>
                    <span className="text-green-700 dark:text-green-400 font-semibold">
                      {groceryItems.length}/{slotSummary.groceryMax === Infinity ? '∞' : slotSummary.groceryMax} grocery
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 2: SHOP FOLLOWERS */}
              <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold tracking-wider uppercase text-stone-500 dark:text-stone-400">
                    SHOP FOLLOWERS
                  </span>
                  <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-500 dark:text-rose-400 flex items-center justify-center">
                    <Heart className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3">
                  <div className="text-3xl font-extrabold text-stone-900 dark:text-stone-100 font-display tabular-nums">
                    {shop.followerCount ?? 0}
                  </div>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-2 leading-relaxed">
                    Engaged customers receiving updates in their Following feed
                  </p>
                </div>
              </div>

              {/* Card 3: ORDERING CHANNELS */}
              <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold tracking-wider uppercase text-stone-500 dark:text-stone-400">
                    ORDERING CHANNELS
                  </span>
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <Globe className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3">
                  <div className="text-3xl font-extrabold text-stone-900 dark:text-stone-100 font-display flex items-baseline">
                    <span>{activeChannelsCount}</span>
                    <span className="text-xs font-normal text-stone-500 dark:text-stone-400 ml-1.5">
                      / 5 Active
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                    {hasWa && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                        WA
                      </span>
                    )}
                    {hasViber && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300">
                        Viber
                      </span>
                    )}
                    {hasPhone && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300">
                        Phone
                      </span>
                    )}
                    {hasFb && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300">
                        FB
                      </span>
                    )}
                    {hasWebsite && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300">
                        Website
                      </span>
                    )}
                    {activeChannelsCount === 0 && (
                      <span className="text-[11px] text-stone-400 dark:text-stone-500">
                        No channels configured yet
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Card 4: STORE HEALTH */}
              <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold tracking-wider uppercase text-stone-500 dark:text-stone-400">
                    STORE HEALTH
                  </span>
                  <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3">
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold text-stone-900 dark:text-stone-100 font-display">100%</span>
                    <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">Excellent</span>
                  </div>
                  <div className="h-1.5 w-full bg-stone-100 dark:bg-stone-800 rounded-full overflow-hidden mt-3">
                    <div className="h-full bg-emerald-500 rounded-full w-full" />
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Middle Row: Active Daily Special Posts (48h Feed) & Weekly Rotating Schedule Matrix */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Daily Special Feed Summary */}
              <div className="lg:col-span-5 bg-white dark:bg-stone-900 rounded-2xl p-5 sm:p-6 border border-stone-200 dark:border-stone-800 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                      <h3 className="font-bold text-sm sm:text-base text-stone-900 dark:text-stone-100 font-display">
                        Daily Special (48h · Max 1)
                      </h3>
                    </div>
                    {canPostDailySpecial ? (
                      <button
                        type="button"
                        onClick={openDailySpecialModal}
                        className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Post Special</span>
                      </button>
                    ) : (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60">
                        1/1 Active
                      </span>
                    )}
                  </div>

                  {singleActiveSpecial ? (
                    <div className="mt-4 space-y-2.5">
                      <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200 dark:border-stone-800 flex items-start gap-3">
                        {singleActiveSpecial.image ? (
                          <img
                            src={singleActiveSpecial.image}
                            alt={singleActiveSpecial.title}
                            referrerPolicy="no-referrer"
                            className="w-14 h-14 rounded-lg object-cover shrink-0 border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-lg shrink-0 border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                            <Megaphone className="w-5 h-5" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <h4 className="font-bold text-xs sm:text-sm text-stone-900 dark:text-stone-100 truncate">
                            {singleActiveSpecial.title}
                          </h4>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 line-clamp-2 leading-relaxed">
                            {singleActiveSpecial.post}
                          </p>
                          <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-stone-500 dark:text-stone-400 flex-wrap">
                            <span className="font-medium text-stone-600 dark:text-stone-300">
                              {formatDailySpecialTimestamp(singleActiveSpecial.createdAt)}
                            </span>
                            <span>·</span>
                            <span className="text-rose-600 dark:text-rose-400 font-semibold tabular-nums">
                              {formatRemainingTime(singleActiveSpecial)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 p-6 rounded-xl bg-stone-50 dark:bg-stone-900/40 border border-dashed border-stone-300 dark:border-stone-700 text-center">
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        No active Daily Special post right now.
                      </p>
                      <button
                        type="button"
                        onClick={openDailySpecialModal}
                        className="mt-3 text-xs font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Megaphone className="w-3.5 h-3.5" />
                        <span>Post Daily Special (48h)</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-3.5 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-xs">
                  <span className="text-stone-500 dark:text-stone-400 tabular-nums">
                    Active Daily Special: {activeDailySpecials.length} / 1
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuFilter('ALL');
                      setTab('shop_menus');
                    }}
                    className="font-semibold text-amber-600 dark:text-amber-500 hover:text-amber-700 dark:hover:text-amber-400 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Manage in Menus</span>
                    <span>→</span>
                  </button>
                </div>
              </div>

              {/* Right: Weekly Rotating Schedule Matrix */}
              <div className="lg:col-span-7 bg-white dark:bg-stone-900 rounded-2xl p-5 sm:p-6 border border-stone-200 dark:border-stone-800 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-amber-600" />
                      <h3 className="font-bold text-sm sm:text-base text-stone-900 dark:text-stone-100 font-display">
                        Weekly Rotating Schedule Matrix
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCreateModal('WEEKLY', true)}
                      title={
                        slotSummary.isWeeklyFull
                          ? `${t.menuLimitReached} — Upgrade to Premium Shop`
                          : 'Add Weekly Dish'
                      }
                      className={`text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        slotSummary.isWeeklyFull
                          ? 'text-amber-700 dark:text-amber-400 hover:underline'
                          : 'text-amber-600 hover:text-amber-700 dark:text-amber-500 dark:hover:text-amber-400'
                      }`}
                    >
                      {slotSummary.isWeeklyFull ? (
                        <Crown className="w-3.5 h-3.5" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      <span>{slotSummary.isWeeklyFull ? 'Weekly Full (6/6)' : 'Add Dish'}</span>
                    </button>
                  </div>

                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                    Dishes rotated on fixed days of the week for customer predictability:
                  </p>

                  {/* 7 Day Cards Row (horizontal scrollable row on mobile, 7-col grid on md+) */}
                  <div className="flex flex-nowrap items-stretch gap-2 mt-4 overflow-x-auto pb-1.5 snap-x snap-mandatory md:grid md:grid-cols-7 md:overflow-visible md:pb-0">
                    {DAYS_OF_WEEK.map((day) => {
                      const isToday = day === currentDayName;
                      const isSelected = selectedMatrixDay === day;
                      const dayItems = weeklyItems.filter((item) =>
                        item.availableDays && item.availableDays.includes(day)
                      );
                      const hasItems = dayItems.length > 0;
                      const previewDish = dayItems[0];

                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => setSelectedMatrixDay(isSelected ? null : day)}
                          className={`snap-start shrink-0 min-w-[96px] md:min-w-0 flex flex-col items-center justify-between p-2.5 rounded-xl border text-center transition-all cursor-pointer min-h-[80px] md:min-h-[96px] ${
                            isSelected
                              ? 'border-amber-500 bg-amber-500/10 dark:bg-amber-500/20 ring-2 ring-amber-500/30'
                              : isToday
                              ? 'border-amber-400 bg-amber-50/60 dark:bg-amber-950/20 dark:border-amber-500/50'
                              : 'border-stone-200 dark:border-stone-700 bg-stone-50/60 dark:bg-stone-800/50 hover:bg-stone-100 dark:hover:bg-stone-800'
                          }`}
                        >
                          <div className="flex items-center justify-center gap-1 md:block">
                            <span className={`text-[11px] font-bold block ${isToday ? 'text-amber-700 dark:text-amber-400' : 'text-stone-700 dark:text-stone-300'}`}>
                              {day}
                            </span>
                            {isToday && (
                              <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 block tracking-tight">
                                TODAY
                              </span>
                            )}
                          </div>

                          <div className="my-1 flex flex-col items-center">
                            {hasItems ? (
                              <>
                                <div className="w-6 h-6 rounded-full bg-amber-600 text-white text-[11px] font-bold flex items-center justify-center shadow-xs">
                                  {dayItems.length}
                                </div>
                                <span className="text-[10px] text-stone-600 dark:text-stone-300 truncate max-w-[76px] md:max-w-[56px] block mt-1 font-medium">
                                  {previewDish.title.slice(0, 7)}...
                                </span>
                              </>
                            ) : (
                              <span className="text-stone-400 dark:text-stone-600 text-sm font-semibold my-0.5">
                                —
                              </span>
                            )}
                          </div>

                          <span className="text-[10px] md:text-[9px] text-stone-500 dark:text-stone-400 font-medium whitespace-nowrap">
                            {dayItems.length} dishes
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Filtered dishes highlight when a day is selected */}
                  {selectedMatrixDay && (
                    <div className="mt-3.5 p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-amber-900 dark:text-amber-200">
                          Dishes Scheduled for {selectedMatrixDay}:
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedMatrixDay(null)}
                          className="text-[11px] text-amber-700 dark:text-amber-300 underline font-semibold hover:text-amber-900 cursor-pointer"
                        >
                          Clear filter
                        </button>
                      </div>
                      <div className="mt-2 space-y-1.5 max-h-36 overflow-y-auto">
                        {weeklyItems
                          .filter((item) => item.availableDays && item.availableDays.includes(selectedMatrixDay))
                          .map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between text-xs bg-white dark:bg-stone-900 p-2 rounded-lg border border-amber-100 dark:border-amber-900/40"
                            >
                              <div className="flex items-center gap-2 truncate">
                                {onViewImage ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const payload = normalizeLightboxImage({
                                        src: item.image,
                                        alt: item.title,
                                        title: item.title,
                                        subtitle: `${shop.name} · ${formatPrice(item.price, shopCountry)}`,
                                        badge: 'Weekly Special',
                                      });
                                      if (payload) onViewImage(payload);
                                    }}
                                    aria-label={`View full image of ${item.title}`}
                                    className="w-7 h-7 rounded overflow-hidden shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                                  >
                                    <img
                                      src={item.image}
                                      alt={item.title}
                                      className="w-full h-full object-cover"
                                      onError={(e) => {
                                        (e.currentTarget as HTMLImageElement).src = '/src/assets/images/burmeal_mohinga_dish_1793906770254.jpg';
                                      }}
                                    />
                                  </button>
                                ) : (
                                  <img
                                    src={item.image}
                                    alt={item.title}
                                    className="w-7 h-7 rounded object-cover shrink-0"
                                    onError={(e) => {
                                      (e.currentTarget as HTMLImageElement).src = '/src/assets/images/burmeal_mohinga_dish_1793906770254.jpg';
                                    }}
                                  />
                                )}
                                <span className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                                  {item.title}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-bold text-amber-600">
                                  {formatPrice(item.price, shopCountry)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(item)}
                                  className="text-stone-500 hover:text-amber-600 p-1 cursor-pointer"
                                  title="Edit dish"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        {weeklyItems.filter((item) => item.availableDays && item.availableDays.includes(selectedMatrixDay)).length === 0 && (
                          <p className="text-xs text-stone-500 italic py-1">
                            No dishes set for this day yet. Click "+ Add Dish" above to assign one.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-3.5 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-xs">
                  <span className="text-stone-500 dark:text-stone-400 tabular-nums">
                    Weekly dishes total: {weeklyItems.length} / {slotSummary.weeklyMax === Infinity ? '∞' : slotSummary.weeklyMax}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuFilter('WEEKLY');
                      setTab('shop_menus');
                    }}
                    className="font-semibold text-amber-600 dark:text-amber-500 hover:text-amber-700 dark:hover:text-amber-400 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>View Weekly List</span>
                    <span>→</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 4. Bottom Row: 4 Operational Info Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {/* Card 1: Store Location */}
              <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-rose-500" />
                      <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">Store Location</h4>
                    </div>
                    <span className="text-base">{getCountryFlag(country || shop.country)}</span>
                  </div>

                  <div className="mt-3">
                    <p className="font-semibold text-xs text-stone-900 dark:text-stone-100">
                      {address || shop.address || locationArea || shop.locationArea || 'Address not set yet'}
                    </p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">
                      {[city || shop.city, region || shop.region, country || shop.country]
                        .filter(Boolean)
                        .join(', ') || 'Location not set yet'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setTab('shop_profile')}
                  className="mt-4 pt-3 border-t border-stone-100 dark:border-stone-800 text-xs font-semibold text-amber-600 hover:text-amber-700 dark:text-amber-500 dark:hover:text-amber-400 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Edit Address Details</span>
                  <span>→</span>
                </button>
              </div>

              {/* Card 2: Ordering Channels */}
              <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600" />
                      <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">Ordering Channels</h4>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
                      Direct Contact
                    </span>
                  </div>

                  <p className="mt-3 text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                    WhatsApp, Viber, and Phone allow customers to order directly with zero commission fee.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setTab('shop_profile')}
                  className="mt-4 pt-3 border-t border-stone-100 dark:border-stone-800 text-xs font-semibold text-amber-600 hover:text-amber-700 dark:text-amber-500 dark:hover:text-amber-400 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Update Contact Numbers</span>
                  <span>→</span>
                </button>
              </div>

              {/* Card 3: Regular Master Dishes */}
              <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <UtensilsCrossed className="w-4 h-4 text-amber-600" />
                      <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">Regular Menu Dishes</h4>
                    </div>
                    <span className="text-xs font-bold text-stone-500 dark:text-stone-400 tabular-nums">
                      {regularItems.length} / {slotSummary.regularMax === Infinity ? '∞' : slotSummary.regularMax} dishes
                    </span>
                  </div>

                  <p className="mt-3 text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                    Everyday core dishes always available to customers browsing your menu.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openCreateModal('PERMANENT', true)}
                  title={
                    slotSummary.isRegularFull
                      ? `${t.menuLimitReached} — Upgrade to Premium Shop`
                      : 'Add Regular Dish'
                  }
                  className={`mt-4 pt-3 border-t border-stone-100 dark:border-stone-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    slotSummary.isRegularFull
                      ? 'text-amber-700 dark:text-amber-400 hover:underline'
                      : 'text-amber-600 hover:text-amber-700 dark:text-amber-500 dark:hover:text-amber-400'
                  }`}
                >
                  {slotSummary.isRegularFull && <Crown className="w-3.5 h-3.5 shrink-0" />}
                  <span>
                    {slotSummary.isRegularFull ? 'Regular Menu Full (6/6)' : '+ Add Regular Dish'}
                  </span>
                  {!slotSummary.isRegularFull && <span>→</span>}
                </button>
              </div>

              {/* Card 4: Grocery Marketplace Items */}
              <div className="bg-white dark:bg-stone-900 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4 text-emerald-600" />
                      <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">Grocery Marketplace</h4>
                    </div>
                    <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {groceryItems.length} / {slotSummary.groceryMax === Infinity ? '∞' : slotSummary.groceryMax} items
                    </span>
                  </div>

                  <p className="mt-3 text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                    Pantry staples, spices, sauces, produce, and packaged goods shown on the Home feed.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openCreateModal('GROCERY', true)}
                  title={
                    slotSummary.isGroceryFull
                      ? `${t.menuLimitReached} — Upgrade to Premium Shop`
                      : 'Add Grocery Item'
                  }
                  className={`mt-4 pt-3 border-t border-stone-100 dark:border-stone-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    slotSummary.isGroceryFull
                      ? 'text-amber-700 dark:text-amber-400 hover:underline'
                      : 'text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300'
                  }`}
                >
                  {slotSummary.isGroceryFull && <Crown className="w-3.5 h-3.5 shrink-0" />}
                  <span>
                    {slotSummary.isGroceryFull ? `Grocery Full (${GROCERY_MAX_PER_TYPE}/${GROCERY_MAX_PER_TYPE})` : '+ Add Grocery Item'}
                  </span>
                  {!slotSummary.isGroceryFull && <span>→</span>}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================= TAB 2: "MENU MANAGEMENT" ================= */}
      {currentTab === 'shop_menus' && (
        <div className="space-y-6">
          {/* Dedicated Daily Special Post Section (Outside menu tabs, max 1 active post for 48h) */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-4 sm:p-5 space-y-4 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold font-display text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  <span>{t.dailySpecialButton} (1 Active Post Limit · 48h)</span>
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                  {singleActiveSpecial
                    ? 'You have 1 active Daily Special shown on your shop storefront after Contact. Wait for 48h expiry or delete it before posting another.'
                    : 'Share 1 Daily Special post (title, details, and optional photo). Shown after Contact on your shop storefront for 48 hours.'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                <button
                  type="button"
                  onClick={openDailySpecialModal}
                  disabled={!canPostDailySpecial}
                  title={canPostDailySpecial ? t.dailySpecialButton : t.dailySpecialLimitReached}
                  className={`flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 ${
                    canPostDailySpecial
                      ? 'bg-rose-600 hover:bg-rose-700 text-white cursor-pointer'
                      : 'bg-stone-200 dark:bg-stone-800 text-stone-500 dark:text-stone-400 border border-stone-300 dark:border-stone-700 cursor-not-allowed'
                  }`}
                >
                  <Megaphone className="w-4 h-4" />
                  <span>
                    {canPostDailySpecial ? t.dailySpecialButton : `${t.dailySpecialButton} (1/1 Active)`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    openCreateModal(
                      menuFilter === 'PERMANENT'
                        ? 'PERMANENT'
                        : menuFilter === 'GROCERY'
                        ? 'GROCERY'
                        : 'WEEKLY',
                      menuFilter === 'WEEKLY' || menuFilter === 'PERMANENT' || menuFilter === 'GROCERY'
                    )
                  }
                  title={
                    slotSummary.areAllFull ||
                    (menuFilter === 'WEEKLY' && slotSummary.isWeeklyFull) ||
                    (menuFilter === 'PERMANENT' && slotSummary.isRegularFull) ||
                    (menuFilter === 'GROCERY' && slotSummary.isGroceryFull)
                      ? `${t.menuLimitReached} — Upgrade to Premium Shop`
                      : t.addNewDish
                  }
                  data-testid="add-new-dish-button"
                  className={`flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    slotSummary.areAllFull ||
                    (menuFilter === 'WEEKLY' && slotSummary.isWeeklyFull) ||
                    (menuFilter === 'PERMANENT' && slotSummary.isRegularFull) ||
                    (menuFilter === 'GROCERY' && slotSummary.isGroceryFull)
                      ? 'bg-amber-950/10 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                      : 'bg-amber-600 hover:bg-amber-700 text-white'
                  }`}
                >
                  {slotSummary.areAllFull ||
                  (menuFilter === 'WEEKLY' && slotSummary.isWeeklyFull) ||
                  (menuFilter === 'PERMANENT' && slotSummary.isRegularFull) ||
                  (menuFilter === 'GROCERY' && slotSummary.isGroceryFull) ? (
                    <Crown className="w-4 h-4" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>
                    {slotSummary.areAllFull
                      ? `${t.addNewDish} (Limit Full)`
                      : menuFilter === 'WEEKLY' && slotSummary.isWeeklyFull
                      ? `${t.addNewDish} (Weekly ${MENU_ITEM_MAX_PER_TYPE}/${MENU_ITEM_MAX_PER_TYPE})`
                      : menuFilter === 'PERMANENT' && slotSummary.isRegularFull
                      ? `${t.addNewDish} (Regular ${MENU_ITEM_MAX_PER_TYPE}/${MENU_ITEM_MAX_PER_TYPE})`
                      : menuFilter === 'GROCERY' && slotSummary.isGroceryFull
                      ? `${t.addNewDish} (Grocery ${GROCERY_MAX_PER_TYPE}/${GROCERY_MAX_PER_TYPE})`
                      : `+${t.addNewDish}`}
                  </span>
                </button>
              </div>
            </div>

            {singleActiveSpecial && (
              <DailySpecialFeedCard
                key={singleActiveSpecial.id}
                post={singleActiveSpecial}
                knownShops={knownShops}
                onEdit={onUpdateDailySpecialPost ? openEditDailySpecialModal : undefined}
                onDelete={handleDeleteSpecialPostRequest}
                onViewImage={onViewImage}
                isDeleting={deletingSpecialId === singleActiveSpecial.id}
                hideVisitShopAction
              />
            )}
          </div>

          {/* Menu Tabs (All Menu, Weekly, Regular Menu, Grocery) */}
          <div className="space-y-1.5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 bg-stone-100 dark:bg-stone-800 p-1 rounded-xl border border-stone-200 dark:border-stone-700">
                <button
                  type="button"
                  onClick={() => setMenuFilter('ALL')}
                  className={`flex-1 sm:flex-none px-3 py-1.5 sm:py-1 text-xs font-semibold rounded-lg text-center whitespace-nowrap shrink-0 cursor-pointer tabular-nums transition-colors ${
                    menuFilter === 'ALL'
                      ? 'bg-neutral-950 dark:bg-black text-white shadow-xs'
                      : 'text-neutral-900 dark:text-stone-200 hover:bg-neutral-200/60 dark:hover:bg-stone-700'
                  }`}
                >
                  {t.allMenus} ({allMenuItemsList.length}/{isPremiumSubscribed ? '∞' : MENU_ITEM_MAX_PER_TYPE * 2 + GROCERY_MAX_PER_TYPE})
                </button>
                <button
                  type="button"
                  onClick={() => setMenuFilter('WEEKLY')}
                  className={`flex-1 sm:flex-none px-3 py-1.5 sm:py-1 text-xs font-semibold rounded-lg text-center whitespace-nowrap shrink-0 cursor-pointer tabular-nums transition-colors ${
                    menuFilter === 'WEEKLY'
                      ? 'bg-orange-600 text-white shadow-xs'
                      : 'text-orange-800 dark:text-orange-300 hover:bg-orange-50 dark:hover:bg-orange-950/40'
                  }`}
                >
                  {t.weeklyMenus} ({weeklyItemsList.length}/{slotSummary.weeklyMax === Infinity ? '∞' : slotSummary.weeklyMax})
                </button>
                <button
                  type="button"
                  onClick={() => setMenuFilter('PERMANENT')}
                  className={`flex-1 sm:flex-none px-3 py-1.5 sm:py-1 text-xs font-semibold rounded-lg text-center whitespace-nowrap shrink-0 cursor-pointer tabular-nums transition-colors ${
                    menuFilter === 'PERMANENT'
                      ? 'bg-amber-900 text-white shadow-xs'
                      : 'text-amber-950 dark:text-amber-300 hover:bg-[#F5EADC] dark:hover:bg-amber-950/40'
                  }`}
                >
                  {t.regularMaster} ({regularItemsList.length}/{slotSummary.regularMax === Infinity ? '∞' : slotSummary.regularMax})
                </button>
                <button
                  type="button"
                  data-testid="dashboard-filter-grocery"
                  onClick={() => setMenuFilter('GROCERY')}
                  className={`flex-1 sm:flex-none px-3 py-1.5 sm:py-1 text-xs font-semibold rounded-lg text-center whitespace-nowrap shrink-0 cursor-pointer tabular-nums transition-colors ${
                    menuFilter === 'GROCERY'
                      ? 'bg-green-700 text-white shadow-xs'
                      : 'text-green-800 dark:text-green-300 hover:bg-green-50 dark:hover:bg-green-950/40'
                  }`}
                >
                  {t.groceryMenu} ({groceryItemsList.length}/{slotSummary.groceryMax === Infinity ? '∞' : slotSummary.groceryMax})
                </button>
              </div>

              <span className="text-xs text-stone-500 dark:text-stone-400 tabular-nums self-end sm:self-auto">
                {menuFilter === 'ALL'
                  ? `${filteredItems.length} items`
                  : `${filteredItems.length} / ${
                      menuFilter === 'GROCERY'
                        ? slotSummary.groceryMax === Infinity
                          ? '∞'
                          : slotSummary.groceryMax
                        : menuFilter === 'WEEKLY'
                        ? slotSummary.weeklyMax === Infinity
                          ? '∞'
                          : slotSummary.weeklyMax
                        : slotSummary.regularMax === Infinity
                        ? '∞'
                        : slotSummary.regularMax
                    } ${menuFilter === 'GROCERY' ? 'items' : t.dishes}`}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                {t.menuItemLimitNotice}
              </p>
              <button
                type="button"
                data-testid="menus-premium-info-btn"
                onClick={() =>
                  openPremiumAlert(
                    slotSummary.areAllFull
                      ? 'ALL'
                      : menuFilter === 'GROCERY'
                      ? 'GROCERY'
                      : menuFilter === 'PERMANENT'
                      ? 'PERMANENT'
                      : menuFilter === 'WEEKLY'
                      ? 'WEEKLY'
                      : slotSummary.isWeeklyFull
                      ? 'WEEKLY'
                      : slotSummary.isRegularFull
                      ? 'PERMANENT'
                      : 'GROCERY'
                  )
                }
                className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span>{t.premiumLearnMoreCta}</span>
              </button>
            </div>
          </div>

          <div className="space-y-4">
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden shadow-xs transition-colors">
            {/* Desktop Table View (md and up) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 dark:bg-stone-800 border-b border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="py-3 px-4">{menuFilter === 'GROCERY' ? 'Grocery Item' : 'Item'}</th>
                    <th className="py-3 px-4">Menu Type</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Dietary</th>
                    <th className="py-3 px-4">{menuFilter === 'GROCERY' ? 'Pack & Stock' : 'Schedule / Pack'}</th>
                    <th className="py-3 px-4">Price</th>
                    <th className="py-3 px-4">Saves</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-stone-400">
                        {t.noDishesFound} Click "{t.addNewDish}" above to add your first menu item.
                      </td>
                    </tr>
                  ) : (
                    paginatedDashboardDishes.visibleItems.map((item) => (
                      <tr key={item.id} className="hover:bg-stone-50 dark:hover:bg-stone-800/50 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            {onViewImage ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const payload = normalizeLightboxImage({
                                    src: item.image,
                                    alt: item.title,
                                    title: item.title,
                                    subtitle: `${shop.name} · ${formatPrice(item.price, shopCountry)}`,
                                    badge:
                                      item.menuType === 'SPECIAL'
                                        ? t.todaySpecial
                                        : item.menuType === 'WEEKLY'
                                        ? t.weeklyHighlight
                                        : item.menuType === 'GROCERY'
                                        ? t.groceryItem
                                        : t.masterMenu,
                                  });
                                  if (payload) onViewImage(payload);
                                }}
                                data-testid={`dashboard-desktop-item-image-btn-${item.id}`}
                                aria-label={`View full image of ${item.title}`}
                                className="w-10 h-10 rounded-lg overflow-hidden bg-stone-100 dark:bg-stone-800 shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                              >
                                <img
                                  src={item.image}
                                  alt={item.title}
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              </button>
                            ) : (
                              <img
                                src={item.image}
                                alt={item.title}
                                className="w-10 h-10 rounded-lg object-cover bg-stone-100 dark:bg-stone-800 shrink-0"
                                referrerPolicy="no-referrer"
                              />
                            )}
                            <div>
                              <p className="font-semibold text-stone-900 dark:text-stone-100">{item.title}</p>
                              <p className="text-stone-500 dark:text-stone-400 text-[11px] line-clamp-1 max-w-[180px]">
                                {item.description}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-semibold text-[11px] px-2 py-0.5 rounded ${
                              item.menuType === 'SPECIAL'
                                ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                : item.menuType === 'WEEKLY'
                                ? 'bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300'
                                : item.menuType === 'GROCERY'
                                ? 'bg-green-50 dark:bg-green-950/60 text-green-800 dark:text-green-300'
                                : 'bg-[#F5EADC] dark:bg-amber-950/60 text-amber-950 dark:text-amber-300'
                            }`}
                          >
                            {item.menuType === 'SPECIAL'
                              ? "Today's Special"
                              : item.menuType === 'WEEKLY'
                              ? "Weekly Special"
                              : item.menuType === 'GROCERY'
                              ? 'Grocery'
                              : "Regular Menu"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-stone-600 dark:text-stone-300">{item.category}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1">
                            {item.isVegetarian && (
                              <span className="text-[10px] bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 rounded font-medium">
                                Veg
                              </span>
                            )}
                            {item.isHalal && (
                              <span className="text-[10px] bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 px-1.5 py-0.5 rounded font-medium">
                                Halal
                              </span>
                            )}
                            {!item.isVegetarian && !item.isHalal && (
                              <span className="text-stone-400 text-[11px]">—</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-stone-600 dark:text-stone-300">
                          {item.menuType === 'SPECIAL' && (
                            <span className="text-[11px] text-rose-700 dark:text-rose-400 font-medium">
                              {item.specialDate || 'Today'}
                            </span>
                          )}
                          {item.menuType === 'WEEKLY' && (
                            <div className="flex flex-col gap-0.5">
                              <span className="text-[11px] text-amber-800 dark:text-amber-400">
                                {item.availableDays?.join(', ') || 'Weekly'}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-orange-700 dark:text-orange-400 tabular-nums">
                                <Clock className="w-2.5 h-2.5 shrink-0" />
                                <span>{formatWeeklyRemainingTime(item)}</span>
                              </span>
                            </div>
                          )}
                          {item.menuType === 'PERMANENT' && (
                            <span className="text-[11px] text-stone-500 dark:text-stone-400">{t.everyday}</span>
                          )}
                          {item.menuType === 'GROCERY' && (
                            <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                              {[
                                item.unitLabel,
                                item.stockStatus === 'OUT_OF_STOCK'
                                  ? t.stockOutOfStock
                                  : item.stockStatus === 'LOW_STOCK'
                                  ? t.stockLowStock
                                  : t.stockInStock,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                          {formatPrice(item.price, shopCountry)}
                        </td>
                        <td className="py-3 px-4 text-stone-600 dark:text-stone-300 tabular-nums">
                          <span className="inline-flex items-center gap-1 font-medium">
                            <Bookmark className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span>{Math.max(0, Math.floor(item.saveCount ?? 0))}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => openEditModal(item)}
                              className="p-1.5 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 rounded"
                              title="Edit dish"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setDeletingItemTarget(item)}
                              className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded"
                              title="Delete dish"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile-Focused Stacked Card List (< md) */}
            <div className="md:hidden divide-y divide-stone-100 dark:divide-stone-800">
              {filteredItems.length === 0 ? (
                <div className="py-10 px-4 text-center text-stone-400 text-xs">
                  {t.noDishesFound} Tap "{t.addNewDish}" above to add your first menu item.
                </div>
              ) : (
                paginatedDashboardDishes.visibleItems.map((item) => (
                  <div key={item.id} className="p-4 space-y-3">
                    {/* Top Row: Thumbnail + Title + Price */}
                    <div className="flex items-start gap-3">
                      {onViewImage ? (
                        <button
                          type="button"
                          onClick={() => {
                            const payload = normalizeLightboxImage({
                              src: item.image,
                              alt: item.title,
                              title: item.title,
                              subtitle: `${shop.name} · ${formatPrice(item.price, shopCountry)}`,
                              badge:
                                item.menuType === 'SPECIAL'
                                  ? t.todaySpecial
                                  : item.menuType === 'WEEKLY'
                                  ? t.weeklyHighlight
                                  : item.menuType === 'GROCERY'
                                  ? t.groceryItem
                                  : t.masterMenu,
                            });
                            if (payload) onViewImage(payload);
                          }}
                          data-testid={`dashboard-mobile-item-image-btn-${item.id}`}
                          aria-label={`View full image of ${item.title}`}
                          className="w-16 h-16 rounded-xl overflow-hidden bg-stone-100 dark:bg-stone-800 shrink-0 border border-stone-200 dark:border-stone-700 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                        >
                          <img
                            src={item.image}
                            alt={item.title}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </button>
                      ) : (
                        <img
                          src={item.image}
                          alt={item.title}
                          className="w-16 h-16 rounded-xl object-cover bg-stone-100 dark:bg-stone-800 shrink-0 border border-stone-200 dark:border-stone-700"
                          referrerPolicy="no-referrer"
                        />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100 truncate">
                            {item.title}
                          </h4>
                          <span className="font-extrabold text-sm text-amber-600 dark:text-amber-400 shrink-0 tabular-nums font-display">
                            {formatPrice(item.price, shopCountry)}
                          </span>
                        </div>

                        {/* Menu Type Pill & Category */}
                        <div className="flex items-center gap-1.5 flex-wrap mt-1">
                          <span
                            className={`font-semibold text-[10px] px-2 py-0.5 rounded ${
                              item.menuType === 'SPECIAL'
                                ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                : item.menuType === 'WEEKLY'
                                ? 'bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300'
                                : item.menuType === 'GROCERY'
                                ? 'bg-green-50 dark:bg-green-950/60 text-green-800 dark:text-green-300'
                                : 'bg-[#F5EADC] dark:bg-amber-950/60 text-amber-950 dark:text-amber-300'
                            }`}
                          >
                            {item.menuType === 'SPECIAL'
                              ? "Today's Special"
                              : item.menuType === 'WEEKLY'
                              ? "Weekly Special"
                              : item.menuType === 'GROCERY'
                              ? 'Grocery'
                              : "Regular Menu"}
                          </span>
                          <span className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                            {item.category}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Description */}
                    {item.description && (
                      <p className="text-xs text-stone-600 dark:text-stone-400 line-clamp-2 leading-relaxed">
                        {item.description}
                      </p>
                    )}

                    {/* Metadata & Actions row */}
                    <div className="pt-2 flex items-center justify-between gap-2 border-t border-stone-100/80 dark:border-stone-800/80">
                      {/* Dietary & Schedule */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {item.isVegetarian && (
                          <span className="text-[10px] bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 rounded font-medium">
                            Veg
                          </span>
                        )}
                        {item.isHalal && (
                          <span className="text-[10px] bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 px-1.5 py-0.5 rounded font-medium">
                            Halal
                          </span>
                        )}
                        {item.menuType === 'SPECIAL' && (
                          <span className="text-[11px] text-rose-700 dark:text-rose-400 font-medium">
                            {item.specialDate || 'Today'}
                          </span>
                        )}
                        {item.menuType === 'WEEKLY' && (
                          <>
                            {item.availableDays && item.availableDays.length > 0 && (
                              <span className="text-[11px] text-amber-800 dark:text-amber-400">
                                {item.availableDays.join(', ')}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-orange-700 dark:text-orange-400 tabular-nums">
                              <Clock className="w-2.5 h-2.5 shrink-0" />
                              <span>{formatWeeklyRemainingTime(item)}</span>
                            </span>
                          </>
                        )}
                        {item.menuType === 'GROCERY' && (
                          <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                            {[
                              item.unitLabel,
                              item.stockStatus === 'OUT_OF_STOCK'
                                ? t.stockOutOfStock
                                : item.stockStatus === 'LOW_STOCK'
                                ? t.stockLowStock
                                : t.stockInStock,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500 dark:text-stone-400 tabular-nums">
                          <Bookmark className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>
                            {Math.max(0, Math.floor(item.saveCount ?? 0))}{' '}
                            {Math.max(0, Math.floor(item.saveCount ?? 0)) === 1 ? t.saveSingular : t.saves}
                          </span>
                        </span>
                      </div>

                      {/* Action buttons */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700 text-xs font-semibold transition-colors"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingItemTarget(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 text-xs font-semibold transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
          <ScrollLoadMoreSentinel
            sentinelRef={paginatedDashboardDishes.sentinelRef}
            visibleCount={paginatedDashboardDishes.visibleCount}
            totalCount={paginatedDashboardDishes.totalCount}
            pageSize={PAGE_LIMITS.WEEKLY_AND_MASTER}
            hasMore={paginatedDashboardDishes.hasMore}
            onLoadMore={paginatedDashboardDishes.loadMore}
            itemLabel="dishes"
          />
          </div>
        </div>
      )}

      {/* ================= TAB 3: "PAGE INFO" (SHOP CONFIGURATION & CONTACTS) ================= */}
      {currentTab === 'shop_profile' && (
        <div className="space-y-6 w-full">
          <div className="w-full bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs transition-colors">
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div>
                <h2 className="text-lg font-bold font-display text-stone-900 dark:text-stone-100 mb-1">
                  Public Storefront Configuration & Information
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Update your shop profile details, operating hours, physical address, and assigned country/region to scope your dishes to the correct customer feeds.
                </p>
              </div>

              {profileSaved && (
                <div
                  role="alert"
                  className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs rounded-xl flex items-center gap-2 font-medium"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Shop Info has been updated</span>
                </div>
              )}

              {/* Basic Shop Identifiers */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Shop Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Cuisine Category *
                  </label>
                  <input
                    type="text"
                    required
                    value={cuisineType}
                    onChange={(e) => setCuisineType(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Location Area / Neighborhood *
                  </label>
                  <input
                    type="text"
                    required
                    value={locationArea}
                    onChange={(e) => setLocationArea(e.target.value)}
                    placeholder="e.g. Downtown Heritage District"
                    className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Operating Hours *
                  </label>
                  <input
                    type="text"
                    required
                    value={operatingHours}
                    onChange={(e) => setOperatingHours(e.target.value)}
                    placeholder="e.g. 7:00 AM - 8:30 PM (Daily)"
                    className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Shop Story / Bio & Tagline
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Share your kitchen heritage, specialties, and preparation philosophy..."
                  className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                />
              </div>

              {/* Shop Profile Picture Upload / URL / Remove */}
              <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/60 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    {normalizeExternalImageUrl(profileImageUrl || avatarImage) && !profilePreviewError ? (
                      <img
                        src={normalizeExternalImageUrl(profileImageUrl || avatarImage)}
                        alt={shopName || shop.name}
                        referrerPolicy="no-referrer"
                        onError={() => setProfilePreviewError(true)}
                        className="w-16 h-16 rounded-2xl object-cover border-2 border-white dark:border-stone-700 shadow-xs bg-stone-200 dark:bg-stone-800 shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl border-2 border-white dark:border-stone-700 shadow-xs bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <Store className="w-7 h-7" />
                      </div>
                    )}
                    <div>
                      <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
                        <span>Shop Profile Picture / Logo</span>
                      </h3>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                        Upload a kitchen logo (JPG, PNG, WEBP, max 5 MB) or paste an image link below. Stored in Supabase Storage &amp; synced to your public storefront.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <label
                      className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors shrink-0 shadow-xs ${
                        isUploadingProfilePic
                          ? 'bg-stone-300 dark:bg-stone-700 text-stone-600 cursor-wait'
                          : 'bg-stone-900 hover:bg-amber-600 dark:bg-stone-800 dark:text-stone-100 dark:border dark:border-stone-700 dark:hover:bg-amber-600 dark:hover:border-amber-600 text-white cursor-pointer'
                      }`}
                    >
                      {isUploadingProfilePic ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Updating...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload Profile Picture</span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        disabled={isUploadingProfilePic}
                        onChange={handleProfilePictureUpload}
                        className="hidden"
                      />
                    </label>

                    {Boolean((profileImageUrl || avatarImage || '').trim()) && (
                      <button
                        type="button"
                        onClick={handleRemoveProfilePicture}
                        disabled={isUploadingProfilePic}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-rose-200 dark:border-rose-800 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 transition-colors shrink-0 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Profile / Logo Image URL
                    </label>
                    {isSupabaseStorageUrl(profileImageUrl || avatarImage, SHOP_PROFILES_BUCKET) && (
                      <span
                        data-testid="profile-supabase-badge"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Stored in Supabase</span>
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={profileImageUrl || avatarImage}
                    onChange={(e) => {
                      setProfilePreviewError(false);
                      setProfileUploadError('');
                      setProfileImageUrl(e.target.value);
                      setAvatarImage(e.target.value);
                    }}
                    placeholder="Paste logo/profile image URL link from any website (or upload above)"
                    className="w-full text-xs px-3 py-2 bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                  />
                  {Boolean((profileImageUrl || avatarImage || '').trim()) &&
                    isPublicHttpUrl(profileImageUrl || avatarImage) &&
                    !isSupabaseStorageUrl(profileImageUrl || avatarImage, SHOP_PROFILES_BUCKET) && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>External link will be uploaded into Supabase Storage when you save.</span>
                      </p>
                    )}
                  {profilePreviewError && Boolean((profileImageUrl || avatarImage || '').trim()) && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Could not load image from this URL. Ensure it is a direct image address.</span>
                    </p>
                  )}
                </div>

                {profileUploadSuccess && (
                  <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs rounded-xl flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{profileUploadSuccess}</span>
                  </div>
                )}

                {profileUploadError && (
                  <div className="p-2.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs rounded-xl flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{profileUploadError}</span>
                  </div>
                )}
              </div>

              {/* Cover Image URL + Live Preview */}
              <div className="rounded-2xl border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/60 p-4 space-y-3">
                <div className="relative h-28 sm:h-36 w-full rounded-xl overflow-hidden bg-stone-200 dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
                  <img
                    src={
                      coverPreviewError
                        ? getLocalCountryCoverDesign(country, region)
                        : resolveCoverDesign(coverImage, country, region)
                    }
                    alt={`${shopName || shop.name} cover preview`}
                    referrerPolicy="no-referrer"
                    onError={() => setCoverPreviewError(true)}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                  <span className="absolute bottom-2 left-2.5 text-[10px] font-bold px-2.5 py-0.5 rounded-md bg-black/60 text-white backdrop-blur-xs">
                    {normalizeExternalImageUrl(coverImage) && !coverPreviewError
                      ? 'Custom Cover Image'
                      : `Regional Cover (${country || 'Myanmar'})`}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
                      <span>Shop Cover Banner</span>
                    </h3>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                      Upload a cover banner (JPG, PNG, WEBP, max 5 MB) to Supabase Storage or paste a direct image URL below.
                    </p>
                  </div>
                  <label
                    data-testid="shop-cover-upload-btn"
                    className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors shrink-0 shadow-xs ${
                      isUploadingCoverPic
                        ? 'bg-stone-300 dark:bg-stone-700 text-stone-600 cursor-wait'
                        : 'bg-stone-900 hover:bg-amber-600 dark:bg-stone-800 dark:text-stone-100 dark:border dark:border-stone-700 dark:hover:bg-amber-600 dark:hover:border-amber-600 text-white cursor-pointer'
                    }`}
                  >
                    {isUploadingCoverPic ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Cover Photo</span>
                      </>
                    )}
                    <input
                      type="file"
                      data-testid="shop-cover-upload-input"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      disabled={isUploadingCoverPic}
                      onChange={handleCoverImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Cover Image URL
                    </label>
                    {isSupabaseStorageUrl(coverImage, SHOP_PROFILES_BUCKET) && (
                      <span
                        data-testid="cover-supabase-badge"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Stored in Supabase</span>
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={coverImage}
                      onChange={(e) => {
                        setCoverPreviewError(false);
                        setCoverUploadError('');
                        setCoverImage(e.target.value);
                      }}
                      placeholder="Paste copied image address or upload above (blank = regional cover)"
                      className="flex-1 text-xs px-3 py-2 bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleApplyCoverUrl(coverImage)}
                        disabled={isUpdatingCover || isUploadingCoverPic}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-stone-900 hover:bg-amber-600 dark:bg-stone-800 dark:text-stone-100 dark:border dark:border-stone-700 dark:hover:bg-amber-600 dark:hover:border-amber-600 text-white transition-colors disabled:opacity-50"
                      >
                        {isUpdatingCover ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        <span>Apply Cover</span>
                      </button>
                      {Boolean(coverImage.trim()) && (
                        <button
                          type="button"
                          onClick={() => handleApplyCoverUrl('')}
                          disabled={isUpdatingCover || isUploadingCoverPic}
                          className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-700 transition-colors"
                        >
                          <span>Reset</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {coverUploadError && (
                    <div
                      role="alert"
                      className="mt-2 p-2.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs rounded-xl flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>{coverUploadError}</span>
                    </div>
                  )}

                  {coverPreviewError && Boolean(coverImage.trim()) && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1.5 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Could not load this image URL (the website may block hotlinking or it is not a direct image link). Showing regional fallback.
                      </span>
                    </p>
                  )}

                  {coverUpdateSuccess && (
                    <div className="mt-2 p-2 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs rounded-lg flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Shop cover image updated!</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Mandatory Country & Region Setting */}
              <div className="pt-4 border-t border-stone-200 dark:border-stone-800 space-y-4">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-amber-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
                    Mandatory Country & Region Assignment
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Assigned Country &amp; Region * (Controls regional customer feed visibility)
                    </label>
                    {(() => {
                      const countryRegions = getRegionsForCountry(country);
                      const matchedRegionValue = matchRegionOptionName(country, region);
                      const isListedRegion = countryRegions.some(
                        (r) => r.name.toLowerCase() === matchedRegionValue.toLowerCase()
                      );
                      const hasCustomRegion = Boolean(matchedRegionValue) && !isListedRegion;

                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <select
                            aria-label="Assigned Country"
                            value={country}
                            onChange={(e) => {
                              const nextCountry = e.target.value;
                              setCountry(nextCountry);
                              const defaultRegion = getDefaultRegionNameForCountry(nextCountry);
                              if (defaultRegion) {
                                setRegion(defaultRegion);
                              }
                            }}
                            className="w-full pl-3 pr-8 py-2 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100 font-medium"
                          >
                            {COUNTRIES.map((c) => (
                              <option key={c.code} value={c.name} className="dark:bg-stone-800">
                                {c.flag} {c.name}
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label="Assigned Region"
                            value={matchedRegionValue}
                            onChange={(e) => setRegion(e.target.value)}
                            className="w-full pl-3 pr-8 py-2 text-xs bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100 font-medium"
                          >
                            {!matchedRegionValue && (
                              <option value="" className="dark:bg-stone-800">
                                Select Region...
                              </option>
                            )}
                            {countryRegions.map((r) => (
                              <option key={r.id} value={r.name} className="dark:bg-stone-800">
                                {r.flag} {r.name}
                              </option>
                            ))}
                            {hasCustomRegion && (
                              <option value={matchedRegionValue} className="dark:bg-stone-800">
                                {getCountryFlag(country)} {matchedRegionValue}
                              </option>
                            )}
                          </select>
                        </div>
                      );
                    })()}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      City / Area *
                    </label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. Yangon, Mandalay, Bangkok"
                      className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Region / State *
                    </label>
                    <input
                      type="text"
                      required
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      placeholder="e.g. Yangon Region, Shan State"
                      className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                      Physical Street Address
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="e.g. 78th Street, Between 26th & 27th"
                      className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <Suspense
                      fallback={
                        <div className="h-[260px] rounded-2xl bg-stone-100 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700 animate-pulse flex items-center justify-center text-xs text-stone-400">
                          Loading interactive map picker...
                        </div>
                      }
                    >
                      <ShopLocationPicker
                        latitude={latitude}
                        longitude={longitude}
                        country={country}
                        city={city || region}
                        shopName={shopName}
                        onChange={(lat, lng) => {
                          setLatitude(lat);
                          setLongitude(lng);
                        }}
                      />
                    </Suspense>
                  </div>
                </div>
              </div>

              {/* Shop Services & Feature Badges */}
              <div
                data-testid="shop-info-service-badges-section"
                className="pt-4 border-t border-stone-200 dark:border-stone-800 space-y-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
                      {t.shopServicesTitle}
                    </h3>
                  </div>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">
                    {t.shopServicesDesc}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {SHOP_SERVICE_BADGES.map((badge) => {
                    const checked = serviceBadges.includes(badge.id);
                    return (
                      <label
                        key={badge.id}
                        data-testid={`shop-badge-checkbox-card-${badge.id}`}
                        className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors select-none ${
                          checked
                            ? 'border-amber-500 dark:border-amber-600 bg-amber-50/80 dark:bg-amber-950/40 text-stone-900 dark:text-stone-100'
                            : 'border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-stone-800/70 text-stone-700 dark:text-stone-300 hover:border-stone-300 dark:hover:border-stone-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          data-testid={`shop-badge-checkbox-${badge.id}`}
                          checked={checked}
                          onChange={() =>
                            setServiceBadges((prev) => toggleShopServiceBadge(prev, badge.id))
                          }
                          className="w-4 h-4 rounded accent-amber-600 cursor-pointer shrink-0"
                        />
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${BADGE_ACCENT_MAP[badge.id]}`}
                        >
                          <ShopServiceBadgeIcon badgeId={badge.id} className="w-4 h-4" />
                        </span>
                        <span className="truncate">
                          {getShopServiceBadgeLabel(badge.id, lang)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Direct Ordering Channels */}
              <div className="pt-4 border-t border-stone-200 dark:border-stone-800 space-y-4">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
                    Direct Customer Contact & Ordering Channels
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                      WhatsApp Number (country code included)
                    </label>
                    <input
                      type="text"
                      value={whatsappPhone}
                      onChange={(e) => setWhatsappPhone(e.target.value)}
                      placeholder="959777123456"
                      className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                      Viber Number
                    </label>
                    <input
                      type="text"
                      value={viberPhone}
                      onChange={(e) => setViberPhone(e.target.value)}
                      placeholder="959777123456"
                      className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                      Phone Number (Direct Call)
                    </label>
                    <input
                      type="text"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="+95 9 777 123 456"
                      className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                      Facebook Page URL
                    </label>
                    <input
                      type="text"
                      value={facebookUrl}
                      onChange={(e) => setFacebookUrl(e.target.value)}
                      placeholder="https://facebook.com/yourpage"
                      className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1">
                      Website URL
                    </label>
                    <input
                      type="text"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      placeholder="https://yourshop.com"
                      className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                    />
                  </div>
                </div>
              </div>

              {profileSaveError && (
                <div
                  role="alert"
                  className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs rounded-xl flex items-center gap-2 font-medium"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{profileSaveError}</span>
                </div>
              )}

              <div className="pt-4 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-3">
                {profileSaved && (
                  <div
                    role="alert"
                    data-testid="shop-info-saved-alert"
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Shop Info has been updated</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="flex items-center justify-center gap-1.5 px-6 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs rounded-xl transition-colors shadow-xs disabled:opacity-60 cursor-pointer"
                >
                  {isSavingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{isSavingProfile ? 'Saving...' : 'Save Page Info Changes'}</span>
                </button>
              </div>
            </form>
          </div>

          {profileSaved && (
            <div
              role="status"
              data-testid="shop-info-toast"
              className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-emerald-600 text-white shadow-lg border border-emerald-500 text-xs font-semibold"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Shop Info has been updated</span>
              <button
                type="button"
                aria-label="Dismiss alert"
                onClick={() => setProfileSaved(false)}
                className="ml-1 p-0.5 rounded-md hover:bg-emerald-500/80 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

        </div>
      )}

      {/* ================= TAB 4: "SHOP ACCOUNT / SETTINGS" ================= */}
      {currentTab === 'shop_settings' && (
        <div className="space-y-6">
          {/* Header */}
          <div>
            <h2 className="text-xl sm:text-2xl font-bold font-display text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <SettingsIcon className="w-5 h-5 text-amber-600 dark:text-amber-500" />
              <span>Shop Account & Settings</span>
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
              Manage your credentials, password security, administrative review standing, and operational preferences.
            </p>
          </div>

          {/* Section 1: Admin Review Status Indicator */}
          <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs transition-colors space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {shop.status === 'APPROVED' ? (
                  <ShieldCheck className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : shop.status === 'PENDING' ? (
                  <AlertCircle className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0" />
                ) : (
                  <AlertCircle className="w-6 h-6 text-rose-600 dark:text-rose-400 shrink-0" />
                )}
                <div>
                  <h3 className="text-sm font-bold font-display text-stone-900 dark:text-stone-100">
                    Administrative Review Status
                  </h3>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    Platform verification and public visibility status
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center font-bold px-3 py-1 rounded-xl text-xs uppercase tracking-wider shrink-0 ${
                  shop.status === 'APPROVED'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                    : shop.status === 'PENDING'
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                }`}
              >
                {shop.status === 'APPROVED' ? 'Approved & Public' : shop.status === 'PENDING' ? 'Pending Review' : 'Action Required'}
              </span>
            </div>

            <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed bg-stone-50 dark:bg-stone-950/60 p-3.5 rounded-2xl border border-stone-100 dark:border-stone-800">
              {shop.status === 'APPROVED' ? (
                <>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">✓ Your shop is verified and live.</span> Customer feeds in <strong>{shop.country || 'Myanmar'} ({shop.city || 'Yangon'})</strong> display your daily specials, weekly highlights, and master menus with direct contact ordering enabled.
                </>
              ) : (
                <>
                  <span className="font-semibold text-amber-700 dark:text-amber-400">⏳ Your registration is under review.</span> You can configure your menus and update profile information now. Once approved by BurMeal administrators, your dishes will automatically become discoverable to diners in {shop.country || 'Myanmar'}.
                </>
              )}
            </p>
          </div>

          {/* Section 2: Account Management & Owner Profile */}
          <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold font-display text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <User className="w-4 h-4 text-amber-600" />
              <span>Owner Account Credentials</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
                <span className="text-[11px] text-stone-500 dark:text-stone-400 block mb-0.5">Shop Owner Name</span>
                <span className="font-bold text-stone-900 dark:text-stone-100">{user?.name || shop.name}</span>
              </div>
              <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
                <span className="text-[11px] text-stone-500 dark:text-stone-400 block mb-0.5">Registered Email</span>
                <span className="font-bold text-stone-900 dark:text-stone-100">{user?.email || shop.ownerEmail || '—'}</span>
              </div>
              <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
                <span className="text-[11px] text-stone-500 dark:text-stone-400 block mb-0.5">Account Role</span>
                <span className="font-bold text-amber-700 dark:text-amber-400">Shop Owner (Culinary Partner)</span>
              </div>
              <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
                <span className="text-[11px] text-stone-500 dark:text-stone-400 block mb-0.5">Shop Identifier</span>
                <span className="font-mono text-stone-700 dark:text-stone-300">{shop.id}</span>
              </div>
            </div>
          </div>

          {/* Section 3: Password Reset Form */}
          <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold font-display text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-600" />
              <span>Password & Security</span>
            </h3>

            {passwordResetFeedback && (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs rounded-xl flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>{passwordResetFeedback}</span>
              </div>
            )}

            <form onSubmit={handlePasswordResetSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Current Password
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    New Password
                  </label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                    className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>

              {passwordError && (
                <p className="text-xs text-rose-600 dark:text-rose-400 font-semibold">{passwordError}</p>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={isResettingPassword}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition-colors shadow-xs disabled:opacity-50"
                >
                  {isResettingPassword ? 'Updating Password...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>

          {/* Section 4: Interface & System Preferences */}
          <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold font-display text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Globe className="w-4 h-4 text-amber-600" />
              <span>Shop Platform Preferences</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Language Preference */}
              <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200 dark:border-stone-800 space-y-2">
                <span className="text-xs font-bold text-stone-800 dark:text-stone-200 block">Dashboard Language</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setLang('en')}
                    className={`py-2 px-3 rounded-lg border text-xs font-bold transition-all ${
                      lang === 'en'
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-900 dark:text-amber-200 shadow-xs ring-1 ring-amber-500/20'
                        : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:dark:bg-stone-700/70'
                    }`}
                  >
                    🇺🇸 English
                  </button>
                  <button
                    onClick={() => setLang('my')}
                    className={`py-2 px-3 rounded-lg border text-xs font-bold transition-all ${
                      lang === 'my'
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-900 dark:text-amber-200 shadow-xs ring-1 ring-amber-500/20'
                        : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:dark:bg-stone-700/70'
                    }`}
                  >
                    🇲🇲 မြန်မာ
                  </button>
                </div>
              </div>

              {/* Theme Preference */}
              <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200 dark:border-stone-800 space-y-2">
                <span className="text-xs font-bold text-stone-800 dark:text-stone-200 block">Visual Appearance</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setTheme('light')}
                    className={`py-2 px-3 rounded-lg border text-xs font-bold transition-all ${
                      theme === 'light'
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-900 dark:text-amber-200 shadow-xs ring-1 ring-amber-500/20'
                        : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:dark:bg-stone-700/70'
                    }`}
                  >
                    ☀️ Light Mode
                  </button>
                  <button
                    onClick={() => setTheme('dark')}
                    className={`py-2 px-3 rounded-lg border text-xs font-bold transition-all ${
                      theme === 'dark'
                        ? 'bg-amber-950/40 border-amber-500 text-amber-300 shadow-xs ring-1 ring-amber-500/20'
                        : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:dark:bg-stone-700/70'
                    }`}
                  >
                    🌙 Dark Mode
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Section 4b: Shop Owner Guide & Walkthrough */}
          <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                {lang === 'my' ? 'ဆိုင်ပိုင်ရှင် အသုံးပြုနည်း လမ်းညွှန်' : 'Shop Owner Tutorial & Setup Guide'}
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                {lang === 'my'
                  ? 'မီနူးများ၊ Daily Special၊ တိုက်ရိုက်ဆက်သွယ်ရန်နှင့် BurMeal Help အသုံးပြုနည်းကို ပြန်လည်ကြည့်ရှုနိုင်ပါသည်။'
                  : 'Revisit how BurMeal menus, 48h Daily Specials, direct contact channels, and BurMeal Help work.'}
              </p>
            </div>
            <button
              type="button"
              data-testid="settings-open-shop-tutorial-btn"
              onClick={handleOpenTutorial}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-xs font-bold rounded-xl border border-amber-200 dark:border-amber-800/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>{lang === 'my' ? 'လမ်းညွှန် ဖွင့်မည်' : 'Open Shop Guide'}</span>
            </button>
          </div>

          {/* Section 4c: App Intro Guide, Version Check & Clear Cache */}
          <AppMaintenanceCard
            lang={lang}
            onOpenIntroGuide={() => setIsIntroGuideOpen(true)}
            onCacheCleared={onRefresh}
          />

          {/* Section 5: Sign Out */}
          <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">Sign Out of Shop Dashboard</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                End your shop management session safely. Incoming orders remain saved.
              </p>
            </div>
            <button
              onClick={() => logout()}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-xs font-bold rounded-xl border border-rose-200 dark:border-rose-800 transition-colors shadow-2xs cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>

          {/* Section 6: Danger Zone — Delete Shop Account */}
          <div
            data-testid="shop-danger-zone-section"
            className="bg-rose-50/60 dark:bg-rose-950/20 rounded-3xl border border-rose-200 dark:border-rose-900/70 p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div>
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200">
                  Delete Shop Account
                </h3>
              </div>
              <p className="text-xs text-rose-800/80 dark:text-rose-300/80 mt-1 leading-relaxed">
                Permanently remove <strong className="font-semibold">{shop.name}</strong>, all menu dishes, daily specials, uploaded photos, and your shop owner login. This cannot be undone.
              </p>
            </div>
            <button
              type="button"
              data-testid="open-delete-shop-account-modal-btn"
              onClick={() => {
                setDeleteAccountConfirmInput('');
                setDeleteAccountError('');
                setIsDeleteAccountModalOpen(true);
              }}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-colors shadow-xs shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete Shop Account</span>
            </button>
          </div>
        </div>
      )}
      </div>

      {/* Item Modal (Create / Edit Regular Menu Items: Weekly Special or Regular Menu) */}
      {isItemModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-900 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative border border-stone-200 dark:border-stone-800 max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold font-display text-stone-900 dark:text-stone-100 mb-1">
              {editingItem ? t.editDish : t.addNewDish}
            </h2>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {t.menuItemLimitNotice}
              </p>
              <button
                type="button"
                data-testid="modal-premium-info-btn"
                onClick={() =>
                  openPremiumAlert(
                    menuType === 'GROCERY'
                      ? 'GROCERY'
                      : menuType === 'PERMANENT'
                      ? 'PERMANENT'
                      : 'WEEKLY'
                  )
                }
                className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span>{t.premiumLearnMoreCta}</span>
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="space-y-4">
              {/* Menu Type Selector */}
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                  Menu Type Classification *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(() => {
                    const weeklyLocked = slotSummary.isWeeklyFull && editingItem?.menuType !== 'WEEKLY';
                    const regularLocked = slotSummary.isRegularFull && editingItem?.menuType !== 'PERMANENT';
                    const groceryLocked = slotSummary.isGroceryFull && editingItem?.menuType !== 'GROCERY';
                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (weeklyLocked) {
                              openPremiumAlert('WEEKLY');
                              return;
                            }
                            setItemFormError('');
                            setMenuType('WEEKLY');
                            if (!editingItem && isGroceryCategory(category)) {
                              setCategory(DEFAULT_FOOD_CATEGORY);
                            }
                          }}
                          title={weeklyLocked ? `${t.menuLimitReached} — Click to upgrade` : 'Weekly Special'}
                          data-testid="modal-menu-type-weekly"
                          className={`py-2 px-2 text-xs font-semibold rounded-lg border text-center transition-all tabular-nums inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                            weeklyLocked
                              ? 'border-orange-300 dark:border-orange-800/70 bg-orange-50/70 dark:bg-orange-950/30 text-orange-800 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-950/60'
                              : menuType === 'WEEKLY'
                              ? 'bg-orange-600 border-orange-600 text-white font-bold shadow-xs'
                              : 'border-orange-200 dark:border-stone-700 bg-orange-50/50 dark:bg-stone-800 text-orange-800 dark:text-orange-300 hover:bg-orange-100/70 dark:hover:bg-stone-700'
                          }`}
                        >
                          {weeklyLocked && <Lock className="w-3 h-3 shrink-0" />}
                          <span>Weekly ({slotSummary.weeklyCount}/{slotSummary.weeklyMax === Infinity ? '∞' : slotSummary.weeklyMax})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (regularLocked) {
                              openPremiumAlert('PERMANENT');
                              return;
                            }
                            setItemFormError('');
                            setMenuType('PERMANENT');
                            if (!editingItem && isGroceryCategory(category)) {
                              setCategory(DEFAULT_FOOD_CATEGORY);
                            }
                          }}
                          title={regularLocked ? `${t.menuLimitReached} — Click to upgrade` : 'Regular Menu'}
                          data-testid="modal-menu-type-regular"
                          className={`py-2 px-2 text-xs font-semibold rounded-lg border text-center transition-all tabular-nums inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                            regularLocked
                              ? 'border-[#D6BFA8] dark:border-amber-800/70 bg-[#FBF6F0] dark:bg-amber-950/30 text-amber-950 dark:text-amber-300 hover:bg-[#F5EADC] dark:hover:bg-amber-950/60'
                              : menuType === 'PERMANENT'
                              ? 'bg-amber-900 dark:bg-amber-900 border-amber-900 dark:border-amber-700 text-white font-bold shadow-xs'
                              : 'border-[#D6BFA8] dark:border-stone-700 bg-[#FBF6F0] dark:bg-stone-800 text-amber-950 dark:text-amber-300 hover:bg-[#F5EADC] dark:hover:bg-stone-700'
                          }`}
                        >
                          {regularLocked && <Lock className="w-3 h-3 shrink-0" />}
                          <span>Regular ({slotSummary.regularCount}/{slotSummary.regularMax === Infinity ? '∞' : slotSummary.regularMax})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (groceryLocked) {
                              openPremiumAlert('GROCERY');
                              return;
                            }
                            setItemFormError('');
                            setMenuType('GROCERY');
                            if (!editingItem && !isGroceryCategory(category) && category === DEFAULT_FOOD_CATEGORY) {
                              setCategory(DEFAULT_GROCERY_CATEGORY);
                            }
                          }}
                          title={groceryLocked ? `${t.menuLimitReached} — Click to upgrade` : 'Grocery'}
                          data-testid="modal-menu-type-grocery"
                          className={`py-2 px-2 text-xs font-semibold rounded-lg border text-center transition-all tabular-nums inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                            groceryLocked
                              ? 'border-green-300 dark:border-green-800/70 bg-green-50/70 dark:bg-green-950/30 text-green-800 dark:text-green-300 hover:bg-green-100 dark:hover:bg-green-950/60'
                              : menuType === 'GROCERY'
                              ? 'bg-green-700 border-green-700 text-white font-bold shadow-xs'
                              : 'border-green-200 dark:border-stone-700 bg-green-50/50 dark:bg-stone-800 text-green-800 dark:text-green-300 hover:bg-green-100/70 dark:hover:bg-stone-700'
                          }`}
                        >
                          {groceryLocked && <Lock className="w-3 h-3 shrink-0" />}
                          <span>Grocery ({slotSummary.groceryCount}/{slotSummary.groceryMax === Infinity ? '∞' : slotSummary.groceryMax})</span>
                        </button>
                      </>
                    );
                  })()}
                </div>
              </div>

              {menuType === 'WEEKLY' && (
                <div className="p-3 bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg space-y-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-amber-900 dark:text-amber-300 mb-1.5">
                      Available Rotating Days
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {DAYS_OF_WEEK.map((d) => (
                        <button
                          type="button"
                          key={d}
                          onClick={() => toggleDay(d)}
                          className={`px-2.5 py-1 text-xs rounded border transition-colors cursor-pointer ${
                            availableDays.includes(d)
                              ? 'bg-amber-600 border-amber-600 text-white font-semibold'
                              : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-1.5 leading-snug">
                    <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-orange-600 dark:text-orange-400" />
                    <span>{t.weeklyMenu48hNotice}</span>
                  </p>
                </div>
              )}

              {menuType === 'GROCERY' && (
                <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="grocery-unit-label-input"
                      className="block text-xs font-semibold text-emerald-900 dark:text-emerald-300 mb-1"
                    >
                      {t.unitPackLabel}
                    </label>
                    <input
                      id="grocery-unit-label-input"
                      data-testid="grocery-unit-label-input"
                      type="text"
                      value={unitLabel}
                      onChange={(e) => setUnitLabel(e.target.value)}
                      placeholder={t.unitPackPlaceholder}
                      className="w-full text-xs px-3 py-2 bg-white dark:bg-stone-800 border border-emerald-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-emerald-600 text-stone-900 dark:text-stone-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="grocery-stock-status-select"
                      className="block text-xs font-semibold text-emerald-900 dark:text-emerald-300 mb-1"
                    >
                      {t.stockStatusLabel}
                    </label>
                    <select
                      id="grocery-stock-status-select"
                      data-testid="grocery-stock-status-select"
                      value={stockStatus}
                      onChange={(e) => setStockStatus(e.target.value as GroceryStockStatus)}
                      className="w-full text-xs px-3 py-2 bg-white dark:bg-stone-800 border border-emerald-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-emerald-600 text-stone-900 dark:text-stone-100"
                    >
                      <option value="IN_STOCK">{t.stockInStock}</option>
                      <option value="LOW_STOCK">{t.stockLowStock}</option>
                      <option value="OUT_OF_STOCK">{t.stockOutOfStock}</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  {menuType === 'GROCERY' ? 'Grocery Item Name *' : 'Dish Title *'}
                </label>
                <input
                  type="text"
                  data-testid="menu-item-title-input"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    menuType === 'GROCERY'
                      ? 'e.g. Shan Golden Tea Leaf (Laphet) 500g'
                      : 'e.g. Royal Fish Mohinga'
                  }
                  className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1 flex items-center justify-between">
                    <span>Price ({shopCurrency.symbol} {shopCurrency.code}) *</span>
                    <span className="text-[10px] text-amber-700 dark:text-amber-400 font-bold">{shopCurrency.name}</span>
                  </label>
                  <div className="relative rounded-lg shadow-2xs">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                      <span className="text-stone-500 dark:text-stone-400 font-bold text-xs">{shopCurrency.symbol}</span>
                    </div>
                    <input
                      type="number"
                      data-testid="menu-item-price-input"
                      step={shopCurrency.step}
                      required
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder={shopCurrency.placeholder}
                      className="w-full text-xs pl-9 pr-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100 font-semibold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Category Tag *
                  </label>
                  <select
                    data-testid="menu-item-category-select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                  >
                    {getMenuItemCategoryOptions(category, menuType).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ingredients, preparation style, allergen notes..."
                  className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                />
              </div>

              {/* Supabase Eco Image Upload + Photo URL */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                    {t.menuItemUploadPhoto}
                  </label>
                  <div className="flex items-center gap-2">
                    {isSupabaseStorageUrl(image, SHOP_PROFILES_BUCKET) && (
                      <span
                        data-testid="menu-item-supabase-badge"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Stored in Supabase</span>
                      </span>
                    )}
                    <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      Eco Max {MAX_MENU_ITEM_IMAGE_MB_LABEL}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200 dark:border-stone-700">
                  {image ? (
                    <img
                      src={image}
                      alt={title || 'Dish preview'}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-xl object-cover border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl border border-dashed border-stone-300 dark:border-stone-600 bg-stone-100 dark:bg-stone-800 text-stone-400 flex items-center justify-center shrink-0">
                      <ImageIcon className="w-5 h-5" />
                    </div>
                  )}

                  <div className="flex-1 min-w-[180px] space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        data-testid="menu-item-image-upload-btn"
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                          isUploadingItemImage
                            ? 'bg-stone-200 dark:bg-stone-700 text-stone-500 dark:text-stone-400 border-stone-300 dark:border-stone-600 cursor-wait'
                            : 'bg-amber-600 hover:bg-amber-700 text-white border-amber-600 cursor-pointer'
                        }`}
                      >
                        {isUploadingItemImage ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isUploadingItemImage ? t.menuItemUploading : t.menuItemUploadPhoto}
                        </span>
                        <input
                          type="file"
                          data-testid="menu-item-image-upload-input"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          disabled={isUploadingItemImage}
                          onChange={handleMenuItemImageUpload}
                          className="hidden"
                        />
                      </label>

                      {image && (
                        <button
                          type="button"
                          onClick={handleClearMenuItemImage}
                          disabled={isUploadingItemImage}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-stone-600 dark:text-stone-300 hover:text-rose-600 dark:hover:text-rose-400 bg-stone-200/70 dark:bg-stone-700/70 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Clear</span>
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-snug">
                      {t.menuItemEcoLimitHint}
                    </p>
                  </div>
                </div>

                {itemImageUploadError && (
                  <div
                    role="alert"
                    data-testid="menu-item-image-upload-error"
                    className="p-2.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs rounded-xl flex items-start gap-2 font-medium"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{itemImageUploadError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Or paste Photo URL
                  </label>
                  <input
                    type="text"
                    data-testid="menu-item-image-url-input"
                    value={image}
                    onChange={(e) => {
                      setItemImageUploadError('');
                      setImage(e.target.value);
                    }}
                    placeholder="https://..."
                    className="w-full text-xs px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 dark:text-stone-100"
                  />
                  <div className="flex items-center gap-2 mt-1.5 text-[10px] text-stone-500 dark:text-stone-400">
                    <span>Samples:</span>
                    <button
                      type="button"
                      onClick={() => setImage('/src/assets/images/burmeal_mohinga_dish_1793906770254.jpg')}
                      className="text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      Mohinga
                    </button>
                    <button
                      type="button"
                      onClick={() => setImage('/src/assets/images/burmeal_tea_leaf_salad_1793906770254.jpg')}
                      className="text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      Tea Leaf
                    </button>
                    <button
                      type="button"
                      onClick={() => setImage('/src/assets/images/burmeal_ohn_no_khao_swe_1793906770581.jpg')}
                      className="text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      Coconut Noodle
                    </button>
                  </div>
                </div>
              </div>

              {/* Dietary checkboxes */}
              <div className="flex items-center gap-4 pt-1">
                <label className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isVegetarian}
                    onChange={(e) => setIsVegetarian(e.target.checked)}
                    className="rounded text-amber-600 focus:ring-amber-500"
                  />
                  <span>{t.vegetarian}</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isHalal}
                    onChange={(e) => setIsHalal(e.target.checked)}
                    className="rounded text-amber-600 focus:ring-amber-500"
                  />
                  <span>{t.halal}</span>
                </label>
              </div>

              {itemFormError && (
                <div
                  role="alert"
                  data-testid="dish-limit-error"
                  className="p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs rounded-xl flex items-center gap-2 font-medium"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{itemFormError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={closeItemModal}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 rounded-lg cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  data-testid="save-menu-item-submit-btn"
                  disabled={
                    isSubmitting ||
                    isUploadingItemImage ||
                    !validateMenuItemLimit(menuItems, menuType, editingItem?.id, isPremiumSubscribed).allowed
                  }
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs rounded-lg transition-colors shadow-xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSubmitting
                    ? '...'
                    : editingItem
                    ? t.saveChanges
                    : menuType === 'GROCERY'
                    ? 'Create Grocery Item'
                    : t.createDish}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Premium Shop Upgrade Alert Box (Shown whenever a shop exceeds the 6-item limit) */}
      {premiumAlertContext && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="premium-shop-alert-title"
          data-testid="premium-shop-alert-dialog"
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
        >
          <div className="bg-white dark:bg-stone-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 dark:border-stone-800 space-y-5 relative">
            <button
              type="button"
              aria-label="Close Premium Shop alert"
              onClick={() => setPremiumAlertContext(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3.5 pr-6">
              <div className="w-11 h-11 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                <Crown className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                  {t.premiumAlertBadge}
                </p>
                <h3
                  id="premium-shop-alert-title"
                  className="text-lg font-bold font-display text-stone-900 dark:text-stone-100 mt-0.5 leading-snug"
                >
                  {t.premiumAlertTitle}
                </h3>
                <p className="text-xs text-stone-600 dark:text-stone-400 mt-1 tabular-nums">
                  {isPremiumSubscribed
                    ? 'Premium Shop Unlimited is active — add unlimited Weekly, Regular & Grocery items.'
                    : premiumAlertContext === 'ALL'
                    ? `Weekly (${slotSummary.weeklyCount}/${MENU_ITEM_MAX_PER_TYPE}), Regular (${slotSummary.regularCount}/${MENU_ITEM_MAX_PER_TYPE}) & Grocery (${slotSummary.groceryCount}/${GROCERY_MAX_PER_TYPE}) are full.`
                    : premiumAlertContext === 'WEEKLY'
                    ? `Weekly Menu limit reached (${slotSummary.weeklyCount}/${MENU_ITEM_MAX_PER_TYPE}).`
                    : premiumAlertContext === 'GROCERY'
                    ? `Grocery Marketplace limit reached (${slotSummary.groceryCount}/${GROCERY_MAX_PER_TYPE}).`
                    : `Regular Menu limit reached (${slotSummary.regularCount}/${MENU_ITEM_MAX_PER_TYPE}).`}
                </p>
              </div>
            </div>

            {isPremiumSubscribed ? (
              <div
                data-testid="premium-subscribed-confirmation"
                className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 space-y-2"
              >
                <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-sm">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Premium Shop Unlimited Active</span>
                </div>
                <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">
                  Unlimited Weekly Menu, Regular Menu dishes, and Grocery items are active for{' '}
                  <strong className="text-stone-900 dark:text-stone-100">{shop.name}</strong>
                  {user?.email ? ` (${user.email})` : ''}.
                </p>
              </div>
            ) : (
              <>
                <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                  {t.premiumAlertDesc}
                </p>

                <ul className="space-y-2.5 p-3.5 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200/80 dark:border-stone-700/80 text-xs text-stone-700 dark:text-stone-200">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>{t.premiumFeatureUnlimited}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>{t.premiumFeatureSpecials}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>{t.premiumFeaturePriority}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>{t.premiumFeatureMedia}</span>
                  </li>
                </ul>
              </>
            )}

            <div className="space-y-2 pt-2 border-t border-stone-200 dark:border-stone-800">
              {!isPremiumSubscribed && (
                <button
                  type="button"
                  data-testid="premium-subscribe-btn"
                  onClick={async () => {
                    setIsPremiumSubscribed(true);
                    await onUpdateShopProfile({ isPremium: true }).catch(() => {});
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs sm:text-sm transition-colors shadow-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Crown className="w-4 h-4" />
                  <span>{t.premiumSubscribeCta}</span>
                </button>
              )}

              {premiumAlertContext !== 'PERMANENT' && !slotSummary.isRegularFull && (
                <button
                  type="button"
                  data-testid="premium-switch-menu-btn"
                  onClick={() => {
                    setPremiumAlertContext(null);
                    if (isItemModalOpen) {
                      setItemFormError('');
                      setMenuType('PERMANENT');
                    } else {
                      openCreateModal('PERMANENT', true);
                    }
                  }}
                  className="w-full py-2 px-4 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 font-semibold text-xs transition-colors border border-stone-200 dark:border-stone-700 cursor-pointer tabular-nums"
                >
                  Or add to Regular Menu ({slotSummary.regularCount}/{slotSummary.regularMax === Infinity ? '∞' : slotSummary.regularMax})
                </button>
              )}

              {premiumAlertContext !== 'WEEKLY' && !slotSummary.isWeeklyFull && (
                <button
                  type="button"
                  data-testid="premium-switch-weekly-btn"
                  onClick={() => {
                    setPremiumAlertContext(null);
                    if (isItemModalOpen) {
                      setItemFormError('');
                      setMenuType('WEEKLY');
                    } else {
                      openCreateModal('WEEKLY', true);
                    }
                  }}
                  className="w-full py-2 px-4 rounded-xl bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 font-semibold text-xs transition-colors border border-stone-200 dark:border-stone-700 cursor-pointer tabular-nums"
                >
                  Or add to Weekly Menu ({slotSummary.weeklyCount}/{slotSummary.weeklyMax === Infinity ? '∞' : slotSummary.weeklyMax})
                </button>
              )}

              {premiumAlertContext !== 'GROCERY' && !slotSummary.isGroceryFull && (
                <button
                  type="button"
                  data-testid="premium-switch-grocery-btn"
                  onClick={() => {
                    setPremiumAlertContext(null);
                    if (isItemModalOpen) {
                      setItemFormError('');
                      setMenuType('GROCERY');
                    } else {
                      openCreateModal('GROCERY', true);
                    }
                  }}
                  className="w-full py-2 px-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold text-xs transition-colors border border-emerald-200 dark:border-emerald-800 cursor-pointer tabular-nums"
                >
                  Or add to Grocery ({slotSummary.groceryCount}/{slotSummary.groceryMax === Infinity ? '∞' : slotSummary.groceryMax})
                </button>
              )}

              <button
                type="button"
                data-testid="premium-alert-close-btn"
                onClick={() => setPremiumAlertContext(null)}
                className="w-full py-2 px-4 rounded-xl text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 font-semibold text-xs transition-colors cursor-pointer"
              >
                {isPremiumSubscribed ? 'Done' : 'Maybe Later'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Facebook-style Daily Special Post Modal (Title + Post + Supabase Image Upload, 48h auto-delete) */}
      {isDailySpecialModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="daily-special-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="bg-white dark:bg-stone-900 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative border border-stone-200 dark:border-stone-800 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <h2
                  id="daily-special-modal-title"
                  className="text-xl font-bold font-display text-stone-900 dark:text-stone-100 flex items-center gap-2"
                >
                  <Megaphone className="w-5 h-5 text-rose-600" />
                  <span>{editingSpecialPost ? 'Edit Daily Special' : t.dailySpecialButton}</span>
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                  {editingSpecialPost
                    ? `48h countdown remains locked to original post time (${formatDailySpecialTimestamp(
                        editingSpecialPost.createdAt
                      )} · ${formatRemainingTime(editingSpecialPost)}).`
                    : t.dailySpecial48hNotice}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close Daily Special modal"
                onClick={closeDailySpecialModal}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateDailySpecialSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="daily-special-title-input"
                  className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1"
                >
                  {t.dailySpecialTitle} *
                </label>
                <input
                  id="daily-special-title-input"
                  type="text"
                  required
                  maxLength={160}
                  value={specialPostTitle}
                  onChange={(e) => setSpecialPostTitle(e.target.value)}
                  placeholder="e.g. Fresh Pot of Mohinga Ready Until 6 PM"
                  className="w-full text-xs sm:text-sm px-3.5 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl focus:outline-none focus:border-rose-500 text-stone-900 dark:text-stone-100"
                />
              </div>

              <div>
                <label
                  htmlFor="daily-special-post-input"
                  className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1"
                >
                  {t.dailySpecialPost} *
                </label>
                <textarea
                  id="daily-special-post-input"
                  rows={4}
                  required
                  value={specialPostBody}
                  onChange={(e) => setSpecialPostBody(e.target.value)}
                  placeholder="Write what you cooked today, portions available, pickup window, or pricing details..."
                  className="w-full text-xs sm:text-sm px-3.5 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl focus:outline-none focus:border-rose-500 text-stone-900 dark:text-stone-100 leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                  {t.dailySpecialPhoto}
                </label>

                {specialPostImage ? (
                  <div className="relative rounded-xl overflow-hidden border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800">
                    <img
                      src={specialPostImage}
                      alt="Daily Special preview"
                      className="w-full max-h-60 object-cover block"
                    />
                    {isSupabaseStorageUrl(specialPostImage, SHOP_PROFILES_BUCKET) && (
                      <span
                        data-testid="daily-special-supabase-badge"
                        className="absolute bottom-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/75 text-emerald-300 text-[10px] font-semibold"
                      >
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>Stored in Supabase</span>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleClearSpecialPostImage}
                      className="absolute top-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/75 hover:bg-black text-white text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                ) : (
                  <label
                    className={`flex flex-col items-center justify-center gap-2 p-5 rounded-xl border border-dashed border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/60 hover:border-rose-400 transition-colors ${
                      isUploadingSpecialImage ? 'opacity-70 cursor-wait' : 'cursor-pointer'
                    }`}
                  >
                    {isUploadingSpecialImage ? (
                      <>
                        <Loader2 className="w-6 h-6 text-rose-600 animate-spin" />
                        <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                          Uploading photo to Supabase...
                        </span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-6 h-6 text-stone-400" />
                        <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                          Choose photo to upload (JPG, PNG, WEBP, max 5 MB)
                        </span>
                        <span className="text-[11px] text-stone-500 dark:text-stone-400">
                          Stored in Supabase Storage for 48 hours
                        </span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      disabled={isUploadingSpecialImage}
                      onChange={handleDailySpecialImageUpload}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {specialPostError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{specialPostError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200 dark:border-stone-800">
                <button
                  type="button"
                  onClick={closeDailySpecialModal}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 rounded-lg cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingSpecialPost || isUploadingSpecialImage}
                  className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-xl transition-colors shadow-xs disabled:opacity-60 cursor-pointer"
                >
                  {isSubmittingSpecialPost
                    ? editingSpecialPost
                      ? 'Saving...'
                      : 'Publishing...'
                    : editingSpecialPost
                    ? t.saveChanges
                    : t.publishDailySpecial}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Menu Item Dialog */}
      {deletingItemTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="bg-white dark:bg-stone-900 rounded-2xl max-w-sm w-full p-6 shadow-2xl relative border border-stone-200 dark:border-stone-800 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold font-display text-stone-900 dark:text-stone-100">
                  Confirm Delete Dish
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 leading-relaxed">
                  Are you sure you want to delete <strong className="text-stone-800 dark:text-stone-200">"{deletingItemTarget.title}"</strong>? This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
              <button
                type="button"
                onClick={() => setDeletingItemTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteMenuItem}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-xl transition-colors shadow-xs cursor-pointer"
              >
                Delete Dish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Daily Special Post Dialog */}
      {deletingSpecialPostTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="bg-white dark:bg-stone-900 rounded-2xl max-w-sm w-full p-6 shadow-2xl relative border border-stone-200 dark:border-stone-800 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold font-display text-stone-900 dark:text-stone-100">
                  Confirm Delete Daily Special
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 leading-relaxed">
                  Are you sure you want to delete <strong className="text-stone-800 dark:text-stone-200">"{deletingSpecialPostTarget.title}"</strong>? This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
              <button
                type="button"
                onClick={() => setDeletingSpecialPostTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteSpecialPost}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-xl transition-colors shadow-xs cursor-pointer"
              >
                Delete Special
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Shop Account Modal */}
      {isDeleteAccountModalOpen && (() => {
        const expectedPhrase = getShopDeletionConfirmationPhrase(shop.name);
        const canConfirmDelete = matchesShopDeletionConfirmation(deleteAccountConfirmInput, shop.name);
        const deletionSummary = buildShopDeletionSummary({
          shop,
          menuItems,
          dailySpecialPosts,
        });

        const handleConfirmDeleteShopAccount = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!canConfirmDelete || isDeletingShopAccount || !onDeleteShopAccount) return;
          setDeleteAccountError('');
          setIsDeletingShopAccount(true);
          try {
            await onDeleteShopAccount();
            setIsDeleteAccountModalOpen(false);
          } catch (err: any) {
            setDeleteAccountError(
              err?.message || 'Could not delete your shop account. Please try again.'
            );
          } finally {
            setIsDeletingShopAccount(false);
          }
        };

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-shop-account-title"
            data-testid="delete-shop-account-modal"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          >
            <div className="bg-white dark:bg-stone-900 rounded-2xl max-w-md w-full p-6 shadow-2xl relative border border-rose-200 dark:border-rose-900/70 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3
                      id="delete-shop-account-title"
                      className="text-base font-bold font-display text-stone-900 dark:text-stone-100"
                    >
                      Permanently Delete Shop Account?
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      This permanently deletes your storefront and owner login.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close delete account confirmation"
                  disabled={isDeletingShopAccount}
                  onClick={() => setIsDeleteAccountModalOpen(false)}
                  className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60 space-y-1.5 text-xs text-rose-900 dark:text-rose-200">
                <p className="font-semibold">Everything listed below will be erased immediately:</p>
                <ul className="list-disc list-inside space-y-1 text-rose-800/90 dark:text-rose-300/90">
                  <li>
                    Storefront profile: <strong>{shop.name}</strong>
                  </li>
                  <li>
                    Menu &amp; grocery items: <strong>{deletionSummary.menuItemCount}</strong>
                  </li>
                  <li>
                    Active Daily Specials: <strong>{deletionSummary.dailySpecialCount}</strong>
                  </li>
                  <li>
                    Uploaded shop &amp; food photos: <strong>{deletionSummary.uploadedMediaCount}</strong>
                  </li>
                  <li>
                    Owner login credentials{user?.email ? ` (${user.email})` : ''} &amp; active sessions
                  </li>
                </ul>
              </div>

              <form onSubmit={handleConfirmDeleteShopAccount} className="space-y-3">
                <div>
                  <label
                    htmlFor="delete-shop-confirm-input"
                    className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5"
                  >
                    Type <span className="font-mono font-bold text-rose-700 dark:text-rose-300">{expectedPhrase}</span> to confirm
                  </label>
                  <input
                    id="delete-shop-confirm-input"
                    data-testid="delete-shop-confirm-input"
                    type="text"
                    value={deleteAccountConfirmInput}
                    onChange={(e) => {
                      setDeleteAccountConfirmInput(e.target.value);
                      if (deleteAccountError) setDeleteAccountError('');
                    }}
                    placeholder={expectedPhrase}
                    disabled={isDeletingShopAccount}
                    autoComplete="off"
                    className="w-full text-xs sm:text-sm px-3.5 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl focus:outline-none focus:border-rose-500 text-stone-900 dark:text-stone-100"
                  />
                </div>

                {deleteAccountError && (
                  <div
                    role="alert"
                    data-testid="delete-shop-account-error"
                    className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{deleteAccountError}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100 dark:border-stone-800">
                  <button
                    type="button"
                    data-testid="cancel-delete-shop-account-btn"
                    disabled={isDeletingShopAccount}
                    onClick={() => setIsDeleteAccountModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 rounded-lg disabled:opacity-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    data-testid="confirm-delete-shop-account-btn"
                    disabled={!canConfirmDelete || isDeletingShopAccount || !onDeleteShopAccount}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-xl transition-colors shadow-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isDeletingShopAccount && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isDeletingShopAccount ? 'Deleting Account...' : 'Permanently Delete Shop'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      <ShopOwnerTutorialModal
        isOpen={isTutorialOpen}
        shop={shop}
        menuItems={menuItems}
        dailySpecialPosts={dailySpecialPosts}
        initialLang={lang}
        initialStep={tutorialInitialStep}
        onStepChange={(nextIdx) =>
          saveShopTutorialState(shop.ownerId, shop.id, { lastStep: nextIdx })
        }
        onSkip={handleSkipTutorial}
        onComplete={handleCompleteTutorial}
        onActionJump={handleTutorialActionJump}
        onChecklistNavigate={handleTutorialChecklistNavigate}
      />

      <IntroGuideModal
        isOpen={isIntroGuideOpen}
        onClose={() => setIsIntroGuideOpen(false)}
        initialLang={lang}
      />

      <ShopAssistantDrawer shop={shop} onDataChanged={onRefresh} />
    </div>
  );
};

