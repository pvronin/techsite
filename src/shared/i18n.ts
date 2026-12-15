import type { LocaleCode, OrderStatus, ProductCategory, UserRole } from './types';

export interface LocaleMeta {
  code: LocaleCode;
  label: string;
  dir: 'rtl' | 'ltr';
}

export const SUPPORTED_LOCALES: Record<LocaleCode, LocaleMeta> = {
  fa: { code: 'fa', label: 'فارسی', dir: 'rtl' },
  en: { code: 'en', label: 'English', dir: 'ltr' },
  ar: { code: 'ar', label: 'العربية', dir: 'rtl' },
};

const FA_DICTIONARY = {
  brandName: 'آواتک',
  brandTagline: 'فروشگاه تخصصی سخت‌افزار',
  navHome: 'صفحه اصلی',
  navStore: 'فروشگاه',
  navLaptops: 'لپ‌تاپ',
  navMobiles: 'موبایل',
  navAccessories: 'لوازم جانبی',
  navDeals: 'تخفیف‌های ویژه',
  navCompare: 'مقایسه',
  navAbout: 'درباره ما',
  navContact: 'تماس با ما',
  navBookmarks: 'علاقه‌مندی‌ها',
  navOrders: 'سفارش‌ها',
  navProfile: 'پروفایل و آدرس‌ها',
  navWarehouse: 'پنل انباردار',
  navAdmin: 'پنل مدیریت',
  loginRegister: 'ورود / ثبت‌نام',
  setupLogin: 'ثبت‌نام مدیر / ورود',
  logout: 'خروج',
  cart: 'سبد خرید',
  addToCart: 'افزودن به سبد خرید',
  outOfStock: 'ناموجود',
  outOfStockFull: 'ناموجود در انبار',
  lowStock: 'تعداد محدود',
  inStock: 'موجود در انبار',
  currency: 'تومان',
  freeShipping: 'رایگان',
  prosLabel: 'نقاط قوت',
  consLabel: 'نقاط ضعف',
  compareAdd: 'مقایسه',
  compareAdded: 'در مقایسه',
  compareTitle: 'مقایسه هم‌زمان دو محصول',
  compareSubtitle: 'مقایسه مشخصات فنی، قیمت، امتیاز کاربران و موجودی دو کالا در کنار یکدیگر',
  printInvoice: 'مشاهده و چاپ فاکتور',
  reviewsLabel: 'دیدگاه',
  discountFilter: 'فقط کالاهای تخفیف‌دار',
  inStockFilter: 'فقط کالاهای موجود',
  searchPlaceholder: 'جستجو در نام محصول، برند، پردازنده یا کد کالا...',
  heroKicker: 'فروشگاه تخصصی سخت‌افزار · لپ‌تاپ · موبایل · لوازم جانبی',
  heroTitle: 'انتخاب دقیق سخت‌افزار حرفه‌ای با ضمانت اصالت و موجودی لحظه‌ای',
  heroDesc:
    'در آواتک، مجموعه‌ای گزینش‌شده از لپ‌تاپ‌های مهندسی و گیمینگ، گوشی‌های پرچمدار و تجهیزات جانبی استودیویی را همراه با مشخصات فنی شفاف و گارانتی معتبر بررسی و تهیه کنید.',
  heroPrimaryCta: 'ورود به فروشگاه و فیلتر تخصصی',
  heroSecondaryCta: 'استاندارد اصالت و گارانتی',
  categoriesTitle: 'دسته‌بندی‌های تخصصی',
  categoriesSubtitle: 'ورود مستقیم به صفحه اختصاصی هر دسته همراه با فیلترهای سخت‌افزاری متناسب',
  viewAllProducts: 'مشاهده همه کالاها',
  allProducts: 'همه کالاها',
  discountedTitle: 'پیشنهادهای تخفیف‌دار و برگزیده',
  notFoundCode: '۴۰۴',
  notFoundTitle: 'صفحه مورد نظر پیدا نشد',
  notFoundDesc:
    'آدرسی که وارد کرده‌اید وجود ندارد یا جابه‌جا شده است. می‌توانید به صفحه اصلی یا فروشگاه برگردید.',
  backHome: 'بازگشت به صفحه اصلی',
  goShop: 'مشاهده فروشگاه',
  shippingMethodDelivery: 'ارسال پستی / پیک',
  shippingMethodPickup: 'خرید و تحویل حضوری',
  paymentOnline: 'پرداخت آنلاین (آزمایشی)',
  demoPaymentNotice:
    'در نسخه توسعه درگاه پرداخت فعال نیست. این سفارش فقط برای آزمایش فرایند است و هیچ پرداخت واقعی انجام نمی‌شود.',
  paymentCod: 'پرداخت در محل',
  paymentInPerson: 'پرداخت حضوری در فروشگاه',
  mashhadHalfNote: '۵۰٪ تخفیف هزینه ارسال ویژه مشهد و نیشابور اعمال شد',
  pickupFreeNote: 'تحویل حضوری در فروشگاه بدون هزینه ارسال (رایگان)',
  footerDesc:
    'مرجع تخصصی بررسی، مقایسه و خرید لپ‌تاپ‌های مهندسی و گیمینگ، گوشی‌های پرچمدار و تجهیزات جانبی با ضمانت اصالت کالا، گارانتی معتبر و زیرساخت انبارداری هوشمند.',
  footerWarranty: '۱۸ ماه گارانتی رسمی و تضمین پلمپ کارخانه',
  footerCategories: 'دسته‌بندی‌ها',
  footerQuickLinks: 'دسترسی سریع',
  footerContact: 'ارتباط با پشتیبانی',
  footerAddress: 'تهران، خیابان ولیعصر، مجتمع فناوری آواتک، طبقه ۴، واحد ۴۱۲',
  footerCopyright: 'تمامی حقوق محفوظ است.',
  clearRating: 'حذف فیلتر امتیاز',
  inPersonPickup: 'خرید و تحویل حضوری',
  standardDelivery: 'ارسال پستی / پیک',
  payInPerson: 'پرداخت حضوری در فروشگاه',
  payCod: 'پرداخت در محل',
  payOnline: 'پرداخت آنلاین',
  invoiceTitle: 'فاکتور فروش رسمی',
  close: 'بستن',
  invoiceSellerNote: 'فروشگاه تخصصی سخت‌افزار آواتک · ضمانت اصالت و ۱۸ ماه گارانتی',
  invoiceNumber: 'شماره سفارش',
  invoiceDate: 'تاریخ صدور',
  invoiceStatus: 'وضعیت سفارش',
  invoiceBuyer: 'مشخصات خریدار',
  fullName: 'نام و نام خانوادگی',
  phoneLabel: 'تلفن تماس',
  deliveryMethodLabel: 'روش تحویل و پرداخت',
  cityLabel: 'شهر مقصد',
  addressLabel: 'نشانی ارسال',
  trackingCode: 'کد رهگیری مرسوله',
  itemDescription: 'شرح کالا',
  qtyShort: 'تعداد',
  unitPrice: 'قیمت واحد',
  lineTotal: 'مبلغ کل',
  subtotal: 'جمع کل کالاها',
  discount: 'تخفیف',
  shippingCost: 'هزینه ارسال',
  free: 'رایگان',
  grandTotal: 'مبلغ قابل پرداخت',
  clearCompare: 'پاک کردن لیست مقایسه',
  goStore: 'ورود به فروشگاه',
  goHome: 'بازگشت به صفحه اصلی',
  noProductsFound: 'کالایی یافت نشد',
  selectFirstProduct: 'انتخاب محصول اول',
  selectSecondProduct: 'انتخاب محصول دوم',
  salePrice: 'قیمت فروش',
  availabilityLabel: 'وضعیت موجودی',
  unitsLabel: 'عدد',
  notFoundSubtitle:
    'آدرسی که وارد کرده‌اید وجود ندارد یا حذف شده است. می‌توانید به صفحه اصلی یا فروشگاه برگردید.',
  bookmarked: 'در علاقه‌مندی‌ها',
  bookmark: 'افزودن به علاقه‌مندی‌ها',
  compared: 'در لیست مقایسه',
  compareAction: 'افزودن به مقایسه',
  lowStockOnly: 'باقی‌مانده:',
  notifyMeWhenAvailable: 'اطلاع‌رسانی هنگام موجود شدن',
  notifySubscribed: 'در صف اطلاع‌رسانی موجودی',
  restockNotifications: 'اطلاعیه‌های موجودی',
  noRestockNotifications: 'اطلاع‌رسانی فعالی وجود ندارد.',
  markAllRead: 'خوانده شد',
  backInStockBanner: 'کالاهای درخواستی شما دوباره موجود شدند',
  addressesTitle: 'دفترچه آدرس‌های ارسال',
  dealsTitle: 'تخفیف‌های زمان‌دار و پیشنهادهای شگفت‌انگیز',
  dealsSubtitle: 'جشنواره‌های تخفیف گروهی با شمارش معکوس لحظه‌ای و قیمت مصوب تخفیف‌خورده',
  viewAllDeals: 'مشاهده همه تخفیف‌های زمان‌دار',
  specsHeading: 'مشخصات فنی سخت‌افزار',
  originalPrice: 'قیمت قبل از تخفیف',
  quantityLabel: 'تعداد',
  warrantyTrust: '۱۸ ماه گارانتی معتبر و تضمین اصالت فیزیکی کالا',
  safeShippingTrust: 'بسته‌بندی ایمن، ارسال سریع یا تحویل حضوری در فروشگاه',
  reviewsHeading: 'دیدگاه‌ها و امتیاز خریداران',
  reviewsSubtitle: 'ثبت امتیاز ستاره‌ای، نقاط قوت و نقاط ضعف بر اساس تجربه کاربری واقعی',
  loginToReview: 'برای ثبت دیدگاه و امتیاز، وارد حساب کاربری خود شوید.',
  loginToAccount: 'ورود به حساب کاربری',
  myReviewSubmitted: 'دیدگاه شما ثبت و منتشر شده است',
  myReviewPending: 'در انتظار تایید مدیریت',
  myReviewPendingNote: 'دیدگاه شما ثبت شده و پس از بررسی مدیر در صفحه محصول نمایش داده می‌شود.',
  myReviewRejected: 'تایید نشده توسط مدیریت',
  myReviewRejectedNote:
    'این دیدگاه منتشر نشده است. می‌توانید متن را ویرایش کرده و دوباره ارسال کنید.',
  pros: 'نقاط قوت',
  cons: 'نقاط ضعف',
  editMyReview: 'ویرایش دیدگاه',
  deleteLabel: 'حذف',
  editReviewHeading: 'ویرایش دیدگاه شما',
  newReviewHeading: 'ثبت دیدگاه و امتیاز جدید',
  cancelLabel: 'انصراف',
  yourStarRating: 'امتیاز شما به این محصول',
  reviewTitleOptional: 'عنوان دیدگاه (اختیاری)',
  reviewCommentLabel: 'متن دیدگاه و تجربه استفاده',
  addPro: 'افزودن',
  addCon: 'افزودن',
  submittingReview: 'در حال ثبت...',
  saveReviewChanges: 'ذخیره تغییرات دیدگاه',
  submitReviewBtn: 'ثبت دیدگاه',
  noReviewsYet: 'هنوز دیدگاهی برای این محصول ثبت نشده است.',
  beFirstReview: 'اولین نفری باشید که درباره این کالا دیدگاه می‌نویسد.',
  loading: 'در حال بارگذاری...',
  nationalCodeLabel: 'کد ملی (۱۰ رقمی)',
  nationalCodePlaceholder: 'مثلاً 0499370899',
  nationalCodeInvoiceLabel: 'کد ملی خریدار',
  postalCodeInvoiceLabel: 'کد پستی',
  notProvidedLabel: 'ثبت‌نشده',
  liveSearchPlaceholder: 'جستجوی سریع نام کالا، برند یا مدل...',
  liveSearchTypingHint: 'حداقل ۲ حرف برای جستجو وارد کنید',
  liveSearchLoading: 'در حال جستجو...',
  liveSearchEmpty: 'کالای هم‌نامی پیدا نشد',
  liveSearchViewAll: 'مشاهده همه نتایج در فروشگاه',
  deliveryCardTitle: 'وضعیت انبار و زمان تحویل تخمینی',
  deliveryReadyDispatch: 'آماده پردازش و ارسال فوری از انبار مرکزی',
  deliveryRestockWait: 'در انتظار تامین موجودی از انبار',
  etaTehranLabel: 'تهران (پیک اختصاصی): همان روز کاری',
  etaMashhadLabel: 'مشهد و نیشابور (۵۰٪ تخفیف ارسال): ۱ تا ۲ روز کاری',
  etaNationwideLabel: 'سایر شهرها (پست / تیپاکس): ۲ تا ۴ روز کاری',
  etaPickupLabel: 'تحویل حضوری در فروشگاه: آماده تحویل همان روز (رایگان)',
  compareBestBadge: 'برتر',
  compareSummaryLabel: 'جمع‌بندی برتری مشخصات',
  compareSummaryTie: 'برتری مساوی در مشخصات قابل مقایسه',
  installmentTitle: 'محاسبه‌گر خرید اقساطی (فقط حضوری)',
  installmentOnlyNote:
    'خرید اقساطی فقط به‌صورت مراجعه حضوری در فروشگاه انجام می‌شود و در پرداخت آنلاین فعال نیست.',
  installmentMonthsUnit: 'ماهه',
  installmentSurchargeLabel: 'کارمزد مصوب',
  installmentTotalLabel: 'مبلغ کل بازپرداخت',
  installmentMonthlyLabel: 'قسط ماهانه تخمینی',
  installmentBaseLabel: 'مبلغ نقدی مبنا',
};

