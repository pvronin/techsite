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
  syncCartProducts: (liveProducts: Product[], options?: { silent?: boolean }) => void;
}

type CatalogStoreValue = Pick<
  StoreContextValue,
  'products' | 'campaigns' | 'banners' | 'productsLoading' | 'refreshProducts' | 'refreshBanners'
>;
type TaxonomyStoreValue = Pick<
  StoreContextValue,
  'categories' | 'brandsList' | 'specOptions' | 'facets'
>;
type AuthUserStoreValue = Pick<StoreContextValue, 'user' | 'authLoading' | 'hasAdmin'>;
type AuthPreferencesStoreValue = Pick<StoreContextValue, 'bookmarkIds' | 'stockAlerts'>;
type AuthInboxStoreValue = Pick<
  StoreContextValue,
  'addresses' | 'supportTickets' | 'unreadSupportCount'
>;
type AuthActionsValue = Pick<
  StoreContextValue,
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
type AuthStoreValue = AuthUserStoreValue &
  AuthPreferencesStoreValue &
  AuthInboxStoreValue &
  AuthActionsValue;

type CartItemsValue = Pick<StoreContextValue, 'cart' | 'cartOpen'>;
type CartActionsValue = Pick<
  StoreContextValue,
  | 'setCartOpen'
  | 'toggleCompare'
  | 'setCompareSlot'
  | 'clearCompare'
  | 'addToCart'
  | 'updateCartQuantity'
  | 'removeFromCart'
  | 'clearCart'
  | 'syncCartProducts'
>;
type CartStoreValue = { compareIds: number[] } & CartItemsValue & CartActionsValue;

type UiCoreStoreValue = Pick<StoreContextValue, 'settings' | 'locale' | 't' | 'route'>;
type UiAuthModalStateValue = Pick<StoreContextValue, 'authModalOpen' | 'authModalTab'>;
type UiActionsValue = Pick<
  StoreContextValue,
  'setLocale' | 'navigate' | 'refreshSettings' | 'openAuthModal' | 'closeAuthModal' | 'showToast'
>;
type UiStoreValue = UiCoreStoreValue &
  UiAuthModalStateValue & {
    toastMessage: StoreContextValue['toastMessage'];
  } & UiActionsValue;

const CatalogContext = createContext<CatalogStoreValue | null>(null);
const TaxonomyContext = createContext<TaxonomyStoreValue | null>(null);

const AuthUserContext = createContext<AuthUserStoreValue | null>(null);
const AuthPreferencesContext = createContext<AuthPreferencesStoreValue | null>(null);
const AuthInboxContext = createContext<AuthInboxStoreValue | null>(null);
const AuthActionsContext = createContext<AuthActionsValue | null>(null);

const CartItemsContext = createContext<CartItemsValue | null>(null);
const CompareIdsContext = createContext<number[] | null>(null);
const CartActionsContext = createContext<CartActionsValue | null>(null);

const UiCoreContext = createContext<UiCoreStoreValue | null>(null);
const UiToastContext = createContext<StoreContextValue['toastMessage'] | undefined>(undefined);
const UiAuthModalContext = createContext<UiAuthModalStateValue | null>(null);
const UiActionsContext = createContext<UiActionsValue | null>(null);

function useRequiredContext<T>(context: React.Context<T | null>, hookName: string): T {
  const value = useContext(context);
  if (value === null) throw new Error(`${hookName} must be used inside StoreProvider`);
  return value;
}

export function useCatalogStore(): CatalogStoreValue {
  return useRequiredContext(CatalogContext, 'useCatalogStore');
}

export function useTaxonomyStore(): TaxonomyStoreValue {
  return useRequiredContext(TaxonomyContext, 'useTaxonomyStore');
}

export function useAuthUserStore(): AuthUserStoreValue {
  return useRequiredContext(AuthUserContext, 'useAuthUserStore');
}

export function useAuthPreferencesStore(): AuthPreferencesStoreValue {
  return useRequiredContext(AuthPreferencesContext, 'useAuthPreferencesStore');
}

