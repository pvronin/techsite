import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUp,
  BarChart3,
  Boxes,
  Check,
  ClipboardList,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Flame,
  History,
  ImagePlus,
  Inbox,
  KeyRound,
  Layers,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Tag,
  Trash2,
  TrendingUp,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { api } from '../services/api';
import { generateProductSku } from '../shared/catalog';
import {
  ORDER_STATUS_LABELS,
  ROLE_LABELS,
  SUPPORTED_LOCALES,
  formatDate,
  formatNumber,
  formatPrice,
  getCategoryLabel,
} from '../shared/i18n';
import { isSafeAssetUrl, validatePasswordStrength } from '../shared/validators';
import type {
  AdminOverviewStats,
  BrandItem,
  CategoryItem,
  ContactMessage,
  Coupon,
  FlashCampaign,
  InventoryLog,
  LocaleCode,
  Order,
  OrderStatus,
  Product,
  Review,
  SpecOption,
  SpecOptionType,
  StoreSettings,
  UserProfile,
  UserRole,
} from '../shared/types';
import { CountdownTimer } from './CountdownTimer';
import { InvoiceModal } from './InvoiceModal';
import { StarRatingDisplay } from './StarRating';

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (cell: string | number) => `"${String(cell ?? '').replace(/"/g, '""')}"`;
  const csvBody = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join(
    '\r\n'
  );
  const blob = new Blob([`\uFEFF${csvBody}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const STUDIO_IMAGES = [
  {
    label: 'لپ‌تاپ اولترابوک نقره‌ای',
    url: '/src/assets/images/product_laptop_pro_1796758619144.jpg',
  },
  {
    label: 'لپ‌تاپ گیمینگ / مهندسی مشکی',
    url: '/src/assets/images/product_laptop_gaming_1796758619296.jpg',
  },
  {
    label: 'گوشی پرچمدار تیتانیوم',
    url: '/src/assets/images/product_phone_flagship_1796758619926.jpg',
  },
  {
    label: 'هدفون استودیویی بی‌سیم',
    url: '/src/assets/images/product_audio_headphone_1796758618192.jpg',
  },
  {
    label: 'کیبورد مکانیکال و ماوس جانبی',
    url: '/src/assets/images/product_accessory_dock_1796758619786.jpg',
  },
  {
    label: 'نمای استودیویی آواتک',
    url: '/src/assets/images/hero_tech_studio_1796758617619.jpg',
  },
];

const SPEC_TYPE_LABELS: Record<SpecOptionType, string> = {
  processor: 'مدل پردازنده (CPU)',
  ram: 'حافظه رم (RAM)',
  storage: 'حافظه داخلی',
  display: 'نمایشگر',
  gpu: 'پردازنده گرافیکی (GPU)',
};

type AdminSection =
  | 'overview'
  | 'products'
  | 'taxonomy'
  | 'coupons'
  | 'campaigns'
  | 'orders'
  | 'users'
  | 'reviews'
  | 'messages'
  | 'logs'
  | 'settings';

export const AdminPanel: React.FC = () => {
  const { user: currentUser, locale, refreshProducts, refreshSettings, showToast } = useStore();

  const [section, setSection] = useState<AdminSection>('overview');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [logs, setLogs] = useState<InventoryLog[]>([]);
  const [storeConfig, setStoreConfig] = useState<StoreSettings | null>(null);

  // Taxonomy & Coupons & Contact Messages state
  const [taxonomyCategories, setTaxonomyCategories] = useState<CategoryItem[]>([]);
  const [taxonomyBrands, setTaxonomyBrands] = useState<BrandItem[]>([]);
  const [taxonomySpecs, setTaxonomySpecs] = useState<SpecOption[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [campaigns, setCampaigns] = useState<FlashCampaign[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [chartMode, setChartMode] = useState<'daily' | 'monthly'>('daily');

  // Taxonomy Creation Forms
  const [catSlug, setCatSlug] = useState('');
  const [catName, setCatName] = useState('');
  const [catPrefix, setCatPrefix] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [brandName, setBrandName] = useState('');
  const [brandSkuCode, setBrandSkuCode] = useState('');
  const [specType, setSpecType] = useState<SpecOptionType>('ram');
  const [specValue, setSpecValue] = useState('');

  // Coupon Creation Form
  const [couponCode, setCouponCode] = useState('');
  const [couponType, setCouponType] = useState<'percent' | 'fixed'>('percent');
  const [couponValue, setCouponValue] = useState('10');
  const [couponMinOrder, setCouponMinOrder] = useState('0');
  const [couponMaxDiscount, setCouponMaxDiscount] = useState('');
  const [couponUsageLimit, setCouponUsageLimit] = useState('');
  const [couponExpiresAt, setCouponExpiresAt] = useState('');

  // Flash Campaign Creation Form
  const [campTitle, setCampTitle] = useState('');
  const [campDesc, setCampDesc] = useState('');
  const [campStartsAt, setCampStartsAt] = useState(() =>
    new Date(Date.now() - 5 * 60 * 1000).toISOString().slice(0, 16)
  );
  const [campEndsAt, setCampEndsAt] = useState(() =>
    new Date(Date.now() + 72 * 3600 * 1000).toISOString().slice(0, 16)
  );
  const [campActive, setCampActive] = useState(true);
  const [campSelection, setCampSelection] = useState<
    Record<number, { selected: boolean; flashPrice: string }>
  >({});

  // Product Form Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [autoSku, setAutoSku] = useState(true);
  const [prodSku, setProdSku] = useState('');
  const [prodTitle, setProdTitle] = useState('');
  const [prodSubtitle, setProdSubtitle] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodCategory, setProdCategory] = useState('laptop');
  const [prodBrand, setProdBrand] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodDiscountPrice, setProdDiscountPrice] = useState('');
  const [prodStock, setProdStock] = useState('10');
  const [prodThreshold, setProdThreshold] = useState('5');
  const [prodLocation, setProdLocation] = useState('A-01');
  const [prodImages, setProdImages] = useState<string[]>([
    STUDIO_IMAGES[0].url,
    STUDIO_IMAGES[5].url,
  ]);
  const [studioPick, setStudioPick] = useState(STUDIO_IMAGES[1].url);
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [prodProcessor, setProdProcessor] = useState('');
  const [prodRam, setProdRam] = useState('');
  const [prodStorage, setProdStorage] = useState('');
  const [prodDisplay, setProdDisplay] = useState('');
  const [prodGpu, setProdGpu] = useState('');
  const [prodWarranty, setProdWarranty] = useState('۱۸ ماه گارانتی رسمی');
  const [prodFeatured, setProdFeatured] = useState(false);
  const [prodActive, setProdActive] = useState(true);

  // New User / Staff & Reset Password & Order Invoice/Tracking
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('warehouse_keeper');

  const [resetPwUser, setResetPwUser] = useState<UserProfile | null>(null);
  const [resetPwValue, setResetPwValue] = useState('');
  const [resettingPw, setResettingPw] = useState(false);

  const [orderTrackingDrafts, setOrderTrackingDrafts] = useState<Record<number, string>>({});
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  const loadAllAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, pr, or, us, rv, lg, st, tx, cp, fm, ms] = await Promise.all([
        api.getAdminOverview(),
        api.getAdminProducts(),
        api.getAdminOrders(),
        api.getAdminUsers(),
        api.getAdminReviews(),
        api.getAdminLogs(),
        api.getSettings(),
        api.getAdminTaxonomy(),
        api.getAdminCoupons(),
        api.getAdminCampaigns(),
        api.getAdminMessages(),
      ]);
      setOverview(ov.stats);
      setProducts(pr.products);
      setOrders(or.orders);
      const drafts: Record<number, string> = {};
      for (const o of or.orders) {
        drafts[o.id] = o.trackingCode || '';
      }
      setOrderTrackingDrafts(drafts);
      setUsers(us.users);
      setReviews(rv.reviews);
      setLogs(lg.logs);
      setStoreConfig(st.settings);
      setTaxonomyCategories(tx.categories);
      setTaxonomyBrands(tx.brands);
      setTaxonomySpecs(tx.specOptions);
      setCoupons(cp.coupons);
      setCampaigns(fm.campaigns);
      setMessages(ms.messages);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری پنل مدیریت', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadAllAdminData();
  }, [loadAllAdminData]);

  const specsByType = useMemo(() => {
    const map: Record<SpecOptionType, string[]> = {
      processor: [],
      ram: [],
      storage: [],
      display: [],
      gpu: [],
    };
    for (const opt of taxonomySpecs) {
      map[opt.specType].push(opt.value);
    }
    return map;
  }, [taxonomySpecs]);

  // Live Auto-SKU computation when enabled
  useEffect(() => {
    if (!productModalOpen || !autoSku) return;
    const catObj = taxonomyCategories.find((c) => c.slug === prodCategory);
    const brandObj = taxonomyBrands.find((b) => b.name === prodBrand);
    const computed = generateProductSku({
      categoryPrefix: catObj?.skuPrefix || prodCategory.slice(0, 3),
      brandCode: brandObj?.skuCode || prodBrand.slice(0, 3),
      ram: prodRam,
      storage: prodStorage,
      modelHint: prodTitle,
    });
    setProdSku(computed);
  }, [
    productModalOpen,
    autoSku,
    prodCategory,
    prodBrand,
    prodRam,
    prodStorage,
    prodTitle,
    taxonomyCategories,
    taxonomyBrands,
  ]);

  const openCreateProduct = () => {
    const activeCats = taxonomyCategories.filter((c) => c.isActive);
    const activeBrands = taxonomyBrands.filter((b) => b.isActive);
    setEditingProduct(null);
    setAutoSku(true);
    setProdSku('');
    setProdTitle('');
    setProdSubtitle('');
    setProdDesc('');
    setProdCategory(activeCats[0]?.slug || 'laptop');
    setProdBrand(activeBrands[0]?.name || 'ASUS');
    setProdPrice('');
    setProdDiscountPrice('');
    setProdStock('10');
    setProdThreshold('5');
    setProdLocation('A-01');
    setProdImages([STUDIO_IMAGES[0].url, STUDIO_IMAGES[5].url]);
    setProdProcessor('');
    setProdRam('');
    setProdStorage('');
    setProdDisplay('');
    setProdGpu('');
    setProdWarranty('۱۸ ماه گارانتی رسمی');
    setProdFeatured(false);
    setProdActive(true);
    setProductModalOpen(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProduct(p);
    setAutoSku(false);
    setProdSku(p.sku);
    setProdTitle(p.title);
    setProdSubtitle(p.subtitle);
    setProdDesc(p.description);
    setProdCategory(p.category);
    setProdBrand(p.brand);
    setProdPrice(String(p.price));
    setProdDiscountPrice(p.discountPrice ? String(p.discountPrice) : '');
    setProdStock(String(p.stock));
    setProdThreshold(String(p.lowStockThreshold));
    setProdLocation(p.warehouseLocation);
    setProdImages(
      p.images?.length >= 2 ? p.images : [p.imageUrl, STUDIO_IMAGES[5].url]
    );
    setProdProcessor(p.specs.processor || '');
    setProdRam(p.specs.ram || '');
    setProdStorage(p.specs.storage || '');
    setProdDisplay(p.specs.display || '');
    setProdGpu(p.specs.gpu || '');
    setProdWarranty(p.specs.warranty || '');
    setProdFeatured(p.isFeatured);
    setProdActive(p.isActive);
    setProductModalOpen(true);
  };

  const openDuplicateProduct = (p: Product) => {
    setEditingProduct(null);
    setAutoSku(true);
    setProdTitle(`${p.title} (نسخه جدید)`);
    setProdSubtitle(p.subtitle);
    setProdDesc(p.description);
    setProdCategory(p.category);
    setProdBrand(p.brand);
    setProdPrice(String(p.price));
    setProdDiscountPrice(p.discountPrice ? String(p.discountPrice) : '');
    setProdStock(String(p.stock));
    setProdThreshold(String(p.lowStockThreshold));
    setProdLocation(p.warehouseLocation);
    setProdImages(
      p.images?.length >= 2 ? [...p.images] : [p.imageUrl, STUDIO_IMAGES[5].url]
    );
    setProdProcessor(p.specs.processor || '');
    setProdRam(p.specs.ram || '');
    setProdStorage(p.specs.storage || '');
    setProdDisplay(p.specs.display || '');
    setProdGpu(p.specs.gpu || '');
    setProdWarranty(p.specs.warranty || '');
    setProdFeatured(false);
    setProdActive(true);
    setProductModalOpen(true);
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2.5 * 1024 * 1024) {
      showToast('حجم تصویر نباید بیشتر از ۲.۵ مگابایت باشد', 'error');
      return;
    }
    setUploadingImage(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('خواندن فایل ناموفق بود'));
        reader.readAsDataURL(file);
      });
      const res = await api.uploadProductImage(dataUrl);
      setProdImages((prev) => (prev.includes(res.url) ? prev : [...prev, res.url]));
      showToast('تصویر با موفقیت آپلود و به گالری محصول اضافه شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در آپلود تصویر', 'error');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAddStudioImage = () => {
    if (!studioPick) return;
    setProdImages((prev) => (prev.includes(studioPick) ? prev : [...prev, studioPick]));
  };

  const handleAddCustomImageUrl = () => {
    const clean = customImageUrl.trim();
    if (!isSafeAssetUrl(clean)) {
      showToast('لطفاً یک آدرس معتبر https:// یا /... وارد کنید', 'error');
      return;
    }
    setProdImages((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setCustomImageUrl('');
  };

  const handleMakePrimaryImage = (idx: number) => {
    if (idx <= 0 || idx >= prodImages.length) return;
    setProdImages((prev) => {
      const next = [...prev];
      const [picked] = next.splice(idx, 1);
      return [picked, ...next];
    });
  };

  const handleRemoveImage = (idx: number) => {
    setProdImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (prodImages.length < 2) {
      showToast('هر محصول باید حداقل ۲ تصویر داشته باشد', 'error');
      return;
    }
    const payload = {
      sku: prodSku,
      title: prodTitle,
      subtitle: prodSubtitle,
      description: prodDesc,
      category: prodCategory,
      brand: prodBrand,
      price: Number(prodPrice),
      discountPrice: prodDiscountPrice ? Number(prodDiscountPrice) : null,
      stock: Number(prodStock),
      lowStockThreshold: Number(prodThreshold),
      warehouseLocation: prodLocation,
      images: prodImages,
      specs: {
        ...(editingProduct?.specs || {}),
        processor: prodProcessor || undefined,
        ram: prodRam || undefined,
        storage: prodStorage || undefined,
        display: prodDisplay || undefined,
        gpu: prodGpu || undefined,
        warranty: prodWarranty || undefined,
      },
      isFeatured: prodFeatured,
      isActive: prodActive,
    };

    try {
      if (editingProduct) {
        await api.updateAdminProduct(editingProduct.id, payload);
        showToast('محصول با موفقیت ویرایش شد', 'success');
      } else {
        await api.createAdminProduct(payload);
        showToast('محصول جدید به فروشگاه اضافه شد', 'success');
      }
      setProductModalOpen(false);
      await Promise.all([loadAllAdminData(), refreshProducts()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره محصول', 'error');
    }
  };

  const handleDeleteProduct = async (p: Product) => {
    try {
      await api.deleteAdminProduct(p.id);
      await Promise.all([loadAllAdminData(), refreshProducts()]);
      showToast(`محصول «${p.title}» حذف شد`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در حذف محصول', 'error');
    }
  };

  const handleToggleProductActive = async (p: Product) => {
    try {
      await api.updateAdminProduct(p.id, { isActive: !p.isActive });
      await Promise.all([loadAllAdminData(), refreshProducts()]);
      showToast(p.isActive ? `محصول «${p.title}» مخفی شد` : `محصول «${p.title}» فعال شد`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت محصول', 'error');
    }
  };

  // Taxonomy Handlers
  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createAdminCategory({
        slug: catSlug,
        name: catName,
        skuPrefix: catPrefix,
        description: catDesc,
      });
      setCatSlug('');
      setCatName('');
      setCatPrefix('');
      setCatDesc('');
      await Promise.all([loadAllAdminData(), refreshProducts()]);
      showToast('دسته‌بندی جدید اضافه شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ثبت دسته‌بندی', 'error');
    }
  };

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createAdminBrand({ name: brandName, skuCode: brandSkuCode });
      setBrandName('');
      setBrandSkuCode('');
      await Promise.all([loadAllAdminData(), refreshProducts()]);
      showToast('برند جدید به لیست برندها اضافه شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ثبت برند', 'error');
    }
  };

  const handleCreateSpecOption = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createAdminSpecOption({ specType, value: specValue });
      setSpecValue('');
      await Promise.all([loadAllAdminData(), refreshProducts()]);
      showToast('مقدار استاندارد به مشخصات اضافه شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ثبت ویژگی', 'error');
    }
  };

  // Coupon Handlers
  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createAdminCoupon({
        code: couponCode,
        discountType: couponType,
        discountValue: Number(couponValue),
        minOrderAmount: Number(couponMinOrder) || 0,
        maxDiscountAmount: couponMaxDiscount ? Number(couponMaxDiscount) : null,
        usageLimit: couponUsageLimit ? Number(couponUsageLimit) : null,
        expiresAt: couponExpiresAt ? new Date(couponExpiresAt).toISOString() : null,
      });
      setCouponCode('');
      setCouponValue('10');
      setCouponMinOrder('0');
      setCouponMaxDiscount('');
      setCouponUsageLimit('');
      setCouponExpiresAt('');
      await loadAllAdminData();
      showToast('کد تخفیف جدید ساخته شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ساخت کد تخفیف', 'error');
    }
  };

  // Flash Campaign Handlers
  const toggleCampaignProduct = (product: Product) => {
    setCampSelection((prev) => {
      const curr = prev[product.id];
      if (curr?.selected) {
        return { ...prev, [product.id]: { ...curr, selected: false } };
      }
      const suggested =
        curr?.flashPrice ||
        String(Math.round((product.price * 0.9) / 10000) * 10000 || Math.max(1000, product.price - 100000));
      return {
        ...prev,
        [product.id]: { selected: true, flashPrice: suggested },
      };
    });
  };

  const setCampaignItemFlashPrice = (productId: number, value: string) => {
    setCampSelection((prev) => ({
      ...prev,
      [productId]: { selected: true, flashPrice: value },
    }));
  };

  const setCampaignItemDiscountPct = (product: Product, pctValue: string) => {
    const pct = Math.min(90, Math.max(1, Number(pctValue) || 0));
    const computed = Math.max(1000, Math.round((product.price * (100 - pct)) / 100));
    setCampSelection((prev) => ({
      ...prev,
      [product.id]: { selected: true, flashPrice: String(computed) },
    }));
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedItems = Object.entries(campSelection)
      .filter(([, entry]) => entry.selected)
      .map(([pid, entry]) => ({
        productId: Number(pid),
        flashPrice: Number(entry.flashPrice),
      }));

    if (selectedItems.length === 0) {
      showToast('لطفاً حداقل یک محصول را برای جشنواره تخفیف انتخاب کنید', 'error');
      return;
    }

    for (const item of selectedItems) {
      const prod = products.find((p) => p.id === item.productId);
      if (!prod || !Number.isFinite(item.flashPrice) || item.flashPrice <= 0 || item.flashPrice >= prod.price) {
        showToast(
          `قیمت ویژه «${prod?.title || item.productId}» باید کمتر از قیمت اصلی محصول باشد`,
          'error'
        );
        return;
      }
    }

    try {
      await api.createAdminCampaign({
        title: campTitle,
        description: campDesc,
        startsAt: new Date(campStartsAt).toISOString(),
        endsAt: new Date(campEndsAt).toISOString(),
        isActive: campActive,
        items: selectedItems,
      });
      setCampTitle('');
      setCampDesc('');
      setCampSelection({});
      await Promise.all([loadAllAdminData(), refreshProducts()]);
      showToast('جشنواره تخفیف گروهی زمان‌دار با موفقیت ایجاد شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ایجاد جشنواره تخفیف', 'error');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const pw = validatePasswordStrength(newPassword);
    if (!pw.valid) {
      showToast(pw.errors[0], 'error');
      return;
    }
    try {
      await api.createAdminUser({
        fullName: newFullName,
        username: newUsername,
        email: newEmail,
        password: newPassword,
        role: newRole,
      });
      setUserModalOpen(false);
      setNewFullName('');
      setNewUsername('');
      setNewEmail('');
      setNewPassword('');
      await loadAllAdminData();
      showToast('حساب کاربری جدید با موفقیت ایجاد شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ایجاد کاربر', 'error');
    }
  };

  const handleUpdateUserRole = async (userId: number, role: UserRole) => {
    try {
      await api.updateAdminUser(userId, { role });
      await loadAllAdminData();
      showToast('نقش کاربر به‌روزرسانی شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر نقش', 'error');
    }
  };

  const handleToggleUserActive = async (target: UserProfile) => {
    try {
      await api.updateAdminUser(target.id, { isActive: !target.isActive });
      await loadAllAdminData();
      showToast(
        target.isActive ? 'حساب کاربری غیرفعال شد' : 'حساب کاربری فعال شد',
        'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت حساب', 'error');
    }
  };

  const handleResetUserPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPwUser) return;
    const pw = validatePasswordStrength(resetPwValue);
    if (!pw.valid) {
      showToast(pw.errors[0], 'error');
      return;
    }
    setResettingPw(true);
    try {
      await api.adminResetUserPassword(resetPwUser.id, resetPwValue);
      showToast(`رمز عبور کاربر «${resetPwUser.username}» بازنشانی شد`, 'success');
      setResetPwUser(null);
      setResetPwValue('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بازنشانی رمز عبور', 'error');
    } finally {
      setResettingPw(false);
    }
  };

  const handleOrderStatusChange = async (orderId: number, status: OrderStatus) => {
    try {
      await api.updateAdminOrder(orderId, {
        status,
        trackingCode: orderTrackingDrafts[orderId] ?? '',
      });
      await loadAllAdminData();
      showToast('وضعیت سفارش به‌روزرسانی شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت سفارش', 'error');
    }
  };

  const handleSaveOrderTracking = async (order: Order) => {
    try {
      await api.updateAdminOrder(order.id, {
        status: order.status,
        trackingCode: orderTrackingDrafts[order.id] ?? '',
      });
      await loadAllAdminData();
      showToast(`کد رهگیری سفارش ${order.orderNumber} ذخیره شد`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره کد رهگیری', 'error');
    }
  };

  const handleToggleReviewApproval = async (rev: Review) => {
    try {
      await api.moderateAdminReview(rev.id, !rev.isApproved);
      await Promise.all([loadAllAdminData(), refreshProducts()]);
      showToast(rev.isApproved ? 'نظر مخفی شد' : 'نظر تایید و منتشر شد', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در مدیریت نظر', 'error');
    }
  };

  const handleDeleteReview = async (rev: Review) => {
    try {
      await api.deleteAdminReview(rev.id);
      await Promise.all([loadAllAdminData(), refreshProducts()]);
      showToast('نظر حذف شد', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در حذف نظر', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeConfig) return;
    try {
      const res = await api.updateAdminSettings(storeConfig);
      setStoreConfig(res.settings);
      await refreshSettings();
      showToast('تنظیمات کل فروشگاه ذخیره شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات', 'error');
    }
  };

  const toggleLocaleEnabled = (code: LocaleCode) => {
    if (!storeConfig || code === 'fa') return;
    const exists = storeConfig.enabledLocales.includes(code);
    const next = exists
      ? storeConfig.enabledLocales.filter((c) => c !== code)
      : [...storeConfig.enabledLocales, code];
    setStoreConfig({ ...storeConfig, enabledLocales: next });
  };

  const unreadMessagesCount = messages.filter((m) => m.status === 'new').length;

  const navItems: Array<{ id: AdminSection; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'نمای کلی و داشبورد فروش', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'products', label: 'مدیریت محصولات', icon: <Boxes className="w-4 h-4" /> },
    { id: 'taxonomy', label: 'دسته، برند و ویژگی‌ها', icon: <Layers className="w-4 h-4" /> },
    { id: 'coupons', label: 'کدهای تخفیف', icon: <Tag className="w-4 h-4" /> },
    { id: 'campaigns', label: 'تخفیف‌های گروهی زمان‌دار', icon: <Flame className="w-4 h-4" /> },
    { id: 'orders', label: 'مدیریت سفارش‌ها', icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'users', label: 'کاربران و نقش‌ها', icon: <Users className="w-4 h-4" /> },
    { id: 'reviews', label: 'مدیریت نظرات', icon: <MessageSquare className="w-4 h-4" /> },
    {
      id: 'messages',
      label: unreadMessagesCount > 0 ? `پیام‌های مشتریان (${unreadMessagesCount})` : 'پیام‌های مشتریان',
      icon: <Inbox className="w-4 h-4" />,
    },
    { id: 'logs', label: 'گزارش گردش انبار', icon: <History className="w-4 h-4" /> },
    { id: 'settings', label: 'تنظیمات و زبان‌ها', icon: <Settings className="w-4 h-4" /> },
  ];

  // Helper to ensure existing spec value is still selectable if not yet in taxonomySpecs
  const buildSelectOptions = (type: SpecOptionType, currentValue: string) => {
    const base = specsByType[type] || [];
    if (currentValue && !base.includes(currentValue)) {
      return [currentValue, ...base];
    }
    return base;
  };

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar */}
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-4 space-y-2 lg:sticky lg:top-24">
          <div className="px-3 py-2 border-b border-slate-100 mb-2">
            <div className="flex items-center gap-2 text-blue-700 font-extrabold text-base">
              <ShieldCheck className="w-5 h-5" />
              <span>پنل مدیریت کل</span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {currentUser?.fullName} · مدیر سیستم
            </p>
          </div>

          <nav
            className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0"
            aria-label="بخش‌های پنل مدیریت"
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`lg:w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap shrink-0 ${
                  section === item.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        {/* Main Workspace */}
        <section className="lg:col-span-9 space-y-6">
          {loading ? (
            <div className="bg-white border border-slate-200 rounded-2xl h-96 animate-pulse" />
          ) : section === 'overview' && overview ? (
            <div className="space-y-6">
              {/* Primary KPI Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">درآمد کل فروش (غیراز لغو)</div>
                  <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">
                    {formatPrice(overview.totalRevenue, locale)}
                  </div>
                  <div className="text-xs text-emerald-700 mt-1 tabular-nums">
                    میانگین سبد: {formatPrice(overview.analytics?.averageOrderValue || 0, locale)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">کل سفارش‌ها</div>
                  <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">
                    {formatNumber(overview.totalOrders, locale)} سفارش
                  </div>
                  <div className="text-xs text-blue-700 mt-1 tabular-nums">
                    {formatNumber(overview.analytics?.deliveredOrders || 0, locale)} تحویل‌شده ·{' '}
                    {formatNumber(overview.pendingOrders, locale)} در صف
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">محصولات و موجودی</div>
                  <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">
                    {formatNumber(overview.totalProducts, locale)} کالا
                  </div>
                  <div className="text-xs text-amber-700 mt-1 tabular-nums">
                    {formatNumber(overview.lowStockProducts, locale)} کم‌موجود ·{' '}
                    {formatNumber(overview.outOfStockProducts, locale)} ناموجود
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">کاربران و دیدگاه‌ها</div>
                  <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">
                    {formatNumber(overview.totalUsers, locale)} کاربر
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {formatNumber(overview.totalReviews, locale)} نظر ثبت‌شده
                  </div>
                </div>
              </div>

              {/* Sales Analytics Chart (Daily 14d / Monthly 6m SVG) */}
              {overview.analytics && (
                <>
                  {(() => {
                    const series =
                      chartMode === 'daily'
                        ? overview.analytics.dailySales
                        : overview.analytics.monthlySales;
                    const maxRev = Math.max(...series.map((d) => d.revenue), 1);
                    const totalSeriesOrders = series.reduce((sum, d) => sum + d.orders, 0);
                    const totalSeriesRevenue = series.reduce((sum, d) => sum + d.revenue, 0);
                    const svgW = 720;
                    const svgH = 230;
                    const padL = 24;
                    const padR = 24;
                    const padT = 26;
                    const padB = 34;
                    const plotW = svgW - padL - padR;
                    const plotH = svgH - padT - padB;
                    const slotW = plotW / Math.max(1, series.length);
                    const barW = Math.min(44, Math.max(14, slotW * 0.56));

                    return (
                      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                              <TrendingUp className="w-4 h-4 text-blue-700" />
                              <span>نمودار تحلیلی روند فروش</span>
                            </h2>
                            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                              مجموع دوره: {formatPrice(totalSeriesRevenue, locale)} ({formatNumber(totalSeriesOrders, locale)} سفارش)
                            </p>
                          </div>

                          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                            <button
                              type="button"
                              onClick={() => setChartMode('daily')}
                              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                                chartMode === 'daily'
                                  ? 'bg-slate-900 text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              ۱۴ روز اخیر
                            </button>
                            <button
                              type="button"
                              onClick={() => setChartMode('monthly')}
                              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                                chartMode === 'monthly'
                                  ? 'bg-slate-900 text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              ۶ ماه اخیر
                            </button>
                          </div>
                        </div>

                        <div className="w-full overflow-x-auto">
                          <svg
                            viewBox={`0 0 ${svgW} ${svgH}`}
                            className="w-full min-w-[540px] h-56"
                            role="img"
                            aria-label="نمودار میله‌ای فروش"
                          >
                            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                              const y = padT + plotH * (1 - ratio);
                              return (
                                <line
                                  key={ratio}
                                  x1={padL}
                                  y1={y}
                                  x2={svgW - padR}
                                  y2={y}
                                  stroke="#e2e8f0"
                                  strokeDasharray={ratio === 0 ? undefined : '4 4'}
                                  strokeWidth="1"
                                />
                              );
                            })}

                            {series.map((pt, idx) => {
                              const barH = pt.revenue > 0 ? Math.max(6, (pt.revenue / maxRev) * plotH) : 2;
                              const cx = padL + slotW * idx + slotW / 2;
                              const x = cx - barW / 2;
                              const y = padT + plotH - barH;
                              return (
                                <g key={'date' in pt ? pt.date : pt.month}>
                                  <title>
                                    {`${pt.label}: ${formatPrice(pt.revenue, locale)} (${formatNumber(pt.orders, locale)} سفارش)`}
                                  </title>
                                  <rect
                                    x={x}
                                    y={y}
                                    width={barW}
                                    height={barH}
                                    rx={5}
                                    fill={pt.revenue > 0 ? '#1d4ed8' : '#cbd5e1'}
                                  />
                                  {pt.orders > 0 && (
                                    <text
                                      x={cx}
                                      y={Math.max(14, y - 6)}
                                      textAnchor="middle"
                                      fontSize="10"
                                      fontWeight="700"
                                      fill="#0f172a"
                                    >
                                      {formatNumber(pt.orders, locale)}
                                    </text>
                                  )}
                                  <text
                                    x={cx}
                                    y={svgH - 12}
                                    textAnchor="middle"
                                    fontSize="10"
                                    fill="#64748b"
                                  >
                                    {pt.label}
                                  </text>
                                </g>
                              );
                            })}
                          </svg>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Category Revenue Breakdown & Order Status Distribution */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                      <h2 className="text-base font-bold text-slate-900">سهم فروش دسته‌بندی‌ها</h2>
                      {overview.analytics.categoryBreakdown.length === 0 ? (
                        <p className="text-xs text-slate-500">هنوز داده‌ای ثبت نشده است.</p>
                      ) : (
                        (() => {
                          const maxCatRev = Math.max(
                            ...overview.analytics.categoryBreakdown.map((c) => c.revenue),
                            1
                          );
                          return (
                            <div className="space-y-3.5">
                              {overview.analytics.categoryBreakdown.map((cat) => {
                                const pct = Math.round((cat.revenue / maxCatRev) * 100);
                                return (
                                  <div key={cat.category} className="space-y-1.5">
                                    <div className="flex items-center justify-between text-xs">
                                      <span className="font-bold text-slate-800">
                                        {getCategoryLabel(cat.category, taxonomyCategories, locale)}
                                      </span>
                                      <span className="text-slate-600 tabular-nums">
                                        {formatPrice(cat.revenue, locale)} ({formatNumber(cat.unitsSold, locale)} عدد)
                                      </span>
                                    </div>
                                    <svg
                                      viewBox="0 0 100 6"
                                      preserveAspectRatio="none"
                                      className="w-full h-2 rounded-full overflow-hidden bg-slate-100"
                                      aria-hidden="true"
                                    >
                                      <rect
                                        x={0}
                                        y={0}
                                        width={Math.max(4, pct)}
                                        height={6}
                                        rx={3}
                                        fill="#1d4ed8"
                                      />
                                    </svg>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()
                      )}
                    </div>

                    <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                      <h2 className="text-base font-bold text-slate-900">توزیع وضعیت سفارش‌ها</h2>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {overview.analytics.statusBreakdown.map((st) => (
                          <div
                            key={st.status}
                            className="border border-slate-200 rounded-xl p-3 bg-slate-50/70"
                          >
                            <div className="text-[11px] text-slate-500">
                              {ORDER_STATUS_LABELS[st.status]}
                            </div>
                            <div className="text-lg font-extrabold text-slate-900 mt-1 tabular-nums">
                              {formatNumber(st.count, locale)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Top Selling Products Table */}
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                      <h2 className="text-base font-bold text-slate-900">پرفروش‌ترین محصولات</h2>
                      <span className="text-xs text-slate-500">بر اساس مجموع فروش</span>
                    </div>
                    {overview.analytics.topProducts.length === 0 ? (
                      <p className="p-6 text-xs text-slate-500 text-center">سفارشی ثبت نشده است.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-right">
                          <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-4 font-semibold">محصول</th>
                              <th className="py-2.5 px-4 font-semibold">دسته</th>
                              <th className="py-2.5 px-4 font-semibold">تعداد فروش</th>
                              <th className="py-2.5 px-4 font-semibold">درآمد</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-xs">
                            {overview.analytics.topProducts.map((tp) => (
                              <tr key={tp.productId}>
                                <td className="py-2.5 px-4">
                                  <div className="font-bold text-slate-900">{tp.title}</div>
                                  <div className="font-mono text-[11px] text-slate-400">{tp.sku}</div>
                                </td>
                                <td className="py-2.5 px-4 text-slate-600">
                                  {getCategoryLabel(tp.category, taxonomyCategories, locale)}
                                </td>
                                <td className="py-2.5 px-4 font-semibold tabular-nums">
                                  {formatNumber(tp.unitsSold, locale)} عدد
                                </td>
                                <td className="py-2.5 px-4 font-extrabold text-slate-900 tabular-nums">
                                  {formatPrice(tp.revenue, locale)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Quick Actions */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">دسترسی سریع مدیر</h2>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={openCreateProduct}
                    className="px-4 py-2.5 rounded-xl bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-blue-800"
                  >
                    <Plus className="w-4 h-4" />
                    <span>افزودن محصول جدید</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('campaigns')}
                    className="px-4 py-2.5 rounded-xl bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-red-700"
                  >
                    <Flame className="w-4 h-4" />
                    <span>ساخت جشنواره تخفیف گروهی</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('taxonomy')}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50"
                  >
                    مدیریت دسته‌بندی، برند و ویژگی‌ها
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('coupons')}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50"
                  >
                    تعریف کد تخفیف
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSection('users');
                      setUserModalOpen(true);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-slate-800"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>تعریف انباردار یا کاربر جدید</span>
                  </button>
                </div>
              </div>
            </div>
          ) : section === 'products' ? (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">مدیریت کاتالوگ محصولات</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    افزودن با لیست استاندارد برند/ویژگی، تولید خودکار SKU، کپی سریع و خروجی CSV
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        'avatech-products.csv',
                        ['SKU', 'Title', 'Category', 'Brand', 'Price', 'DiscountPrice', 'Stock', 'Shelf', 'Active'],
                        products.map((p) => [
                          p.sku,
                          p.title,
                          p.category,
                          p.brand,
                          p.price,
                          p.discountPrice ?? '',
                          p.stock,
                          p.warehouseLocation,
                          p.isActive ? 'Yes' : 'No',
                        ])
                      )
                    }
                    className="px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    <span>خروجی CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={openCreateProduct}
                    className="px-4 py-2.5 rounded-lg bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-blue-800 whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>محصول جدید</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 font-semibold">محصول</th>
                      <th className="py-3 px-4 font-semibold">دسته / برند</th>
                      <th className="py-3 px-4 font-semibold">قیمت فروش</th>
                      <th className="py-3 px-4 font-semibold">موجودی</th>
                      <th className="py-3 px-4 font-semibold">وضعیت</th>
                      <th className="py-3 px-4 font-semibold">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {products.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/60">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{p.title}</div>
                          <div className="font-mono text-xs text-slate-400">
                            {p.sku} · قفسه {p.warehouseLocation}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {getCategoryLabel(p.category, taxonomyCategories)} · {p.brand}
                        </td>
                        <td className="py-3 px-4 text-xs font-bold tabular-nums text-slate-900">
                          {formatPrice(p.discountPrice ?? p.price, locale)}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold tabular-nums">
                          {formatNumber(p.stock, locale)} عدد
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <button
                            type="button"
                            onClick={() => void handleToggleProductActive(p)}
                            className={`px-2.5 py-1 rounded-md border font-medium inline-flex items-center gap-1 ${
                              p.isActive
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-slate-200 bg-slate-100 text-slate-500'
                            }`}
                          >
                            {p.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            <span>{p.isActive ? 'فعال' : 'مخفی'}</span>
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditProduct(p)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                              title="ویرایش"
                              aria-label={`ویرایش ${p.title}`}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openDuplicateProduct(p)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                              title="کپی محصول"
                              aria-label={`کپی ${p.title}`}
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteProduct(p)}
                              className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                              title="حذف"
                              aria-label={`حذف ${p.title}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : section === 'taxonomy' ? (
            <div className="space-y-6">
              {/* Categories Management */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div>
                  <h2 className="text-base font-bold text-slate-900">مدیریت دسته‌بندی‌ها</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    دسته‌بندی‌های تعریف‌شده هم در مسیر URL فروشگاه (/category/slug) و هم در فرم ساخت محصول و SKU خودکار استفاده می‌شوند.
                  </p>
                </div>

                <form onSubmit={handleCreateCategory} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-3">
                    <label htmlFor="tax-cat-name" className="block text-xs font-semibold text-slate-700 mb-1">
                      نام فارسی دسته
                    </label>
                    <input
                      id="tax-cat-name"
                      type="text"
                      required
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      placeholder="مثلاً: تبلت"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label htmlFor="tax-cat-slug" className="block text-xs font-semibold text-slate-700 mb-1">
                      اسلاگ URL (انگلیسی)
                    </label>
                    <input
                      id="tax-cat-slug"
                      type="text"
                      required
                      dir="ltr"
                      value={catSlug}
                      onChange={(e) => setCatSlug(e.target.value)}
                      placeholder="tablet"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="tax-cat-prefix" className="block text-xs font-semibold text-slate-700 mb-1">
                      پیشوند SKU
                    </label>
                    <input
                      id="tax-cat-prefix"
                      type="text"
                      required
                      dir="ltr"
                      value={catPrefix}
                      onChange={(e) => setCatPrefix(e.target.value.toUpperCase())}
                      placeholder="TAB"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-4 flex gap-2">
                    <input
                      type="text"
                      value={catDesc}
                      onChange={(e) => setCatDesc(e.target.value)}
                      placeholder="توضیح کوتاه سئو (اختیاری)"
                      className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 whitespace-nowrap"
                    >
                      افزودن دسته
                    </button>
                  </div>
                </form>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {taxonomyCategories.map((c) => (
                    <div key={c.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <div className="font-bold text-slate-900">
                          {c.name}{' '}
                          <span className="font-mono text-slate-500">(/category/{c.slug} · {c.skuPrefix})</span>
                        </div>
                        {c.description && <p className="text-slate-500">{c.description}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.toggleAdminCategory(c.id, !c.isActive);
                            await Promise.all([loadAllAdminData(), refreshProducts()]);
                          }}
                          className={`px-2.5 py-1 rounded-md border ${
                            c.isActive
                              ? 'border-emerald-200 text-emerald-700 bg-emerald-50'
                              : 'border-slate-200 text-slate-500'
                          }`}
                        >
                          {c.isActive ? 'فعال' : 'غیرفعال'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deleteAdminCategory(c.id);
                            await Promise.all([loadAllAdminData(), refreshProducts()]);
                            showToast('دسته‌بندی حذف شد', 'info');
                          }}
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                          aria-label={`حذف دسته ${c.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Brands Management */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div>
                  <h2 className="text-base font-bold text-slate-900">لیست برندهای مجاز</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    جلوگیری از تایپ نادرست نام برندها در فیلترهای فروشگاه و تولید یکنواخت کد SKU
                  </p>
                </div>

                <form onSubmit={handleCreateBrand} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <label htmlFor="tax-brand-name" className="block text-xs font-semibold text-slate-700 mb-1">
                      نام استاندارد برند
                    </label>
                    <input
                      id="tax-brand-name"
                      type="text"
                      required
                      dir="ltr"
                      value={brandName}
                      onChange={(e) => setBrandName(e.target.value)}
                      placeholder="HP / MSI / Logitech"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label htmlFor="tax-brand-code" className="block text-xs font-semibold text-slate-700 mb-1">
                      کد کوتاه برند در SKU
                    </label>
                    <input
                      id="tax-brand-code"
                      type="text"
                      required
                      dir="ltr"
                      value={brandSkuCode}
                      onChange={(e) => setBrandSkuCode(e.target.value.toUpperCase())}
                      placeholder="MSI"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      className="w-full px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700"
                    >
                      افزودن برند
                    </button>
                  </div>
                </form>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {taxonomyBrands.map((b) => (
                    <div
                      key={b.id}
                      className="border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-900">{b.name}</span>
                        <span className="text-slate-400 font-mono mr-2">({b.skuCode})</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.toggleAdminBrand(b.id, !b.isActive);
                            await Promise.all([loadAllAdminData(), refreshProducts()]);
                          }}
                          className={`px-2 py-0.5 rounded text-[11px] ${
                            b.isActive ? 'text-emerald-700 bg-emerald-50' : 'text-slate-400 bg-slate-100'
                          }`}
                        >
                          {b.isActive ? 'فعال' : 'مخفی'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deleteAdminBrand(b.id);
                            await Promise.all([loadAllAdminData(), refreshProducts()]);
                          }}
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                          aria-label={`حذف برند ${b.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Standardized Spec Options */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div>
                  <h2 className="text-base font-bold text-slate-900">مقادیر استاندارد مشخصات فنی</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    انتخاب رم، حافظه، پردازنده و نمایشگر از لیست استاندارد برای فیلترینگ بدون خطا در فروشگاه
                  </p>
                </div>

                <form onSubmit={handleCreateSpecOption} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-4">
                    <label htmlFor="tax-spec-type" className="block text-xs font-semibold text-slate-700 mb-1">
                      نوع مشخصه
                    </label>
                    <select
                      id="tax-spec-type"
                      value={specType}
                      onChange={(e) => setSpecType(e.target.value as SpecOptionType)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      {(Object.keys(SPEC_TYPE_LABELS) as SpecOptionType[]).map((k) => (
                        <option key={k} value={k}>
                          {SPEC_TYPE_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-5">
                    <label htmlFor="tax-spec-value" className="block text-xs font-semibold text-slate-700 mb-1">
                      مقدار استاندارد
                    </label>
                    <input
                      id="tax-spec-value"
                      type="text"
                      required
                      dir="ltr"
                      value={specValue}
                      onChange={(e) => setSpecValue(e.target.value)}
                      placeholder="مثلاً: 48GB یا 4TB SSD"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      className="w-full px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700"
                    >
                      افزودن مقدار
                    </button>
                  </div>
                </form>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(Object.keys(SPEC_TYPE_LABELS) as SpecOptionType[]).map((tKey) => {
                    const opts = taxonomySpecs.filter((s) => s.specType === tKey);
                    return (
                      <div key={tKey} className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                        <h3 className="text-xs font-bold text-slate-900">{SPEC_TYPE_LABELS[tKey]}</h3>
                        <div className="divide-y divide-slate-100">
                          {opts.map((opt) => (
                            <div
                              key={opt.id}
                              className="py-1.5 flex items-center justify-between text-xs"
                            >
                              <span dir="ltr" className="font-mono text-slate-700">
                                {opt.value}
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.deleteAdminSpecOption(opt.id);
                                  await loadAllAdminData();
                                }}
                                className="text-slate-400 hover:text-red-600 p-1"
                                aria-label={`حذف ${opt.value}`}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : section === 'coupons' ? (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateCoupon}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
              >
                <div>
                  <h2 className="text-base font-bold text-slate-900">ساخت کد تخفیف جدید</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ایجاد کد تخفیف درصدی یا مبلغ ثابت با کنترل حداقل مبلغ خرید و محدودیت تعداد مصرف
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="cpn-code" className="block text-xs font-semibold text-slate-700 mb-1">
                      کد تخفیف (انگلیسی)
                    </label>
                    <input
                      id="cpn-code"
                      type="text"
                      required
                      dir="ltr"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      placeholder="AVA10"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="cpn-type" className="block text-xs font-semibold text-slate-700 mb-1">
                      نوع تخفیف
                    </label>
                    <select
                      id="cpn-type"
                      value={couponType}
                      onChange={(e) => setCouponType(e.target.value as 'percent' | 'fixed')}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="percent">درصدی (٪)</option>
                      <option value="fixed">مبلغ ثابت (تومان)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cpn-value" className="block text-xs font-semibold text-slate-700 mb-1">
                      {couponType === 'percent' ? 'درصد تخفیف' : 'مبلغ تخفیف (تومان)'}
                    </label>
                    <input
                      id="cpn-value"
                      type="number"
                      min={1}
                      max={couponType === 'percent' ? 95 : undefined}
                      required
                      value={couponValue}
                      onChange={(e) => setCouponValue(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="cpn-min" className="block text-xs text-slate-600 mb-1">
                      حداقل سبد (تومان)
                    </label>
                    <input
                      id="cpn-min"
                      type="number"
                      min={0}
                      value={couponMinOrder}
                      onChange={(e) => setCouponMinOrder(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="cpn-cap" className="block text-xs text-slate-600 mb-1">
                      سقف تخفیف (تومان)
                    </label>
                    <input
                      id="cpn-cap"
                      type="number"
                      min={0}
                      placeholder="اختیاری"
                      value={couponMaxDiscount}
                      onChange={(e) => setCouponMaxDiscount(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="cpn-limit" className="block text-xs text-slate-600 mb-1">
                      ظرفیت تعداد استفاده
                    </label>
                    <input
                      id="cpn-limit"
                      type="number"
                      min={1}
                      placeholder="نامحدود"
                      value={couponUsageLimit}
                      onChange={(e) => setCouponUsageLimit(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="cpn-exp" className="block text-xs text-slate-600 mb-1">
                      تاریخ انقضا (میلادی)
                    </label>
                    <input
                      id="cpn-exp"
                      type="date"
                      dir="ltr"
                      value={couponExpiresAt}
                      onChange={(e) => setCouponExpiresAt(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
                >
                  ثبت کد تخفیف
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="p-5 border-b border-slate-200">
                  <h2 className="text-base font-bold text-slate-900">کدهای تخفیف تعریف‌شده</h2>
                </div>
                {coupons.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-500">هنوز کد تخفیفی ساخته نشده است.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {coupons.map((cpn) => (
                      <div
                        key={cpn.id}
                        className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="font-mono font-extrabold text-sm text-slate-900">
                            {cpn.code}
                          </div>
                          <div className="text-slate-600">
                            {cpn.discountType === 'percent'
                              ? `${formatNumber(cpn.discountValue, locale)}٪ تخفیف`
                              : `${formatPrice(cpn.discountValue, locale)} تخفیف`}{' '}
                            · حداقل سبد: {formatPrice(cpn.minOrderAmount, locale)} · مصرف‌شده:{' '}
                            {formatNumber(cpn.usedCount, locale)}
                            {cpn.usageLimit !== null
                              ? ` از ${formatNumber(cpn.usageLimit, locale)}`
                              : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await api.toggleAdminCoupon(cpn.id, !cpn.isActive);
                              await loadAllAdminData();
                            }}
                            className={`px-3 py-1.5 rounded-lg border font-medium ${
                              cpn.isActive
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-slate-200 text-slate-500'
                            }`}
                          >
                            {cpn.isActive ? 'فعال' : 'غیرفعال'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.deleteAdminCoupon(cpn.id);
                              await loadAllAdminData();
                              showToast('کد تخفیف حذف شد', 'info');
                            }}
                            className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                            aria-label={`حذف کد ${cpn.code}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : section === 'campaigns' ? (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateCampaign}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
              >
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Flame className="w-4 h-4 text-red-600" />
                    <span>ایجاد جشنواره تخفیف گروهی زمان‌دار</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    چند محصول را هم‌زمان زیر یک تایمر شمارش معکوس قرار دهید و برای هر کالا قیمت یا درصد تخفیف دلخواه تعیین کنید.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="camp-title" className="block text-xs font-semibold text-slate-700 mb-1">
                      عنوان جشنواره
                    </label>
                    <input
                      id="camp-title"
                      type="text"
                      required
                      value={campTitle}
                      onChange={(e) => setCampTitle(e.target.value)}
                      placeholder="مثلاً: فروش ویژه پایان هفته سخت‌افزار"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="camp-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                      توضیح کوتاه جشنواره
                    </label>
                    <input
                      id="camp-desc"
                      type="text"
                      value={campDesc}
                      onChange={(e) => setCampDesc(e.target.value)}
                      placeholder="توضیح نمایش‌داده‌شده در بنر صفحه تخفیف‌ها"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label htmlFor="camp-start" className="block text-xs font-semibold text-slate-700 mb-1">
                      شروع جشنواره
                    </label>
                    <input
                      id="camp-start"
                      type="datetime-local"
                      required
                      dir="ltr"
                      value={campStartsAt}
                      onChange={(e) => setCampStartsAt(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="camp-end" className="block text-xs font-semibold text-slate-700 mb-1">
                      پایان جشنواره (تایمر)
                    </label>
                    <input
                      id="camp-end"
                      type="datetime-local"
                      required
                      dir="ltr"
                      value={campEndsAt}
                      onChange={(e) => setCampEndsAt(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 py-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={campActive}
                      onChange={(e) => setCampActive(e.target.checked)}
                      className="w-4 h-4 accent-red-600"
                    />
                    <span>انتشار فوری جشنواره در صفحه اصلی و /deals</span>
                  </label>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-900">
                    انتخاب گروهی محصولات و قیمت تخفیف‌خورده ({formatNumber(Object.values(campSelection).filter((x) => x.selected).length, locale)} کالا انتخاب شده)
                  </div>
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-72 overflow-y-auto">
                    {products
                      .filter((p) => p.isActive)
                      .map((p) => {
                        const sel = campSelection[p.id];
                        const isSelected = Boolean(sel?.selected);
                        const flashVal = Number(sel?.flashPrice || 0);
                        const pctVal =
                          isSelected && flashVal > 0 && flashVal < p.price
                            ? Math.round(((p.price - flashVal) / p.price) * 100)
                            : 0;

                        return (
                          <div
                            key={p.id}
                            className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                              isSelected ? 'bg-red-50/40' : ''
                            }`}
                          >
                            <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleCampaignProduct(p)}
                                className="w-4 h-4 accent-red-600 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 truncate">{p.title}</div>
                                <div className="text-[11px] text-slate-500 tabular-nums">
                                  قیمت پایه: {formatPrice(p.price, locale)}
                                </div>
                              </div>
                            </label>

                            {isSelected && (
                              <div className="flex items-center gap-2 shrink-0">
                                <div className="w-20">
                                  <label className="sr-only">درصد تخفیف</label>
                                  <input
                                    type="number"
                                    min={1}
                                    max={90}
                                    value={pctVal || ''}
                                    onChange={(e) => setCampaignItemDiscountPct(p, e.target.value)}
                                    placeholder="٪"
                                    className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white tabular-nums"
                                  />
                                </div>
                                <span className="text-slate-400">٪</span>
                                <div className="w-36">
                                  <label className="sr-only">قیمت ویژه (تومان)</label>
                                  <input
                                    type="number"
                                    min={1000}
                                    max={p.price - 1}
                                    required={isSelected}
                                    value={sel?.flashPrice ?? ''}
                                    onChange={(e) => setCampaignItemFlashPrice(p.id, e.target.value)}
                                    placeholder="قیمت جشنواره"
                                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white tabular-nums font-bold"
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700"
                >
                  ثبت و شروع جشنواره تخفیف
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="p-5 border-b border-slate-200">
                  <h2 className="text-base font-bold text-slate-900">جشنواره‌های تعریف‌شده</h2>
                </div>
                {campaigns.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-500">
                    هنوز جشنواره تخفیف گروهی ثبت نشده است.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {campaigns.map((camp) => (
                      <div key={camp.id} className="p-5 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-sm text-slate-900">{camp.title}</span>
                              <CountdownTimer endsAt={camp.endsAt} locale={locale} compact />
                            </div>
                            {camp.description && (
                              <p className="text-xs text-slate-500">{camp.description}</p>
                            )}
                            <p className="text-[11px] text-slate-400">
                              {formatNumber(camp.items.length, locale)} محصول در جشنواره · پایان:{' '}
                              {formatDate(camp.endsAt, locale)}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await api.toggleAdminCampaign(camp.id, !camp.isActive);
                                await Promise.all([loadAllAdminData(), refreshProducts()]);
                              }}
                              className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                                camp.isActive
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-200 text-slate-500'
                              }`}
                            >
                              {camp.isActive ? 'فعال' : 'غیرفعال'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.deleteAdminCampaign(camp.id);
                                await Promise.all([loadAllAdminData(), refreshProducts()]);
                                showToast('جشنواره تخفیف حذف شد', 'info');
                              }}
                              className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                              aria-label={`حذف جشنواره ${camp.title}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                          {camp.items.map((item) => (
                            <div
                              key={`${camp.id}-${item.productId}`}
                              className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                            >
                              <span className="font-medium text-slate-800 truncate max-w-[60%]">
                                {item.productTitle || `#${item.productId}`}
                              </span>
                              <div className="text-left tabular-nums">
                                <span className="font-bold text-red-600">
                                  {formatPrice(item.flashPrice, locale)}
                                </span>
                                {item.originalPrice && (
                                  <span className="block text-[10px] text-slate-400 line-through">
                                    {formatPrice(item.originalPrice, locale)}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : section === 'messages' ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900">صندوق پیام‌های مشتریان (/contact)</h2>
              {messages.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">پیامی دریافت نشده است.</p>
              ) : (
                <div className="space-y-3">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`border rounded-xl p-4 space-y-2 ${
                        m.status === 'new' ? 'border-blue-200 bg-blue-50/40' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-slate-900">{m.subject}</div>
                          <div className="text-xs text-slate-500">
                            {m.name} · {m.email}
                            {m.phone ? ` · ${m.phone}` : ''} · {formatDate(m.createdAt, locale)}
                          </div>
                        </div>
                        {m.status === 'new' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.markAdminMessageRead(m.id);
                              await loadAllAdminData();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium inline-flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>علامت‌گذاری خوانده‌شده</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">خوانده‌شده</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed">{m.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : section === 'orders' ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900">مدیریت تمامی سفارش‌ها</h2>
                {orders.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        'avatech-orders.csv',
                        ['OrderNumber', 'Customer', 'Phone', 'City', 'DeliveryMethod', 'ShippingCost', 'TotalAmount', 'Status', 'TrackingCode', 'CreatedAt'],
                        orders.map((o) => [
                          o.orderNumber,
                          o.customerName,
                          o.customerPhone,
                          o.shippingCity,
                          o.deliveryMethod,
                          o.shippingCost,
                          o.totalAmount,
                          o.status,
                          o.trackingCode || '',
                          o.createdAt,
                        ])
                      )
                    }
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50"
                  >
                    <Download className="w-4 h-4" />
                    <span>خروجی CSV سفارش‌ها</span>
                  </button>
                )}
              </div>

              {orders.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">سفارشی ثبت نشده است.</p>
              ) : (
                <div className="space-y-3">
                  {orders.map((order) => (
                    <div
                      key={order.id}
                      className="border border-slate-200 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-sm text-slate-900">
                              {order.orderNumber}
                            </span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              {order.deliveryMethod === 'in_person' ? 'خرید حضوری' : order.shippingCity}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500">
                            {order.customerName} ({order.customerPhone}) · ارسال:{' '}
                            {order.shippingCost === 0
                              ? 'رایگان'
                              : formatPrice(order.shippingCost, locale)}{' '}
                            · {formatDate(order.createdAt, locale)}
                          </div>
                          <div className="text-xs text-slate-700">
                            {order.items.map((i) => `${i.productTitle} (×${i.quantity})`).join('، ')}
                          </div>
                          {order.couponCode && (
                            <div className="text-xs text-emerald-700 font-medium">
                              کد تخفیف: {order.couponCode} (-{formatPrice(order.discountAmount, locale)})
                            </div>
                          )}
                        </div>

                        <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                          {formatPrice(order.totalAmount, locale)}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-1.5 flex-1 min-w-[210px] max-w-sm">
                          <input
                            type="text"
                            dir="ltr"
                            value={orderTrackingDrafts[order.id] ?? ''}
                            onChange={(e) =>
                              setOrderTrackingDrafts((prev) => ({
                                ...prev,
                                [order.id]: e.target.value,
                              }))
                            }
                            placeholder="کد رهگیری مرسوله (TRK-...)"
                            className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveOrderTracking(order)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 inline-flex items-center gap-1"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>ذخیره</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`وضعیت سفارش ${order.orderNumber}`}
                            value={order.status}
                            onChange={(e) =>
                              void handleOrderStatusChange(order.id, e.target.value as OrderStatus)
                            }
                            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white font-semibold"
                          >
                            {(
                              [
                                'pending',
                                'processing',
                                'packed',
                                'shipped',
                                'delivered',
                                'cancelled',
                              ] as OrderStatus[]
                            ).map((st) => (
                              <option key={st} value={st}>
                                {ORDER_STATUS_LABELS[st]}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => setInvoiceOrder(order)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>چاپ فاکتور</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : section === 'users' ? (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">مدیریت کاربران و سطوح دسترسی</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    تعریف انباردار، تغییر نقش، مسدودسازی حساب و بازنشانی رمز عبور کاربران
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setUserModalOpen(true)}
                  className="px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-blue-700 whitespace-nowrap"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>کاربر / انباردار جدید</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 font-semibold">نام</th>
                      <th className="py-3 px-4 font-semibold">نام کاربری / ایمیل</th>
                      <th className="py-3 px-4 font-semibold">نقش فعلی</th>
                      <th className="py-3 px-4 font-semibold">وضعیت</th>
                      <th className="py-3 px-4 font-semibold">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="py-3 px-4 font-semibold text-slate-900">{u.fullName}</td>
                        <td className="py-3 px-4 text-xs text-slate-600 font-mono">
                          {u.username} · {u.email}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            aria-label={`نقش کاربر ${u.username}`}
                            disabled={u.id === currentUser?.id}
                            value={u.role}
                            onChange={(e) =>
                              void handleUpdateUserRole(u.id, e.target.value as UserRole)
                            }
                            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white disabled:opacity-60"
                          >
                            <option value="customer">{ROLE_LABELS.customer}</option>
                            <option value="warehouse_keeper">{ROLE_LABELS.warehouse_keeper}</option>
                            <option value="admin">{ROLE_LABELS.admin}</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span
                            className={
                              u.isActive ? 'text-emerald-700 font-semibold' : 'text-red-600'
                            }
                          >
                            {u.isActive ? 'فعال' : 'مسدود'}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setResetPwUser(u);
                                setResetPwValue('');
                              }}
                              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 hover:bg-slate-50 inline-flex items-center gap-1"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>تغییر رمز</span>
                            </button>
                            <button
                              type="button"
                              disabled={u.id === currentUser?.id}
                              onClick={() => void handleToggleUserActive(u)}
                              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                            >
                              {u.isActive ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : section === 'reviews' ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-slate-900">مدیریت دیدگاه‌ها و امتیازها</h2>
              {reviews.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">هنوز نظری ثبت نشده است.</p>
              ) : (
                <div className="space-y-3">
                  {reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="border border-slate-200 rounded-xl p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-slate-900">
                            {rev.productTitle} —{' '}
                            <span className="font-normal text-slate-600">{rev.authorName}</span>
                          </div>
                          <div className="text-xs text-slate-500">
                            {formatDate(rev.createdAt, locale)}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <StarRatingDisplay rating={rev.rating} locale={locale} />
                          <button
                            type="button"
                            onClick={() => void handleToggleReviewApproval(rev)}
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 inline-flex items-center gap-1"
                          >
                            {rev.isApproved ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>مخفی کردن</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5" />
                                <span>انتشار</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteReview(rev)}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg border border-red-200"
                            aria-label="حذف نظر"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-slate-700">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : section === 'logs' ? (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900">گزارش جامع تغییرات موجودی</h2>
                {logs.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        'avatech-inventory-logs.csv',
                        ['Date', 'Product', 'SKU', 'Actor', 'Delta', 'NewStock', 'Reason'],
                        logs.map((l) => [
                          l.createdAt,
                          l.productTitle,
                          l.productSku,
                          l.actorName,
                          l.delta,
                          l.newStock,
                          l.reason,
                        ])
                      )
                    }
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50"
                  >
                    <Download className="w-4 h-4" />
                    <span>خروجی CSV گزارش انبار</span>
                  </button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 font-semibold">تاریخ</th>
                      <th className="py-3 px-4 font-semibold">محصول</th>
                      <th className="py-3 px-4 font-semibold">انجام‌دهنده</th>
                      <th className="py-3 px-4 font-semibold">تغییر</th>
                      <th className="py-3 px-4 font-semibold">موجودی جدید</th>
                      <th className="py-3 px-4 font-semibold">علت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((l) => (
                      <tr key={l.id}>
                        <td className="py-3 px-4 text-xs text-slate-500">
                          {formatDate(l.createdAt, locale)}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-slate-900">
                          {l.productTitle}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {l.actorName} ({ROLE_LABELS[l.actorRole]})
                        </td>
                        <td
                          className={`py-3 px-4 font-mono text-xs font-bold ${
                            l.delta >= 0 ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {l.delta >= 0 ? `+${l.delta}` : l.delta}
                        </td>
                        <td className="py-3 px-4 text-xs tabular-nums">
                          {formatNumber(l.newStock, locale)}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">{l.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            storeConfig && (
              <form
                onSubmit={handleSaveSettings}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
              >
                <div>
                  <h2 className="text-lg font-bold text-slate-900">تنظیمات کل فروشگاه و زبان‌ها</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    مدیریت نام برند، پیام اطلاع‌رسانی، هزینه ارسال و آماده‌سازی چندزبانه
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      نام فروشگاه
                    </label>
                    <input
                      type="text"
                      value={storeConfig.storeName}
                      onChange={(e) =>
                        setStoreConfig({ ...storeConfig, storeName: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      سقف ارسال رایگان (تومان)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={storeConfig.freeShippingThreshold}
                      onChange={(e) =>
                        setStoreConfig({
                          ...storeConfig,
                          freeShippingThreshold: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                    />
                    <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                      اگر جمع سبد خرید پس از تخفیف به این مبلغ برسد، هزینه ارسال صفر می‌شود؛ برای
                      مشهد و نیشابور زیر این سقف ۵۰٪ تخفیف ارسال اعمال می‌شود و در خرید حضوری همیشه
                      رایگان است.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    متن نوار اطلاع‌رسانی بالای سایت
                  </label>
                  <input
                    type="text"
                    value={storeConfig.announcementText}
                    onChange={(e) =>
                      setStoreConfig({ ...storeConfig, announcementText: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      هزینه ارسال عادی (تومان)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={storeConfig.shippingFee}
                      onChange={(e) =>
                        setStoreConfig({ ...storeConfig, shippingFee: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <label className="flex items-center gap-2.5 pt-5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={storeConfig.allowRegistration}
                      onChange={(e) =>
                        setStoreConfig({ ...storeConfig, allowRegistration: e.target.checked })
                      }
                      className="w-4 h-4 accent-blue-700"
                    />
                    <span className="text-sm font-medium text-slate-800">
                      امکان ثبت‌نام کاربران جدید فعال باشد
                    </span>
                  </label>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <span className="block text-xs font-semibold text-slate-700">
                    زبان‌های فعال فروشگاه (فارسی پیش‌فرض + آماده توسعه برای دو زبان دیگر)
                  </span>
                  <div className="flex flex-wrap gap-3">
                    {(['fa', 'en', 'ar'] as LocaleCode[]).map((code) => (
                      <label
                        key={code}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          disabled={code === 'fa'}
                          checked={storeConfig.enabledLocales.includes(code)}
                          onChange={() => toggleLocaleEnabled(code)}
                          className="w-4 h-4 accent-blue-700"
                        />
                        <span>{SUPPORTED_LOCALES[code].label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-blue-700"
                >
                  ذخیره تنظیمات فروشگاه
                </button>
              </form>
            )
          )}
        </section>
      </div>

      {/* Product Create / Edit Modal with Auto-SKU, Controlled Taxonomy Lists, & >=2 Images Upload */}
      {productModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60"
          role="dialog"
          aria-modal="true"
          aria-label="فرم محصول"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">
                {editingProduct ? 'ویرایش محصول' : 'افزودن محصول جدید'}
              </h2>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
                aria-label="بستن فرم محصول"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-5">
              {/* Category, Brand, & Auto-Generated SKU */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="prod-cat" className="block text-xs font-semibold text-slate-700 mb-1">
                    دسته‌بندی (از لیست استاندارد)
                  </label>
                  <select
                    id="prod-cat"
                    value={prodCategory}
                    onChange={(e) => setProdCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {taxonomyCategories
                      .filter((c) => c.isActive || c.slug === prodCategory)
                      .map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.name} ({c.skuPrefix})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="prod-brand" className="block text-xs font-semibold text-slate-700 mb-1">
                    برند (از لیست استاندارد)
                  </label>
                  <select
                    id="prod-brand"
                    required
                    value={prodBrand}
                    onChange={(e) => setProdBrand(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {taxonomyBrands
                      .filter((b) => b.isActive || b.name === prodBrand)
                      .map((b) => (
                        <option key={b.slug} value={b.name}>
                          {b.name} ({b.skuCode})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="prod-sku" className="block text-xs font-semibold text-slate-700">
                      کد کالا (SKU)
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] text-blue-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoSku}
                        onChange={(e) => setAutoSku(e.target.checked)}
                        className="w-3.5 h-3.5 accent-blue-700"
                      />
                      <span>ساخت خودکار</span>
                    </label>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      id="prod-sku"
                      type="text"
                      required
                      dir="ltr"
                      readOnly={autoSku}
                      value={prodSku}
                      onChange={(e) => setProdSku(e.target.value.toUpperCase())}
                      placeholder="LAP-ASU-16G-1TB"
                      className={`w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono ${
                        autoSku ? 'bg-slate-50 text-slate-700' : 'bg-white'
                      }`}
                    />
                    {!autoSku && (
                      <button
                        type="button"
                        onClick={() => setAutoSku(true)}
                        title="ساخت خودکار از مشخصات"
                        className="px-2.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-title" className="block text-xs font-semibold text-slate-700 mb-1">
                    عنوان محصول
                  </label>
                  <input
                    id="prod-title"
                    type="text"
                    required
                    value={prodTitle}
                    onChange={(e) => setProdTitle(e.target.value)}
                    placeholder="مثلاً: لپ‌تاپ ایسوس Vivobook Pro 15"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="prod-sub" className="block text-xs font-semibold text-slate-700 mb-1">
                    زیرعنوان کوتاه
                  </label>
                  <input
                    id="prod-sub"
                    type="text"
                    value={prodSubtitle}
                    onChange={(e) => setProdSubtitle(e.target.value)}
                    placeholder="خلاصه کلیدی‌ترین ویژگی‌ها"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {/* Standardized Hardware Specs Selectors */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    مشخصات فنی استاندارد (برای دقت فیلترها و ساخت خودکار SKU)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    موارد جدید از تب «دسته، برند و ویژگی‌ها» قابل افزودن است
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">پردازنده (CPU)</label>
                    <select
                      value={prodProcessor}
                      onChange={(e) => setProdProcessor(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">انتخاب نشده</option>
                      {buildSelectOptions('processor', prodProcessor).map((val) => (
                        <option key={val} value={val}>
                          {val}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">حافظه رم (RAM)</label>
                    <select
                      value={prodRam}
                      onChange={(e) => setProdRam(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">انتخاب نشده</option>
                      {buildSelectOptions('ram', prodRam).map((val) => (
                        <option key={val} value={val}>
                          {val}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">حافظه داخلی</label>
                    <select
                      value={prodStorage}
                      onChange={(e) => setProdStorage(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">انتخاب نشده</option>
                      {buildSelectOptions('storage', prodStorage).map((val) => (
                        <option key={val} value={val}>
                          {val}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">نمایشگر</label>
                    <select
                      value={prodDisplay}
                      onChange={(e) => setProdDisplay(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">انتخاب نشده</option>
                      {buildSelectOptions('display', prodDisplay).map((val) => (
                        <option key={val} value={val}>
                          {val}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">گرافیک (GPU)</label>
                    <select
                      value={prodGpu}
                      onChange={(e) => setProdGpu(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">انتخاب نشده</option>
                      {buildSelectOptions('gpu', prodGpu).map((val) => (
                        <option key={val} value={val}>
                          {val}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">گارانتی</label>
                    <input
                      type="text"
                      value={prodWarranty}
                      onChange={(e) => setProdWarranty(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Price, Stock, Shelf Code */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">قیمت (تومان)</label>
                  <input
                    type="number"
                    min={1000}
                    required
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">قیمت با تخفیف</label>
                  <input
                    type="number"
                    min={0}
                    value={prodDiscountPrice}
                    onChange={(e) => setProdDiscountPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">موجودی</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={prodStock}
                    onChange={(e) => setProdStock(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    کد قفسه انبار (جایگاه فیزیکی)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={prodLocation}
                    onChange={(e) => setProdLocation(e.target.value)}
                    placeholder="A-01"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              {/* Multi-Image Manager (>= 2 images required, supports File Upload + Studio Presets + URL) */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      گالری تصاویر محصول ({formatNumber(prodImages.length, locale)} تصویر انتخاب‌شده)
                    </div>
                    <p className="text-[11px] text-slate-500">
                      حداقل ۲ تصویر الزامی است (تصویر اول: تصویر اصلی · تصویر دوم: نمای هاور و گالری)
                    </p>
                  </div>
                  <label className="px-3 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 cursor-pointer inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImage ? 'در حال آپلود...' : 'آپلود عکس از سیستم'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingImage}
                      onChange={handleUploadFile}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Image Previews */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {prodImages.map((imgUrl, idx) => (
                    <div
                      key={`${imgUrl}-${idx}`}
                      className={`border rounded-lg overflow-hidden bg-slate-50 ${
                        idx === 0 ? 'border-blue-600 ring-1 ring-blue-600/30' : 'border-slate-200'
                      }`}
                    >
                      <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                        <img
                          src={imgUrl}
                          alt={`تصویر ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-1.5 flex items-center justify-between gap-1 text-[11px]">
                        <span className="font-semibold text-slate-700 truncate">
                          {idx === 0 ? 'اصلی' : `نمای ${idx + 1}`}
                        </span>
                        <div className="flex items-center gap-1">
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => handleMakePrimaryImage(idx)}
                              title="انتخاب به‌عنوان تصویر اصلی"
                              className="p-1 text-slate-500 hover:text-blue-700"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(idx)}
                            title="حذف تصویر"
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add from Studio Presets or Custom URL */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div className="flex gap-1.5">
                    <select
                      aria-label="تصاویر آماده استودیو"
                      value={studioPick}
                      onChange={(e) => setStudioPick(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      {STUDIO_IMAGES.map((img) => (
                        <option key={img.url} value={img.url}>
                          {img.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddStudioImage}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>افزودن آماده</span>
                    </button>
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="url"
                      dir="ltr"
                      value={customImageUrl}
                      onChange={(e) => setCustomImageUrl(e.target.value)}
                      placeholder="https://... لینک مستقیم عکس"
                      className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomImageUrl}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                    >
                      افزودن لینک
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">توضیحات کامل</label>
                <textarea
                  rows={3}
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex flex-wrap gap-6">
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodFeatured}
                    onChange={(e) => setProdFeatured(e.target.checked)}
                    className="w-4 h-4 accent-blue-700"
                  />
                  <span>نمایش در محصولات ویژه صفحه اصلی</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodActive}
                    onChange={(e) => setProdActive(e.target.checked)}
                    className="w-4 h-4 accent-blue-700"
                  />
                  <span>فعال در فروشگاه</span>
                </label>
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-5 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700"
                >
                  {editingProduct ? 'ذخیره تغییرات محصول' : 'ثبت محصول جدید'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Staff / User Modal */}
      {userModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60"
          role="dialog"
          aria-modal="true"
          aria-label="ایجاد کاربر یا انباردار"
        >
          <form
            onSubmit={handleCreateUser}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">تعریف کاربر یا انباردار جدید</h2>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
                aria-label="بستن فرم"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label htmlFor="adm-new-fullname" className="block text-xs font-semibold text-slate-700 mb-1">
                نام و نام خانوادگی
              </label>
              <input
                id="adm-new-fullname"
                type="text"
                required
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="adm-new-username" className="block text-xs font-semibold text-slate-700 mb-1">
                  نام کاربری
                </label>
                <input
                  id="adm-new-username"
                  type="text"
                  required
                  dir="ltr"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="adm-new-role" className="block text-xs font-semibold text-slate-700 mb-1">
                  نقش کاربری
                </label>
                <select
                  id="adm-new-role"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="warehouse_keeper">{ROLE_LABELS.warehouse_keeper}</option>
                  <option value="customer">{ROLE_LABELS.customer}</option>
                  <option value="admin">{ROLE_LABELS.admin}</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="adm-new-email" className="block text-xs font-semibold text-slate-700 mb-1">
                ایمیل
              </label>
              <input
                id="adm-new-email"
                type="email"
                required
                dir="ltr"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="adm-new-password" className="block text-xs font-semibold text-slate-700 mb-1">
                رمز عبور (حداقل ۸ کاراکتر + حروف کوچک و بزرگ + عدد)
              </label>
              <input
                id="adm-new-password"
                type="password"
                required
                dir="ltr"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700"
                >
                  ایجاد حساب کاربری
                </button>
              </div>
            </form>
          </div>
        )}

      {/* Admin Reset Password Modal */}
      {resetPwUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60"
          role="dialog"
          aria-modal="true"
          aria-label="بازنشانی رمز عبور کاربر"
        >
          <form
            onSubmit={handleResetUserPassword}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">
                بازنشانی رمز عبور ({resetPwUser.username})
              </h2>
              <button
                type="button"
                onClick={() => setResetPwUser(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
                aria-label="بستن فرم"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label htmlFor="adm-reset-pw" className="block text-xs font-semibold text-slate-700 mb-1">
                رمز عبور جدید (حداقل ۸ کاراکتر + حروف بزرگ و کوچک + عدد)
              </label>
              <input
                id="adm-reset-pw"
                type="password"
                required
                dir="ltr"
                value={resetPwValue}
                onChange={(e) => setResetPwValue(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetPwUser(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={resettingPw}
                className="flex-1 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
              >
                {resettingPw ? 'در حال ذخیره...' : 'ثبت رمز عبور جدید'}
              </button>
            </div>
          </form>
        </div>
      )}

      {invoiceOrder && (
        <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />
      )}
    </main>
  );
};
