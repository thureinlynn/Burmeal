import {
  auth,
  db,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  increment,
  arrayUnion,
  arrayRemove,
  collection,
  query,
  where,
  onSnapshot,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { Shop, MenuItem, User, DailySpecialPost } from '../types';
import { stripUndefined } from '../utils/authHelpers';
import { mergeUniqueIds } from '../utils/userDataHelpers';
import {
  computeDailySpecialExpiry,
  partitionDailySpecialPosts,
} from '../utils/dailySpecialHelpers';
import {
  collectMenuItemMediaTargets,
  computeWeeklyMenuExpiry,
  partitionWeeklyMenuItems,
} from '../utils/weeklyMenuHelpers';
const recentlyPurgedWeeklyIds = new Set<string>();

function purgeExpiredWeeklyItemsInBackground(expired: MenuItem[]): void {
  const candidates = expired.filter((item) => item?.id && !recentlyPurgedWeeklyIds.has(item.id));
  if (candidates.length === 0) return;
  candidates.forEach((item) => recentlyPurgedWeeklyIds.add(item.id));

  void (async () => {
    const ids = candidates.map((c) => c.id);
    if (typeof fetch === 'function') {
      try {
        await fetch('/api/menu-items/purge-expired', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids }),
        });
      } catch {
        // Fallback cleanup continues below
      }
    }

    const { deleteSupabaseStorageObjects } = await import('./supabaseClient');
    await Promise.all(
      candidates.map(async (exp) => {
        const mediaTargets = collectMenuItemMediaTargets(exp);
        if (mediaTargets.length > 0) {
          await deleteSupabaseStorageObjects(mediaTargets).catch(() => {});
        }
        await Promise.all([
          deleteDoc(doc(db, 'menu_items', exp.id)).catch(() => {}),
          deleteDoc(doc(db, 'items', exp.id)).catch(() => {}),
        ]);
      })
    );
  })();
}

function normalizeEmail(email?: string | null): string {
  return email ? email.trim().toLowerCase() : '';
}

function isPermissionDeniedError(err: unknown): boolean {
  const code = typeof (err as any)?.code === 'string' ? (err as any).code : '';
  const msg = typeof (err as any)?.message === 'string' ? (err as any).message : '';
  return (
    code === 'permission-denied' ||
    code.endsWith('/permission-denied') ||
    msg.includes('Missing or insufficient permissions')
  );
}

function extractIdArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
      }
    }
  }
  return out;
}

