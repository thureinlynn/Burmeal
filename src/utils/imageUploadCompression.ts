const WEB_FRIENDLY_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

export interface ImageCompressOptions {
  maxBytes: number;
  maxWidth?: number;
  maxHeight?: number;
}

function replaceExtension(fileName: string, nextExt: string): string {
  const base = fileName.replace(/\.[^/.]+$/, '').trim() || 'image';
  return `${base}.${nextExt}`;
}

async function decodeImageSource(
  file: File
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; close?: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        close: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width || 1,
        height: img.naturalHeight || img.height || 1,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        close: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image for compression.'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

/**
 * Compresses/resizes oversized browser image uploads to fit cleanly under `maxBytes`
 * before uploading to Supabase Storage. In Node/test environments or for already-small
 * web images, returns the original file untouched.
 */
export async function compressImageFileForUpload(
  file: File,
  options: ImageCompressOptions
): Promise<File> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return file;
  }

  const mime = (file.type || '').toLowerCase();
  if (mime && !mime.startsWith('image/')) {
    return file;
  }
  if (file.size <= 0) {
    return file;
  }

  // Animated GIFs or already-under-limit web images don't need re-encoding
  if (file.size <= options.maxBytes && (!mime || WEB_FRIENDLY_IMAGE_TYPES.has(mime))) {
    return file;
  }
  if (mime === 'image/gif' && file.size <= options.maxBytes) {
    return file;
  }

  const maxW = options.maxWidth || 1600;
  const maxH = options.maxHeight || 1600;

  let decoded: Awaited<ReturnType<typeof decodeImageSource>> | null = null;
  try {
    decoded = await decodeImageSource(file);
    const srcW = Math.max(1, decoded.width);
    const srcH = Math.max(1, decoded.height);

    const scalePasses = [1, 0.75, 0.55];
    const qualityPasses = [0.85, 0.74, 0.62, 0.5];
    const targetMimes: Array<{ mime: string; ext: string }> = [
      { mime: 'image/webp', ext: 'webp' },
      { mime: 'image/jpeg', ext: 'jpg' },
    ];

    for (const scaleFactor of scalePasses) {
      const ratio = Math.min(1, maxW / srcW, maxH / srcH) * scaleFactor;
      const targetW = Math.max(1, Math.round(srcW * ratio));
      const targetH = Math.max(1, Math.round(srcH * ratio));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      decoded.draw(ctx, targetW, targetH);

      for (const format of targetMimes) {
        for (const quality of qualityPasses) {
          const blob = await canvasToBlob(canvas, format.mime, quality);
          if (blob && blob.size > 0 && blob.size <= options.maxBytes) {
            return new File([blob], replaceExtension(file.name || 'upload', format.ext), {
              type: blob.type || format.mime,
              lastModified: Date.now(),
            });
          }
        }
      }
    }

    return file;
  } catch {
    return file;
  } finally {
    decoded?.close?.();
  }
}
