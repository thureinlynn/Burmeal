import crypto from 'crypto';
import { collection, getDocs, query, where } from 'firebase/firestore';
import {
  AssistantMenuItemSnapshot,
  runShopAssistantTurn,
} from '../../src/server/shopAssistant';
import {
  adjustShopItemCountInFirestore,
  serverDb,
  syncDailySpecialToFirestore,
  syncMenuItemToFirestore,
  syncShopToFirestore,
} from '../../src/server/firestoreSync';
import {
  MAX_BULK_UPDATE_ITEMS,
  computeBulkPriceValue,
  computeShopInsights,
  matchShopMenuItemByNameOrId,
  validateShopAssistantImageUrl,
} from '../../src/utils/shopAssistantHelpers';
import {
  computeDailySpecialExpiry,
  isDailySpecialExpired,
  validateDailySpecialInput,
} from '../../src/utils/dailySpecialHelpers';
import { isLimitedMenuType, validateMenuItemLimit } from '../../src/utils/menuLimitHelpers';
import {
  computeWeeklyMenuExpiry,
  resolveMenuItemExpiryOnUpdate,
} from '../../src/utils/weeklyMenuHelpers';
import {
  SHOP_PROFILES_BUCKET,
  ensurePostJson,
  extractDeletableSupabasePath,
  loadActiveShopItemsFromFirestore,
  loadTrustedVisionImage,
  mapFsShopToSnapshot,
  readJsonBody,
  verifyOwnedShopInFirestore,
} from '../_assistantShared';