const EN_DICTIONARY: typeof FA_DICTIONARY = {
  brandName: 'AvaTech',
  brandTagline: 'Pro Hardware Store',
  navHome: 'Home',
  navStore: 'Shop',
  navLaptops: 'Laptops',
  navMobiles: 'Mobiles',
  navAccessories: 'Accessories',
  navDeals: 'Flash Deals',
  navCompare: 'Compare',
  navAbout: 'About',
  navContact: 'Contact',
  navBookmarks: 'Bookmarks',
  navOrders: 'Orders',
  navProfile: 'Profile & Addresses',
  navWarehouse: 'Warehouse',
  navAdmin: 'Admin',
  loginRegister: 'Sign In / Register',
  setupLogin: 'Admin Setup / Sign In',
  logout: 'Sign Out',
  cart: 'Cart',
  addToCart: 'Add to Cart',
  outOfStock: 'Out of Stock',
  outOfStockFull: 'Out of Stock',
  lowStock: 'Low Stock',
  inStock: 'In Stock',
  currency: 'Toman',
  freeShipping: 'Free',
  prosLabel: 'Pros',
  consLabel: 'Cons',
  compareAdd: 'Compare',
  compareAdded: 'Compared',
  compareTitle: 'Side-by-Side Product Comparison',
  compareSubtitle: 'Compare hardware specs, pricing, ratings, and stock side by side',
  printInvoice: 'View & Print Invoice',
  reviewsLabel: 'reviews',
  discountFilter: 'Discounted Items Only',
  inStockFilter: 'In Stock Only',
  searchPlaceholder: 'Search products, brands, CPU or SKU...',
  heroKicker: 'Pro Hardware Store · Laptops · Mobiles · Accessories',
  heroTitle: 'Precision Hardware Selection with Verified Authenticity & Live Stock',
  heroDesc:
    'Explore curated engineering and gaming laptops, flagship smartphones, and studio accessories with transparent technical specs and official warranty.',
  heroPrimaryCta: 'Browse Catalog & Filters',
  heroSecondaryCta: 'Authenticity & Warranty',
  categoriesTitle: 'Specialized Categories',
  categoriesSubtitle: 'Jump directly to each hardware department with tailored spec filters',
  viewAllProducts: 'View All Products',
  allProducts: 'All Products',
  discountedTitle: 'Featured Deals & Highlights',
  notFoundCode: '404',
  notFoundTitle: 'Page Not Found',
  notFoundDesc:
    'The page you requested does not exist or may have moved. Return home or browse the catalog.',
  backHome: 'Back to Home',
  goShop: 'Browse Shop',
  shippingMethodDelivery: 'Standard Courier / Post',
  shippingMethodPickup: 'In-Person Store Pickup',
  paymentOnline: 'Online Payment (Demo)',
  demoPaymentNotice:
    'The payment gateway is not connected in this development build. Orders are for testing only; no real payment is collected.',
  paymentCod: 'Cash on Delivery',
  paymentInPerson: 'Pay at Store Pickup',
  mashhadHalfNote: '50% discounted shipping applied for Mashhad & Neyshabur',
  pickupFreeNote: 'In-person store pickup — Free shipping (0 Toman)',
  footerDesc:
    'Specialized destination for comparing and buying engineering laptops, flagship smartphones, and studio gear with verified authenticity and smart warehouse fulfillment.',
  footerWarranty: '18-Month Official Warranty & Factory-Sealed Guarantee',
  footerCategories: 'Categories',
  footerQuickLinks: 'Quick Links',
  footerContact: 'Customer Support',
  footerAddress: 'Unit 412, AvaTech Complex, Valiasr St, Tehran',
  footerCopyright: 'All rights reserved.',
  clearRating: 'Clear Rating Filter',
  inPersonPickup: 'In-Person Store Pickup',
  standardDelivery: 'Standard Courier / Post',
  payInPerson: 'Pay at Store Pickup',
  payCod: 'Cash on Delivery',
  payOnline: 'Online Payment',
  invoiceTitle: 'Sales Invoice',
  close: 'Close',
  invoiceSellerNote: 'AvaTech Hardware Store · Verified Authenticity & 18-Month Warranty',
  invoiceNumber: 'Order No.',
  invoiceDate: 'Issue Date',
  invoiceStatus: 'Status',
  invoiceBuyer: 'Customer Details',
  fullName: 'Full Name',
  phoneLabel: 'Phone',
  deliveryMethodLabel: 'Delivery & Payment',
  cityLabel: 'City',
  addressLabel: 'Shipping Address',
  trackingCode: 'Tracking Code',
  itemDescription: 'Item Description',
  qtyShort: 'Qty',
  unitPrice: 'Unit Price',
  lineTotal: 'Total',
  subtotal: 'Items Subtotal',
  discount: 'Discount',
  shippingCost: 'Shipping',
  free: 'Free',
  grandTotal: 'Grand Total',
  clearCompare: 'Clear Comparison',
  goStore: 'Browse Shop',
  goHome: 'Back to Home',
  noProductsFound: 'No product found',
  selectFirstProduct: 'Select First Product',
  selectSecondProduct: 'Select Second Product',
  salePrice: 'Price',
  availabilityLabel: 'Availability',
  unitsLabel: 'units',
  notFoundSubtitle:
    'The page you requested does not exist or may have moved. Return home or browse the catalog.',
  bookmarked: 'Bookmarked',
  bookmark: 'Add to Bookmarks',
  compared: 'In Comparison',
  compareAction: 'Add to Compare',
  lowStockOnly: 'Remaining:',
  notifyMeWhenAvailable: 'Notify When In Stock',
  notifySubscribed: 'Alert Subscribed',
  restockNotifications: 'Stock Alerts',
  noRestockNotifications: 'No active restock notifications.',
  markAllRead: 'Mark all read',
  backInStockBanner: 'Requested items are back in stock',
  addressesTitle: 'Saved Shipping Addresses',
  dealsTitle: 'Timed Flash Sales & Group Deals',
  dealsSubtitle: 'Live countdown campaigns with curated products and locked flash prices',
  viewAllDeals: 'View All Flash Deals',
  specsHeading: 'Technical Specifications',
  originalPrice: 'Original Price',
  quantityLabel: 'Quantity',
  warrantyTrust: '18-Month Official Warranty & Verified Factory Seal',
  safeShippingTrust: 'Insured Protective Packaging & Express or In-Person Pickup',
  reviewsHeading: 'Customer Reviews & Ratings',
  reviewsSubtitle: 'Star ratings, pros, and cons submitted by verified shoppers',
  loginToReview: 'Sign in to submit your rating and review.',
  loginToAccount: 'Sign In to Account',
  myReviewSubmitted: 'Your review is approved & published',
  myReviewPending: 'Pending Admin Moderation',
  myReviewPendingNote:
    'Your review is saved and will become publicly visible after admin approval.',
  myReviewRejected: 'Not Approved by Moderator',
  myReviewRejectedNote:
    'This review was not approved for public listing. You may edit and resubmit it.',
  pros: 'Pros',
  cons: 'Cons',
  editMyReview: 'Edit Review',
  deleteLabel: 'Delete',
  editReviewHeading: 'Edit Your Review',
  newReviewHeading: 'Write a Review & Rating',
  cancelLabel: 'Cancel',
  yourStarRating: 'Your Star Rating',
  reviewTitleOptional: 'Review Title (Optional)',
  reviewCommentLabel: 'Review Details',
  addPro: 'Add',
  addCon: 'Add',
  submittingReview: 'Submitting...',
  saveReviewChanges: 'Save Review',
  submitReviewBtn: 'Submit Review',
  noReviewsYet: 'No reviews yet for this product.',
  beFirstReview: 'Be the first to share your experience with this hardware.',
  loading: 'Loading...',
  nationalCodeLabel: 'National Code (10 digits)',
  nationalCodePlaceholder: 'e.g. 0499370899',
  nationalCodeInvoiceLabel: 'Customer National ID',
  postalCodeInvoiceLabel: 'Postal Code',
  notProvidedLabel: 'Not provided',
  liveSearchPlaceholder: 'Quick search product, brand, or model...',
  liveSearchTypingHint: 'Type at least 2 characters to search',
  liveSearchLoading: 'Searching...',
  liveSearchEmpty: 'No matching products found',
  liveSearchViewAll: 'View all results in shop',
  deliveryCardTitle: 'Stock Status & Estimated Delivery',
  deliveryReadyDispatch: 'Ready for immediate dispatch from central warehouse',
  deliveryRestockWait: 'Awaiting warehouse restock',
  etaTehranLabel: 'Tehran Express Courier: Same business day',
  etaMashhadLabel: 'Mashhad & Neyshabur (50% Off): 1–2 business days',
  etaNationwideLabel: 'Nationwide Post / Tipax: 2–4 business days',
  etaPickupLabel: 'In-Person Store Pickup: Same day ready (Free)',
  compareBestBadge: 'Best',
  compareSummaryLabel: 'Specification Advantage Summary',
  compareSummaryTie: 'Tied across comparable specifications',
  installmentTitle: 'Installment Calculator (In-Person Only)',
  installmentOnlyNote:
    'Installment purchases are available strictly in-person at the store and cannot be paid online.',
  installmentMonthsUnit: 'Months',
  installmentSurchargeLabel: 'Total Markup',
  installmentTotalLabel: 'Total Payable',
  installmentMonthlyLabel: 'Est. Monthly Installment',
  installmentBaseLabel: 'Cash Base Amount',
};

