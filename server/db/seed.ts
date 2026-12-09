import type { DatabaseSync } from 'node:sqlite';
import { DEFAULT_STORE_SETTINGS } from '../../src/shared/catalog';
import type { SpecOptionType, StoreSettings } from '../../src/shared/types';
import { hashPassword } from '../utils/crypto';

export { DEFAULT_STORE_SETTINGS };

const SEED_CATEGORIES = [
  {
    slug: 'laptop',
    name: 'لپ‌تاپ',
    skuPrefix: 'LAP',
    description: 'لپ‌تاپ‌های مهندسی، گیمینگ، الترابوک و بیزینسی با گارانتی رسمی و بررسی تخصصی سخت‌افزار.',
  },
  {
    slug: 'mobile',
    name: 'موبایل',
    skuPrefix: 'MOB',
    description: 'گوشی‌های هوشمند پرچمدار و میان‌رده با رجیستری قانونی، گارانتی معتبر و تنوع رنگ و حافظه.',
  },
  {
    slug: 'accessory',
    name: 'لوازم جانبی',
    skuPrefix: 'ACC',
    description: 'هدفون‌های حذف نویز، کیبورد مکانیکال، ماوس حرفه‌ای و تجهیزات جانبی میز کار دیجیتال.',
  },
];

const SEED_BRANDS = [
  { slug: 'apple', name: 'Apple', skuCode: 'APL' },
  { slug: 'asus', name: 'ASUS', skuCode: 'ASU' },
  { slug: 'lenovo', name: 'Lenovo', skuCode: 'LEN' },
  { slug: 'dell', name: 'Dell', skuCode: 'DEL' },
  { slug: 'hp', name: 'HP', skuCode: 'HPX' },
  { slug: 'samsung', name: 'Samsung', skuCode: 'SAM' },
  { slug: 'xiaomi', name: 'Xiaomi', skuCode: 'XIA' },
  { slug: 'sony', name: 'Sony', skuCode: 'SNY' },
  { slug: 'keychron', name: 'Keychron', skuCode: 'KEY' },
  { slug: 'logitech', name: 'Logitech', skuCode: 'LOG' },
  { slug: 'anker', name: 'Anker', skuCode: 'ANK' },
];

const SEED_SPEC_OPTIONS: Array<{ specType: SpecOptionType; value: string; sortOrder: number }> = [
  { specType: 'ram', value: '8GB', sortOrder: 1 },
  { specType: 'ram', value: '12GB', sortOrder: 2 },
  { specType: 'ram', value: '16GB', sortOrder: 3 },
  { specType: 'ram', value: '24GB', sortOrder: 4 },
  { specType: 'ram', value: '32GB', sortOrder: 5 },
  { specType: 'ram', value: '64GB', sortOrder: 6 },
  { specType: 'storage', value: '128GB', sortOrder: 1 },
  { specType: 'storage', value: '256GB', sortOrder: 2 },
  { specType: 'storage', value: '512GB', sortOrder: 3 },
  { specType: 'storage', value: '512GB SSD', sortOrder: 4 },
  { specType: 'storage', value: '1TB SSD', sortOrder: 5 },
  { specType: 'storage', value: '2TB SSD', sortOrder: 6 },
  { specType: 'processor', value: 'Apple M4 Pro 12-Core', sortOrder: 1 },
  { specType: 'processor', value: 'Apple M3 8-Core', sortOrder: 2 },
  { specType: 'processor', value: 'Apple A18 Pro (3nm)', sortOrder: 3 },
  { specType: 'processor', value: 'Intel Core Ultra 9 185H', sortOrder: 4 },
  { specType: 'processor', value: 'Intel Core Ultra 7 155U', sortOrder: 5 },
  { specType: 'processor', value: 'Intel Core i9-13900H', sortOrder: 6 },
  { specType: 'processor', value: 'AMD Ryzen 7 7840HS', sortOrder: 7 },
  { specType: 'processor', value: 'Snapdragon 8 Elite for Galaxy', sortOrder: 8 },
  { specType: 'processor', value: 'Snapdragon 8 Elite', sortOrder: 9 },
  { specType: 'processor', value: 'Exynos 2400e (4nm)', sortOrder: 10 },
  { specType: 'display', value: '14.2" Liquid Retina XDR 120Hz', sortOrder: 1 },
  { specType: 'display', value: '13.6" Liquid Retina IPS', sortOrder: 2 },
  { specType: 'display', value: '16" 2.5K OLED 240Hz', sortOrder: 3 },
  { specType: 'display', value: '14" 2.8K OLED 120Hz Touch', sortOrder: 4 },
  { specType: 'display', value: '14" WUXGA IPS Anti-Glare', sortOrder: 5 },
  { specType: 'display', value: '15.6" 3.5K OLED Touch', sortOrder: 6 },
  { specType: 'display', value: '6.9" LTPO Super Retina XDR 120Hz', sortOrder: 7 },
  { specType: 'display', value: '6.9" Dynamic AMOLED 2X 120Hz', sortOrder: 8 },
  { specType: 'display', value: '6.7" Dynamic AMOLED 2X 120Hz', sortOrder: 9 },
  { specType: 'display', value: '6.73" LTPO AMOLED 120Hz', sortOrder: 10 },
  { specType: 'gpu', value: '16-Core Integrated GPU', sortOrder: 1 },
  { specType: 'gpu', value: '10-Core Apple GPU', sortOrder: 2 },
  { specType: 'gpu', value: 'NVIDIA RTX 4070 8GB', sortOrder: 3 },
  { specType: 'gpu', value: 'NVIDIA RTX 4060 8GB', sortOrder: 4 },
  { specType: 'gpu', value: 'NVIDIA RTX 4050 6GB', sortOrder: 5 },
  { specType: 'gpu', value: 'Intel Graphics', sortOrder: 6 },
];

