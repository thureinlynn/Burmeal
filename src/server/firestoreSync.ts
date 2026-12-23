import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  arrayUnion,
  arrayRemove,
  collection,
  query,
  where,
  increment,
} from 'firebase/firestore';
import { firebaseConfig } from '../firebaseConfig';
import { normalizeShopServiceBadges } from '../utils/shopServiceBadges';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const serverDb = getFirestore(app);

function isFirestorePermissionError(err: unknown): boolean {
  const code = typeof (err as any)?.code === 'string' ? (err as any).code : '';
  const msg = typeof (err as any)?.message === 'string' ? (err as any).message : '';
  return (
    code === 'permission-denied' ||
    code.endsWith('/permission-denied') ||
    msg.includes('Missing or insufficient permissions')
  );
}

export async function getShopsByIdsFromFirestore(
  shopIds: string[]
): Promise<Record<string, any>> {
  const uniqueIds = Array.from(
    new Set(shopIds.filter((id) => typeof id === 'string' && id.trim().length > 0))
  ).slice(0, 100);
  const result: Record<string, any> = {};
  if (uniqueIds.length === 0) return result;

  await Promise.all(
    uniqueIds.map(async (id) => {
      try {
        const snap = await getDoc(doc(serverDb, 'shops', id));
        if (snap.exists()) {
          result[id] = { id, ...snap.data() };
        }
      } catch (err) {
        if (!isFirestorePermissionError(err)) {
          console.warn('getShopsByIdsFromFirestore error:', err);
        }
      }
    })
  );
  return result;
}

export async function getMenuItemsByIdsFromFirestore(
  itemIds: string[]
): Promise<Record<string, any>> {
  const uniqueIds = Array.from(
    new Set(itemIds.filter((id) => typeof id === 'string' && id.trim().length > 0))
  ).slice(0, 100);
  const result: Record<string, any> = {};
  if (uniqueIds.length === 0) return result;

  await Promise.all(
    uniqueIds.map(async (id) => {
      try {
        const primarySnap = await getDoc(doc(serverDb, 'menu_items', id));
        if (primarySnap.exists()) {
          result[id] = { id, ...primarySnap.data() };
          return;
        }
        const legacySnap = await getDoc(doc(serverDb, 'items', id));
        if (legacySnap.exists()) {
          result[id] = { id, ...legacySnap.data() };
        }
      } catch (err) {
        if (!isFirestorePermissionError(err)) {
          console.warn('getMenuItemsByIdsFromFirestore error:', err);
        }
      }
    })
  );
  return result;
}

function extractIdList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of raw) {
    if (typeof val === 'string') {
      const clean = val.trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
      }
    }
  }
  return out;
}