export type TranslationDict = typeof FA_DICTIONARY;

const AR_DICTIONARY: typeof FA_DICTIONARY = {
  ...FA_DICTIONARY,
  brandName: 'آفاتك',
  brandTagline: 'متجر الأجهزة التخصصي',
  navHome: 'الرئيسية',
  navStore: 'المتجر',
  navLaptops: 'أجهزة لابتوب',
  navMobiles: 'هواتف ذكية',
  navAccessories: 'إكسسوارات',
  navCompare: 'مقارنة',
  navAbout: 'من نحن',
  navContact: 'اتصل بنا',
  navBookmarks: 'المفضلة',
  navOrders: 'الطلبات',
  navProfile: 'الملف الشخصي والعنوان',
  navWarehouse: 'لوحة المستودع',
  navAdmin: 'لوحة الإدارة',
  loginRegister: 'دخول / تسجيل',
  setupLogin: 'إنشاء المدير / دخول',
  logout: 'تسجيل الخروج',
  cart: 'السلة',
  addToCart: 'أضف إلى السلة',
  outOfStock: 'غير متوفر',
  lowStock: 'كمية محدودة',
  inStock: 'متوفر',
  freeShipping: 'مجاني',
  prosLabel: 'المزايا',
  consLabel: 'العيوب',
  nationalCodeLabel: 'الرقم الوطني (١٠ أرقام)',
  nationalCodePlaceholder: 'مثال 0499370899',
  nationalCodeInvoiceLabel: 'الرقم الوطني للمشتري',
  postalCodeInvoiceLabel: 'الرمز البريدي',
  notProvidedLabel: 'غير مسجل',
  liveSearchPlaceholder: 'بحث سريع عن منتج أو علامة تجارية...',
  liveSearchTypingHint: 'أدخل حرفين على الأقل للبحث',
  liveSearchLoading: 'جارٍ البحث...',
  liveSearchEmpty: 'لم يتم العثور على منتجات مطابقة',
  liveSearchViewAll: 'عرض جميع النتائج في المتجر',
  deliveryCardTitle: 'حالة المخزون ووقت التوصيل التقديري',
  deliveryReadyDispatch: 'جاهز للشحن الفوري من المستودع المركزي',
  deliveryRestockWait: 'بانتظار إعادة التوريد',
  etaTehranLabel: 'طهران (توصيل سريع): نفس يوم العمل',
  etaMashhadLabel: 'مشهد ونيشابور (خصم ٥٠٪): ١ إلى ٢ يوم عمل',
  etaNationwideLabel: 'باقي المدن: ٢ إلى ٤ أيام عمل',
  etaPickupLabel: 'الاستلام الحضوري من المتجر: نفس اليوم (مجاناً)',
  compareBestBadge: 'الأفضل',
  compareSummaryLabel: 'ملخص الأفضلية الفنية',
  compareSummaryTie: 'تعادل في المواصفات القابلة للمقارنة',
  installmentTitle: 'حاسبة التقسيط (حضوري فقط)',
  installmentOnlyNote: 'الشراء بالتقسيط متاح فقط بالحضور الشخصي للمتجر ولا يتوفر للدفع الإلكتروني.',
  installmentMonthsUnit: 'أشهر',
  installmentSurchargeLabel: 'إجمالي الزيادة',
  installmentTotalLabel: 'المبلغ الإجمالي',
  installmentMonthlyLabel: 'القسط الشهري التقديري',
  installmentBaseLabel: 'السعر النقدي الأساسي',
};