export default async function handler(req: any, res: any) {
  if (!ensurePostJson(req, res)) return;

  try {
    const body = await readJsonBody(req);
    const { shopId, message, history, imageUrl, imageStoragePath, lang } = body || {};

    const authResult = await verifyOwnedShopInFirestore(req, typeof shopId === 'string' ? shopId : '');
    if (authResult.status !== 200) {
      return res.status(authResult.status).json({ error: authResult.error });
    }

    const cleanMessage = typeof message === 'string' ? message.trim() : '';
    const safeImageUrl = validateShopAssistantImageUrl(imageUrl);
    const safeStoragePath =
      typeof imageStoragePath === 'string' && imageStoragePath.trim()
        ? extractDeletableSupabasePath(imageStoragePath.trim(), SHOP_PROFILES_BUCKET) || null
        : safeImageUrl
        ? extractDeletableSupabasePath(safeImageUrl, SHOP_PROFILES_BUCKET) || null
        : null;

    if (!cleanMessage && !safeImageUrl) {
      return res.status(400).json({ error: 'Please enter a message or attach a dish image.' });
    }

    let currentShopData = { ...authResult.shopData };
    let currentShopSnapshot = authResult.shopSnapshot;
    let cachedItems = await loadActiveShopItemsFromFirestore(currentShopSnapshot.id);

    const [inlineImage, followsSnap, specialsSnap] = await Promise.all([
      loadTrustedVisionImage(safeImageUrl),
      getDocs(query(collection(serverDb, 'follows'), where('shopId', '==', currentShopSnapshot.id))).catch(
        () => null
      ),
      getDocs(
        query(collection(serverDb, 'daily_special_posts'), where('shopId', '==', currentShopSnapshot.id))
      ).catch(() => null),
    ]);

    const followerCount = followsSnap?.size ?? (Number(currentShopData.followerCount) || 0);
    const activeSpecialPosts: any[] = [];
    specialsSnap?.forEach((d) => {
      const p = { id: d.id, ...d.data() };
      if (!isDailySpecialExpired(p as any)) activeSpecialPosts.push(p);
    });

    const result = await runShopAssistantTurn({
      message: cleanMessage,
      history,
      imageUrl: safeImageUrl,
      inlineImage,
      lang: lang === 'my' ? 'my' : 'en',
      executors: {
        getShop: () => currentShopSnapshot,
        getMenuItems: () => cachedItems,
        getShopInsights: () =>
          computeShopInsights(currentShopSnapshot, cachedItems, followerCount, activeSpecialPosts.length),
        updateShopInfo: async (updates) => {
          currentShopData = { ...currentShopData, ...updates };
          await syncShopToFirestore(currentShopData);
          currentShopSnapshot = mapFsShopToSnapshot(currentShopData);
          return { updatedFields: updates, shop: currentShopSnapshot };
        },
        addMenuItem: async (input) => {
          const itemId = `item_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
          if (isLimitedMenuType(input.menuType)) {
            const limitCheck = validateMenuItemLimit(
              cachedItems.map((i) => ({
                id: i.id,
                menuType: i.menuType,
                createdAt: i.createdAt,
                expiresAt: i.expiresAt || undefined,
              })),
              input.menuType,
              itemId,
              Boolean(currentShopSnapshot.isPremium)
            );
            if (!limitCheck.allowed) {
              return { ok: false, error: limitCheck.error || 'Menu item limit reached for this menu type.' };
            }
          }

          const rawImage = input.image || safeImageUrl || '';
          const finalStoragePath =
            safeStoragePath && rawImage === safeImageUrl
              ? safeStoragePath
              : extractDeletableSupabasePath(rawImage, SHOP_PROFILES_BUCKET) || null;
          const now = new Date().toISOString();
          const expiresAt = input.menuType === 'WEEKLY' ? computeWeeklyMenuExpiry(now) : null;

          const newItem: AssistantMenuItemSnapshot = {
            id: itemId,
            shopId: currentShopSnapshot.id,
            title: input.title,
            category: input.category,
            description: input.description || '',
            price: Number(input.price),
            menuType: input.menuType,
            availableDays: input.availableDays && input.availableDays.length > 0 ? input.availableDays : null,
            isHalal: Boolean(input.isHalal),
            isVegetarian: Boolean(input.isVegetarian),
            image: rawImage,
            imageStoragePath: finalStoragePath,
            unitLabel: input.unitLabel || null,
            stockStatus: input.stockStatus || null,
            specialDate: input.specialDate || null,
            createdAt: now,
            expiresAt,
          };

          await syncMenuItemToFirestore(newItem, currentShopData);
          await adjustShopItemCountInFirestore(currentShopSnapshot.id, 1);
          cachedItems = [newItem, ...cachedItems];
          return { ok: true, item: newItem };
        },
        updateMenuItem: async (itemIdOrName, updates) => {
          const matched = matchShopMenuItemByNameOrId(
            cachedItems,
            itemIdOrName.itemName,
            itemIdOrName.itemId
          );
          if (!matched) {
            return {
              ok: false,
              error: 'No matching menu item found in this shop. Please check the exact dish name.',
            };
          }

          const nextMenuType = (updates.menuType as AssistantMenuItemSnapshot['menuType']) || matched.menuType;
          if (nextMenuType !== matched.menuType && isLimitedMenuType(nextMenuType)) {
            const limitCheck = validateMenuItemLimit(
              cachedItems.map((i) => ({
                id: i.id,
                menuType: i.menuType,
                createdAt: i.createdAt,
                expiresAt: i.expiresAt || undefined,
              })),
              nextMenuType,
              matched.id,
              Boolean(currentShopSnapshot.isPremium)
            );
            if (!limitCheck.allowed) {
              return { ok: false, error: limitCheck.error || 'Menu item limit reached for that menu type.' };
            }
          }

          const nextImage =
            typeof updates.image === 'string' && updates.image.trim()
              ? updates.image.trim()
              : matched.image;
          const nextStoragePath =
            typeof updates.image === 'string' && updates.image.trim()
              ? safeStoragePath && updates.image.trim() === safeImageUrl
                ? safeStoragePath
                : extractDeletableSupabasePath(nextImage, SHOP_PROFILES_BUCKET) || null
              : matched.imageStoragePath || null;

          const expiresAt = resolveMenuItemExpiryOnUpdate({
            existingMenuType: matched.menuType,
            existingCreatedAt: matched.createdAt,
            existingExpiresAt: matched.expiresAt || undefined,
            nextMenuType,
          });

          const updated: AssistantMenuItemSnapshot = {
            ...matched,
            ...updates,
            menuType: nextMenuType,
            image: nextImage,
            imageStoragePath: nextStoragePath,
            expiresAt,
          } as AssistantMenuItemSnapshot;

          await syncMenuItemToFirestore(updated, currentShopData);
          cachedItems = cachedItems.map((i) => (i.id === updated.id ? updated : i));
          return { ok: true, item: updated, updatedFields: updates };
        },
        bulkUpdateMenuItems: async (args) => {
          let matched = cachedItems;
          if (args.itemIds && args.itemIds.length > 0) {
            const idSet = new Set(args.itemIds);
            matched = matched.filter((r) => idSet.has(r.id));
          }
          if (args.targetMenuType) {
            matched = matched.filter((r) => r.menuType === args.targetMenuType);
          }
          if (args.targetCategory) {
            const catQ = args.targetCategory.toLowerCase();
            matched = matched.filter((r) => String(r.category || '').toLowerCase().includes(catQ));
          }
          matched = matched.slice(0, MAX_BULK_UPDATE_ITEMS);

          if (matched.length === 0) {
            return { ok: false, error: 'No matching menu items found in your shop for that filter.' };
          }

          const changeParts: string[] = [];
          if (args.percentDelta !== undefined) {
            changeParts.push(`Price ${args.percentDelta > 0 ? '+' : ''}${args.percentDelta}%`);
          }
          if (args.fixedDelta !== undefined) {
            changeParts.push(`Price ${args.fixedDelta > 0 ? '+' : ''}${args.fixedDelta}`);
          }
          if (args.availableDays !== undefined) {
            changeParts.push(
              args.availableDays && args.availableDays.length > 0
                ? `Days: ${args.availableDays.join(', ')}`
                : 'Cleared scheduled days'
            );
          }
          if (args.stockStatus !== undefined) changeParts.push(`Stock: ${args.stockStatus}`);
          if (args.isHalal !== undefined) changeParts.push(args.isHalal ? 'Halal: Yes' : 'Halal: No');
          if (args.isVegetarian !== undefined) {
            changeParts.push(args.isVegetarian ? 'Vegetarian: Yes' : 'Vegetarian: No');
          }

          const updatedMap = new Map<string, AssistantMenuItemSnapshot>();
          const titles: string[] = [];

          for (const item of matched) {
            const nextItem: AssistantMenuItemSnapshot = {
              ...item,
              price:
                args.percentDelta !== undefined || args.fixedDelta !== undefined
                  ? computeBulkPriceValue(Number(item.price) || 0, args.percentDelta, args.fixedDelta)
                  : item.price,
              availableDays: args.availableDays !== undefined ? args.availableDays : item.availableDays,
              stockStatus: args.stockStatus !== undefined ? args.stockStatus : item.stockStatus,
              isHalal: args.isHalal !== undefined ? args.isHalal : item.isHalal,
              isVegetarian: args.isVegetarian !== undefined ? args.isVegetarian : item.isVegetarian,
            };
            await syncMenuItemToFirestore(nextItem, currentShopData);
            updatedMap.set(nextItem.id, nextItem);
            titles.push(nextItem.title);
          }

          cachedItems = cachedItems.map((i) => updatedMap.get(i.id) || i);
          return {
            ok: true,
            updatedCount: titles.length,
            itemTitles: titles,
            changesDescription: changeParts.join(' · ') || 'Updated items',
          };
        },
        createDailySpecialPost: async ({ title, post, image }) => {
          const validation = validateDailySpecialInput({ title, post });
          if (!validation.valid) {
            return { ok: false, error: validation.error || 'Please provide a valid title and post message.' };
          }
          if (activeSpecialPosts.length >= 1) {
            return {
              ok: false,
              error:
                'You already have 1 active Daily Special post (48h limit). Delete or wait for it to expire before posting another.',
            };
          }

          const postId = `dsp_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
          const createdAt = new Date().toISOString();
          const expiresAt = computeDailySpecialExpiry(createdAt);
          const nextImage = image || safeImageUrl || '';
          const nextStoragePath =
            nextImage && nextImage === safeImageUrl && safeStoragePath
              ? safeStoragePath
              : nextImage
              ? extractDeletableSupabasePath(nextImage, SHOP_PROFILES_BUCKET) || ''
              : '';

          const payload = {
            id: postId,
            shopId: currentShopSnapshot.id,
            shopName: currentShopSnapshot.name,
            shopAvatarImage: currentShopSnapshot.profileImageUrl || currentShopSnapshot.avatarImage || '',
            shopCountry: currentShopSnapshot.country || '',
            shopRegion: currentShopSnapshot.region || '',
            shopCity: currentShopSnapshot.city || '',
            title: title.trim(),
            post: post.trim(),
            image: nextImage,
            imageStoragePath: nextStoragePath,
            createdAt,
            expiresAt,
          };

          await syncDailySpecialToFirestore(payload);
          activeSpecialPosts.push(payload);
          return {
            ok: true,
            specialPost: {
              id: payload.id,
              title: payload.title,
              post: payload.post,
              image: payload.image,
              expiresAt: payload.expiresAt,
            },
          };
        },
        findMenuItemForDelete: (itemIdOrName) =>
          matchShopMenuItemByNameOrId(cachedItems, itemIdOrName.itemName, itemIdOrName.itemId),
      },
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err: any) {
    console.error('Vercel Shop Assistant chat error:', err);
    const status =
      typeof err?.statusCode === 'number'
        ? err.statusCode
        : typeof err?.status === 'number'
        ? err.status
        : 500;
    const message =
      status === 429
        ? 'AI assistant rate limit reached. Please wait a moment and try again.'
        : status === 401 || status === 403
        ? 'AI assistant could not authenticate with Gemini API.'
        : err?.message || 'AI Shop Assistant encountered an error. Please try again.';
    return res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
  }
}