const SEED_PRODUCTS = [
  {
    sku: 'LAP-APL-24G-1TB',
    slug: 'macbook-pro-14-m4-pro',
    title: 'لپ‌تاپ اپل MacBook Pro 14 M4 Pro',
    subtitle: 'پردازنده M4 Pro · رم ۲۴ گیگابایت · حافظه ۱ ترابایت SSD',
    description:
      'لپ‌تاپ حرفه‌ای ۱۴ اینچی اپل مجهز به تراشه M4 Pro، نمایشگر Liquid Retina XDR با روشنایی ۱۶۰۰ نیت، مناسب مهندسان نرم‌افزار، طراحان و تدوین‌گران حرفه‌ای با شارژدهی تا ۲۲ ساعت.',
    category: 'laptop',
    brand: 'Apple',
    price: 148500000,
    discountPrice: 142900000,
    stock: 8,
    lowStockThreshold: 4,
    warehouseLocation: 'A-01',
    images: [
      '/src/assets/images/product_laptop_pro_1796758619144.jpg',
      '/src/assets/images/hero_tech_studio_1796758617619.jpg',
    ],
    specs: {
      processor: 'Apple M4 Pro 12-Core',
      ram: '24GB',
      storage: '1TB SSD',
      display: '14.2" Liquid Retina XDR 120Hz',
      gpu: '16-Core Integrated GPU',
      battery: '72.4Wh (تا ۲۲ ساعت)',
      weight: '1.60 کیلوگرم',
      os: 'macOS Sequoia',
      warranty: '۱۸ ماه گارانتی یکپارچه آواتک',
    },
    isFeatured: 1,
  },
  {
    sku: 'LAP-ASU-32G-1TB',
    slug: 'asus-rog-zephyrus-g16',
    title: 'لپ‌تاپ ایسوس ROG Zephyrus G16 OLED',
    subtitle: 'Core Ultra 9 · RTX 4070 · رم ۳۲ گیگابایت · نمایشگر OLED 240Hz',
    description:
      'الترابوک گیمینگ و رندرینگ فوق باریک با شاسی آلومینیومی CNC، نمایشگر OLED با نرخ نوسازی ۲۴۰ هرتز و کارت گرافیک RTX 4070 برای اجرای سنگین‌ترین پروژه‌های سه‌بعدی و بازی‌های روز.',
    category: 'laptop',
    brand: 'ASUS',
    price: 129000000,
    discountPrice: 124500000,
    stock: 4,
    lowStockThreshold: 5,
    warehouseLocation: 'A-03',
    images: [
      '/src/assets/images/product_laptop_gaming_1796758619296.jpg',
      '/src/assets/images/hero_tech_studio_1796758617619.jpg',
    ],
    specs: {
      processor: 'Intel Core Ultra 9 185H',
      ram: '32GB',
      storage: '1TB SSD',
      display: '16" 2.5K OLED 240Hz',
      gpu: 'NVIDIA RTX 4070 8GB',
      battery: '90Wh شارژ سریع ۱۰۰ وات',
      weight: '1.85 کیلوگرم',
      os: 'Windows 11 Pro',
      warranty: '۲۴ ماه گارانتی رسمی',
    },
    isFeatured: 1,
  },
  {
    sku: 'LAP-LEN-16G-512G',
    slug: 'lenovo-thinkpad-x1-carbon-g12',
    title: 'لپ‌تاپ لنوو ThinkPad X1 Carbon Gen 12',
    subtitle: 'Core Ultra 7 · رم ۱۶ گیگابایت · حافظه ۵۱۲ گیگابایت SSD',
    description:
      'لپ‌تاپ بیزینسی فوق سبک با بدنه فیبرکربن و منیزیم، کیبورد افسانه‌ای ThinkPad، استاندارد نظامی MIL-STD-810H و امنیت سخت‌افزاری سطح سازمانی.',
    category: 'laptop',
    brand: 'Lenovo',
    price: 94000000,
    discountPrice: null,
    stock: 12,
    lowStockThreshold: 5,
    warehouseLocation: 'A-07',
    images: [
      '/src/assets/images/product_laptop_pro_1796758619144.jpg',
      '/src/assets/images/product_laptop_gaming_1796758619296.jpg',
    ],
    specs: {
      processor: 'Intel Core Ultra 7 155U',
      ram: '16GB',
      storage: '512GB SSD',
      display: '14" WUXGA IPS Anti-Glare',
      gpu: 'Intel Graphics',
      battery: '57Wh',
      weight: '1.09 کیلوگرم',
      os: 'Windows 11 Pro',
      warranty: '۱۸ ماه گارانتی سازگار',
    },
    isFeatured: 0,
  },
  {
    sku: 'LAP-DEL-32G-1TB',
    slug: 'dell-xps-15-creator-edition',
    title: 'لپ‌تاپ دل XPS 15 Creator Edition',
    subtitle: 'Core i9-13900H · RTX 4060 · رم ۳۲ گیگابایت · حافظه ۱ ترابایت',
    description:
      'طراحی حاشیه‌باریک InfinityEdge با نمایشگر لمسی 3.5K OLED و قدرت پردازشی بالا ویژه معماران، تدوین‌گران و تولیدکنندگان محتوای دیجیتال.',
    category: 'laptop',
    brand: 'Dell',
    price: 112000000,
    discountPrice: 106900000,
    stock: 3,
    lowStockThreshold: 4,
    warehouseLocation: 'A-09',
    images: [
      '/src/assets/images/product_laptop_gaming_1796758619296.jpg',
      '/src/assets/images/product_laptop_pro_1796758619144.jpg',
    ],
    specs: {
      processor: 'Intel Core i9-13900H',
      ram: '32GB',
      storage: '1TB SSD',
      display: '15.6" 3.5K OLED Touch',
      gpu: 'NVIDIA RTX 4060 8GB',
      battery: '86Wh',
      weight: '1.92 کیلوگرم',
      os: 'Windows 11 Home',
      warranty: '۱۸ ماه گارانتی آواتک',
    },
    isFeatured: 0,
  },
  {
    sku: 'LAP-APL-16G-512G',
    slug: 'macbook-air-13-m3-16gb',
    title: 'لپ‌تاپ اپل MacBook Air 13 M3',
    subtitle: 'تراشه M3 · رم ۱۶ گیگابایت · حافظه ۵۱۲ گیگابایت SSD · بدون فن و بی‌صدا',
    description:
      'سبک‌ترین الترابوک روزمره و برنامه‌نویسی اپل با ضخامت ۱۱.۳ میلی‌متر، شارژدهی ۱۸ ساعته و پشتیبانی هم‌زمان از دو نمایشگر خارجی.',
    category: 'laptop',
    brand: 'Apple',
    price: 76500000,
    discountPrice: 73900000,
    stock: 15,
    lowStockThreshold: 4,
    warehouseLocation: 'A-11',
    images: [
      '/src/assets/images/product_laptop_pro_1796758619144.jpg',
      '/src/assets/images/hero_tech_studio_1796758617619.jpg',
    ],
    specs: {
      processor: 'Apple M3 8-Core',
      ram: '16GB',
      storage: '512GB SSD',
      display: '13.6" Liquid Retina IPS',
      gpu: '10-Core Apple GPU',
      battery: '52.6Wh (تا ۱۸ ساعت)',
      weight: '1.24 کیلوگرم',
      os: 'macOS Sequoia',
      warranty: '۱۸ ماه گارانتی آواتک',
    },
    isFeatured: 1,
  },
  {
    sku: 'LAP-HPX-16G-1TB',
    slug: 'hp-spectre-x360-14-oled',
    title: 'لپ‌تاپ لمسی اچ‌پی Spectre x360 14',
    subtitle: 'Core Ultra 7 · رم ۱۶ گیگابایت · حافظه ۱ ترابایت SSD · چرخش ۳۶۰ درجه',
    description:
      'اولترابوک ۲ در ۱ با نمایشگر لمسی OLED ۲.۸K نرخ ۱۲۰ هرتز، قلم نوری داخل جعبه و وب‌کم ۹ مگاپیکسلی مناسب مدیران و طراحان.',
    category: 'laptop',
    brand: 'HP',
    price: 89500000,
    discountPrice: null,
    stock: 6,
    lowStockThreshold: 4,
    warehouseLocation: 'A-12',
    images: [
      '/src/assets/images/product_laptop_gaming_1796758619296.jpg',
      '/src/assets/images/product_laptop_pro_1796758619144.jpg',
    ],
    specs: {
      processor: 'Intel Core Ultra 7 155U',
      ram: '16GB',
      storage: '1TB SSD',
      display: '14" 2.8K OLED 120Hz Touch',
      gpu: 'Intel Graphics',
      battery: '68Wh',
      weight: '1.44 کیلوگرم',
      os: 'Windows 11 Pro',
      warranty: '۱۸ ماه گارانتی رسمی',
    },
    isFeatured: 0,
  },
  {
    sku: 'MOB-APL-8G-256G',
    slug: 'iphone-16-pro-max-256',
    title: 'گوشی موبایل اپل iPhone 16 Pro Max',
    subtitle: 'ظرفیت ۲۵۶ گیگابایت · تیتانیوم طبیعی · تراشه A18 Pro',
    description:
      'پرچمدار اپل با بدنه تیتانیوم گرید ۵، دکمه اختصاصی Camera Control، فیلم‌برداری 4K 120fps Dolby Vision و نمایشگر ۶.۹ اینچی Super Retina XDR.',
    category: 'mobile',
    brand: 'Apple',
    price: 96500000,
    discountPrice: 93800000,
    stock: 14,
    lowStockThreshold: 5,
    warehouseLocation: 'B-01',
    images: [
      '/src/assets/images/product_phone_flagship_1796758619926.jpg',
      '/src/assets/images/hero_tech_studio_1796758617619.jpg',
    ],
    specs: {
      processor: 'Apple A18 Pro (3nm)',
      ram: '8GB',
      storage: '256GB',
      display: '6.9" LTPO Super Retina XDR 120Hz',
      camera: '48MP + 48MP Ultrawide + 12MP 5x Telephoto',
      battery: '4685mAh شارژ سریع MagSafe',
      connectivity: '5G · Wi-Fi 7 · USB-C',
      warranty: '۱۸ ماه گارانتی شرکتی + رجیستری',
    },
    isFeatured: 1,
  },
  {
    sku: 'MOB-SAM-12G-512G',
    slug: 'samsung-galaxy-s25-ultra-512',
    title: 'گوشی موبایل سامسونگ Galaxy S25 Ultra',
    subtitle: 'ظرفیت ۵۱۲ گیگابایت · رم ۱۲ گیگابایت · قلم S-Pen',
    description:
      'قدرتمندترین پرچمدار اندرویدی سامسونگ با فریم تیتانیومی، پردازنده Snapdragon 8 Elite، دوربین ۲۰۰ مگاپیکسلی و قابلیت‌های هوشمند Galaxy AI.',
    category: 'mobile',
    brand: 'Samsung',
    price: 82400000,
    discountPrice: 79900000,
    stock: 9,
    lowStockThreshold: 5,
    warehouseLocation: 'B-02',
    images: [
      '/src/assets/images/product_phone_flagship_1796758619926.jpg',
      '/src/assets/images/hero_tech_studio_1796758617619.jpg',
    ],
    specs: {
      processor: 'Snapdragon 8 Elite for Galaxy',
      ram: '12GB',
      storage: '512GB',
      display: '6.9" Dynamic AMOLED 2X 120Hz',
      camera: '200MP + 50MP + 50MP + 10MP',
      battery: '5000mAh شارژ سریع ۴۵ وات',
      connectivity: '5G · Wi-Fi 7 · Bluetooth 5.4',
      warranty: '۱۸ ماه گارانتی داریا همراه',
    },
    isFeatured: 1,
  },
  {
    sku: 'MOB-SAM-8G-256G',
    slug: 'samsung-galaxy-s24-fe-256',
    title: 'گوشی موبایل سامسونگ Galaxy S24 FE',
    subtitle: 'ظرفیت ۲۵۶ گیگابایت · رم ۸ گیگابایت · مقاومت IP68',
    description:
      'گزینه اقتصادی از خانواده پرچمدارهای سامسونگ با نمایشگر ۶.۷ اینچی ۱۲۰ هرتز، شارژ بی‌سیم و پشتیبانی ۷ ساله آپدیت نرم‌افزاری.',
    category: 'mobile',
    brand: 'Samsung',
    price: 34800000,
    discountPrice: 32900000,
    stock: 19,
    lowStockThreshold: 5,
    warehouseLocation: 'B-03',
    images: [
      '/src/assets/images/product_phone_flagship_1796758619926.jpg',
      '/src/assets/images/hero_tech_studio_1796758617619.jpg',
    ],
    specs: {
      processor: 'Exynos 2400e (4nm)',
      ram: '8GB',
      storage: '256GB',
      display: '6.7" Dynamic AMOLED 2X 120Hz',
      camera: '50MP OIS + 12MP + 8MP Telephoto',
      battery: '4700mAh شارژ بی‌سیم ۱۵ وات',
      connectivity: '5G · Wi-Fi 6E · NFC',
      warranty: '۱۸ ماه گارانتی رسمی + رجیستری',
    },
    isFeatured: 0,
  },
  {
    sku: 'MOB-XIA-16G-512G',
    slug: 'xiaomi-15-pro-512',
    title: 'گوشی موبایل شیائومی 15 Pro Leica',
    subtitle: 'ظرفیت ۵۱۲ گیگابایت · رم ۱۶ گیگابایت · لنز لایکا',
    description:
      'گوشی پرچمدار با همکاری مهندسی اپتیک لایکا، باتری سیلیکون-کربن ۶۱۰۰ میلی‌آمپرساعتی و شارژ سیمی ۹۰ وات برای عملکرد بی‌وقفه.',
    category: 'mobile',
    brand: 'Xiaomi',
    price: 54500000,
    discountPrice: null,
    stock: 0,
    lowStockThreshold: 5,
    warehouseLocation: 'B-05',
    images: [
      '/src/assets/images/product_phone_flagship_1796758619926.jpg',
      '/src/assets/images/hero_tech_studio_1796758617619.jpg',
    ],
    specs: {
      processor: 'Snapdragon 8 Elite',
      ram: '16GB',
      storage: '512GB',
      display: '6.73" LTPO AMOLED 120Hz',
      camera: 'Triple 50MP Leica Summilux',
      battery: '6100mAh شارژ ۹۰ وات',
      connectivity: '5G · Wi-Fi 7 · NFC',
      warranty: '۱۸ ماه گارانتی تسک میران',
    },
    isFeatured: 0,
  },
  {
    sku: 'ACC-SNY-XM5',
    slug: 'sony-wh1000xm5-studio-anc',
    title: 'هدفون بی‌سیم سونی WH-1000XM5',
    subtitle: 'حذف نویز فعال پیشرفته · شارژدهی ۳۰ ساعته · صدای Hi-Res',
    description:
      'هدفون مرجع حذف نویز فعال با ۸ میکروفون پردازشگر محیطی، طراحی فوق سبک، اتصال هم‌زمان به دو دستگاه و کیفیت مکالمه شفاف در محیط‌های شلوغ.',
    category: 'accessory',
    brand: 'Sony',
    price: 18900000,
    discountPrice: 17400000,
    stock: 17,
    lowStockThreshold: 5,
    warehouseLocation: 'C-02',
    images: [
      '/src/assets/images/product_audio_headphone_1796758618192.jpg',
      '/src/assets/images/product_accessory_dock_1796758619786.jpg',
    ],
    specs: {
      connectivity: 'Bluetooth 5.2 · LDAC · جک ۳.۵ میلی‌متری',
      battery: 'تا ۳۰ ساعت با ANC روشن',
      weight: '250 گرم',
      warranty: '۱۲ ماه گارانتی آواتک',
    },
    isFeatured: 1,
  },
  {
    sku: 'ACC-KEY-K2PRO',
    slug: 'keychron-k2-pro-mx-kit',
    title: 'بسته کیبورد مکانیکال Keychron K2 Pro و ماوس بی‌سیم',
    subtitle: 'بدنه آلومینیوم CNC · سوئیچ Hot-Swap · اتصال ۳ دستگاه هم‌زمان',
    description:
      'ست کامل رومیزی شامل کیبورد مکانیکال ۷۵ درصد با پشتیبانی از QMK/VIA، ماوس ارگونومیک دقیق ۸۰۰۰ DPI و کابل بافته USB-C جهت میز کار مهندسی.',
    category: 'accessory',
    brand: 'Keychron',
    price: 11200000,
    discountPrice: 9950000,
    stock: 2,
    lowStockThreshold: 5,
    warehouseLocation: 'C-06',
    images: [
      '/src/assets/images/product_accessory_dock_1796758619786.jpg',
      '/src/assets/images/product_audio_headphone_1796758618192.jpg',
    ],
    specs: {
      connectivity: 'Bluetooth 5.1 + USB-C سیمی',
      battery: '4000mAh',
      weight: '940 گرم',
      warranty: '۱۲ ماه گارانتی رسمی',
    },
    isFeatured: 0,
  },
  {
    sku: 'ACC-LOG-MX3S',
    slug: 'logitech-mx-master-3s-wireless',
    title: 'ماوس حرفه‌ای بی‌سیم لاجیتک MX Master 3S',
    subtitle: 'سنسور ۸۰۰۰ DPI روی شیشه · اسکرول مگنتی بی‌صدا · شارژ USB-C',
    description:
      'استاندارد طلایی ماوس‌های مهندسی و برنامه‌نویسی با اسکرول الکترومگنتیک MagSpeed، کلیدهای بی‌صدا و جابه‌جایی فوری بین ۳ لپ‌تاپ یا سیستم مختلف.',
    category: 'accessory',
    brand: 'Logitech',
    price: 6850000,
    discountPrice: 6290000,
    stock: 22,
    lowStockThreshold: 6,
    warehouseLocation: 'C-08',
    images: [
      '/src/assets/images/product_accessory_dock_1796758619786.jpg',
      '/src/assets/images/hero_tech_studio_1796758617619.jpg',
    ],
    specs: {
      connectivity: 'Logi Bolt USB + Bluetooth Low Energy',
      battery: 'تا ۷۰ روز شارژدهی',
      weight: '141 گرم',
      warranty: '۲۴ ماه گارانتی اسپیرو',
    },
    isFeatured: 1,
  },
  {
    sku: 'ACC-ANK-PRIME27K',
    slug: 'anker-prime-27650-powerbank',
    title: 'پاوربانک لپ‌تاپ انکر Prime 250W ظرفیت 27650mAh',
    subtitle: 'خروجی پرقدرت ۲۵۰ وات · نمایشگر هوشمند توان · مناسب مک‌بوک و لپ‌تاپ',
    description:
      'پاوربانک قدرتمند دارای دو درگاه USB-C پرسرعت ۱۴۰ وات برای شارژ کامل مک‌بوک پرو و گوشی هوشمند در سفرهای کاری با تاییدیه پرواز.',
    category: 'accessory',
    brand: 'Anker',
    price: 9400000,
    discountPrice: null,
    stock: 11,
    lowStockThreshold: 4,
    warehouseLocation: 'C-10',
    images: [
      '/src/assets/images/product_accessory_dock_1796758619786.jpg',
      '/src/assets/images/product_audio_headphone_1796758618192.jpg',
    ],
    specs: {
      connectivity: '2× USB-C (140W) + 1× USB-A (65W)',
      battery: '27650mAh / 99.54Wh',
      weight: '667 گرم',
      warranty: '۱۸ ماه گارانتی فارس',
    },
    isFeatured: 0,
  },
];