export const TRANSLATIONS: Record<LocaleCode, typeof FA_DICTIONARY> = {
  fa: FA_DICTIONARY,
  en: EN_DICTIONARY,
  ar: AR_DICTIONARY,
};

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  laptop: 'لپ‌تاپ',
  mobile: 'موبایل',
  accessory: 'لوازم جانبی',
};

const CATEGORY_EN_LABELS: Record<string, string> = {
  laptop: 'Laptops',
  mobile: 'Mobiles',
  accessory: 'Accessories',
};

export function getCategoryLabel(
  slug: string,
  categories?: Array<{ slug: string; name: string }>,
  locale: LocaleCode = 'fa'
): string {
  if (locale === 'en' && CATEGORY_EN_LABELS[slug]) {
    return CATEGORY_EN_LABELS[slug];
  }
  const found = categories?.find((c) => c.slug === slug);
  if (found) return found.name;
  return CATEGORY_LABELS[slug] || slug;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  customer: 'کاربر عادی',
  warehouse_keeper: 'انباردار',
  admin: 'مدیر سایت',
};

const ROLE_EN_LABELS: Record<UserRole, string> = {
  customer: 'Customer',
  warehouse_keeper: 'Warehouse Keeper',
  admin: 'Admin',
};

export function getRoleLabel(role: UserRole, locale: LocaleCode = 'fa'): string {
  return locale === 'en' ? ROLE_EN_LABELS[role] || role : ROLE_LABELS[role] || role;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'در انتظار تایید',
  processing: 'در حال پردازش',
  packed: 'بسته‌بندی شده',
  shipped: 'ارسال شده',
  delivered: 'تحویل شده',
  cancelled: 'لغو شده',
};

