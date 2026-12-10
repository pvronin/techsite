export type SocialPlatform = 'instagram' | 'telegram' | 'bale';

export interface SocialChannelItem {
  id: string;
  platform: SocialPlatform;
  kind: 'official' | 'personal_support';
  titleFa: string;
  titleEn: string;
  subtitleFa: string;
  subtitleEn: string;
  handle: string;
  url: string;
}

export const OFFICIAL_SOCIAL_CHANNELS: SocialChannelItem[] = [
  {
    id: 'official-instagram',
    platform: 'instagram',
    kind: 'official',
    titleFa: 'اینستاگرام رسمی آواتک',
    titleEn: 'AvaTech Official Instagram',
    subtitleFa: 'معرفی و آنباکسینگ محصولات جدید و جشنواره‌ها',
    subtitleEn: 'Product unboxings, specs & flash deals',
    handle: '@avatech.store',
    url: 'https://instagram.com/avatech.store',
  },
  {
    id: 'official-telegram',
    platform: 'telegram',
    kind: 'official',
    titleFa: 'کانال تلگرام آواتک',
    titleEn: 'AvaTech Telegram Channel',
    subtitleFa: 'اطلاع‌رسانی موجودی لحظه‌ای و تخفیف‌های ویژه',
    subtitleEn: 'Real-time restock alerts & campaign drops',
    handle: '@avatech_channel',
    url: 'https://t.me/avatech_channel',
  },
  {
    id: 'official-bale',
    platform: 'bale',
    kind: 'official',
    titleFa: 'کانال بله آواتک',
    titleEn: 'AvaTech Bale Channel',
    subtitleFa: 'پیام‌رسان داخلی · اخبار فنی، موجودی و پشتیبانی',
    subtitleEn: 'Official Bale channel · Tech updates & stock notices',
    handle: '@avatech_bale',
    url: 'https://ble.ir/avatech_bale',
  },
];

export const PERSONAL_SUPPORT_ACCOUNTS: SocialChannelItem[] = [
  {
    id: 'support-telegram',
    platform: 'telegram',
    kind: 'personal_support',
    titleFa: 'تلگرام شخصی کارشناس فروش و پشتیبانی',
    titleEn: 'Personal Telegram Support Specialist',
    subtitleFa: 'ارتباط مستقیم و سریع برای مشاوره خرید و پیگیری سفارش',
    subtitleEn: 'Direct specialist chat for sizing & order follow-up',
    handle: '@avatech_support_tg',
    url: 'https://t.me/avatech_support_tg',
  },
  {
    id: 'support-bale',
    platform: 'bale',
    kind: 'personal_support',
    titleFa: 'بله شخصی کارشناس پشتیبانی آواتک',
    titleEn: 'Personal Bale Support Specialist',
    subtitleFa: 'پاسخ‌گویی مستقیم در پیام‌رسان بله بدون نیاز به فیلترشکن',
    subtitleEn: 'Direct support on Bale messenger',
    handle: '@avatech_support_bale',
    url: 'https://ble.ir/avatech_support_bale',
  },
];
