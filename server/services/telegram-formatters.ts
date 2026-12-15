import type { OrderStatus, Product, UserRole } from '../../src/shared/types';
import { escapeTelegramHtml } from '../../src/shared/telegram';

export const TG_DIVIDER = '┈┈┈┈┈┈┈┈┈┈┈┈┈';

export const ORDER_STATUS_FA: Record<OrderStatus, string> = {
  pending: 'در انتظار تایید',
  processing: 'در حال آماده‌سازی',
  packed: 'بسته‌بندی شده',
  shipped: 'ارسال شده',
  delivered: 'تحویل شده',
  cancelled: 'لغو شده',
};

export const ORDER_STATUS_EMOJI: Record<OrderStatus, string> = {
  pending: '⏳',
  processing: '⚙️',
  packed: '📦',
  shipped: '🚚',
  delivered: '✅',
  cancelled: '❌',
};

export const PAYMENT_METHOD_FA: Record<string, string> = {
  online: 'پرداخت آنلاین',
  cod: 'پرداخت در محل',
  in_person: 'پرداخت حضوری',
};

export const ROLE_FA: Record<UserRole, string> = {
  admin: 'مدیر سیستم',
  warehouse_keeper: 'انباردار',
  customer: 'مشتری',
};

export function formatFaNumber(value: number): string {
  return Math.round(value).toLocaleString('fa-IR');
}

export function formatFaSignedNumber(delta: number): string {
  const rounded = Math.round(delta);
  if (rounded > 0) return `+${rounded.toLocaleString('fa-IR')}`;
  if (rounded < 0) return `-${Math.abs(rounded).toLocaleString('fa-IR')}`;
  return '۰';
}

export function formatToman(amount: number): string {
  return `${Math.round(amount).toLocaleString('fa-IR')} تومان`;
}

export function formatTehranDateTime(iso = new Date().toISOString()): string {
  try {
    const formatted = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(iso));
    return formatted.replace(/،\s*/g, ' · ');
  } catch {
    return iso;
  }
}

export function formatTehranDateOnly(iso = new Date().toISOString()): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function renderRatingStars(rating: number): string {
  const clamped = Math.max(1, Math.min(5, Math.round(rating)));
  return `${'⭐'.repeat(clamped)} (${clamped.toLocaleString('fa-IR')} از ۵)`;
}

export function getStockBadgeInfo(
  stock: number,
  lowStockThreshold: number
): {
  status: 'out' | 'low' | 'ok';
  emoji: string;
  label: string;
  badgeHtml: string;
} {
  const safeStock = Math.max(0, Math.round(stock));
  const safeThreshold = Math.max(1, Math.round(lowStockThreshold || 5));

  if (safeStock <= 0) {
    return {
      status: 'out',
      emoji: '🔴',
      label: 'ناموجود',
      badgeHtml: '🔴 <b>ناموجود</b> (۰ عدد)',
    };
  }
  if (safeStock <= safeThreshold) {
    return {
      status: 'low',
      emoji: '🟠',
      label: 'موجودی کم',
      badgeHtml: `🟠 <b>موجودی کم</b> (فقط <b>${formatFaNumber(safeStock)}</b> عدد · آستانه ${formatFaNumber(safeThreshold)})`,
    };
  }
  return {
    status: 'ok',
    emoji: '🟢',
    label: 'موجود',
    badgeHtml: `🟢 <b>موجود</b> (${formatFaNumber(safeStock)} عدد)`,
  };
}

export function formatUserAgentSummary(userAgent?: string): string {
  const ua = (userAgent || '').trim();
  if (!ua) return 'نامشخص';

  let browser = 'مرورگر وب';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';
  else if (/curl|wget|python|node|undici|axios/i.test(ua)) browser = 'کلاینت خودکار / API';

  let os = '';
  if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return os ? `${browser} روی ${os}` : browser;
}

export interface ProductChangeDescription {
  changed: boolean;
  actionTitle: string;
  details: string[];
  auditSummary: string;
  telegramSummary: string;
}