const ORDER_STATUS_EN_LABELS: Record<OrderStatus, string> = {
  pending: 'Pending Approval',
  processing: 'Processing',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export function getOrderStatusLabel(status: OrderStatus, locale: LocaleCode = 'fa'): string {
  return locale === 'en'
    ? ORDER_STATUS_EN_LABELS[status] || status
    : ORDER_STATUS_LABELS[status] || status;
}

export function formatPrice(amount: number, locale: LocaleCode = 'fa'): string {
  if (locale === 'en') {
    return `${new Intl.NumberFormat('en-US').format(Math.round(amount))} Toman`;
  }
  const formatted = new Intl.NumberFormat('fa-IR').format(Math.round(amount));
  return `${formatted} تومان`;
}

export function formatNumber(value: number, locale: LocaleCode = 'fa'): string {
  return new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'fa-IR').format(value);
}

export function formatDate(isoString: string, locale: LocaleCode = 'fa'): string {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    if (locale === 'en') {
      return new Intl.DateTimeFormat('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(date);
    }
    const formatter = new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    const parts = formatter.formatToParts(date);
    const clean = (t: string) =>
      (parts.find((p) => p.type === t)?.value || '')
        .replace(/[\u200e\u200f\u202a-\u202e]/g, '')
        .trim();
    const day = clean('day');
    const month = clean('month');
    const year = clean('year');
    if (day && month && year) {
      return `${day} ${month} ${year}`;
    }
    return formatter.format(date).replace(/[\u200e\u200f]/g, '');
  } catch {
    return isoString;
  }
}

