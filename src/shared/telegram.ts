import type { UserRole } from './types';

export type TelegramConnectionMode = 'direct' | 'cloudflare_worker';
export type TelegramReceiveMode = 'polling' | 'webhook';

export type TelegramEventKey =
  | 'order_created'
  | 'order_status_changed'
  | 'sensitive_login'
  | 'suspicious_login'
  | 'dangerous_changes'
  | 'low_stock'
  | 'return_request'
  | 'supplier_sync'
  | 'review_submitted'
  | 'support_ticket'
  | 'nightly_summary'
  | 'my_order_updates'
  | 'my_stock_alerts';

export interface TelegramEventDefinition {
  key: TelegramEventKey;
  labelFa: string;
  shortLabelFa: string;
  descriptionFa: string;
  allowedRoles: UserRole[];
  defaultEnabled: boolean;
}

export const TELEGRAM_EVENT_DEFINITIONS: TelegramEventDefinition[] = [
  {
    key: 'order_created',
    labelFa: 'ثبت سفارش جدید (فروشگاه)',
    shortLabelFa: 'سفارش جدید',
    descriptionFa: 'اطلاع فوری هنگام ثبت هر سفارش جدید با دکمه تغییر وضعیت',
    allowedRoles: ['admin', 'warehouse_keeper'],
    defaultEnabled: true,
  },
  {
    key: 'order_status_changed',
    labelFa: 'تغییر وضعیت سفارش‌ها',
    shortLabelFa: 'تغییر وضعیت سفارش',
    descriptionFa: 'گزارش تغییر وضعیت یا ثبت کد رهگیری سفارش',
    allowedRoles: ['admin', 'warehouse_keeper'],
    defaultEnabled: true,
  },
  {
    key: 'sensitive_login',
    labelFa: 'ورود مدیر یا انباردار',
    shortLabelFa: 'ورودهای حساس',
    descriptionFa: 'گزارش لحظه‌ای ورود موفق نقش‌های مدیریتی و انبار همراه با زمان و دستگاه',
    allowedRoles: ['admin'],
    defaultEnabled: true,
  },
  {
    key: 'suspicious_login',
    labelFa: 'تلاش ناموفق مشکوک ورود',
    shortLabelFa: 'تلاش مشکوک ورود',
    descriptionFa: 'هشدار ورود ناموفق به حساب مدیر/انباردار یا قفل شدن موقت IP/حساب',
    allowedRoles: ['admin'],
    defaultEnabled: true,
  },
  {
    key: 'dangerous_changes',
    labelFa: 'تغییرات حساس و خطرناک',
    shortLabelFa: 'تغییرات حساس',
    descriptionFa: 'تغییر قیمت گروهی، ویرایش/حذف محصول، تغییر نقش کاربر و ایجاد کد تخفیف',
    allowedRoles: ['admin'],
    defaultEnabled: true,
  },
  {
    key: 'low_stock',
    labelFa: 'هشدار کمبود یا اتمام موجودی',
    shortLabelFa: 'کمبود موجودی',
    descriptionFa: 'هشدار فوری وقتی موجودی کالا به آستانه هشدار یا صفر برسد',
    allowedRoles: ['admin', 'warehouse_keeper'],
    defaultEnabled: true,
  },
  {
    key: 'return_request',
    labelFa: 'درخواست مرجوعی و گارانتی',
    shortLabelFa: 'مرجوعی و گارانتی',
    descriptionFa: 'اطلاع فوری هنگام ثبت درخواست مرجوعی یا گارانتی جدید توسط مشتری',
    allowedRoles: ['admin', 'warehouse_keeper'],
    defaultEnabled: true,
  },
  {
    key: 'supplier_sync',
    labelFa: 'گزارش همگام‌سازی تأمین‌کنندگان',
    shortLabelFa: 'همگام‌سازی تأمین‌کننده',
    descriptionFa: 'گزارش خطا، کشف کالای جدید و به‌روزرسانی قیمت تأمین‌کنندگان',
    allowedRoles: ['admin'],
    defaultEnabled: true,
  },
  {
    key: 'review_submitted',
    labelFa: 'دیدگاه جدید محصول (تایید/رد سریع)',
    shortLabelFa: 'مدیریت نظرات',
    descriptionFa: 'ارسال دیدگاه جدید همراه با دکمه‌های شیشه‌ای تایید و رد در تلگرام',
    allowedRoles: ['admin'],
    defaultEnabled: true,
  },
  {
    key: 'support_ticket',
    labelFa: 'تیکت پشتیبانی و تماس با ما',
    shortLabelFa: 'پشتیبانی و تماس',
    descriptionFa: 'اعلان فوری پیام‌ها با دکمه پاسخ مستقیم به تیکت از داخل تلگرام',
    allowedRoles: ['admin'],
    defaultEnabled: true,
  },
  {
    key: 'nightly_summary',
    labelFa: 'گزارش خودکار آخر شب',
    shortLabelFa: 'گزارش شبانه',
    descriptionFa: 'خلاصه فروش روز، سفارش‌های باز و کالاهای رو به اتمام در ساعت مشخص',
    allowedRoles: ['admin', 'warehouse_keeper'],
    defaultEnabled: true,
  },
  {
    key: 'my_order_updates',
    labelFa: 'پیگیری و تغییر وضعیت سفارش‌های من',
    shortLabelFa: 'سفارش‌های من',
    descriptionFa: 'دریافت فوری تغییر وضعیت و کد رهگیری مرسوله برای سفارش‌های خودتان',
    allowedRoles: ['customer', 'warehouse_keeper', 'admin'],
    defaultEnabled: true,
  },
  {
    key: 'my_stock_alerts',
    labelFa: 'اطلاع‌رسانی موجود شدن کالا («خبرم کن»)',
    shortLabelFa: 'موجود شدن کالا',
    descriptionFa: 'دریافت پیام تلگرام به محض شارژ شدن کالاهای ناموجود در صف انتظار شما',
    allowedRoles: ['customer', 'warehouse_keeper', 'admin'],
    defaultEnabled: true,
  },
];

