import {
  ALLOWED_ASSISTANT_UPLOAD_MIME_TYPES,
  MAX_ASSISTANT_UPLOAD_BYTES,
  buildAssistantMenuUploadPath,
  normalizeSupabaseOriginUrl,
  sanitizeAssistantUploadFilename,
} from '../utils/shopAssistantHelpers.js';

export { buildAssistantMenuUploadPath, normalizeSupabaseOriginUrl, sanitizeAssistantUploadFilename };

export function parseAssistantBase64Image(input: {
  dataBase64?: unknown;
  mimeType?: unknown;
  filename?: unknown;
}):
  | { ok: true; buffer: Buffer; mimeType: string; filename: string }
  | { ok: false; error: string } {
  if (typeof input.dataBase64 !== 'string' || !input.dataBase64.trim()) {
    return { ok: false, error: 'Image file data is required.' };
  }

  let rawData = input.dataBase64.trim();
  let detectedMime = typeof input.mimeType === 'string' ? input.mimeType.trim().toLowerCase() : '';

  const dataUriMatch = rawData.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/is);
  if (dataUriMatch) {
    detectedMime = dataUriMatch[1].toLowerCase();
    rawData = dataUriMatch[2].trim();
  }

  if (detectedMime === 'image/jpg') detectedMime = 'image/jpeg';
  if (!ALLOWED_ASSISTANT_UPLOAD_MIME_TYPES.has(detectedMime)) {
    return {
      ok: false,
      error: 'Only JPEG, PNG, WebP, or GIF image files are allowed.',
    };
  }

  const normalizedB64 = rawData.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/=]+$/.test(normalizedB64)) {
    return { ok: false, error: 'Invalid base64 image encoding.' };
  }

  const buffer = Buffer.from(normalizedB64, 'base64');
  if (buffer.length === 0) {
    return { ok: false, error: 'Uploaded image file is empty.' };
  }
  if (buffer.length > MAX_ASSISTANT_UPLOAD_BYTES) {
    return { ok: false, error: 'Image must be 5 MB or smaller.' };
  }

  const filename = sanitizeAssistantUploadFilename(input.filename, detectedMime);
  return { ok: true, buffer, mimeType: detectedMime, filename };
}