export function getReturnTypeLabel(type: 'return' | 'warranty', locale: LocaleCode = 'fa'): string {
  if (locale === 'en') {
    return type === 'warranty' ? 'Warranty Claim' : 'Return Request';
  }
  return type === 'warranty' ? 'درخواست گارانتی' : 'مرجوعی کالا';
}

export function getReturnReasonLabel(
  reason:
    | 'defective'
    | 'wrong_item'
    | 'damaged_in_transit'
    | 'not_as_described'
    | 'warranty_claim'
    | 'other',
  locale: LocaleCode = 'fa'
): string {
  const mapFa = {
    defective: 'نقص فنی یا خرابی سخت‌افزار',
    wrong_item: 'ارسال کالای اشتباه / مغایرت مدل',
    damaged_in_transit: 'آسیب‌دیدگی فیزیکی حین ارسال',
    not_as_described: 'عدم تطابق با مشخصات درج‌شده',
    warranty_claim: 'استفاده از پوشش گارانتی رسمی',
    other: 'سایر موارد',
  };
  const mapEn = {
    defective: 'Hardware defect / malfunction',
    wrong_item: 'Wrong item received',
    damaged_in_transit: 'Damaged in transit',
    not_as_described: 'Not as described',
    warranty_claim: 'Official warranty service',
    other: 'Other reason',
  };
  return (locale === 'en' ? mapEn : mapFa)[reason] || reason;
}

