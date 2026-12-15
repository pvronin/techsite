'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '../services/api';
import { DEFAULT_STORE_SETTINGS } from '../shared/catalog';
import { SUPPORTED_LOCALES, TRANSLATIONS, type TranslationDict } from '../shared/i18n';
import { type AppRoute, parseUrlToRoute, routeToPath } from '../shared/routing';
import type {
  BrandItem,
  CartItem,
  CategoryItem,
  FlashCampaign,
  HeroBanner,
  LocaleCode,
  Product,
  SpecOption,
  StockAlert,
  StoreSettings,
  StorefrontFacets,
  SupportTicket,
  UserAddress,
  UserProfile,
} from '../shared/types';

interface StoreContextValue {
  user: UserProfile | null;
  authLoading: boolean;
  hasAdmin: boolean;
  products: Product[];
  campaigns: FlashCampaign[];
  banners: HeroBanner[];
  categories: CategoryItem[];
  brandsList: BrandItem[];
  specOptions: SpecOption[];
  facets: StorefrontFacets;
  productsLoading: boolean;
  bookmarkIds: number[];
  addresses: UserAddress[];
  stockAlerts: StockAlert[];
  supportTickets: SupportTicket[];
  unreadSupportCount: number;
  compareIds: number[];
  cart: CartItem[];
  settings: StoreSettings;
  locale: LocaleCode;
  t: TranslationDict;
  route: AppRoute;
  authModalOpen: boolean;
  authModalTab: 'login' | 'register' | 'bootstrap';
  cartOpen: boolean;
  toastMessage: { id: number; text: string; type: 'success' | 'error' | 'info' } | null;
  setLocale: (loc: LocaleCode) => void;
  navigate: (next: AppRoute) => void;
  openAuthModal: (tab?: 'login' | 'register' | 'bootstrap') => void;
  closeAuthModal: () => void;
  setCartOpen: (open: boolean) => void;
  showToast: (text: string, type?: 'success' | 'error' | 'info') => void;
  refreshProducts: () => Promise<void>;
  refreshBanners: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  refreshAddresses: () => Promise<void>;
  setAddressesLocal: (next: UserAddress[]) => void;
  refreshAlerts: () => Promise<void>;
  refreshSupportTickets: () => Promise<void>;
  markSupportRead: () => Promise<void>;
  toggleStockAlert: (productId: number) => Promise<void>;
  markAlertsRead: (alertId?: number) => Promise<void>;
  setAuthenticatedUser: (user: UserProfile | null) => Promise<void>;
  updateUserLocal: (user: UserProfile) => void;
  logout: (options?: { redirect?: boolean }) => Promise<void>;
  toggleBookmark: (productId: number) => Promise<void>;
  toggleCompare: (productId: number) => void;
  setCompareSlot: (slotIndex: 0 | 1, productId: number | null) => void;
  clearCompare: () => void;
  addToCart: (product: Product, qty?: number) => void;
  updateCartQuantity: (productId: number, qty: number) => void;
  removeFromCart: (productId: number) => void;
  clearCart: () => void;
}

type CatalogStoreValue = Pick<
  StoreContextValue,
  'products' | 'campaigns' | 'banners' | 'productsLoading' | 'refreshProducts' | 'refreshBanners'
>;
type TaxonomyStoreValue = Pick<
  StoreContextValue,
  'categories' | 'brandsList' | 'specOptions' | 'facets'
>;
type AuthStoreValue = Pick<
  StoreContextValue,
  | 'user'
  | 'authLoading'
  | 'hasAdmin'
  | 'bookmarkIds'
  | 'addresses'
  | 'stockAlerts'
  | 'supportTickets'
  | 'unreadSupportCount'
  | 'refreshAuth'
  | 'refreshAddresses'
  | 'setAddressesLocal'
  | 'refreshAlerts'
  | 'refreshSupportTickets'
  | 'markSupportRead'
  | 'toggleStockAlert'
  | 'markAlertsRead'
  | 'setAuthenticatedUser'
  | 'updateUserLocal'
  | 'logout'
  | 'toggleBookmark'