export function describeAdminProductChange(
  existing: Product,
  updated: Product
): ProductChangeDescription {
  const details: string[] = [];
  const plainNotes: string[] = [];

  const stockChanged = updated.stock !== existing.stock;
  const priceChanged = updated.price !== existing.price;
  const discountChanged = (updated.discountPrice ?? null) !== (existing.discountPrice ?? null);
  const activeChanged = updated.isActive !== existing.isActive;
  const featuredChanged = updated.isFeatured !== existing.isFeatured;
  const titleChanged = updated.title !== existing.title;
  const skuChanged = updated.sku !== existing.sku;
  const categoryChanged = updated.category !== existing.category;
  const brandChanged = updated.brand !== existing.brand;
  const locationChanged = updated.warehouseLocation !== existing.warehouseLocation;
  const thresholdChanged = updated.lowStockThreshold !== existing.lowStockThreshold;
  const subtitleChanged = updated.subtitle !== existing.subtitle;
  const descriptionChanged = updated.description !== existing.description;
  const imagesChanged = JSON.stringify(updated.images) !== JSON.stringify(existing.images);
  const specsChanged = JSON.stringify(updated.specs) !== JSON.stringify(existing.specs);

  if (stockChanged) {
    const diff = updated.stock - existing.stock;
    const stockBadge = getStockBadgeInfo(updated.stock, updated.lowStockThreshold);
    let statusTag = '';
    if (updated.stock <= 0) {
      statusTag = ' · 🔴 ناموجود شد';
    } else if (existing.stock <= 0 && updated.stock > 0) {
      statusTag = ' · 🟢 موجود شد';
    } else if (stockBadge.status === 'low') {
      statusTag = ` · 🟠 موجودی کم (آستانه: ${formatFaNumber(updated.lowStockThreshold)})`;
    }
    const dirEmoji = diff > 0 ? '📈' : '📉';
    details.push(
      `${dirEmoji} موجودی: <b>${formatFaNumber(existing.stock)}</b> ⬅️ <b>${formatFaNumber(updated.stock)} عدد</b> (<b>${formatFaSignedNumber(diff)}</b>)${statusTag}`
    );
    plainNotes.push(
      `موجودی از ${formatFaNumber(existing.stock)} به ${formatFaNumber(updated.stock)} (${formatFaSignedNumber(diff)})`
    );
  }

  if (priceChanged) {
    const diff = updated.price - existing.price;
    const pct = existing.price > 0 ? Math.round((diff / existing.price) * 100) : 0;
    const dirEmoji = diff > 0 ? '📈' : '📉';
    details.push(
      `💰 قیمت اصلی: <s>${formatToman(existing.price)}</s> ⬅️ <b>${formatToman(updated.price)}</b> (${dirEmoji} ${formatFaSignedNumber(diff)} تومان · ${formatFaSignedNumber(pct)}٪)`
    );
    plainNotes.push(`قیمت از ${formatToman(existing.price)} به ${formatToman(updated.price)}`);
  }

  if (discountChanged) {
    if (existing.discountPrice === null && updated.discountPrice !== null) {
      details.push(
        `🏷 قیمت ویژه (تخفیف): تنظیم شد روی <b>${formatToman(updated.discountPrice)}</b>`
      );
      plainNotes.push(`ثبت قیمت تخفیف ${formatToman(updated.discountPrice)}`);
    } else if (existing.discountPrice !== null && updated.discountPrice === null) {
      details.push(
        `🏷 قیمت ویژه (تخفیف): <b>حذف شد</b> (قبلاً: ${formatToman(existing.discountPrice)})`
      );
      plainNotes.push('حذف قیمت تخفیف');
    } else if (existing.discountPrice !== null && updated.discountPrice !== null) {
      details.push(
        `🏷 قیمت ویژه (تخفیف): <s>${formatToman(existing.discountPrice)}</s> ⬅️ <b>${formatToman(updated.discountPrice)}</b>`
      );
      plainNotes.push(
        `تغییر قیمت تخفیف از ${formatToman(existing.discountPrice)} به ${formatToman(updated.discountPrice)}`
      );
    }
  }

  if (activeChanged) {
    details.push(
      `${updated.isActive ? '🟢' : '🔴'} وضعیت نمایش: ${existing.isActive ? 'فعال' : 'غیرفعال'} ⬅️ <b>${updated.isActive ? 'فعال (منتشر در سایت)' : 'غیرفعال (مخفی از فروشگاه)'}</b>`
    );
    plainNotes.push(updated.isActive ? 'فعال‌سازی محصول' : 'غیرفعال‌سازی محصول');
  }

  if (featuredChanged) {
    details.push(
      `⭐ محصول ویژه: ${existing.isFeatured ? 'بله' : 'خیر'} ⬅️ <b>${updated.isFeatured ? 'بله (نمایش در ویژه‌ها)' : 'خیر'}</b>`
    );
    plainNotes.push(updated.isFeatured ? 'افزودن به محصولات ویژه' : 'خروج از محصولات ویژه');
  }

  if (titleChanged) {
    details.push(
      `✏️ عنوان: «${escapeTelegramHtml(existing.title)}» ⬅️ <b>«${escapeTelegramHtml(updated.title)}»</b>`
    );
    plainNotes.push(`تغییر عنوان به «${updated.title}»`);
  }

  if (skuChanged) {
    details.push(
      `🏷 کد کالا (SKU): <code>${escapeTelegramHtml(existing.sku)}</code> ⬅️ <code>${escapeTelegramHtml(updated.sku)}</code>`
    );
    plainNotes.push(`تغییر SKU از ${existing.sku} به ${updated.sku}`);
  }

  if (categoryChanged) {
    details.push(
      `🗂 دسته‌بندی: ${escapeTelegramHtml(existing.category)} ⬅️ <b>${escapeTelegramHtml(updated.category)}</b>`
    );
    plainNotes.push(`تغییر دسته‌بندی به ${updated.category}`);
  }

  if (brandChanged) {
    details.push(
      `🏢 برند: ${escapeTelegramHtml(existing.brand)} ⬅️ <b>${escapeTelegramHtml(updated.brand)}</b>`
    );
    plainNotes.push(`تغییر برند به ${updated.brand}`);
  }

  if (locationChanged) {
    details.push(
      `📍 محل در انبار: <code>${escapeTelegramHtml(existing.warehouseLocation)}</code> ⬅️ <code>${escapeTelegramHtml(updated.warehouseLocation)}</code>`
    );
    plainNotes.push(`تغییر قفسه انبار به ${updated.warehouseLocation}`);
  }

  if (thresholdChanged) {
    details.push(
      `⚠️ آستانه هشدار موجودی: <b>${formatFaNumber(existing.lowStockThreshold)}</b> ⬅️ <b>${formatFaNumber(updated.lowStockThreshold)} عدد</b>`
    );
    plainNotes.push(`تغییر آستانه هشدار به ${formatFaNumber(updated.lowStockThreshold)}`);
  }

  if (subtitleChanged) {
    details.push('📝 زیرعنوان محصول ویرایش شد');
    plainNotes.push('ویرایش زیرعنوان');
  }

  if (descriptionChanged) {
    details.push('📄 توضیحات محصول ویرایش شد');
    plainNotes.push('ویرایش توضیحات');
  }

  if (imagesChanged) {
    details.push(`🖼 تصاویر محصول به‌روزرسانی شد (${formatFaNumber(updated.images.length)} تصویر)`);
    plainNotes.push('به‌روزرسانی تصاویر');
  }

  if (specsChanged) {
    details.push('🔧 مشخصات فنی محصول ویرایش شد');
    plainNotes.push('ویرایش مشخصات فنی');
  }

  if (details.length === 0) {
    return {
      changed: false,
      actionTitle: 'ویرایش محصول',
      details: [],
      auditSummary: `ذخیره بدون تغییر محصول «${updated.title}»`,
      telegramSummary: `بدون تغییر: ${updated.title}`,
    };
  }

  const onlyStock =
    stockChanged &&
    !priceChanged &&
    !discountChanged &&
    !activeChanged &&
    !featuredChanged &&
    !titleChanged &&
    !skuChanged &&
    !categoryChanged &&
    !brandChanged &&
    !locationChanged &&
    !thresholdChanged &&
    !subtitleChanged &&
    !descriptionChanged &&
    !imagesChanged &&
    !specsChanged;

  const onlyPricing =
    (priceChanged || discountChanged) &&
    !stockChanged &&
    !activeChanged &&
    !featuredChanged &&
    !titleChanged &&
    !skuChanged &&
    !categoryChanged &&
    !brandChanged &&
    !locationChanged &&
    !thresholdChanged &&
    !subtitleChanged &&
    !descriptionChanged &&
    !imagesChanged &&
    !specsChanged;

  const onlyActive = activeChanged && details.length === 1;

  let actionTitle = '✏️ ویرایش اطلاعات محصول';
  if (onlyStock) {
    const diff = updated.stock - existing.stock;
    if (updated.stock <= 0) {
      actionTitle = '🔴 اتمام موجودی محصول (ویرایش دستی)';
    } else if (existing.stock <= 0 && updated.stock > 0) {
      actionTitle = `🟢 شارژ مجدد موجودی محصول (${formatFaSignedNumber(diff)})`;
    } else if (diff > 0) {
      actionTitle = `📈 افزایش موجودی محصول (${formatFaSignedNumber(diff)})`;
    } else {
      actionTitle = `📉 کاهش موجودی محصول (${formatFaSignedNumber(diff)})`;
    }
  } else if (onlyPricing) {
    if (priceChanged) {
      actionTitle = updated.price > existing.price ? '📈 افزایش قیمت محصول' : '📉 کاهش قیمت محصول';
    } else {
      actionTitle = '🏷 تغییر قیمت ویژه (تخفیف) محصول';
    }
  } else if (onlyActive) {
    actionTitle = updated.isActive ? '🟢 فعال‌سازی نمایش محصول' : '🔴 غیرفعال‌سازی نمایش محصول';
  }

  const summaryText = `${plainNotes.join('، ')} — «${updated.title}»`;
  return {
    changed: true,
    actionTitle,
    details,
    auditSummary: `ویرایش محصول «${updated.title}»: ${plainNotes.join('، ')}`,
    telegramSummary: summaryText.slice(0, 260),
  };
}