// Customer reviewer accounts ONLY (never seed admin so first-admin bootstrap keeps working)
const SEED_REVIEWERS = [
  {
    username: 'amir_dev',
    email: 'amir.hosseini@example.com',
    fullName: 'امیرحسین حسینی',
    city: 'تهران',
  },
  {
    username: 'negin_design',
    email: 'negin.rad@example.com',
    fullName: 'نگین راد',
    city: 'مشهد',
  },
  {
    username: 'saeed_tech',
    email: 'saeed.m@example.com',
    fullName: 'سعید محمدی',
    city: 'نیشابور',
  },
  {
    username: 'mahsa_k',
    email: 'mahsa.karimi@example.com',
    fullName: 'مهسا کریمی',
    city: 'شیراز',
  },
];

const SEED_REVIEWS: Array<{
  productSlug: string;
  username: string;
  rating: number;
  title: string;
  comment: string;
  pros: string[];
  cons: string[];
  daysAgo: number;
}> = [
  // MacBook Pro 14 M4 Pro -> [5, 5, 4] => 4.7
  {
    productSlug: 'macbook-pro-14-m4-pro',
    username: 'amir_dev',
    rating: 5,
    title: 'بی‌رقیب برای کامپایل پروژه‌های سنگین و داکر',
    comment: 'دو هفته است برای توسعه بک‌اند و iOS استفاده می‌کنم. حتی زیر بار سنگین فن‌ها صدا نمی‌دهند و باتری یک روز کامل کاری را راحت جواب می‌دهد.',
    pros: ['تراشه فوق‌العاده سریع M4 Pro', 'صفحه‌نمایش XDR بی‌نقص', 'شارژدهی واقعی ۱۵ ساعته'],
    cons: ['قیمت اولیه بالا'],
    daysAgo: 12,
  },
  {
    productSlug: 'macbook-pro-14-m4-pro',
    username: 'negin_design',
    rating: 5,
    title: 'دقت رنگ فوق‌العاده برای تدوین 4K',
    comment: 'کالیبراسیون رنگ نمایشگر آماده کار است و خروجی رندر در Premiere و DaVinci بسیار سریع گرفته می‌شود. بسته‌بندی و پلمپ آواتک کاملاً اصلی بود.',
    pros: ['دقت رنگ P3 عالی', 'کیفیت بلندگوهای استودیویی'],
    cons: ['تنوع رنگ کم'],
    daysAgo: 7,
  },
  {
    productSlug: 'macbook-pro-14-m4-pro',
    username: 'saeed_tech',
    rating: 4,
    title: 'ساخت محکم ولی وزن نسبت به Air بیشتر است',
    comment: 'قدرت سخت‌افزاری عالی و درگاه HDMI و SD کار را خیلی راحت کرده، فقط اگر مدام در رفت‌وآمد هستید وزن ۱.۶ کیلوگرم کمی حس می‌شود.',
    pros: ['درگاه‌های کامل بدون نیاز به هاب', 'کیفیت بدنه آلومینیوم'],
    cons: ['کمی سنگین‌تر از اولترابوک‌های سبک'],
    daysAgo: 4,
  },
  // ASUS ROG Zephyrus G16 -> [4, 3] => 3.5 (great showcase of half star!)
  {
    productSlug: 'asus-rog-zephyrus-g16',
    username: 'amir_dev',
    rating: 4,
    title: 'نمایشگر OLED ۲۴۰ هرتزی شگفت‌انگیز',
    comment: 'طراحی شاسی خیلی تمیز و رسمی است و اصلاً شبیه لپ‌تاپ‌های گیمینگ شلوغ نیست. کارت RTX 4070 هم بازی‌ها و هم رندر بلندر را عالی اجرا می‌کند.',
    pros: ['صفحه‌نمایش OLED ۲۴۰ هرتز', 'بدنه باریک و آلومینیومی', 'قدرت گرافیکی عالی'],
    cons: ['داغ شدن بخش بالایی کیبورد هنگام بازی سنگین'],
    daysAgo: 9,
  },
  {
    productSlug: 'asus-rog-zephyrus-g16',
    username: 'saeed_tech',
    rating: 3,
    title: 'قدرت بالا اما صدای فن در حالت Turbo زیاد است',
    comment: 'عملکرد گرافیکی بی‌نقص است ولی در حالت بازی صدای فن‌ها محسوس می‌شود و شارژدهی هنگام کار با کارت گرافیک حدود ۳ ساعت است.',
    pros: ['سخت‌افزار قدرتمند', 'اسپیکرهای بسیار باکیفیت'],
    cons: ['صدای فن بالا در فشار کاری', 'مصرف باتری زیاد در بازی'],
    daysAgo: 3,
  },
  // Lenovo ThinkPad X1 Carbon -> [5, 4] => 4.5
  {
    productSlug: 'lenovo-thinkpad-x1-carbon-g12',
    username: 'mahsa_k',
    rating: 5,
    title: 'بهترین کیبورد بین تمام لپ‌تاپ‌های ویندوزی',
    comment: 'وزن فقط یک کیلوگرم است و اصلاً داخل کوله حس نمی‌شود. برای تایپ طولانی و جلسات کاری عالی است.',
    pros: ['وزن فوق‌العاده سبک', 'کیبورد نرم و دقیق', 'نمایشگر مات بدون بازتاب نور'],
    cons: ['برای رندرینگ سه‌بعدی سنگین ساخته نشده'],
    daysAgo: 10,
  },
  {
    productSlug: 'lenovo-thinkpad-x1-carbon-g12',
    username: 'amir_dev',
    rating: 4,
    title: 'کیفیت ساخت سازمانی و پایداری لینوکس',
    comment: 'توزیع اوبونتو بدون هیچ مشکلی روی آن نصب شد و تمام درایورها به‌صورت پیش‌فرض کار می‌کنند.',
    pros: ['سازگاری عالی با لینوکس', 'بدنه فیبرکربن مقاوم'],
    cons: ['قیمت بالا نسبت به سری ایدیاپد'],
    daysAgo: 5,
  },
  // iPhone 16 Pro Max -> [5, 4, 4] => 4.3
  {
    productSlug: 'iphone-16-pro-max-256',
    username: 'negin_design',
    rating: 5,
    title: 'کیفیت فیلم‌برداری نزدیک به دوربین سینمایی',
    comment: 'لرزشگیر و داینامیک رنج فیلم‌برداری 4K فوق‌العاده است. باتری نسبت به نسل قبل خیلی بهتر شده و راحت تا پایان شب شارژ نگه می‌دارد.',
    pros: ['دوربین تله‌فوتو ۵ برابری شارپ', 'فریم تیتانیومی مقاوم', 'باتری بسیار بادوام'],
    cons: ['سرعت شارژ سیمی نسبت به رقبای چینی کندتر است'],
    daysAgo: 8,
  },
  {
    productSlug: 'iphone-16-pro-max-256',
    username: 'mahsa_k',
    rating: 4,
    title: 'تجربه روان iOS و رجیستری بی‌دردسر',
    comment: 'گوشی با رجیستری کامل و پلمپ اصلی تحویل داده شد. صفحه‌نمایش ۶.۹ اینچی حاشیه خیلی کمی دارد.',
    pros: ['حاشیه‌های بسیار باریک نمایشگر', 'سرعت بالای تراشه A18 Pro'],
    cons: ['ابعاد بزرگ برای استفاده یک‌دستی'],
    daysAgo: 2,
  },
  {
    productSlug: 'iphone-16-pro-max-256',
    username: 'saeed_tech',
    rating: 4,
    title: 'دکمه Camera Control نیاز به عادت دارد',
    comment: 'همه‌چیز در بالاترین سطح کیفیت است، فقط عادت کردن به دکمه لمسی دوربین چند روز زمان می‌برد.',
    pros: ['کیفیت ساخت بی‌نظیر', 'روشنایی نمایشگر زیر آفتاب'],
    cons: ['جای‌گیری دکمه دوربین کمی پایین است'],
    daysAgo: 1,
  },
  // Samsung Galaxy S25 Ultra -> [5, 5, 4] => 4.7
  {
    productSlug: 'samsung-galaxy-s25-ultra-512',
    username: 'saeed_tech',
    rating: 5,
    title: 'نمایشگر ضدبازتاب نور شگفت‌انگیز است',
    comment: 'گلس ضد انعکاس صفحه زیر نور مستقیم آفتاب فوق‌العاده خواناست و پردازنده Snapdragon 8 Elite کوچک‌ترین لگ یا داغی ندارد.',
    pros: ['پوشش ضدبازتاب گوریلا گلس', 'قلم S-Pen کاربردی', 'عملکرد بسیار سریع'],
    cons: ['نداشتن آداپتور داخل جعبه'],
    daysAgo: 6,
  },
  {
    productSlug: 'samsung-galaxy-s25-ultra-512',
    username: 'amir_dev',
    rating: 5,
    title: 'بهترین پرچمدار اندرویدی امسال',
    comment: 'لبه گردتر نسبت به S24 Ultra باعث شده بسیار خوش‌دست‌تر شود. دوربین ۲۰۰ مگاپیکسلی جزئیات فوق‌العاده‌ای ثبت می‌کند.',
    pros: ['ارگونومی بهتر بدنه تیتانیومی', 'زوم اپتیکال بسیار باکیفیت'],
    cons: ['قیمت بالا'],
    daysAgo: 4,
  },
  {
    productSlug: 'samsung-galaxy-s25-ultra-512',
    username: 'negin_design',
    rating: 4,
    title: 'عالی برای یادداشت‌برداری و طراحی سریع',
    comment: 'قلم S-Pen برای خط زدن روی طرح‌ها و یادداشت برداری سر جلسه عالی است.',
    pros: ['دقت بالای قلم', 'پایداری شارژ باتری ۵۰۰۰ میلی‌آمپری'],
    cons: ['حذف بلوتوث قلم در این نسل'],
    daysAgo: 1,
  },
  // Sony WH-1000XM5 -> [4, 3] => 3.5
  {
    productSlug: 'sony-wh1000xm5-studio-anc',
    username: 'mahsa_k',
    rating: 4,
    title: 'حذف نویز عالی در مترو و کافه',
    comment: 'به‌محض روشن کردن هدفون صدای محیط کاملاً قطع می‌شود و برای تمرکز هنگام کدنویسی فوق‌العاده است.',
    pros: ['حذف نویز بی‌رقیب', 'اتصال هم‌زمان به گوشی و لپ‌تاپ', 'کیفیت عالی مکالمه'],
    cons: ['تاشو نبودن کاپ‌ها فضای بیشتری در کیف می‌گیرد'],
    daysAgo: 11,
  },
  {
    productSlug: 'sony-wh1000xm5-studio-anc',
    username: 'negin_design',
    rating: 3,
    title: 'راحتی خوب ولی گرما در استفاده طولانی تابستان',
    comment: 'کیفیت صدا و بیس نرم و متعادل است اما کاپ‌های چرم مصنوعی در هوای گرم بعد از ۲ ساعت گوش را کمی گرم می‌کنند.',
    pros: ['صدای گرم و شفاف', 'شارژدهی ۳۰ ساعته واقعی'],
    cons: ['عدم امکان تا کردن هدبند', 'گرم شدن گوش در استفاده طولانی'],
    daysAgo: 3,
  },
  // Logitech MX Master 3S -> [5, 4] => 4.5
  {
    productSlug: 'logitech-mx-master-3s-wireless',
    username: 'amir_dev',
    rating: 5,
    title: 'ارگونومی بی‌نقص و اسکرول افقی برای اکسل و کد',
    comment: 'بعد از مهاجرت به MX Master 3S مچ دستم در کارهای ۸ ساعته اصلاً خسته نمی‌شود. کلیدهای سایلنت واقعاً بی‌صدا هستند.',
    pros: ['طراحی ارگونومیک دست راست', 'اسکرول سریع MagSpeed', 'کلیدهای کاملاً بی‌صدا'],
    cons: ['فقط برای افراد راست‌دست مناسب است'],
    daysAgo: 5,
  },
  {
    productSlug: 'logitech-mx-master-3s-wireless',
    username: 'mahsa_k',
    rating: 4,
    title: 'کارکرد دقیق حتی روی میز شیشه‌ای',
    comment: 'چرخ کناری در تایم‌لاین تدوین ویدیو سرعت کار را دو برابر کرده است و شارژ تا دو ماه دوام می‌آورد.',
    pros: ['شارژدهی چندماهه', 'اسکرول شست بسیار کاربردی'],
    cons: ['وزن کمی بیشتر از ماوس‌های معمولی'],
    daysAgo: 2,
  },
  // MacBook Air M3 -> [4, 4] => 4.0
  {
    productSlug: 'macbook-air-13-m3-16gb',
    username: 'mahsa_k',
    rating: 4,
    title: 'بهترین گزینه دانشجویی و کار روزمره با ۱۶ گیگ رم',
    comment: 'بی‌صدا، بسیار سبک و خنک است. داشتن ۱۶ گیگابایت رم پایه باعث می‌شود با ده‌ها تب مرورگر و VS Code هیچ کندی حس نشود.',
    pros: ['کاملاً بی‌صدا بدون فن', 'طراحی بسیار نازک و زیبا'],
    cons: ['فقط ۲ پورت تاندربولت دارد'],
    daysAgo: 4,
  },
];

