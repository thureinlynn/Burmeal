import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { firebaseConfig } from '../firebase';
import { normalizeShopServiceBadges } from '../utils/shopServiceBadges';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const serverDb = getFirestore(app);

export async function syncShopToFirestore(shop: any) {
  try {
    const ref = doc(serverDb, 'shops', shop.id);
    const lat = shop.latitude ?? null;
    const lng = shop.longitude ?? null;
    const payload: Record<string, any> = {
      id: shop.id,
      ownerId: shop.ownerId || shop.owner_id,
      ownerEmail: (shop.ownerEmail || shop.owner_email || '').trim().toLowerCase(),
      name: shop.name,
      bio: shop.bio || '',
      coverImage: shop.coverImage || shop.cover_image || '',
      avatarImage: shop.avatarImage || shop.avatar_image || '',
      profileImageUrl: shop.profileImageUrl || shop.profile_image_url || '',
      status: shop.status || 'APPROVED',
      cuisineType: shop.cuisineType || shop.cuisine_type || 'Burmese Cuisine',
      locationArea: shop.locationArea || shop.location_area || '',
      address: shop.address || '',
      city: shop.city || '',
      region: shop.region || '',
      country: shop.country || '',
      facebookUrl: shop.facebookUrl || shop.facebook_url || '',
      website: shop.website || shop.website_url || '',
      whatsappPhone: shop.whatsappPhone || shop.whatsapp_phone || '',
      viberPhone: shop.viberPhone || shop.viber_phone || '',
      lineId: shop.lineId || shop.line_id || '',
      phoneNumber: shop.phoneNumber || shop.phone_number || '',
      isOpen: shop.isOpen !== undefined ? Boolean(shop.isOpen) : shop.is_open === undefined ? true : Boolean(shop.is_open),
      operatingHours: shop.operatingHours || shop.operating_hours || '8:00 AM - 8:00 PM',
      serviceBadges: normalizeShopServiceBadges(shop.serviceBadges ?? shop.service_badges),
      isPremium: Boolean(shop.isPremium ?? shop.is_premium),
      createdAt: shop.createdAt || shop.created_at || new Date().toISOString(),
    };
    if (typeof lat === 'number' && Number.isFinite(lat)) {
      payload.latitude = lat;
    }
    if (typeof lng === 'number' && Number.isFinite(lng)) {
      payload.longitude = lng;
    }
    await setDoc(ref, payload, { merge: true });
  } catch (err) {
    console.warn('syncShopToFirestore error:', err);
  }
}

export async function syncMenuItemToFirestore(item: any, shop?: any) {
  try {
    const menuType = item.menuType || item.menu_type || 'PERMANENT';
    const createdAt = item.createdAt || item.created_at || new Date().toISOString();
    const rawExpiry = item.expiresAt || item.expires_at || null;
    const expiresAt =
      menuType === 'WEEKLY'
        ? rawExpiry || new Date(Date.parse(createdAt) + 48 * 60 * 60 * 1000).toISOString()
        : null;
    const payload = {
      id: item.id,
      shopId: item.shopId || item.shop_id,
      shopName: item.shopName || shop?.name || '',
      shopCountry: item.shopCountry || shop?.country || '',
      shopRegion: item.shopRegion || shop?.region || '',
      shopCity: item.shopCity || shop?.city || '',
      country: item.country || shop?.country || '',
      title: item.title,
      description: item.description || '',
      image: item.image || '',
      imageStoragePath: item.imageStoragePath || item.image_storage_path || null,
      price: Number(item.price) || 0,
      category: item.category || 'Noodles & Broth',
      menuType,
      isVegetarian: Boolean(item.isVegetarian ?? item.is_vegetarian),
      isHalal: Boolean(item.isHalal ?? item.is_halal),
      specialDate: item.specialDate || item.special_date || null,
      availableDays: item.availableDays || (item.available_days ? JSON.parse(item.available_days) : null),
      unitLabel: item.unitLabel || item.unit_label || null,
      stockStatus: item.stockStatus || item.stock_status || null,
      createdAt,
      expiresAt,
    };
    await Promise.all([
      setDoc(doc(serverDb, 'menu_items', item.id), payload, { merge: true }),
      setDoc(doc(serverDb, 'items', item.id), payload, { merge: true }),
    ]);
  } catch (err) {
    console.warn('syncMenuItemToFirestore error:', err);
  }
}

export async function getMenuItemFromFirestore(itemId: string): Promise<any | null> {
  try {
    const snap = await getDoc(doc(serverDb, 'menu_items', itemId));
    return snap.exists() ? snap.data() : null;
  } catch (err) {
    console.warn('getMenuItemFromFirestore error:', err);
    return null;
  }
}

export async function deleteMenuItemFromFirestore(itemId: string) {
  try {
    await Promise.all([
      deleteDoc(doc(serverDb, 'menu_items', itemId)),
      deleteDoc(doc(serverDb, 'items', itemId)),
    ]);
  } catch (err) {
    console.warn('deleteMenuItemFromFirestore error:', err);
  }
}