export function getReturnResolutionLabel(
  resolution: 'refund' | 'replacement' | 'repair',
  locale: LocaleCode = 'fa'
): string {
  const mapFa = {
    refund: 'استرداد وجه به حساب',
    replacement: 'تعویض با کالای سالم',
    repair: 'تعمیر تخصصی تحت گارانتی',
  };
  const mapEn = {
    refund: 'Full / partial refund',
    replacement: 'Item replacement',
    repair: 'Warranty repair',
  };
  return (locale === 'en' ? mapEn : mapFa)[resolution] || resolution;
}

export function getReturnStatusLabel(
  status:
    | 'submitted'
    | 'under_review'
    | 'approved_pickup'
    | 'received_inspecting'
    | 'warranty_repairing'
    | 'refunded'
    | 'resolved'
    | 'rejected'
    | 'cancelled',
  locale: LocaleCode = 'fa'
): string {
  const mapFa = {
    submitted: 'ثبت‌شده (در انتظار بررسی)',
    under_review: 'در حال بررسی اولیه',
    approved_pickup: 'تاییدشده برای دریافت کالا',
    received_inspecting: 'تحویل در مرکز و کارشناسی فنی',
    warranty_repairing: 'در حال تعمیر تحت گارانتی',
    refunded: 'وجه مسترد شد',
    resolved: 'تکمیل و مختومه',
    rejected: 'رد شده',
    cancelled: 'لغو توسط مشتری',
  };
  const mapEn = {
    submitted: 'Submitted',
    under_review: 'Under review',
    approved_pickup: 'Approved for pickup / return',
    received_inspecting: 'Received & inspecting',
    warranty_repairing: 'Warranty repairing',
    refunded: 'Refunded',
    resolved: 'Resolved',
    rejected: 'Rejected',
    cancelled: 'Cancelled',
  };
  return (locale === 'en' ? mapEn : mapFa)[status] || status;
}

