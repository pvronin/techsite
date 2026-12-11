export interface OptimizedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  originalBytes: number;
  optimizedBytes: number;
}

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

export async function optimizeImageFile(
  file: File,
  options: { maxDimension?: number; quality?: number } = {}
): Promise<OptimizedImageResult> {
  const maxDimension = options.maxDimension ?? 1600;
  const quality = options.quality ?? 0.82;
  const rawDataUrl = await readAsDataUrl(file);
  const originalBytes = file.size || estimateBase64Bytes(rawDataUrl);

  try {
    const img = await loadImage(rawDataUrl);
    const srcWidth = img.naturalWidth || img.width;
    const srcHeight = img.naturalHeight || img.height;
    if (!srcWidth || !srcHeight) {
      return {
        dataUrl: rawDataUrl,
        width: 0,
        height: 0,
        originalBytes,
        optimizedBytes: originalBytes,
      };
    }

    const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
    const targetWidth = Math.max(1, Math.round(srcWidth * scale));
    const targetHeight = Math.max(1, Math.round(srcHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        dataUrl: rawDataUrl,
        width: srcWidth,
        height: srcHeight,
        originalBytes,
        optimizedBytes: originalBytes,
      };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    let encoded = canvas.toDataURL('image/webp', quality);
    if (!encoded.startsWith('data:image/webp')) {
      encoded = canvas.toDataURL('image/jpeg', quality);
    }

    const optimizedBytes = estimateBase64Bytes(encoded);
    if (scale === 1 && optimizedBytes > originalBytes && originalBytes <= 2.4 * 1024 * 1024) {
      return {
        dataUrl: rawDataUrl,
        width: srcWidth,
        height: srcHeight,
        originalBytes,
        optimizedBytes: originalBytes,
      };
    }

    return {
      dataUrl: encoded,
      width: targetWidth,
      height: targetHeight,
      originalBytes,
      optimizedBytes,
    };
  } catch {
    return {
      dataUrl: rawDataUrl,
      width: 0,
      height: 0,
      originalBytes,
      optimizedBytes: originalBytes,
    };
  }
}