>;
type CartStoreValue = Pick<
  StoreContextValue,
  | 'compareIds'
  | 'cart'
  | 'cartOpen'
  | 'setCartOpen'
  | 'toggleCompare'
  | 'setCompareSlot'
  | 'clearCompare'
  | 'addToCart'
  | 'updateCartQuantity'
  | 'removeFromCart'
  | 'clearCart'
>;
type UiStoreValue = Pick<
  StoreContextValue,
  | 'settings'
  | 'locale'
  | 't'
  | 'route'
  | 'authModalOpen'
  | 'authModalTab'
  | 'toastMessage'
  | 'setLocale'
  | 'navigate'
  | 'refreshSettings'
  | 'openAuthModal'
  | 'closeAuthModal'
  | 'showToast'
>;

const CatalogContext = createContext<CatalogStoreValue | null>(null);
const TaxonomyContext = createContext<TaxonomyStoreValue | null>(null);
const AuthContext = createContext<AuthStoreValue | null>(null);
const CartContext = createContext<CartStoreValue | null>(null);
const UiContext = createContext<UiStoreValue | null>(null);

function useRequiredContext<T>(context: React.Context<T | null>, hookName: string): T {
  const value = useContext(context);
  if (!value) throw new Error(`${hookName} must be used inside StoreProvider`);
  return value;
}

export function useCatalogStore(): CatalogStoreValue {
  return useRequiredContext(CatalogContext, 'useCatalogStore');
}

export function useTaxonomyStore(): TaxonomyStoreValue {
  return useRequiredContext(TaxonomyContext, 'useTaxonomyStore');
}

export function useAuthStore(): AuthStoreValue {
  return useRequiredContext(AuthContext, 'useAuthStore');
}

export function useCartStore(): CartStoreValue {
  return useRequiredContext(CartContext, 'useCartStore');
}

export function useUiStore(): UiStoreValue {
  return useRequiredContext(UiContext, 'useUiStore');
}

const CART_STORAGE_KEY = 'avatech_cart_v1';
const LOCALE_STORAGE_KEY = 'avatech_locale_v1';
const COMPARE_STORAGE_KEY = 'avatech_compare_v1';

export interface StoreBootstrapProps {
  settings: StoreSettings;
  categories: CategoryItem[];
  brandsList: BrandItem[];
  specOptions: SpecOption[];
  facets: StorefrontFacets;
  campaigns: FlashCampaign[];
  banners: HeroBanner[];
  hasAdmin?: boolean;
}