export function seedInitialData(db: DatabaseSync): void {
  const now = new Date().toISOString();

  const settingsCount = db.prepare('SELECT COUNT(*) as cnt FROM store_settings').get() as { cnt: number };
  if (settingsCount.cnt === 0) {
    db.prepare('INSERT INTO store_settings (key, value_json, updated_at) VALUES (?, ?, ?)').run(
      'store_config',
      JSON.stringify(DEFAULT_STORE_SETTINGS),
      now
    );
  } else {
    // Ensure English locale is enabled for upgraded stores if only ['fa'] was stored
    const row = db
      .prepare("SELECT value_json FROM store_settings WHERE key = 'store_config' LIMIT 1")
      .get() as { value_json: string } | undefined;
    if (row) {
      try {
        const parsed = JSON.parse(row.value_json) as StoreSettings;
        if (Array.isArray(parsed.enabledLocales) && !parsed.enabledLocales.includes('en')) {
          parsed.enabledLocales = ['fa', 'en'];
          db.prepare("UPDATE store_settings SET value_json = ? WHERE key = 'store_config'").run(
            JSON.stringify(parsed)
          );
        }
      } catch {
        // ignore malformed json
      }
    }
  }

  const catCount = db.prepare('SELECT COUNT(*) as cnt FROM categories').get() as { cnt: number };
  if (catCount.cnt === 0) {
    const catStmt = db.prepare(
      'INSERT INTO categories (slug, name, sku_prefix, description, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)'
    );
    for (const c of SEED_CATEGORIES) {
      catStmt.run(c.slug, c.name, c.skuPrefix, c.description, now);
    }
  }

  const brandStmt = db.prepare(
    'INSERT OR IGNORE INTO brands (slug, name, sku_code, is_active, created_at) VALUES (?, ?, ?, 1, ?)'
  );
  for (const b of SEED_BRANDS) {
    brandStmt.run(b.slug, b.name, b.skuCode, now);
  }

  const specStmt = db.prepare(
    'INSERT OR IGNORE INTO spec_options (spec_type, value, sort_order) VALUES (?, ?, ?)'
  );
  for (const s of SEED_SPEC_OPTIONS) {
    specStmt.run(s.specType, s.value, s.sortOrder);
  }

  const insertProdStmt = db.prepare(`
    INSERT OR IGNORE INTO products (
      sku, slug, title, subtitle, description, category, brand,
      price, discount_price, stock, low_stock_threshold, warehouse_location,
      image_url, images_json, specs_json, rating_avg, review_count, is_featured, is_active,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 1, ?, ?)
  `);

  for (const item of SEED_PRODUCTS) {
    insertProdStmt.run(
      item.sku,
      item.slug,
      item.title,
      item.subtitle,
      item.description,
      item.category,
      item.brand,
      item.price,
      item.discountPrice,
      item.stock,
      item.lowStockThreshold,
      item.warehouseLocation,
      item.images[0],
      JSON.stringify(item.images),
      JSON.stringify(item.specs),
      item.isFeatured,
      now,
      now
    );
  }

  // Backfill images_json for any legacy rows that lack >=2 images
  const rows = db.prepare('SELECT id, image_url, images_json FROM products').all() as unknown as Array<{
    id: number;
    image_url: string;
    images_json: string;
  }>;
  const updImgStmt = db.prepare('UPDATE products SET images_json = ? WHERE id = ?');
  for (const r of rows) {
    let imgs: string[] = [];
    try {
      const parsed = JSON.parse(r.images_json || '[]');
      if (Array.isArray(parsed)) imgs = parsed.filter((x) => typeof x === 'string' && x);
    } catch {
      imgs = [];
    }
    if (imgs.length < 2) {
      const fallbackSecond =
        r.image_url === '/src/assets/images/hero_tech_studio_1796758617619.jpg'
          ? '/src/assets/images/product_laptop_pro_1796758619144.jpg'
          : '/src/assets/images/hero_tech_studio_1796758617619.jpg';
      const merged = imgs.length === 1 ? [imgs[0], fallbackSecond] : [r.image_url, fallbackSecond];
      updImgStmt.run(JSON.stringify(merged), r.id);
    }
  }

  // Seed default sample coupon once if empty
  const couponCount = db.prepare('SELECT COUNT(*) as cnt FROM coupons').get() as { cnt: number };
  if (couponCount.cnt === 0) {
    db.prepare(
      `INSERT INTO coupons (code, discount_type, discount_value, min_order_amount, max_discount_amount, usage_limit, used_count, expires_at, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, NULL, 1, ?)`
    ).run('AVA10', 'percent', 10, 5000000, 3000000, 100, now);
  }

  // Seed realistic customer reviewers & reviews once when reviews table is empty
  const reviewCount = db.prepare('SELECT COUNT(*) as cnt FROM reviews').get() as { cnt: number };
  if (reviewCount.cnt === 0) {
    const reviewerPasswordHash = hashPassword('AvaCustomer2026!');
    const insertUserStmt = db.prepare(`
      INSERT OR IGNORE INTO users (username, email, full_name, phone, city, address, postal_code, password_hash, role, is_active, created_at)
      VALUES (?, ?, ?, '', ?, '', '', ?, 'customer', 1, ?)
    `);

    for (const u of SEED_REVIEWERS) {
      insertUserStmt.run(u.username, u.email, u.fullName, u.city, reviewerPasswordHash, now);
    }

    const findUserStmt = db.prepare('SELECT id FROM users WHERE username = ? LIMIT 1');
    const findProdStmt = db.prepare('SELECT id FROM products WHERE slug = ? LIMIT 1');
    const insertRevStmt = db.prepare(`
      INSERT OR IGNORE INTO reviews (product_id, user_id, rating, title, comment, pros_json, cons_json, is_approved, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    const touchedProductIds = new Set<number>();

    for (const rev of SEED_REVIEWS) {
      const userRow = findUserStmt.get(rev.username) as { id: number } | undefined;
      const prodRow = findProdStmt.get(rev.productSlug) as { id: number } | undefined;
      if (!userRow || !prodRow) continue;

      const createdAt = new Date(Date.now() - rev.daysAgo * 86400_000).toISOString();
      insertRevStmt.run(
        prodRow.id,
        userRow.id,
        rev.rating,
        rev.title,
        rev.comment,
        JSON.stringify(rev.pros),
        JSON.stringify(rev.cons),
        createdAt,
        createdAt
      );
      touchedProductIds.add(prodRow.id);
    }

    const statsStmt = db.prepare(
      'SELECT COALESCE(AVG(rating), 0) as avg_rating, COUNT(*) as cnt FROM reviews WHERE product_id = ? AND is_approved = 1'
    );
    const updProdRatingStmt = db.prepare(
      'UPDATE products SET rating_avg = ?, review_count = ? WHERE id = ?'
    );
    for (const productId of touchedProductIds) {
      const row = statsStmt.get(productId) as { avg_rating: number; cnt: number };
      const rounded = Math.round((row.avg_rating || 0) * 10) / 10;
      updProdRatingStmt.run(rounded, row.cnt || 0, productId);
    }
  }

  // Seed initial sample addresses for seeded customer accounts if empty
  const addrCount = db.prepare('SELECT COUNT(*) as cnt FROM user_addresses').get() as { cnt: number };
  if (addrCount.cnt === 0) {
    const amirRow = db.prepare("SELECT id FROM users WHERE username = 'amir_dev' LIMIT 1").get() as
      | { id: number }
      | undefined;
    if (amirRow) {
      const insAddr = db.prepare(
        `INSERT INTO user_addresses (user_id, label, recipient_name, phone, city, address, postal_code, is_default, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      insAddr.run(
        amirRow.id,
        'منزل (تهران)',
        'امیرحسین حسینی',
        '09123456789',
        'تهران',
        'یوسف‌آباد، خیابان اسدآبادی، پلاک ۴۸، واحد ۶',
        '1431654321',
        1,
        now
      );
      insAddr.run(
        amirRow.id,
        'دفتر مشهد',
        'امیرحسین حسینی',
        '09153456789',
        'مشهد',
        'بلوار سجاد، خیابان بهارستان، پلاک ۱۲',
        '9187812345',
        0,
        now
      );
    }
  }

  // Seed one active timed group flash sale campaign if empty
  const campCount = db.prepare('SELECT COUNT(*) as cnt FROM flash_campaigns').get() as { cnt: number };
  if (campCount.cnt === 0) {
    const startsAt = new Date(Date.now() - 3600_000).toISOString();
    const endsAt = new Date(Date.now() + 3 * 86400_000).toISOString();
    const campRes = db
      .prepare(
        `INSERT INTO flash_campaigns (title, slug, description, starts_at, ends_at, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)`
      )
      .run(
        'جشنواره تخفیف ویژه هفته سخت‌افزار آواتک',
        'avatech-weekly-flash',
        'تخفیف‌های محدود زمانی روی منتخب لپ‌تاپ‌ها، پرچمداران موبایل و تجهیزات استودیویی تا پایان شمارنده',
        startsAt,
        endsAt,
        now
      );
    const campId = Number(campRes.lastInsertRowid);
    const flashDeals = [
      { slug: 'macbook-air-13-m3-16gb', flashPrice: 69900000 },
      { slug: 'samsung-galaxy-s24-fe-256', flashPrice: 30900000 },
      { slug: 'sony-wh1000xm5-studio-anc', flashPrice: 15900000 },
      { slug: 'logitech-mx-master-3s-wireless', flashPrice: 5790000 },
    ];
    const findProdBySlug = db.prepare('SELECT id FROM products WHERE slug = ? LIMIT 1');
    const insItem = db.prepare(
      'INSERT OR IGNORE INTO flash_campaign_items (campaign_id, product_id, flash_price) VALUES (?, ?, ?)'
    );
    for (const d of flashDeals) {
      const pRow = findProdBySlug.get(d.slug) as { id: number } | undefined;
      if (pRow) insItem.run(campId, pRow.id, d.flashPrice);
    }
  }

  // Seed historical customer orders for Sales Analytics charts if orders table is empty
  const ordersCount = db.prepare('SELECT COUNT(*) as cnt FROM orders').get() as { cnt: number };
  if (ordersCount.cnt === 0) {
    const sampleCustomerRows = db
      .prepare("SELECT id, full_name, city FROM users WHERE role = 'customer' ORDER BY id ASC")
      .all() as unknown as Array<{ id: number; full_name: string; city: string }>;
    const sampleProducts = db
      .prepare('SELECT id, title, sku, COALESCE(discount_price, price) as eff_price FROM products WHERE stock > 0')
      .all() as unknown as Array<{ id: number; title: string; sku: string; eff_price: number }>;

    if (sampleCustomerRows.length > 0 && sampleProducts.length >= 5) {
      const insOrder = db.prepare(
        `INSERT INTO orders (
          order_number, user_id, customer_name, customer_phone,
          shipping_city, shipping_address, postal_code, payment_method, delivery_method,
          status, tracking_code, coupon_code, discount_amount, shipping_cost, total_amount, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?, NULL, ?, ?)`
      );
      const insOrderItem = db.prepare(
        `INSERT INTO order_items (order_id, product_id, product_title, product_sku, unit_price, quantity)
         VALUES (?, ?, ?, ?, ?, ?)`
      );

      const historicalSpecs: Array<{
        daysAgo: number;
        status: 'delivered' | 'shipped' | 'packed' | 'processing';
        prodIdx: number;
        qty: number;
        custIdx: number;
      }> = [
        { daysAgo: 12, status: 'delivered', prodIdx: 0, qty: 1, custIdx: 0 },
        { daysAgo: 10, status: 'delivered', prodIdx: 6, qty: 1, custIdx: 1 },
        { daysAgo: 8, status: 'delivered', prodIdx: 9, qty: 2, custIdx: 2 },
        { daysAgo: 6, status: 'delivered', prodIdx: 4, qty: 1, custIdx: 3 },
        { daysAgo: 5, status: 'delivered', prodIdx: 7, qty: 1, custIdx: 0 },
        { daysAgo: 3, status: 'shipped', prodIdx: 1, qty: 1, custIdx: 1 },
        { daysAgo: 2, status: 'packed', prodIdx: 10, qty: 2, custIdx: 2 },
        { daysAgo: 1, status: 'processing', prodIdx: 8, qty: 1, custIdx: 3 },
        { daysAgo: 0, status: 'delivered', prodIdx: 5, qty: 1, custIdx: 0 },
      ];

      historicalSpecs.forEach((spec, idx) => {
        const cust = sampleCustomerRows[spec.custIdx % sampleCustomerRows.length];
        const prod = sampleProducts[spec.prodIdx % sampleProducts.length];
        const ts = new Date(Date.now() - spec.daysAgo * 86400_000).toISOString();
        const total = prod.eff_price * spec.qty;
        const orderRes = insOrder.run(
          `AVA-HIST-${101 + idx}`,
          cust.id,
          cust.full_name,
          '09123450000',
          cust.city || 'تهران',
          'نشانی ثبت‌شده مشتری',
          '1431654321',
          'online',
          'delivery',
          spec.status,
          spec.status === 'shipped' || spec.status === 'delivered' ? `TRK-AVA-${2001 + idx}` : null,
          0,
          total,
          ts,
          ts
        );
        insOrderItem.run(
          Number(orderRes.lastInsertRowid),
          prod.id,
          prod.title,
          prod.sku,
          prod.eff_price,
          spec.qty
        );
      });
    }
  }
}