export function useAuthInboxStore(): AuthInboxStoreValue {
  return useRequiredContext(AuthInboxContext, 'useAuthInboxStore');
}

export function useAuthActions(): AuthActionsValue {
  return useRequiredContext(AuthActionsContext, 'useAuthActions');
}

export function useAuthStore(): AuthStoreValue {
  const userState = useAuthUserStore();
  const prefs = useAuthPreferencesStore();
  const inbox = useAuthInboxStore();
  const actions = useAuthActions();
  return useMemo(
    () => ({ ...userState, ...prefs, ...inbox, ...actions }),
    [userState, prefs, inbox, actions]
  );
}

export function useCartItems(): CartItemsValue {
  return useRequiredContext(CartItemsContext, 'useCartItems');
}

export function useCompareStore(): number[] {
  return useRequiredContext(CompareIdsContext, 'useCompareStore');
}

export function useCartActions(): CartActionsValue {
  return useRequiredContext(CartActionsContext, 'useCartActions');
}

export function useCartStore(): CartStoreValue {
  const compareIds = useCompareStore();
  const cartItems = useCartItems();
  const actions = useCartActions();
  return useMemo(
    () => ({ compareIds, ...cartItems, ...actions }),
    [compareIds, cartItems, actions]
  );
}

export function useUiCoreStore(): UiCoreStoreValue {
  return useRequiredContext(UiCoreContext, 'useUiCoreStore');
}

export function useToastState(): StoreContextValue['toastMessage'] {
  const value = useContext(UiToastContext);
  if (value === undefined) throw new Error('useToastState must be used inside StoreProvider');
  return value;
}

export function useAuthModalState(): UiAuthModalStateValue {
  return useRequiredContext(UiAuthModalContext, 'useAuthModalState');
}

export function useUiActions(): UiActionsValue {
  return useRequiredContext(UiActionsContext, 'useUiActions');
}