export async function getFollowedShopIdsFromFirestore(
  customerId: string,
  customerEmail?: string
): Promise<string[] | null> {
  const cleanEmail = customerEmail ? customerEmail.trim().toLowerCase() : '';
  if (!customerId && !cleanEmail) return [];

  try {
    const ids = new Set<string>();
    let anySucceeded = false;

    const [userSnap, accountSnap, emailUsersSnap] = await Promise.all([
      customerId
        ? getDoc(doc(serverDb, 'users', customerId)).then((s) => {
            anySucceeded = true;
            return s;
          }).catch(() => null)
        : Promise.resolve(null),
      customerId
        ? getDoc(doc(serverDb, 'accounts', customerId)).then((s) => {
            anySucceeded = true;
            return s;
          }).catch(() => null)
        : Promise.resolve(null),
      cleanEmail
        ? getDocs(query(collection(serverDb, 'users'), where('email', '==', cleanEmail)))
            .then((s) => {
              anySucceeded = true;
              return s;
            })
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    if (userSnap?.exists() && Array.isArray(userSnap.data()?.followedShopIds)) {
      return extractIdList(userSnap.data()?.followedShopIds);
    }
    if (accountSnap?.exists()) {
      for (const id of extractIdList(accountSnap.data()?.followedShopIds)) ids.add(id);
    }
    if (emailUsersSnap) {
      emailUsersSnap.forEach((d) => {
        for (const id of extractIdList(d.data()?.followedShopIds)) ids.add(id);
      });
    }

    return anySucceeded ? Array.from(ids) : null;
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn('getFollowedShopIdsFromFirestore error:', err);
    }
    return null;
  }
}

export async function getSavedItemIdsFromFirestore(
  customerId: string,
  customerEmail?: string
): Promise<string[] | null> {
  const cleanEmail = customerEmail ? customerEmail.trim().toLowerCase() : '';
  if (!customerId && !cleanEmail) return [];

  try {
    const ids = new Set<string>();
    let anySucceeded = false;

    const [userSnap, accountSnap, emailUsersSnap] = await Promise.all([
      customerId
        ? getDoc(doc(serverDb, 'users', customerId)).then((s) => {
            anySucceeded = true;
            return s;
          }).catch(() => null)
        : Promise.resolve(null),
      customerId
        ? getDoc(doc(serverDb, 'accounts', customerId)).then((s) => {
            anySucceeded = true;
            return s;
          }).catch(() => null)
        : Promise.resolve(null),
      cleanEmail
        ? getDocs(query(collection(serverDb, 'users'), where('email', '==', cleanEmail)))
            .then((s) => {
              anySucceeded = true;
              return s;
            })
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    if (userSnap?.exists() && Array.isArray(userSnap.data()?.savedItemIds)) {
      return extractIdList(userSnap.data()?.savedItemIds);
    }
    if (accountSnap?.exists()) {
      for (const id of extractIdList(accountSnap.data()?.savedItemIds)) ids.add(id);
    }
    if (emailUsersSnap) {
      emailUsersSnap.forEach((d) => {
        for (const id of extractIdList(d.data()?.savedItemIds)) ids.add(id);
      });
    }

    return anySucceeded ? Array.from(ids) : null;
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn('getSavedItemIdsFromFirestore error:', err);
    }
    return null;
  }
}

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
    if (!isFirestorePermissionError(err)) {
      console.warn('syncShopToFirestore error:', err);
    }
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
    if (!isFirestorePermissionError(err)) {
      console.warn('syncMenuItemToFirestore error:', err);
    }
  }
}

export async function getMenuItemFromFirestore(itemId: string): Promise<any | null> {
  try {
    const snap = await getDoc(doc(serverDb, 'menu_items', itemId));
    return snap.exists() ? snap.data() : null;
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn('getMenuItemFromFirestore error:', err);
    }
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
    if (!isFirestorePermissionError(err)) {
      console.warn('deleteMenuItemFromFirestore error:', err);
    }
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
    if (!isFirestorePermissionError(err)) {
      console.warn('syncDailySpecialToFirestore error:', err);
    }
  }
}

export async function deleteDailySpecialFromFirestore(postId: string) {
  try {
    await deleteDoc(doc(serverDb, 'daily_special_posts', postId));
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn('deleteDailySpecialFromFirestore error:', err);
    }
  }
}