export const firestoreService = {
  // Normalize shop follower counts directly from shop docs without querying private top-level follows collection
  async calculateFollowerCounts(shops: Shop[]): Promise<Shop[]> {
    if (!shops.length) return shops;
    return shops.map((s) => ({
      ...s,
      followerCount:
        typeof s.followerCount === 'number' && Number.isFinite(s.followerCount)
          ? Math.max(0, Math.floor(s.followerCount))
          : 0,
    }));
  },

  // 1. Subscribe to all approved shops with realtime updates (uses stored shop followerCount without scanning private follows)
  subscribeShops(onUpdate: (shops: Shop[]) => void): () => void {
    const unsubShops = onSnapshot(
      collection(db, 'shops'),
      (snapshot) => {
        const list: Shop[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Shop;
          list.push(
            typeof data.followerCount === 'number' && Number.isFinite(data.followerCount)
              ? { ...data, followerCount: Math.max(0, Math.floor(data.followerCount)) }
              : { ...data, followerCount: undefined }
          );
        });
        onUpdate(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'shops');
      }
    );

    return () => {
      unsubShops();
    };
  },

  // 2. Subscribe to menu items with realtime updates (auto-excludes & purges expired 48h WEEKLY items)
  subscribeMenuItems(onUpdate: (items: MenuItem[]) => void): () => void {
    const colRef = collection(db, 'menu_items');
    return onSnapshot(
      colRef,
      (snapshot) => {
        const rawItems: MenuItem[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as MenuItem;
          rawItems.push(
            typeof data.saveCount === 'number'
              ? { ...data, saveCount: Math.max(0, Math.floor(data.saveCount)) }
              : { ...data, saveCount: undefined }
          );
        });
        const { active, expired } = partitionWeeklyMenuItems(rawItems);
        if (expired.length > 0) {
          purgeExpiredWeeklyItemsInBackground(expired);
        }
        onUpdate(active);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'menu_items');
      }
    );
  },

  // 3. Subscribe to customer followed shops via user-owned /users/{uid} doc + /users/{uid}/follows subcollection
  subscribeFollows(
    customerId: string,
    onUpdate: (shopIds: string[], isAuthoritative?: boolean) => void,
    customerEmail?: string | null
  ): () => void {
    const authUid = auth.currentUser?.uid || '';
    const targetUid = authUid || customerId;
    if (!auth.currentUser || !targetUid) {
      return () => {};
    }

    let userDocIds: string[] = [];
    let subcolIds: string[] = [];
    let legacyUserDocIds: string[] = [];

    let userDocReady = false;
    let subcolReady = !authUid;
    let legacyDocReady = !customerId || customerId === targetUid;
    let userDocOk = false;
    let subcolOk = false;

    const emit = () => {
      const ready = userDocReady && subcolReady && legacyDocReady;
      const authoritative = ready && (userDocOk || subcolOk);
      onUpdate(mergeUniqueIds(userDocIds, subcolIds, legacyUserDocIds), authoritative);
    };

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'users', targetUid),
        (snapshot) => {
          userDocIds = snapshot.exists() ? extractIdArray(snapshot.data()?.followedShopIds) : [];
          userDocReady = true;
          userDocOk = true;
          emit();
        },
        (error) => {
          if (!isPermissionDeniedError(error)) {
            handleFirestoreError(error, OperationType.GET, `users/${targetUid}`);
          }
          userDocReady = true;
          emit();
        }
      )
    );

    if (authUid) {
      unsubs.push(
        onSnapshot(
          collection(db, 'users', authUid, 'follows'),
          (snapshot) => {
            const ids: string[] = [];
            snapshot.forEach((docSnap) => {
              const sId = docSnap.data()?.shopId || docSnap.id;
              if (typeof sId === 'string' && sId.trim()) ids.push(sId.trim());
            });
            subcolIds = ids;
            subcolReady = true;
            subcolOk = true;
            emit();
          },
          (error) => {
            if (!isPermissionDeniedError(error)) {
              handleFirestoreError(error, OperationType.GET, `users/${authUid}/follows`);
            }
            subcolReady = true;
            emit();
          }
        )
      );
    }

    if (customerId && customerId !== targetUid) {
      unsubs.push(
        onSnapshot(
          doc(db, 'users', customerId),
          (snapshot) => {
            legacyUserDocIds = snapshot.exists()
              ? extractIdArray(snapshot.data()?.followedShopIds)
              : [];
            legacyDocReady = true;
            emit();
          },
          () => {
            legacyDocReady = true;
            emit();
          }
        )
      );
    }

    // customerEmail retained in signature for backwards compatibility
    void customerEmail;

    return () => {
      unsubs.forEach((fn) => fn());
    };
  },

  async getFollowedShopIds(customerId: string, customerEmail?: string | null): Promise<string[]> {
    const authUid = auth.currentUser?.uid || '';
    const targetUid = authUid || customerId;
    if (!auth.currentUser || !targetUid) return [];

    const lists: string[][] = [];
    const [userSnap, subSnap, legacySnap] = await Promise.all([
      getDoc(doc(db, 'users', targetUid)).catch(() => null),
      authUid ? getDocs(collection(db, 'users', authUid, 'follows')).catch(() => null) : Promise.resolve(null),
      customerId && customerId !== targetUid
        ? getDoc(doc(db, 'users', customerId)).catch(() => null)
        : Promise.resolve(null),
    ]);

    if (userSnap?.exists()) {
      lists.push(extractIdArray(userSnap.data()?.followedShopIds));
    }
    if (subSnap) {
      lists.push(
        subSnap.docs
          .map((d) => d.data()?.shopId || d.id)
          .filter((id): id is string => typeof id === 'string' && Boolean(id.trim()))
      );
    }
    if (legacySnap?.exists()) {
      lists.push(extractIdArray(legacySnap.data()?.followedShopIds));
    }
    void customerEmail;
    return mergeUniqueIds(...lists);
  },

  // 4. Subscribe to customer saved items via user-owned /users/{uid} doc + /users/{uid}/saved_items subcollection
  subscribeSavedItems(
    customerId: string,
    onUpdate: (itemIds: string[], isAuthoritative?: boolean) => void,
    customerEmail?: string | null
  ): () => void {
    const authUid = auth.currentUser?.uid || '';
    const targetUid = authUid || customerId;
    if (!auth.currentUser || !targetUid) {
      return () => {};
    }

    let userDocIds: string[] = [];
    let subcolIds: string[] = [];
    let legacyUserDocIds: string[] = [];

    let userDocReady = false;
    let subcolReady = !authUid;
    let legacyDocReady = !customerId || customerId === targetUid;
    let userDocOk = false;
    let subcolOk = false;

    const emit = () => {
      const ready = userDocReady && subcolReady && legacyDocReady;
      const authoritative = ready && (userDocOk || subcolOk);
      onUpdate(mergeUniqueIds(userDocIds, subcolIds, legacyUserDocIds), authoritative);
    };

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'users', targetUid),
        (snapshot) => {
          userDocIds = snapshot.exists() ? extractIdArray(snapshot.data()?.savedItemIds) : [];
          userDocReady = true;
          userDocOk = true;
          emit();
        },
        (error) => {
          if (!isPermissionDeniedError(error)) {
            handleFirestoreError(error, OperationType.GET, `users/${targetUid}`);
          }
          userDocReady = true;
          emit();
        }
      )
    );

    if (authUid) {
      unsubs.push(
        onSnapshot(
          collection(db, 'users', authUid, 'saved_items'),
          (snapshot) => {
            const ids: string[] = [];
            snapshot.forEach((docSnap) => {
              const iId = docSnap.data()?.itemId || docSnap.id;
              if (typeof iId === 'string' && iId.trim()) ids.push(iId.trim());
            });
            subcolIds = ids;
            subcolReady = true;
            subcolOk = true;
            emit();
          },
          (error) => {
            if (!isPermissionDeniedError(error)) {
              handleFirestoreError(error, OperationType.GET, `users/${authUid}/saved_items`);
            }
            subcolReady = true;
            emit();
          }
        )
      );
    }

    if (customerId && customerId !== targetUid) {
      unsubs.push(
        onSnapshot(
          doc(db, 'users', customerId),
          (snapshot) => {
            legacyUserDocIds = snapshot.exists()
              ? extractIdArray(snapshot.data()?.savedItemIds)
              : [];
            legacyDocReady = true;
            emit();
          },
          () => {
            legacyDocReady = true;
            emit();
          }
        )
      );
    }

    void customerEmail;

    return () => {
      unsubs.forEach((fn) => fn());
    };
  },

  async getSavedItemIds(customerId: string, customerEmail?: string | null): Promise<string[]> {
    const authUid = auth.currentUser?.uid || '';
    const targetUid = authUid || customerId;
    if (!auth.currentUser || !targetUid) return [];

    const lists: string[][] = [];
    const [userSnap, subSnap, legacySnap] = await Promise.all([
      getDoc(doc(db, 'users', targetUid)).catch(() => null),
      authUid ? getDocs(collection(db, 'users', authUid, 'saved_items')).catch(() => null) : Promise.resolve(null),
      customerId && customerId !== targetUid
        ? getDoc(doc(db, 'users', customerId)).catch(() => null)
        : Promise.resolve(null),
    ]);

    if (userSnap?.exists()) {
      lists.push(extractIdArray(userSnap.data()?.savedItemIds));
    }
    if (subSnap) {
      lists.push(
        subSnap.docs
          .map((d) => d.data()?.itemId || d.id)
          .filter((id): id is string => typeof id === 'string' && Boolean(id.trim()))
      );
    }
    if (legacySnap?.exists()) {
      lists.push(extractIdArray(legacySnap.data()?.savedItemIds));
    }
    void customerEmail;
    return mergeUniqueIds(...lists);
  },

  // 5. Toggle Follow shop (persists atomically on /users/{uid} + /users/{uid}/follows + best-effort /follows/{id} & followerCount)
  async toggleFollow(
    customerId: string,
    shopId: string,
    customerEmail?: string | null,
    desiredState?: boolean
  ): Promise<{ followed: boolean; changed: boolean; followerCount?: number }> {
    const cleanEmail = normalizeEmail(customerEmail);
    const targetUid = auth.currentUser?.uid || customerId;
    const followId = `${targetUid}_${shopId}`;
    const legacyFollowId =
      customerId && customerId !== targetUid ? `${customerId}_${shopId}` : null;

    const userRef = doc(db, 'users', targetUid);
    const accountRef = doc(db, 'accounts', targetUid);
    const subFollowRef = doc(db, 'users', targetUid, 'follows', shopId);
    const topFollowRef = doc(db, 'follows', followId);
    const legacyTopFollowRef = legacyFollowId ? doc(db, 'follows', legacyFollowId) : null;

    try {
      const [userSnap, subSnap, topSnap, legacyTopSnap] = await Promise.all([
        getDoc(userRef).catch(() => null),
        getDoc(subFollowRef).catch(() => null),
        getDoc(topFollowRef).catch(() => null),
        legacyTopFollowRef ? getDoc(legacyTopFollowRef).catch(() => null) : Promise.resolve(null),
      ]);

      const inUserDoc = userSnap?.exists()
        ? extractIdArray(userSnap.data()?.followedShopIds).includes(shopId)
        : false;
      const inSubcol = Boolean(subSnap?.exists());
      const inTopDoc = Boolean(topSnap?.exists() || legacyTopSnap?.exists());
      const alreadyFollowed = inUserDoc || inSubcol || inTopDoc;

      const targetState = typeof desiredState === 'boolean' ? desiredState : !alreadyFollowed;
      const changed = (targetState && !alreadyFollowed) || (!targetState && alreadyFollowed);
      const shopRef = doc(db, 'shops', shopId);
      const nowIso = new Date().toISOString();

      if (!targetState) {
        await Promise.all([
          setDoc(userRef, { followedShopIds: arrayRemove(shopId) }, { merge: true }),
          setDoc(accountRef, { followedShopIds: arrayRemove(shopId) }, { merge: true }).catch(() => {}),
          deleteDoc(subFollowRef),
          deleteDoc(topFollowRef).catch(() => {}),
          ...(legacyTopFollowRef ? [deleteDoc(legacyTopFollowRef).catch(() => {})] : []),
        ]);

        let nextFollowerCount: number | undefined;
        if (changed) {
          try {
            const shopSnap = await getDoc(shopRef);
            if (shopSnap.exists()) {
              const rawCount = shopSnap.data()?.followerCount;
              const cur =
                typeof rawCount === 'number' && Number.isFinite(rawCount)
                  ? Math.max(0, Math.floor(rawCount))
                  : 0;
              nextFollowerCount = Math.max(0, cur - 1);
              await updateDoc(shopRef, { followerCount: nextFollowerCount });
            }
          } catch {}
        }
        return { followed: false, changed, followerCount: nextFollowerCount };
      } else {
        const subPayload = stripUndefined({
          shopId,
          customerId: targetUid,
          customerEmail: cleanEmail || undefined,
          createdAt: nowIso,
        });
        const topPayload = stripUndefined({
          id: followId,
          customerId: targetUid,
          customerEmail: cleanEmail || undefined,
          shopId,
          createdAt: nowIso,
        });

        await Promise.all([
          setDoc(userRef, { followedShopIds: arrayUnion(shopId) }, { merge: true }),
          setDoc(accountRef, { followedShopIds: arrayUnion(shopId) }, { merge: true }).catch(() => {}),
          setDoc(subFollowRef, subPayload),
          setDoc(topFollowRef, topPayload).catch(() => {}),
        ]);

        let nextFollowerCount: number | undefined;
        if (changed) {
          try {
            const shopSnap = await getDoc(shopRef);
            if (shopSnap.exists()) {
              const rawCount = shopSnap.data()?.followerCount;
              const cur =
                typeof rawCount === 'number' && Number.isFinite(rawCount)
                  ? Math.max(0, Math.floor(rawCount))
                  : 0;
              nextFollowerCount = cur + 1;
              await updateDoc(shopRef, { followerCount: nextFollowerCount });
            }
          } catch {}
        }
        return { followed: true, changed, followerCount: nextFollowerCount };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${targetUid}/follows/${shopId}`);
      throw error;
    }
  },

  // 6. Toggle Save menu item (persists atomically on /users/{uid} + /users/{uid}/saved_items + best-effort /saved_items/{id} & saveCount)
  async toggleSaveItem(
    customerId: string,
    itemId: string,
    customerEmail?: string | null,
    desiredState?: boolean
  ): Promise<{ saved: boolean; changed: boolean; saveCount?: number }> {
    const cleanEmail = normalizeEmail(customerEmail);
    const targetUid = auth.currentUser?.uid || customerId;
    const savedId = `${targetUid}_${itemId}`;
    const legacySavedId =
      customerId && customerId !== targetUid ? `${customerId}_${itemId}` : null;

    const userRef = doc(db, 'users', targetUid);
    const accountRef = doc(db, 'accounts', targetUid);
    const subSaveRef = doc(db, 'users', targetUid, 'saved_items', itemId);
    const topSaveRef = doc(db, 'saved_items', savedId);
    const legacyTopSaveRef = legacySavedId ? doc(db, 'saved_items', legacySavedId) : null;

    try {
      const [userSnap, subSnap, topSnap, legacyTopSnap] = await Promise.all([
        getDoc(userRef).catch(() => null),
        getDoc(subSaveRef).catch(() => null),
        getDoc(topSaveRef).catch(() => null),
        legacyTopSaveRef ? getDoc(legacyTopSaveRef).catch(() => null) : Promise.resolve(null),
      ]);

      const inUserDoc = userSnap?.exists()
        ? extractIdArray(userSnap.data()?.savedItemIds).includes(itemId)
        : false;
      const inSubcol = Boolean(subSnap?.exists());
      const inTopDoc = Boolean(topSnap?.exists() || legacyTopSnap?.exists());
      const alreadySaved = inUserDoc || inSubcol || inTopDoc;

      const targetState = typeof desiredState === 'boolean' ? desiredState : !alreadySaved;
      const changed = (targetState && !alreadySaved) || (!targetState && alreadySaved);
      const menuItemRef = doc(db, 'menu_items', itemId);
      const legacyItemRef = doc(db, 'items', itemId);
      const nowIso = new Date().toISOString();

      const updateItemSaveCounter = async (delta: number): Promise<number | undefined> => {
        try {
          const [primarySnap, legacySnap] = await Promise.all([
            getDoc(menuItemRef).catch(() => null),
            getDoc(legacyItemRef).catch(() => null),
          ]);
          const activeSnap = primarySnap?.exists()
            ? primarySnap
            : legacySnap?.exists()
            ? legacySnap
            : null;
          const rawCount = activeSnap?.data()?.saveCount;
          const base =
            typeof rawCount === 'number' && Number.isFinite(rawCount)
              ? Math.max(0, Math.floor(rawCount))
              : 0;
          const nextCount = Math.max(0, base + delta);
          const payload = { saveCount: nextCount };
          await Promise.all([
            primarySnap?.exists() ? updateDoc(menuItemRef, payload).catch(() => {}) : Promise.resolve(),
            legacySnap?.exists() ? updateDoc(legacyItemRef, payload).catch(() => {}) : Promise.resolve(),
          ]);
          return nextCount;
        } catch {
          return undefined;
        }
      };

      if (!targetState) {
        await Promise.all([
          setDoc(userRef, { savedItemIds: arrayRemove(itemId) }, { merge: true }),
          setDoc(accountRef, { savedItemIds: arrayRemove(itemId) }, { merge: true }).catch(() => {}),
          deleteDoc(subSaveRef),
          deleteDoc(topSaveRef).catch(() => {}),
          ...(legacyTopSaveRef ? [deleteDoc(legacyTopSaveRef).catch(() => {})] : []),
        ]);
        const nextSaveCount = changed ? await updateItemSaveCounter(-1) : undefined;
        return { saved: false, changed, saveCount: nextSaveCount };
      } else {
        const subPayload = stripUndefined({
          itemId,
          customerId: targetUid,
          customerEmail: cleanEmail || undefined,
          createdAt: nowIso,
        });
        const topPayload = stripUndefined({
          id: savedId,
          customerId: targetUid,
          customerEmail: cleanEmail || undefined,
          itemId,
          createdAt: nowIso,
        });

        await Promise.all([
          setDoc(userRef, { savedItemIds: arrayUnion(itemId) }, { merge: true }),
          setDoc(accountRef, { savedItemIds: arrayUnion(itemId) }, { merge: true }).catch(() => {}),
          setDoc(subSaveRef, subPayload),
          setDoc(topSaveRef, topPayload).catch(() => {}),
        ]);
        const nextSaveCount = changed ? await updateItemSaveCounter(1) : undefined;
        return { saved: true, changed, saveCount: nextSaveCount };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${targetUid}/saved_items/${itemId}`);
      throw error;
    }
  },

  // 7. Create Menu Item in Firestore (both /menu_items and /items)
  async createMenuItem(item: MenuItem): Promise<MenuItem> {
    const itemId = item.id || `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const createdAt = item.createdAt || new Date().toISOString();
    const expiresAt =
      item.menuType === 'WEEKLY'
        ? item.expiresAt || computeWeeklyMenuExpiry(createdAt)
        : undefined;
    const fullItem = stripUndefined({
      ...item,
      id: itemId,
      saveCount: typeof item.saveCount === 'number' ? Math.max(0, Math.floor(item.saveCount)) : 0,
      createdAt,
      ...(expiresAt ? { expiresAt } : {}),
    }) as MenuItem;
    try {
      await Promise.all([
        setDoc(doc(db, 'menu_items', itemId), fullItem),
        setDoc(doc(db, 'items', itemId), fullItem),
      ]);
      return fullItem;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `menu_items/${itemId}`);
      throw error;
    }
  },

  // 8. Update Menu Item in Firestore (both /menu_items and /items)
  async updateMenuItem(itemId: string, data: Partial<MenuItem>): Promise<void> {
    const normalizedPayload: Record<string, any> = { ...data };
    if (data.menuType && data.menuType !== 'WEEKLY') {
      normalizedPayload.expiresAt = null;
    } else if (data.menuType === 'WEEKLY' && !data.expiresAt) {
      normalizedPayload.expiresAt = computeWeeklyMenuExpiry(data.createdAt);
    }
    const cleanData = stripUndefined(normalizedPayload);
    try {
      await Promise.all([
        setDoc(doc(db, 'menu_items', itemId), cleanData, { merge: true }),
        setDoc(doc(db, 'items', itemId), cleanData, { merge: true }),
      ]);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `menu_items/${itemId}`);
      throw error;
    }
  },

  // 9. Delete Menu Item in Firestore (both /menu_items and /items)
  async deleteMenuItem(itemId: string): Promise<void> {
    try {
      await Promise.all([
        deleteDoc(doc(db, 'menu_items', itemId)),
        deleteDoc(doc(db, 'items', itemId)),
      ]);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `menu_items/${itemId}`);
      throw error;
    }
  },

  // 10. Create Shop in Firestore
  async createShop(shop: Shop): Promise<Shop> {
    const shopId = shop.id || `shop_${Date.now()}`;
    const fullShop = stripUndefined({
      ...shop,
      id: shopId,
      followerCount: typeof shop.followerCount === 'number' ? Math.max(0, Math.floor(shop.followerCount)) : 0,
      ownerEmail: shop.ownerEmail ? normalizeEmail(shop.ownerEmail) : shop.ownerEmail,
      createdAt: shop.createdAt || new Date().toISOString(),
    }) as Shop;
    const ref = doc(db, 'shops', shopId);
    try {
      await setDoc(ref, fullShop);
      return fullShop;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `shops/${shopId}`);
      throw error;
    }
  },

  // 11. Update Shop profile in Firestore
  async updateShop(shopId: string, data: Partial<Shop>): Promise<void> {
    const ref = doc(db, 'shops', shopId);
    const cleanData = stripUndefined({
      ...data,
      ...(data.ownerEmail !== undefined ? { ownerEmail: normalizeEmail(data.ownerEmail) } : {}),
    });
    try {
      await setDoc(ref, cleanData, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `shops/${shopId}`);
      throw error;
    }
  },

  // 11b. Delete Shop and Owner Account data in Firestore
  async deleteShopAndOwnerData(
    shopId: string,
    ownerId?: string | null,
    knownItemIds: string[] = [],
    knownSpecialIds: string[] = []
  ): Promise<void> {
    const cleanShopId = (shopId || '').trim();
    const cleanOwnerId = (ownerId || '').trim();
    const authUid = auth.currentUser?.uid || '';

    if (cleanShopId) {
      const [menuSnap, itemsSnap, specialsSnap, followsSnap] = await Promise.all([
        getDocs(query(collection(db, 'menu_items'), where('shopId', '==', cleanShopId))).catch(() => null),
        getDocs(query(collection(db, 'items'), where('shopId', '==', cleanShopId))).catch(() => null),
        getDocs(query(collection(db, 'daily_special_posts'), where('shopId', '==', cleanShopId))).catch(() => null),
        getDocs(query(collection(db, 'follows'), where('shopId', '==', cleanShopId))).catch(() => null),
      ]);

      const itemIds = new Set<string>(knownItemIds.filter(Boolean));
      menuSnap?.forEach((d) => itemIds.add(d.id));
      itemsSnap?.forEach((d) => itemIds.add(d.id));

      const specialIds = new Set<string>(knownSpecialIds.filter(Boolean));
      specialsSnap?.forEach((d) => specialIds.add(d.id));

      const deleteOps: Array<Promise<unknown>> = [
        deleteDoc(doc(db, 'shops', cleanShopId)).catch((err) => {
          if (!isPermissionDeniedError(err)) {
            handleFirestoreError(err, OperationType.DELETE, `shops/${cleanShopId}`);
          }
        }),
      ];

      for (const itemId of itemIds) {
        deleteOps.push(deleteDoc(doc(db, 'menu_items', itemId)).catch(() => {}));
        deleteOps.push(deleteDoc(doc(db, 'items', itemId)).catch(() => {}));
      }
      for (const postId of specialIds) {
        deleteOps.push(deleteDoc(doc(db, 'daily_special_posts', postId)).catch(() => {}));
      }
      followsSnap?.forEach((d) => {
        deleteOps.push(deleteDoc(doc(db, 'follows', d.id)).catch(() => {}));
      });

      await Promise.all(deleteOps);
    }

    const userIdsToClean = Array.from(new Set([authUid, cleanOwnerId].filter(Boolean)));
    for (const uid of userIdsToClean) {
      if (authUid && uid === authUid) {
        const [subFollows, subSaved] = await Promise.all([
          getDocs(collection(db, 'users', uid, 'follows')).catch(() => null),
          getDocs(collection(db, 'users', uid, 'saved_items')).catch(() => null),
        ]);
        const subDeletes: Array<Promise<unknown>> = [];
        subFollows?.forEach((d) => subDeletes.push(deleteDoc(d.ref).catch(() => {})));
        subSaved?.forEach((d) => subDeletes.push(deleteDoc(d.ref).catch(() => {})));
        await Promise.all(subDeletes);
      }

      // Attempt full doc delete; if rules forbid user doc deletion, clear PII and downgrade role
      const nowIso = new Date().toISOString();
      const anonymizedPayload = {
        email: '',
        name: 'Deleted Account',
        role: 'CUSTOMER',
        avatarUrl: '',
        followedShopIds: [],
        savedItemIds: [],
        deletedAt: nowIso,
      };
      await Promise.all(
        ['users', 'accounts', 'user_accounts'].map(async (colName) => {
          const ref = doc(db, colName, uid);
          try {
            await deleteDoc(ref);
          } catch {
            await setDoc(ref, anonymizedPayload, { merge: true }).catch(() => {});
          }
        })
      );
    }
  },

  // 12. User profile operations in /users/{userId} and /accounts/{userId}
  async getUserProfile(userId: string): Promise<User | null> {
    const ref = doc(db, 'users', userId);
    try {
      const snap = await getDoc(ref);
      return snap.exists() ? (snap.data() as User) : null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${userId}`);
      return null;
    }
  },

  async getUserByEmail(email: string): Promise<User | null> {
    const trimmed = email.trim();
    const lowered = normalizeEmail(email);
    if (!lowered) return null;
    const candidates = Array.from(new Set([lowered, trimmed]));
    try {
      for (const candidate of candidates) {
        const snap = await getDocs(query(collection(db, 'users'), where('email', '==', candidate)));
        if (!snap.empty) {
          const validDoc = snap.docs.find((d) => Boolean((d.data()?.email || '').trim()));
          return ((validDoc || snap.docs[0]).data() as User);
        }
      }
      return null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'users');
      return null;
    }
  },

  async saveUserProfile(user: User): Promise<void> {
    const normalizedEmail = user.email ? user.email.trim() : '';
    const cleanUser = stripUndefined({
      ...user,
      email: normalizedEmail,
    }) as User;
    try {
      await Promise.all([
        setDoc(doc(db, 'users', user.id), cleanUser, { merge: true }),
        setDoc(doc(db, 'accounts', user.id), cleanUser, { merge: true }),
        setDoc(doc(db, 'user_accounts', user.id), cleanUser, { merge: true }),
      ]);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.id}`);
      throw error;
    }
  },

  // 13. Find Shop by ID, Owner UID, or Owner Email
  async getShopById(shopId: string): Promise<Shop | null> {
    const ref = doc(db, 'shops', shopId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) return null;
      const updated = await this.calculateFollowerCounts([snap.data() as Shop]);
      return updated[0] || null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `shops/${shopId}`);
      return null;
    }
  },

  async getShopByOwnerId(ownerId: string): Promise<Shop | null> {
    const q = query(collection(db, 'shops'), where('ownerId', '==', ownerId));
    try {
      const snap = await getDocs(q);
      if (!snap.empty) {
        const updated = await this.calculateFollowerCounts([snap.docs[0].data() as Shop]);
        return updated[0] || null;
      }
      return null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'shops');
      return null;
    }
  },

  async getShopByOwnerEmail(ownerEmail: string): Promise<Shop | null> {
    const trimmed = ownerEmail.trim();
    const lowered = normalizeEmail(ownerEmail);
    if (!lowered) return null;
    const candidates = Array.from(new Set([lowered, trimmed]));
    try {
      let foundShop: Shop | null = null;
      for (const candidate of candidates) {
        const snap = await getDocs(query(collection(db, 'shops'), where('ownerEmail', '==', candidate)));
        if (!snap.empty) {
          foundShop = snap.docs[0].data() as Shop;
          break;
        }
      }
      if (!foundShop) {
        // Fallback: scan shops collection in case ownerEmail had mixed casing in legacy docs
        const allSnap = await getDocs(collection(db, 'shops'));
        for (const d of allSnap.docs) {
          const data = d.data() as Shop;
          if (data?.ownerEmail && normalizeEmail(data.ownerEmail) === lowered) {
            foundShop = data;
            break;
          }
        }
      }
      if (!foundShop) return null;
      const updated = await this.calculateFollowerCounts([foundShop]);
      return updated[0] || null;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'shops');
      return null;
    }
  },

  async getMenuItemsByShopId(shopId: string): Promise<MenuItem[]> {
    const q = query(collection(db, 'menu_items'), where('shopId', '==', shopId));
    try {
      const snap = await getDocs(q);
      const rawList: MenuItem[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as MenuItem;
        rawList.push(
          typeof data.saveCount === 'number'
            ? { ...data, saveCount: Math.max(0, Math.floor(data.saveCount)) }
            : { ...data, saveCount: undefined }
        );
      });
      const { active, expired } = partitionWeeklyMenuItems(rawList);
      if (expired.length > 0) {
        purgeExpiredWeeklyItemsInBackground(expired);
      }
      return active;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'menu_items');
      return [];
    }
  },

  async getAllShops(): Promise<Shop[]> {
    try {
      const snap = await getDocs(collection(db, 'shops'));
      const list: Shop[] = [];
      snap.forEach((docSnap) => {
        list.push(docSnap.data() as Shop);
      });
      return await this.calculateFollowerCounts(list);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'shops');
      return [];
    }
  },

  async getAllMenuItems(): Promise<MenuItem[]> {
    try {
      const snap = await getDocs(collection(db, 'menu_items'));
      const rawList: MenuItem[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as MenuItem;
        rawList.push(
          typeof data.saveCount === 'number'
            ? { ...data, saveCount: Math.max(0, Math.floor(data.saveCount)) }
            : { ...data, saveCount: undefined }
        );
      });
      const { active, expired } = partitionWeeklyMenuItems(rawList);
      if (expired.length > 0) {
        purgeExpiredWeeklyItemsInBackground(expired);
      }
      return active;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'menu_items');
      return [];
    }
  },

  // 14. Daily Special Facebook-style Posts (48h auto-expiry + Supabase image cleanup)
  subscribeDailySpecialPosts(onUpdate: (posts: DailySpecialPost[]) => void): () => void {
    const colRef = collection(db, 'daily_special_posts');
    return onSnapshot(
      colRef,
      (snapshot) => {
        const raw: DailySpecialPost[] = [];
        snapshot.forEach((docSnap) => {
          raw.push(docSnap.data() as DailySpecialPost);
        });
        const { active, expired } = partitionDailySpecialPosts(raw);
        if (expired.length > 0) {
          void (async () => {
            const { removeDailySpecialImage } = await import('./supabaseClient');
            await Promise.all(
              expired.map(async (exp) => {
                await removeDailySpecialImage(exp.imageStoragePath || exp.image).catch(() => {});
                await deleteDoc(doc(db, 'daily_special_posts', exp.id)).catch(() => {});
              })
            );
          })();
        }
        onUpdate(active);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'daily_special_posts');
      }
    );
  },

  async getDailySpecialPostsByShopId(shopId: string): Promise<DailySpecialPost[]> {
    const q = query(collection(db, 'daily_special_posts'), where('shopId', '==', shopId));
    try {
      const snap = await getDocs(q);
      const raw: DailySpecialPost[] = [];
      snap.forEach((docSnap) => {
        raw.push(docSnap.data() as DailySpecialPost);
      });
      const { active, expired } = partitionDailySpecialPosts(raw);
      if (expired.length > 0) {
        void (async () => {
          const { removeDailySpecialImage } = await import('./supabaseClient');
          await Promise.all(
            expired.map(async (exp) => {
              await removeDailySpecialImage(exp.imageStoragePath || exp.image).catch(() => {});
              await deleteDoc(doc(db, 'daily_special_posts', exp.id)).catch(() => {});
            })
          );
        })();
      }
      return active;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'daily_special_posts');
      return [];
    }
  },

  async createDailySpecialPost(post: DailySpecialPost): Promise<DailySpecialPost> {
    const postId =
      post.id || `dsp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const createdAt = post.createdAt || new Date().toISOString();
    const expiresAt = post.expiresAt || computeDailySpecialExpiry(createdAt);
    const fullPost = stripUndefined({
      ...post,
      id: postId,
      createdAt,
      expiresAt,
    }) as DailySpecialPost;

    try {
      await setDoc(doc(db, 'daily_special_posts', postId), fullPost);
      return fullPost;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `daily_special_posts/${postId}`);
      throw error;
    }
  },

  async updateDailySpecialPost(
    postId: string,
    updates: Partial<DailySpecialPost> & { title: string; post: string },
    oldImageOrPathToRemove?: string | null
  ): Promise<void> {
    try {
      const payload = stripUndefined({
        ...updates,
        id: postId,
        title: updates.title.trim(),
        post: updates.post.trim(),
        image: updates.image !== undefined ? updates.image : undefined,
        imageStoragePath:
          updates.imageStoragePath !== undefined ? updates.imageStoragePath : undefined,
        expiresAt:
          updates.expiresAt ||
          (updates.createdAt ? computeDailySpecialExpiry(updates.createdAt) : undefined),
      });
      await setDoc(doc(db, 'daily_special_posts', postId), payload, { merge: true });
      if (oldImageOrPathToRemove) {
        const { removeDailySpecialImage } = await import('./supabaseClient');
        await removeDailySpecialImage(oldImageOrPathToRemove).catch(() => {});
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `daily_special_posts/${postId}`);
      throw error;
    }
  },

  async deleteDailySpecialPost(postId: string, imageOrPath?: string | null): Promise<void> {
    try {
      if (imageOrPath) {
        const { removeDailySpecialImage } = await import('./supabaseClient');
        await removeDailySpecialImage(imageOrPath).catch(() => {});
      }
      await deleteDoc(doc(db, 'daily_special_posts', postId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `daily_special_posts/${postId}`);
      throw error;
    }
  },
};

