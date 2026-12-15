import type { SpecOptionType } from './types';

export const STUDIO_IMAGES = [
  {
    label: 'لپ‌تاپ اولترابوک نقره‌ای',
    url: '/assets/images/product_laptop_pro_1796758619144.jpg',
  },
  {
    label: 'لپ‌تاپ گیمینگ / مهندسی مشکی',
    url: '/assets/images/product_laptop_gaming_1796758619296.jpg',
  },
  {
    label: 'اولترابوک خاکستری مدرن (۴:۳)',
    url: '/assets/images/product_ultrabook_slate_1797002143753.jpg',
  },
  {
    label: 'تبلت حرفه‌ای و قلم دیجیتال (۴:۳)',
    url: '/assets/images/product_pro_tablet_1797002143406.jpg',
  },
  {
    label: 'گوشی پرچمدار تیتانیوم',
    url: '/assets/images/product_phone_flagship_1796758619926.jpg',
  },
  {
    label: 'ساعت هوشمند تیتانیوم (۴:۳)',
    url: '/assets/images/product_smartwatch_titanium_1797002144497.jpg',
  },
  {
    label: 'هدفون استودیویی بی‌سیم',
    url: '/assets/images/product_audio_headphone_1796758618192.jpg',
  },
  {
    label: 'کیبورد مکانیکال و ماوس جانبی',
    url: '/assets/images/product_accessory_dock_1796758619786.jpg',
  },
  {
    label: 'کیبورد مکانیکال کامپکت (۴:۳)',
    url: '/assets/images/product_mech_keyboard_1797002144996.jpg',
  },
  {
    label: 'مانیتور اولد فوق‌عریض (۴:۳)',
    url: '/assets/images/product_oled_monitor_1797002144928.jpg',
  },
  {
    label: 'کیت شارژر GaN و SSD اکسترنال (۴:۳)',
    url: '/assets/images/product_ssd_gan_kit_1797002145281.jpg',
  },
  {
    label: 'نمای استودیویی آواتک',
    url: '/assets/images/hero_tech_studio_1796758617619.jpg',
  },
];

export const HERO_BANNER_PRESETS = [
  {
    label: 'کمپین پرچمداران و گوشی‌های هوشمند',
    url: '/assets/images/hero_campaign_flagships_1796999444243.jpg',
  },
  {
    label: 'کمپین لپ‌تاپ‌های مهندسی و طراحی',
    url: '/assets/images/hero_campaign_laptops_1796999443819.jpg',
  },
  {
    label: 'کمپین تجهیزات استودیویی و صوتی',
    url: '/assets/images/hero_campaign_audio_1796999444045.jpg',
  },
  {
    label: 'نمای استودیویی تجهیزات دیجیتال',
    url: '/assets/images/hero_tech_studio_1796758617619.jpg',
  },
];

export const AUDIT_ENTITY_LABELS: Record<string, string> = {
  all: 'همه بخش‌ها',
  product: 'محصولات',
  order: 'سفارش‌ها',
  user: 'کاربران',
  banner: 'بنرهای اسلایدر',
  coupon: 'کدهای تخفیف',
  campaign: 'جشنواره‌های فروش',
  review: 'دیدگاه‌ها',
  support: 'پشتیبانی',
  settings: 'تنظیمات',
  taxonomy: 'دسته و برند',
  return: 'مرجوعی و گارانتی',
  supplier: 'تأمین‌کنندگان',
  telegram: 'ربات تلگرام',
};

export const SPEC_TYPE_LABELS: Record<SpecOptionType, string> = {
  processor: 'مدل پردازنده (CPU)',
  ram: 'حافظه رم (RAM)',
  storage: 'حافظه داخلی',
  display: 'نمایشگر',
  gpu: 'پردازنده گرافیکی (GPU)',
};