export const StoreProvider: React.FC<{
  children: React.ReactNode;
  initialBootstrap?: StoreBootstrapProps;
}> = ({ children, initialBootstrap }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [hasAdmin, setHasAdmin] = useState<boolean>(initialBootstrap?.hasAdmin ?? true);
  const [products, setProducts] = useState<Product[]>([]);
  const [campaigns, setCampaigns] = useState<FlashCampaign[]>(initialBootstrap?.campaigns || []);
  const [banners, setBanners] = useState<HeroBanner[]>(initialBootstrap?.banners || []);
  const [categories, setCategories] = useState<CategoryItem[]>(initialBootstrap?.categories || []);
  const [brandsList, setBrandsList] = useState<BrandItem[]>(initialBootstrap?.brandsList || []);
  const [specOptions, setSpecOptions] = useState<SpecOption[]>(initialBootstrap?.specOptions || []);
  const [facets, setFacets] = useState<StorefrontFacets>(
    initialBootstrap?.facets || { brands: [], ramOptions: [], storageOptions: [], osOptions: [] }
  );
  const [productsLoading, setProductsLoading] = useState(false);
  const [bookmarkIds, setBookmarkIds] = useState<number[]>([]);
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [stockAlerts, setStockAlerts] = useState<StockAlert[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(
    initialBootstrap?.settings || DEFAULT_STORE_SETTINGS
  );

  const [locale, setLocaleState] = useState<LocaleCode>(
    initialBootstrap?.settings.defaultLocale || 'fa'
  );
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [storageHydrated, setStorageHydrated] = useState(false);

  const router = useRouter();
  const pathname = usePathname() || '/';
  const route = useMemo<AppRoute>(() => parseUrlToRoute(pathname), [pathname]);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register' | 'bootstrap'>('login');
  const [cartOpen, setCartOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<{
    id: number;
    text: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);

  useEffect(() => {
    try {
      const savedLocale = localStorage.getItem(LOCALE_STORAGE_KEY);
      if (savedLocale === 'fa' || savedLocale === 'en' || savedLocale === 'ar') {
        setLocaleState(savedLocale);
      }
      const savedCompare = localStorage.getItem(COMPARE_STORAGE_KEY);
      if (savedCompare) {
        const parsed = JSON.parse(savedCompare);
        if (Array.isArray(parsed)) {
          setCompareIds(parsed.filter((x) => Number.isInteger(x)).slice(0, 2));
        }
      }
      const savedCart = localStorage.getItem(CART_STORAGE_KEY);
      if (savedCart) {
        const parsed = JSON.parse(savedCart);
        if (Array.isArray(parsed)) setCart(parsed);
      }
    } catch {
      // ignore storage errors
    } finally {
      setStorageHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!storageHydrated) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart, storageHydrated]);

  useEffect(() => {
    if (!storageHydrated) return;
    try {
      localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(compareIds));
    } catch {
      // ignore
    }
  }, [compareIds, storageHydrated]);

  useEffect(() => {
    const meta = SUPPORTED_LOCALES[locale] || SUPPORTED_LOCALES.fa;
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
    if (!storageHydrated) return;
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // ignore
    }
  }, [locale, storageHydrated]);

  const showToast = useCallback((text: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToastMessage({ id: Date.now(), text, type });
  }, []);

  const localeRef = useRef<LocaleCode>(locale);
  useEffect(() => {
    localeRef.current = locale;
  }, [locale]);

  const showToastRef = useRef(showToast);
  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3800);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const refreshProducts = useCallback(async () => {
    setProductsLoading(true);
    try {
      const data = await api.getProducts({ page: 1, pageSize: 48 });
      setProducts(data.products);
      setCampaigns(data.campaigns || []);
      setCategories(data.categories || []);
      setBrandsList(data.brandsList || []);
      setSpecOptions(data.specOptions || []);
      setFacets(data.facets);
      router.refresh();
    } catch {
      showToastRef.current(
        TRANSLATIONS[localeRef.current]?.loading || 'خطا در بارگذاری لیست محصولات',
        'error'
      );
    } finally {
      setProductsLoading(false);
    }
  }, [router]);

  const refreshBanners = useCallback(async () => {
    try {
      const data = await api.getBanners();
      setBanners(data.banners || []);
      router.refresh();
    } catch {
      // keep current banners
    }
  }, [router]);

  const refreshSettings = useCallback(async () => {
    try {
      const data = await api.getSettings();
      setSettings(data.settings);
      setLocaleState((curr) => {
        if (data.settings.enabledLocales.includes(curr)) return curr;
        return data.settings.defaultLocale || 'fa';
      });
      router.refresh();
    } catch {
      // keep defaults
    }
  }, [router]);

  const loadUserExtras = useCallback(async (u: UserProfile | null) => {
    if (!u) {
      setBookmarkIds([]);
      setAddresses([]);
      setStockAlerts([]);
      setSupportTickets([]);
      return;
    }
    try {
      const [bmRes, addrRes, alertRes, supportRes] = await Promise.all([
        api.getBookmarks().catch(() => ({ productIds: [] })),
        api.getAddresses().catch(() => ({ addresses: [] })),
        api.getMyAlerts().catch(() => ({ alerts: [] })),
        api.getMySupportTickets().catch(() => ({ tickets: [] })),
      ]);
      setBookmarkIds(bmRes.productIds);
      setAddresses(addrRes.addresses);
      setStockAlerts(alertRes.alerts);
      setSupportTickets(supportRes.tickets);
      const unreadRestocked = alertRes.alerts.filter((a) => a.status === 'notified' && !a.isRead);
      if (unreadRestocked.length > 0) {
        showToastRef.current(
          localeRef.current === 'en'
            ? `${unreadRestocked.length} requested item(s) are back in stock!`
            : `${unreadRestocked.length} کالای درخواستی شما دوباره موجود شد!`,
          'success'
        );
      }
    } catch {
      setBookmarkIds([]);
      setAddresses([]);
      setStockAlerts([]);
      setSupportTickets([]);
    }
  }, []);

  const refreshAddresses = useCallback(async () => {
    if (!user) {
      setAddresses([]);
      return;
    }
    try {
      const res = await api.getAddresses();
      setAddresses(res.addresses);
    } catch {
      // ignore
    }
  }, [user]);

  const setAddressesLocal = useCallback((next: UserAddress[]) => {
    setAddresses(next);
  }, []);

  const refreshAlerts = useCallback(async () => {
    if (!user) {
      setStockAlerts([]);
      return;
    }
    try {
      const res = await api.getMyAlerts();
      setStockAlerts(res.alerts);
    } catch {
      // ignore
    }
  }, [user]);

  const refreshSupportTickets = useCallback(async () => {
    if (!user) {
      setSupportTickets([]);
      return;
    }
    try {
      const res = await api.getMySupportTickets();
      setSupportTickets(res.tickets);
    } catch {
      // ignore
    }
  }, [user]);

  const markSupportRead = useCallback(async () => {
    if (!user) return;
    try {
      await api.markSupportRepliesRead();
      setSupportTickets((prev) => prev.map((tk) => ({ ...tk, userHasUnreadReply: false })));
    } catch {
      // ignore
    }
  }, [user]);

  const refreshAuth = useCallback(async () => {
    setAuthLoading(true);
    try {
      const [meRes, bootRes] = await Promise.all([
        api.getMe().catch(() => ({ user: null })),
        api.getBootstrapStatus().catch(() => null),
      ]);
      setUser(meRes.user);
      if (bootRes) {
        setHasAdmin(bootRes.hasAdmin);
      }
      await loadUserExtras(meRes.user);
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, [loadUserExtras]);

  useEffect(() => {
    void refreshAuth();
    if (!initialBootstrap) {
      void refreshBanners();
      void refreshSettings();
    }
  }, [refreshAuth, refreshBanners, refreshSettings, initialBootstrap]);

  const setAuthenticatedUser = useCallback(
    async (nextUser: UserProfile | null) => {
      setUser(nextUser);
      const bootRes = await api.getBootstrapStatus().catch(() => ({ hasAdmin: true }));
      setHasAdmin(bootRes.hasAdmin);
      await loadUserExtras(nextUser);
    },
    [loadUserExtras]
  );

  const updateUserLocal = useCallback((nextUser: UserProfile) => {
    setUser(nextUser);
  }, []);

  const navigate = useCallback(
    (next: AppRoute) => {
      const nextPath = routeToPath(next);
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (currentFull !== nextPath) {
        router.push(nextPath);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [router]
  );

  const logout = useCallback(
    async (options?: { redirect?: boolean }) => {
      try {
        await api.logout();
      } finally {
        setUser(null);
        setBookmarkIds([]);
        setAddresses([]);
        setStockAlerts([]);
        setSupportTickets([]);
        if (options?.redirect !== false) {
          navigate({ view: 'home' });
        }
        showToast(
          locale === 'en' ? 'Signed out successfully' : 'از حساب کاربری خود خارج شدید',
          'info'
        );
      }
    },
    [navigate, showToast, locale]
  );

  const toggleBookmark = useCallback(
    async (productId: number) => {
      if (!user) {
        setAuthModalTab('login');
        setAuthModalOpen(true);
        showToast(
          locale === 'en'
            ? 'Please sign in to save bookmarks'
            : 'برای افزودن به علاقه‌مندی‌ها ابتدا وارد حساب کاربری شوید',
          'info'
        );
        return;
      }
      const exists = bookmarkIds.includes(productId);
      try {
        const res = exists ? await api.removeBookmark(productId) : await api.addBookmark(productId);
        setBookmarkIds(res.productIds);
        showToast(
          res.bookmarked
            ? locale === 'en'
              ? 'Added to bookmarks'
              : 'محصول به لیست علاقه‌مندی‌ها اضافه شد'
            : locale === 'en'
              ? 'Removed from bookmarks'
              : 'محصول از علاقه‌مندی‌ها حذف شد',
          'success'
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'خطا در ثبت علاقه‌مندی', 'error');
      }
    },
    [user, bookmarkIds, showToast, locale]
  );

  const toggleStockAlert = useCallback(
    async (productId: number) => {
      if (!user) {
        setAuthModalTab('login');
        setAuthModalOpen(true);
        showToast(
          locale === 'en'
            ? 'Sign in to enable back-in-stock notifications'
            : 'برای ثبت اطلاع‌رسانی موجود شدن کالا ابتدا وارد حساب کاربری شوید',
          'info'
        );
        return;
      }
      const isPending = stockAlerts.some(
        (a) => a.productId === productId && a.status === 'pending'
      );
      try {
        const res = isPending
          ? await api.unsubscribeStockAlert(productId)
          : await api.subscribeStockAlert(productId);
        setStockAlerts(res.alerts);
        showToast(
          res.subscribed
            ? locale === 'en'
              ? 'Subscribed! We will alert you here as soon as stock arrives.'
              : 'ثبت شد! به‌محض شارژ موجودی این کالا، در حساب کاربری به شما اطلاع می‌دهیم.'
            : locale === 'en'
              ? 'Back-in-stock alert removed'
              : 'درخواست اطلاع‌رسانی موجودی لغو شد',
          res.subscribed ? 'success' : 'info'
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'خطا در ثبت درخواست اطلاع‌رسانی', 'error');
      }
    },
    [user, stockAlerts, locale, showToast]
  );

  const markAlertsRead = useCallback(async (alertId?: number) => {
    try {
      const res = await api.markAlertsRead(alertId);
      setStockAlerts(res.alerts);
    } catch {
      // ignore
    }
  }, []);

  const toggleCompare = useCallback(
    (productId: number) => {
      setCompareIds((prev) => {
        if (prev.includes(productId)) {
          showToast(
            locale === 'en' ? 'Removed from comparison' : 'محصول از لیست مقایسه حذف شد',
            'info'
          );
          return prev.filter((id) => id !== productId);
        }
        if (prev.length >= 2) {
          showToast(
            locale === 'en'
              ? 'Replaced second item in comparison (2 items ready)'
              : 'محصول دوم مقایسه جایگزین شد (۲ کالا آماده مقایسه)',
            'success'
          );
          return [prev[0], productId];
        }
        showToast(
          locale === 'en'
            ? `Added to comparison (${prev.length + 1}/2)`
            : `به لیست مقایسه اضافه شد (${prev.length + 1} از ۲)`,
          'success'
        );
        return [...prev, productId];
      });
    },
    [showToast, locale]
  );

  const setCompareSlot = useCallback((slotIndex: 0 | 1, productId: number | null) => {
    setCompareIds((prev) => {
      const next: Array<number | null> = [prev[0] ?? null, prev[1] ?? null];
      next[slotIndex] = productId;
      return Array.from(new Set(next.filter((x): x is number => x !== null)));
    });
  }, []);

  const clearCompare = useCallback(() => {
    setCompareIds([]);
  }, []);

  const addToCart = useCallback(
    (product: Product, qty = 1) => {
      if (product.stock <= 0) {
        showToast(
          locale === 'en' ? 'This product is out of stock' : 'این محصول در حال حاضر ناموجود است',
          'error'
        );
        return;
      }
      setCart((prev) => {
        const existing = prev.find((item) => item.product.id === product.id);
        if (existing) {
          const nextQty = Math.min(product.stock, existing.quantity + qty);
          return prev.map((item) =>
            item.product.id === product.id ? { product, quantity: nextQty } : item
          );
        }
        return [...prev, { product, quantity: Math.min(product.stock, Math.max(1, qty)) }];
      });
      showToast(
        locale === 'en'
          ? `"${product.title}" added to cart`
          : `«${product.title}» به سبد خرید اضافه شد`,
        'success'
      );
    },
    [showToast, locale]
  );

  const updateCartQuantity = useCallback((productId: number, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((item) => item.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId
          ? { ...item, quantity: Math.min(item.product.stock, qty) }
          : item
      )
    );
  }, []);

  const removeFromCart = useCallback((productId: number) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const openAuthModal = useCallback(
    (tab?: 'login' | 'register' | 'bootstrap') => {
      setAuthModalTab(tab ?? (!hasAdmin ? 'bootstrap' : 'login'));
      setAuthModalOpen(true);
    },
    [hasAdmin]
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const setLocale = useCallback((loc: LocaleCode) => {
    setLocaleState(loc);
  }, []);

  const unreadSupportCount = supportTickets.filter((tk) => tk.userHasUnreadReply).length;

  const catalogValue = useMemo<CatalogStoreValue>(
    () => ({
      products,
      campaigns,
      banners,
      productsLoading,
      refreshProducts,
      refreshBanners,
    }),
    [products, campaigns, banners, productsLoading, refreshProducts, refreshBanners]
  );

  const taxonomyValue = useMemo<TaxonomyStoreValue>(
    () => ({
      categories,
      brandsList,
      specOptions,
      facets,
    }),
    [categories, brandsList, specOptions, facets]
  );

  const authValue = useMemo<AuthStoreValue>(
    () => ({
      user,
      authLoading,
      hasAdmin,
      bookmarkIds,
      addresses,
      stockAlerts,
      supportTickets,
      unreadSupportCount,
      refreshAuth,
      refreshAddresses,
      setAddressesLocal,
      refreshAlerts,
      refreshSupportTickets,
      markSupportRead,
      toggleStockAlert,
      markAlertsRead,
      setAuthenticatedUser,
      updateUserLocal,
      logout,
      toggleBookmark,
    }),
    [
      user,
      authLoading,
      hasAdmin,
      bookmarkIds,
      addresses,
      stockAlerts,
      supportTickets,
      unreadSupportCount,
      refreshAuth,
      refreshAddresses,
      setAddressesLocal,
      refreshAlerts,
      refreshSupportTickets,
      markSupportRead,
      toggleStockAlert,
      markAlertsRead,
      setAuthenticatedUser,
      updateUserLocal,
      logout,
      toggleBookmark,
    ]
  );

  const cartValue = useMemo<CartStoreValue>(
    () => ({
      compareIds,
      cart,
      cartOpen,
      setCartOpen,
      toggleCompare,
      setCompareSlot,
      clearCompare,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      clearCart,
    }),
    [
      compareIds,
      cart,
      cartOpen,
      setCartOpen,
      toggleCompare,
      setCompareSlot,
      clearCompare,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      clearCart,
    ]
  );

  const uiValue = useMemo<UiStoreValue>(
    () => ({
      settings,
      locale,
      t: TRANSLATIONS[locale] || TRANSLATIONS.fa,
      route,
      authModalOpen,
      authModalTab,
      toastMessage,
      setLocale,
      navigate,
      refreshSettings,
      openAuthModal,
      closeAuthModal,
      showToast,
    }),
    [
      settings,
      locale,
      route,
      authModalOpen,
      authModalTab,
      toastMessage,
      setLocale,
      navigate,
      refreshSettings,
      openAuthModal,
      closeAuthModal,
      showToast,
    ]
  );

  return (
    <UiContext.Provider value={uiValue}>
      <AuthContext.Provider value={authValue}>
        <CatalogContext.Provider value={catalogValue}>
          <TaxonomyContext.Provider value={taxonomyValue}>
            <CartContext.Provider value={cartValue}>{children}</CartContext.Provider>
          </TaxonomyContext.Provider>
        </CatalogContext.Provider>
      </AuthContext.Provider>
    </UiContext.Provider>
  );
};

export function useStore(): StoreContextValue {
  const catalog = useCatalogStore();
  const taxonomy = useTaxonomyStore();
  const auth = useAuthStore();
  const cart = useCartStore();
  const ui = useUiStore();
  return useMemo(
    () => ({ ...catalog, ...taxonomy, ...auth, ...cart, ...ui }),
    [catalog, taxonomy, auth, cart, ui]
  );
}