export async function deleteShopCascadeFromFirestore(
  shopId: string,
  knownItemIds: string[] = [],
  knownSpecialIds: string[] = []
) {
  if (!shopId) return;
  try {
    const [menuSnap, itemsSnap, specialsSnap, followsSnap] = await Promise.all([
      getDocs(query(collection(serverDb, 'menu_items'), where('shopId', '==', shopId))).catch(() => null),
      getDocs(query(collection(serverDb, 'items'), where('shopId', '==', shopId))).catch(() => null),
      getDocs(query(collection(serverDb, 'daily_special_posts'), where('shopId', '==', shopId))).catch(() => null),
      getDocs(query(collection(serverDb, 'follows'), where('shopId', '==', shopId))).catch(() => null),
    ]);

    const itemIds = new Set<string>(knownItemIds);
    menuSnap?.forEach((d) => itemIds.add(d.id));
    itemsSnap?.forEach((d) => itemIds.add(d.id));

    const specialIds = new Set<string>(knownSpecialIds);
    specialsSnap?.forEach((d) => specialIds.add(d.id));

    const ops: Array<Promise<unknown>> = [
      deleteDoc(doc(serverDb, 'shops', shopId)).catch(() => {}),
    ];

    for (const itemId of itemIds) {
      ops.push(deleteDoc(doc(serverDb, 'menu_items', itemId)).catch(() => {}));
      ops.push(deleteDoc(doc(serverDb, 'items', itemId)).catch(() => {}));
    }
    for (const postId of specialIds) {
      ops.push(deleteDoc(doc(serverDb, 'daily_special_posts', postId)).catch(() => {}));
    }
    followsSnap?.forEach((d) => {
      ops.push(deleteDoc(doc(serverDb, 'follows', d.id)).catch(() => {}));
    });

    await Promise.all(ops);
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn('deleteShopCascadeFromFirestore error:', err);
    }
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
    if (!isFirestorePermissionError(err)) {
      console.warn('syncUserToFirestore error:', err);
    }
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
    const userRef = doc(serverDb, 'users', customerId);
    const accountRef = doc(serverDb, 'accounts', customerId);
    const followArrayOp = isFollowed ? arrayUnion(shopId) : arrayRemove(shopId);

    await Promise.all([
      setDoc(userRef, { followedShopIds: followArrayOp }, { merge: true }).catch(() => {}),
      setDoc(accountRef, { followedShopIds: followArrayOp }, { merge: true }).catch(() => {}),
    ]);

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
    if (!isFirestorePermissionError(err)) {
      console.warn('syncFollowToFirestore error:', err);
    }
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
    const userRef = doc(serverDb, 'users', customerId);
    const accountRef = doc(serverDb, 'accounts', customerId);
    const savedArrayOp = isSaved ? arrayUnion(itemId) : arrayRemove(itemId);

    await Promise.all([
      setDoc(userRef, { savedItemIds: savedArrayOp }, { merge: true }).catch(() => {}),
      setDoc(accountRef, { savedItemIds: savedArrayOp }, { merge: true }).catch(() => {}),
    ]);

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
    if (!isFirestorePermissionError(err)) {
      console.warn('syncSavedItemToFirestore error:', err);
    }
  }
}

export async function adjustShopItemCountInFirestore(shopId: string, delta: number): Promise<void> {
  const cleanShopId = (shopId || '').trim();
  if (!cleanShopId || !Number.isFinite(delta) || delta === 0) return;
  try {
    const ref = doc(serverDb, 'shops', cleanShopId);
    if (delta > 0) {
      await setDoc(ref, { itemCount: increment(Math.floor(delta)) }, { merge: true });
    } else {
      const snap = await getDoc(ref).catch(() => null);
      const currentCount =
        snap?.exists() && typeof snap.data()?.itemCount === 'number'
          ? Math.max(0, Math.floor(snap.data()!.itemCount))
          : 0;
      const nextCount = Math.max(0, currentCount + Math.floor(delta));
      await setDoc(ref, { itemCount: nextCount }, { merge: true });
    }
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn('adjustShopItemCountInFirestore error:', err);
    }
  }
}

export async function getShopByIdFromFirestore(shopId: string): Promise<any | null> {
  const cleanShopId = (shopId || '').trim();
  if (!cleanShopId) return null;
  try {
    const snap = await getDoc(doc(serverDb, 'shops', cleanShopId));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn('getShopByIdFromFirestore error:', err);
    }
    return null;
  }
}

export async function getShopItemsFromFirestore(shopId: string): Promise<any[]> {
  const cleanShopId = (shopId || '').trim();
  if (!cleanShopId) return [];
  try {
    const [primarySnap, legacySnap] = await Promise.all([
      getDocs(query(collection(serverDb, 'menu_items'), where('shopId', '==', cleanShopId))).catch(() => null),
      getDocs(query(collection(serverDb, 'items'), where('shopId', '==', cleanShopId))).catch(() => null),
    ]);
    const merged = new Map<string, any>();
    legacySnap?.forEach((d) => merged.set(d.id, { id: d.id, ...d.data() }));
    primarySnap?.forEach((d) => merged.set(d.id, { id: d.id, ...d.data() }));
    return Array.from(merged.values());
  } catch (err) {
    if (!isFirestorePermissionError(err)) {
      console.warn('getShopItemsFromFirestore error:', err);
    }
    return [];
  }
}