export async function syncDailySpecialToFirestore(post: any) {
  try {
    const payload: Record<string, any> = {
      id: post.id,
      shopId: post.shopId || post.shop_id,
      shopName: post.shopName || post.shop_name || 'Local Kitchen',
      shopAvatarImage: post.shopAvatarImage || post.shop_avatar_image || '',
      shopCountry: post.shopCountry || post.shop_country || '',
      shopRegion: post.shopRegion || post.shop_region || '',
      shopCity: post.shopCity || post.shop_city || '',
      title: post.title,
      post: post.post,
      image: post.image || '',
      imageStoragePath: post.imageStoragePath || post.image_storage_path || '',
      createdAt: post.createdAt || post.created_at || new Date().toISOString(),
      expiresAt: post.expiresAt || post.expires_at,
    };
    await setDoc(doc(serverDb, 'daily_special_posts', post.id), payload, { merge: true });
  } catch (err) {
    console.warn('syncDailySpecialToFirestore error:', err);
  }
}

export async function deleteDailySpecialFromFirestore(postId: string) {
  try {
    await deleteDoc(doc(serverDb, 'daily_special_posts', postId));
  } catch (err) {
    console.warn('deleteDailySpecialFromFirestore error:', err);
  }
}


export async function syncUserToFirestore(user: any) {
  try {
    const payload = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      avatarUrl: user.avatarUrl || user.avatar_url || '',
      createdAt: user.createdAt || user.created_at || new Date().toISOString(),
    };
    await Promise.all([
      setDoc(doc(serverDb, 'users', user.id), payload, { merge: true }),
      setDoc(doc(serverDb, 'accounts', user.id), payload, { merge: true }),
      setDoc(doc(serverDb, 'user_accounts', user.id), payload, { merge: true }),
    ]);
  } catch (err) {
    console.warn('syncUserToFirestore error:', err);
  }
}

export async function syncFollowToFirestore(
  customerId: string,
  shopId: string,
  isFollowed: boolean,
  customerEmail?: string,
  countUpdate?: { delta: number; sqliteFollowerCount?: number }
) {
  try {
    const followId = `${customerId}_${shopId}`;
    const ref = doc(serverDb, 'follows', followId);
    if (isFollowed) {
      await setDoc(ref, {
        id: followId,
        customerId,
        customerEmail: customerEmail ? customerEmail.trim().toLowerCase() : '',
        shopId,
        createdAt: new Date().toISOString(),
      }).catch(() => {});
    } else {
      await deleteDoc(ref).catch(() => {});
    }

    if (countUpdate && countUpdate.delta !== 0) {
      const shopRef = doc(serverDb, 'shops', shopId);
      const shopSnap = await getDoc(shopRef).catch(() => null);
      if (shopSnap?.exists()) {
        const currentFsCount =
          typeof shopSnap.data()?.followerCount === 'number'
            ? Math.max(0, Math.floor(shopSnap.data()!.followerCount))
            : 0;
        const nextCount =
          countUpdate.delta > 0
            ? Math.max(countUpdate.sqliteFollowerCount ?? 0, currentFsCount + countUpdate.delta)
            : Math.max(0, currentFsCount + countUpdate.delta);
        await setDoc(shopRef, { followerCount: nextCount }, { merge: true }).catch(() => {});
      }
    }
  } catch (err) {
    console.warn('syncFollowToFirestore error:', err);
  }
}

export async function syncSavedItemToFirestore(
  customerId: string,
  itemId: string,
  isSaved: boolean,
  customerEmail?: string,
  countUpdate?: { delta: number; sqliteSaveCount?: number }
) {
  try {
    const savedId = `${customerId}_${itemId}`;
    const ref = doc(serverDb, 'saved_items', savedId);
    if (isSaved) {
      await setDoc(ref, {
        id: savedId,
        customerId,
        customerEmail: customerEmail ? customerEmail.trim().toLowerCase() : '',
        itemId,
        createdAt: new Date().toISOString(),
      }).catch(() => {});
    } else {
      await deleteDoc(ref).catch(() => {});
    }

    if (countUpdate && countUpdate.delta !== 0) {
      const menuItemRef = doc(serverDb, 'menu_items', itemId);
      const legacyItemRef = doc(serverDb, 'items', itemId);
      const [primarySnap, legacySnap] = await Promise.all([
        getDoc(menuItemRef).catch(() => null),
        getDoc(legacyItemRef).catch(() => null),
      ]);
      const activeSnap = primarySnap?.exists()
        ? primarySnap
        : legacySnap?.exists()
        ? legacySnap
        : null;
      if (activeSnap) {
        const currentFsCount =
          typeof activeSnap.data()?.saveCount === 'number'
            ? Math.max(0, Math.floor(activeSnap.data()!.saveCount))
            : 0;
        const nextCount =
          countUpdate.delta > 0
            ? Math.max(countUpdate.sqliteSaveCount ?? 0, currentFsCount + countUpdate.delta)
            : Math.max(0, currentFsCount + countUpdate.delta);
        await Promise.all([
          primarySnap?.exists()
            ? setDoc(menuItemRef, { saveCount: nextCount }, { merge: true }).catch(() => {})
            : Promise.resolve(),
          legacySnap?.exists()
            ? setDoc(legacyItemRef, { saveCount: nextCount }, { merge: true }).catch(() => {})
            : Promise.resolve(),
        ]);
      }
    }
  } catch (err) {
    console.warn('syncSavedItemToFirestore error:', err);
  }
}