export type TelegramPreferencesMap = Partial<Record<TelegramEventKey, boolean>>;

export function getAllowedTelegramEventsForRole(role: UserRole): TelegramEventDefinition[] {
  return TELEGRAM_EVENT_DEFINITIONS.filter((def) => def.allowedRoles.includes(role));
}

export function isTelegramEventAllowedForRole(role: UserRole, eventKey: string): boolean {
  const def = TELEGRAM_EVENT_DEFINITIONS.find((item) => item.key === eventKey);
  return Boolean(def && def.allowedRoles.includes(role));
}

export function resolveTelegramPreferences(
  role: UserRole,
  stored?: Record<string, unknown> | null
): Record<TelegramEventKey, boolean> {
  const result = {} as Record<TelegramEventKey, boolean>;
  const source = stored && typeof stored === 'object' ? stored : {};
  for (const def of TELEGRAM_EVENT_DEFINITIONS) {
    if (!def.allowedRoles.includes(role)) {
      result[def.key] = false;
      continue;
    }
    const raw = source[def.key];
    result[def.key] = typeof raw === 'boolean' ? raw : def.defaultEnabled;
  }
  return result;
}

export function toggleTelegramPreference(
  role: UserRole,
  stored: Record<string, unknown> | null | undefined,
  eventKey: TelegramEventKey
): { preferences: Record<TelegramEventKey, boolean>; enabled: boolean; changed: boolean } {
  const resolved = resolveTelegramPreferences(role, stored);
  if (!isTelegramEventAllowedForRole(role, eventKey)) {
    return { preferences: resolved, enabled: false, changed: false };
  }
  const nextValue = !resolved[eventKey];
  resolved[eventKey] = nextValue;
  return { preferences: resolved, enabled: nextValue, changed: true };
}

export function applyTelegramPreferencePreset(
  role: UserRole,
  preset: 'all' | 'orders_only' | 'none'
): Record<TelegramEventKey, boolean> {
  const result = {} as Record<TelegramEventKey, boolean>;
  for (const def of TELEGRAM_EVENT_DEFINITIONS) {
    if (!def.allowedRoles.includes(role)) {
      result[def.key] = false;
      continue;
    }
    if (preset === 'all') {
      result[def.key] = true;
    } else if (preset === 'none') {
      result[def.key] = false;
    } else {
      // orders_only
      result[def.key] =
        def.key === 'order_created' ||
        def.key === 'order_status_changed' ||
        def.key === 'my_order_updates';
    }
  }
  return result;
}

export function escapeTelegramHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