export function useUiStore(): UiStoreValue {
  const core = useUiCoreStore();
  const modal = useAuthModalState();
  const toastMessage = useToastState();
  const actions = useUiActions();
  return useMemo(
    () => ({ ...core, ...modal, toastMessage, ...actions }),
    [core, modal, toastMessage, actions]
  );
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

  const showToast = useCallback((text: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToastMessage({ id: Date.now(), text, type });
  }, []);

  const routerRef = useRef(router);
  const localeRef = useRef<LocaleCode>(locale);
  const showToastRef = useRef(showToast);
  const userRef = useRef<UserProfile | null>(user);
  const hasAdminRef = useRef<boolean>(hasAdmin);
  const bookmarkIdsRef = useRef<number[]>(bookmarkIds);
  const stockAlertsRef = useRef<StockAlert[]>(stockAlerts);
  const cartRef = useRef<CartItem[]>(cart);

  useEffect(() => {
    routerRef.current = router;
    localeRef.current = locale;
    showToastRef.current = showToast;
    userRef.current = user;
    hasAdminRef.current = hasAdmin;
    bookmarkIdsRef.current = bookmarkIds;
    stockAlertsRef.current = stockAlerts;
    cartRef.current = cart;
  }, [router, locale, showToast, user, hasAdmin, bookmarkIds, stockAlerts, cart]);

  const syncCartProducts = useCallback(
    (liveProducts: Product[], options?: { silent?: boolean }) => {
      if (!liveProducts.length || cartRef.current.length === 0) return;
      const byId = new Map(liveProducts.map((p) => [p.id, p]));
      let changed = false;
      let adjustedNotice = false;
      const nextCart: CartItem[] = [];

      for (const item of cartRef.current) {
        const fresh = byId.get(item.product.id);
        if (!fresh) {
          nextCart.push(item);
          continue;
        }
        if (!fresh.isActive || fresh.stock <= 0) {
          changed = true;
          adjustedNotice = true;
          continue;
        }
        const clampedQty = Math.min(fresh.stock, Math.max(1, item.quantity));
        if (clampedQty !== item.quantity) {
          changed = true;
          adjustedNotice = true;
        }
        const snapChanged =
          item.product.price !== fresh.price ||
          item.product.discountPrice !== fresh.discountPrice ||
          item.product.stock !== fresh.stock ||
          item.product.title !== fresh.title ||
          item.product.isActive !== fresh.isActive ||
          item.product.flashSale?.flashPrice !== fresh.flashSale?.flashPrice ||
          item.product.flashSale?.endsAt !== fresh.flashSale?.endsAt;
        if (snapChanged) {
          changed = true;
        }
        nextCart.push({
          product: snapChanged ? fresh : item.product,
          quantity: clampedQty,
        });
      }

      if (changed) {
        cartRef.current = nextCart;
        setCart(nextCart);
        if (adjustedNotice && !options?.silent) {
          showToastRef.current(
            localeRef.current === 'en'
              ? 'Cart items were adjusted to match live store inventory'
              : 'موجودی یا تعداد اقلام سبد خرید بر اساس آخرین وضعیت انبار به‌روزرسانی شد',
            'info'
          );
        }
      }
    },
    []
  );

  useEffect(() => {
    let initialCartIds: number[] = [];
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
        if (Array.isArray(parsed)) {
          const validItems = parsed.filter(
            (item): item is CartItem =>
              Boolean(item?.product?.id) &&
              Number.isInteger(item.product.id) &&
              Number.isFinite(item.quantity) &&
              item.quantity > 0
          );
          cartRef.current = validItems;
          setCart(validItems);
          initialCartIds = Array.from(new Set(validItems.map((item) => item.product.id)));
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setStorageHydrated(true);
    }

    if (initialCartIds.length > 0) {
      let active = true;
      api
        .getProductsByIds(initialCartIds)
        .then((res) => {
          if (active && res.products.length > 0) {
            syncCartProducts(res.products, { silent: true });
          }
        })
        .catch(() => {
          // ignore offline/initial sync failures
        });
      return () => {
        active = false;
      };
    }
  }, [syncCartProducts]);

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
      routerRef.current.refresh();
    } catch {
      showToastRef.current(
        TRANSLATIONS[localeRef.current]?.loading || 'خطا در بارگذاری لیست محصولات',
        'error'
      );
    } finally {
      setProductsLoading(false);
    }
  }, []);

  const refreshBanners = useCallback(async () => {
    try {
      const data = await api.getBanners();
      setBanners(data.banners || []);
      routerRef.current.refresh();
    } catch {
      // keep current banners
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const data = await api.getSettings();
      setSettings(data.settings);
      setLocaleState((curr) => {
        if (data.settings.enabledLocales.includes(curr)) return curr;
        return data.settings.defaultLocale || 'fa';
      });
      routerRef.current.refresh();
    } catch {
      // keep defaults
    }
  }, []);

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
    if (!userRef.current) {
      setAddresses([]);
      return;
    }
    try {
      const res = await api.getAddresses();
      setAddresses(res.addresses);
    } catch {
      // ignore
    }
  }, []);

  const setAddressesLocal = useCallback((next: UserAddress[]) => {
    setAddresses(next);
  }, []);

  const refreshAlerts = useCallback(async () => {
    if (!userRef.current) {
      setStockAlerts([]);
      return;
    }
    try {
      const res = await api.getMyAlerts();
      setStockAlerts(res.alerts);
    } catch {
      // ignore
    }
  }, []);

  const refreshSupportTickets = useCallback(async () => {
    if (!userRef.current) {
      setSupportTickets([]);
      return;
    }
    try {
      const res = await api.getMySupportTickets();
      setSupportTickets(res.tickets);
    } catch {
      // ignore
    }
  }, []);

  const markSupportRead = useCallback(async () => {
    if (!userRef.current) return;
    try {
      await api.markSupportRepliesRead();
      setSupportTickets((prev) => prev.map((tk) => ({ ...tk, userHasUnreadReply: false })));
    } catch {
      // ignore
    }
  }, []);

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

  const navigate = useCallback((next: AppRoute) => {
    const nextPath = routeToPath(next);
    const currentFull = `${window.location.pathname}${window.location.search}`;
    if (currentFull !== nextPath) {
      routerRef.current.push(nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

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
        showToastRef.current(
          localeRef.current === 'en' ? 'Signed out successfully' : 'از حساب کاربری خود خارج شدید',
          'info'
        );
      }
    },
    [navigate]
  );

  const toggleBookmark = useCallback(async (productId: number) => {
    if (!userRef.current) {
      setAuthModalTab('login');
      setAuthModalOpen(true);
      showToastRef.current(
        localeRef.current === 'en'
          ? 'Please sign in to save bookmarks'
          : 'برای افزودن به علاقه‌مندی‌ها ابتدا وارد حساب کاربری شوید',
        'info'
      );
      return;
    }
    const exists = bookmarkIdsRef.current.includes(productId);
    try {
      const res = exists ? await api.removeBookmark(productId) : await api.addBookmark(productId);
      setBookmarkIds(res.productIds);
      showToastRef.current(
        res.bookmarked
          ? localeRef.current === 'en'
            ? 'Added to bookmarks'
            : 'محصول به لیست علاقه‌مندی‌ها اضافه شد'
          : localeRef.current === 'en'
            ? 'Removed from bookmarks'
            : 'محصول از علاقه‌مندی‌ها حذف شد',
        'success'
      );
    } catch (err) {
      showToastRef.current(err instanceof Error ? err.message : 'خطا در ثبت علاقه‌مندی', 'error');
    }
  }, []);

  const toggleStockAlert = useCallback(async (productId: number) => {
    if (!userRef.current) {
      setAuthModalTab('login');
      setAuthModalOpen(true);
      showToastRef.current(
        localeRef.current === 'en'
          ? 'Sign in to enable back-in-stock notifications'
          : 'برای ثبت اطلاع‌رسانی موجود شدن کالا ابتدا وارد حساب کاربری شوید',
        'info'
      );
      return;
    }
    const isPending = stockAlertsRef.current.some(
      (a) => a.productId === productId && a.status === 'pending'
    );
    try {
      const res = isPending
        ? await api.unsubscribeStockAlert(productId)
        : await api.subscribeStockAlert(productId);
      setStockAlerts(res.alerts);
      showToastRef.current(
        res.subscribed
          ? localeRef.current === 'en'
            ? 'Subscribed! We will alert you here as soon as stock arrives.'
            : 'ثبت شد! به‌محض شارژ موجودی این کالا، در حساب کاربری به شما اطلاع می‌دهیم.'
          : localeRef.current === 'en'
            ? 'Back-in-stock alert removed'
            : 'درخواست اطلاع‌رسانی موجودی لغو شد',
        res.subscribed ? 'success' : 'info'
      );
    } catch (err) {
      showToastRef.current(
        err instanceof Error ? err.message : 'خطا در ثبت درخواست اطلاع‌رسانی',
        'error'
      );
    }
  }, []);

  const markAlertsRead = useCallback(async (alertId?: number) => {
    try {
      const res = await api.markAlertsRead(alertId);
      setStockAlerts(res.alerts);
    } catch {
      // ignore
    }
  }, []);

  const toggleCompare = useCallback((productId: number) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) {
        showToastRef.current(
          localeRef.current === 'en' ? 'Removed from comparison' : 'محصول از لیست مقایسه حذف شد',
          'info'
        );
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 2) {
        showToastRef.current(
          localeRef.current === 'en'
            ? 'Replaced second item in comparison (2 items ready)'
            : 'محصول دوم مقایسه جایگزین شد (۲ کالا آماده مقایسه)',
          'success'
        );
        return [prev[0], productId];
      }
      showToastRef.current(
        localeRef.current === 'en'
          ? `Added to comparison (${prev.length + 1}/2)`
          : `به لیست مقایسه اضافه شد (${prev.length + 1} از ۲)`,
        'success'
      );
      return [...prev, productId];
    });
  }, []);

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

  const addToCart = useCallback((product: Product, qty = 1) => {
    if (product.stock <= 0) {
      showToastRef.current(
        localeRef.current === 'en'
          ? 'This product is out of stock'
          : 'این محصول در حال حاضر ناموجود است',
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
    showToastRef.current(
      localeRef.current === 'en'
        ? `"${product.title}" added to cart`
        : `«${product.title}» به سبد خرید اضافه شد`,
      'success'
    );
  }, []);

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

  const openAuthModal = useCallback((tab?: 'login' | 'register' | 'bootstrap') => {
    setAuthModalTab(tab ?? (!hasAdminRef.current ? 'bootstrap' : 'login'));
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const setLocale = useCallback((loc: LocaleCode) => {
    setLocaleState(loc);
  }, []);

  const unreadSupportCount = useMemo(
    () => supportTickets.filter((tk) => tk.userHasUnreadReply).length,
    [supportTickets]
  );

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

  const authUserValue = useMemo<AuthUserStoreValue>(
    () => ({ user, authLoading, hasAdmin }),
    [user, authLoading, hasAdmin]
  );

  const authPreferencesValue = useMemo<AuthPreferencesStoreValue>(
    () => ({ bookmarkIds, stockAlerts }),
    [bookmarkIds, stockAlerts]
  );

  const authInboxValue = useMemo<AuthInboxStoreValue>(
    () => ({ addresses, supportTickets, unreadSupportCount }),
    [addresses, supportTickets, unreadSupportCount]
  );

  const authActionsValue = useMemo<AuthActionsValue>(
    () => ({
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

  const cartItemsValue = useMemo<CartItemsValue>(() => ({ cart, cartOpen }), [cart, cartOpen]);

  const cartActionsValue = useMemo<CartActionsValue>(
    () => ({
      setCartOpen,
      toggleCompare,
      setCompareSlot,
      clearCompare,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      clearCart,
      syncCartProducts,
    }),
    [
      toggleCompare,
      setCompareSlot,
      clearCompare,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      clearCart,
      syncCartProducts,
    ]
  );

  const uiCoreValue = useMemo<UiCoreStoreValue>(
    () => ({
      settings,
      locale,
      t: TRANSLATIONS[locale] || TRANSLATIONS.fa,
      route,
    }),
    [settings, locale, route]
  );

  const uiAuthModalValue = useMemo<UiAuthModalStateValue>(
    () => ({ authModalOpen, authModalTab }),
    [authModalOpen, authModalTab]
  );

  const uiActionsValue = useMemo<UiActionsValue>(
    () => ({
      setLocale,
      navigate,
      refreshSettings,
      openAuthModal,
      closeAuthModal,
      showToast,
    }),
    [setLocale, navigate, refreshSettings, openAuthModal, closeAuthModal, showToast]
  );

  return (
    <UiActionsContext.Provider value={uiActionsValue}>
      <UiCoreContext.Provider value={uiCoreValue}>
        <UiAuthModalContext.Provider value={uiAuthModalValue}>
          <UiToastContext.Provider value={toastMessage}>
            <AuthActionsContext.Provider value={authActionsValue}>
              <AuthUserContext.Provider value={authUserValue}>
                <AuthPreferencesContext.Provider value={authPreferencesValue}>
                  <AuthInboxContext.Provider value={authInboxValue}>
                    <CatalogContext.Provider value={catalogValue}>
                      <TaxonomyContext.Provider value={taxonomyValue}>
                        <CartActionsContext.Provider value={cartActionsValue}>
                          <CompareIdsContext.Provider value={compareIds}>
                            <CartItemsContext.Provider value={cartItemsValue}>
                              {children}
                            </CartItemsContext.Provider>
                          </CompareIdsContext.Provider>
                        </CartActionsContext.Provider>
                      </TaxonomyContext.Provider>
                    </CatalogContext.Provider>
                  </AuthInboxContext.Provider>
                </AuthPreferencesContext.Provider>
              </AuthUserContext.Provider>
            </AuthActionsContext.Provider>
          </UiToastContext.Provider>
        </UiAuthModalContext.Provider>
      </UiCoreContext.Provider>
    </UiActionsContext.Provider>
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
