import {
  buildAssistantMenuUploadPath,
  parseAssistantBase64Image,
} from '../assistantUploadHelpers';
import {
  SHOP_PROFILES_BUCKET,
  ensurePostJson,
  getServiceSupabase,
  readJsonBody,
  verifyOwnedShopInFirestore,
} from './assistantShared';

export default async function handler(req: any, res: any) {
  if (!ensurePostJson(req, res)) return;

  try {
    const body = await readJsonBody(req);
    const { shopId, filename, mimeType, dataBase64, dataUrl } = body || {};

    const authResult = await verifyOwnedShopInFirestore(req, typeof shopId === 'string' ? shopId : '');
    if (authResult.status !== 200) {
      return res.status(authResult.status).json({ error: authResult.error, code: authResult.code });
    }

    const parsed = parseAssistantBase64Image({
      dataBase64: dataBase64 ?? dataUrl,
      mimeType,
      filename,
    });
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const serviceSupabase = getServiceSupabase();
    if (!serviceSupabase) {
      return res.status(503).json({
        error:
          'Server-side Supabase upload is not configured yet. Please add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables.',
      });
    }

    const storagePath = buildAssistantMenuUploadPath(
      authResult.shopSnapshot.id,
      parsed.filename,
      Date.now(),
      parsed.mimeType
    );

    const { error: uploadError } = await serviceSupabase.storage
      .from(SHOP_PROFILES_BUCKET)
      .upload(storagePath, parsed.buffer, {
        contentType: parsed.mimeType,
        upsert: false,
      });

    if (uploadError) {
      console.error('Vercel assistant upload error:', uploadError.message);
      return res.status(502).json({ error: `Failed to upload image: ${uploadError.message}` });
    }

    const { data: publicUrlData } = serviceSupabase.storage
      .from(SHOP_PROFILES_BUCKET)
      .getPublicUrl(storagePath);

    return res.status(200).json({
      success: true,
      publicUrl: publicUrlData.publicUrl,
      imageUrl: publicUrlData.publicUrl,
      storagePath,
    });
  } catch (err) {
    console.error('Vercel assistant upload handler error:', err);
    return res.status(500).json({ error: 'Failed to process image upload.' });
  }
}
