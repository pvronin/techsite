export interface OptimizedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  originalBytes: number;
  optimizedBytes: number;
}

type EncodedImage = {
  dataUrl: string;
  bytes: number;
  mimeType: string;
};

function estimateBase64Bytes(dataUrl: string): number {
  const idx = dataUrl.indexOf(',');
  if (idx < 0) return dataUrl.length;
  const b64 = dataUrl.slice(idx + 1);
  return Math.floor((b64.length * 3) / 4);
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('خواندن فایل تصویر ناموفق بود'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('پردازش تصویر ناموفق بود'));
    img.src = src;
  });
}

/**
 * Canvas silently falls back to PNG when a requested encoder is unsupported.
 * Verify the returned MIME type instead of trusting the requested one.
 */
function encodeCanvas(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): EncodedImage | null {
  try {
    const dataUrl = canvas.toDataURL(mimeType, quality);
    if (!dataUrl.startsWith(`data:${mimeType};base64,`)) return null;
    return {
      dataUrl,
      bytes: estimateBase64Bytes(dataUrl),
      mimeType,
    };
  } catch {
    return null;
  }
}

export async function optimizeImageFile(
  file: File,
  options: { maxDimension?: number; quality?: number } = {}
): Promise<OptimizedImageResult> {
  const maxDimension = Math.max(1, Math.round(options.maxDimension ?? 1600));
  const quality = Math.min(1, Math.max(0.1, options.quality ?? 0.82));
  const rawDataUrl = await readAsDataUrl(file);
  const originalBytes = file.size || estimateBase64Bytes(rawDataUrl);

  const unchanged = (width = 0, height = 0): OptimizedImageResult => ({
    dataUrl: rawDataUrl,
    width,
    height,
    originalBytes,
    optimizedBytes: originalBytes,
  });

  try {
    const img = await loadImage(rawDataUrl);
    const srcWidth = img.naturalWidth || img.width;
    const srcHeight = img.naturalHeight || img.height;
    if (!srcWidth || !srcHeight) return unchanged();

    const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
    const targetWidth = Math.max(1, Math.round(srcWidth * scale));
    const targetHeight = Math.max(1, Math.round(srcHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return unchanged(srcWidth, srcHeight);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    // AVIF usually provides the best size/quality ratio. WebP is the
    // compatibility fallback; JPEG is only safe for opaque source images.
    const candidates = [
      encodeCanvas(canvas, 'image/avif', quality),
      encodeCanvas(canvas, 'image/webp', quality),
    ].filter((candidate): candidate is EncodedImage => candidate !== null);

    // Only JPEG input is guaranteed to be opaque. Unknown formats (notably GIF)
    // may contain transparency, so never flatten them into a JPEG fallback.
    if (file.type === 'image/jpeg' || file.type === 'image/jpg') {
      const jpeg = encodeCanvas(canvas, 'image/jpeg', quality);
      if (jpeg) candidates.push(jpeg);
    }

    if (candidates.length === 0) {
      // Keep the original rather than silently converting a transparent
      // image to JPEG or returning an unexpectedly large PNG data URL.
      return unchanged(srcWidth, srcHeight);
    }

    candidates.sort((a, b) => a.bytes - b.bytes);
    const best = candidates[0];

    // Keep the original only when encoding is larger and no downscaling took
    // place. A smaller-dimension output is still preferable for delivery even
    // if its compressed byte count is slightly higher than an unusually
    // efficient original image.
    if (best.bytes >= originalBytes && scale === 1) return unchanged(srcWidth, srcHeight);

    return {
      dataUrl: best.dataUrl,
      width: targetWidth,
      height: targetHeight,
      originalBytes,
      optimizedBytes: best.bytes,
    };
  } catch {
    return unchanged();
  }
}
