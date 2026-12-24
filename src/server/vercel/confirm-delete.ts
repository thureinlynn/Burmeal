import {
  adjustShopItemCountInFirestore,
  deleteMenuItemFromFirestore,
  getMenuItemFromFirestore,
  getMenuItemsByIdsFromFirestore,
} from '../firestoreSync';
import {
  AssistantActionCard,
  shouldExecuteDelete,
} from '../../utils/shopAssistantHelpers';
import {
  SHOP_PROFILES_BUCKET,
  ensurePostJson,
  extractDeletableSupabasePath,
  getServiceSupabase,
  readJsonBody,
  verifyOwnedShopInFirestore,
} from './assistantShared';

export default async function handler(req: any, res: any) {
  if (!ensurePostJson(req, res)) return;

  try {
    const body = await readJsonBody(req);
    const { shopId, itemId, confirmed } = body || {};

    if (!shouldExecuteDelete(confirmed)) {
      return res.status(400).json({ error: 'Explicit confirmation is required before deleting a menu item.' });
    }

    const authResult = await verifyOwnedShopInFirestore(req, typeof shopId === 'string' ? shopId : '');
    if (authResult.status !== 200) {
      return res.status(authResult.status).json({ error: authResult.error, code: authResult.code });
    }

    const cleanItemId = typeof itemId === 'string' ? itemId.trim() : '';
    if (!cleanItemId) {
      return res.status(400).json({ error: 'Menu item ID is required to confirm deletion.' });
    }

    let existingItem = await getMenuItemFromFirestore(cleanItemId);
    if (!existingItem) {
      const fallbackMap = await getMenuItemsByIdsFromFirestore([cleanItemId]);
      existingItem = fallbackMap[cleanItemId] || null;
    }

    if (!existingItem || String(existingItem.shopId || existingItem.shop_id || '') !== authResult.shopSnapshot.id) {
      return res.status(404).json({ error: 'Menu item not found inside your shop.' });
    }

    await deleteMenuItemFromFirestore(cleanItemId);
    await adjustShopItemCountInFirestore(authResult.shopSnapshot.id, -1);

    // Best-effort cleanup of uploaded Supabase dish photo owned by this shop
    const storagePath =
      typeof existingItem.imageStoragePath === 'string' && existingItem.imageStoragePath.trim()
        ? extractDeletableSupabasePath(existingItem.imageStoragePath, SHOP_PROFILES_BUCKET)
        : typeof existingItem.image === 'string'
        ? extractDeletableSupabasePath(existingItem.image, SHOP_PROFILES_BUCKET)
        : null;
    if (storagePath && storagePath.startsWith(`menu-items/${authResult.shopSnapshot.id}/`)) {
      const supabase = getServiceSupabase();
      if (supabase) {
        await supabase.storage.from(SHOP_PROFILES_BUCKET).remove([storagePath]).catch(() => {});
      }
    }

    const action: AssistantActionCard = {
      id: `act_deleted_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'ITEM_DELETED',
      summary: `Deleted "${existingItem.title || cleanItemId}" from your menu.`,
      item: {
        id: cleanItemId,
        title: String(existingItem.title || ''),
        category: String(existingItem.category || ''),
        price: Number(existingItem.price) || 0,
        menuType: String(existingItem.menuType || 'PERMANENT'),
        image: String(existingItem.image || ''),
      },
      resolution: 'confirmed',
    };

    return res.status(200).json({
      success: true,
      deletedItemId: cleanItemId,
      action,
    });
  } catch (err) {
    console.error('Vercel confirm-delete error:', err);
    return res.status(500).json({ error: 'Failed to delete menu item.' });
  }
}