export function getWarrantyStatusLabel(
  status: 'eligible' | 'inspecting' | 'covered' | 'out_of_warranty',
  locale: LocaleCode = 'fa'
): string {
  const mapFa = {
    eligible: 'واجد شرایط بررسی گارانتی',
    inspecting: 'در حال کارشناسی پوشش گارانتی',
    covered: 'مشمول گارانتی رسمی آواتک',
    out_of_warranty: 'خارج از پوشش گارانتی',
  };
  const mapEn = {
    eligible: 'Warranty eligible',
    inspecting: 'Warranty inspecting',
    covered: 'Covered by warranty',
    out_of_warranty: 'Out of warranty',
  };
  return (locale === 'en' ? mapEn : mapFa)[status] || status;
}

export function getRefundStatusLabel(
  status: 'none' | 'pending_payout' | 'completed' | 'failed',
  locale: LocaleCode = 'fa'
): string {
  const mapFa = {
    none: 'تسویه ثبت‌نشده',
    pending_payout: 'در صف واریز وجه',
    completed: 'تسویه و واریز شد',
    failed: 'خطا در تسویه بانکی',
  };
  const mapEn = {
    none: 'No payout yet',
    pending_payout: 'Payout pending',
    completed: 'Refund settled',
    failed: 'Payout failed',
  };
  return (locale === 'en' ? mapEn : mapFa)[status] || status;
}
