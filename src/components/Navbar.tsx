import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Bookmark,
  Check,
  ChevronDown,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  User,
  UserCog,
  Warehouse,
  X,
} from 'lucide-react';
import { useAuthStore, useCartStore, useTaxonomyStore, useUiStore } from '../context/StoreContext';
import { api } from '../services/api';
import { getEffectivePrice } from '../shared/catalog';
import {
  SUPPORTED_LOCALES,
  formatNumber,
  formatPrice,
  getCategoryLabel,
  getRoleLabel,
} from '../shared/i18n';
import { type AppRoute, routeToPath } from '../shared/routing';
import type { LocaleCode, ProductSuggestion } from '../shared/types';
import { BrandLogo } from './BrandLogo';

const SUGGEST_CACHE_TTL_MS = 60_000;
const suggestCache = new Map<string, { ts: number; items: ProductSuggestion[] }>();
const SUGGEST_CACHE_MAX_ENTRIES = 50;

function cacheSuggestions(key: string, items: ProductSuggestion[]): void {
  // Map preserves insertion order; refresh existing keys to keep the cache LRU-like.
  suggestCache.delete(key);
  if (suggestCache.size >= SUGGEST_CACHE_MAX_ENTRIES) {
    const oldestKey = suggestCache.keys().next().value;
    if (oldestKey !== undefined) suggestCache.delete(oldestKey);
  }
  suggestCache.set(key, { ts: Date.now(), items });
}

export const Navbar: React.FC = () => {
  const { user, hasAdmin, bookmarkIds, stockAlerts, unreadSupportCount, markAlertsRead, logout } = useAuthStore();
  const { compareIds, cart, setCartOpen } = useCartStore();
  const { categories } = useTaxonomyStore();
  const { settings, locale, t, route, setLocale, navigate, openAuthModal } = useUiStore();

  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPhase, setMenuPhase] = useState<'closed' | 'entering' | 'open' | 'closing'>('closed');
  const menuPanelRef = useRef<HTMLDivElement | null>(null);

  const [storeMenuOpen, setStoreMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [alertsMenuOpen, setAlertsMenuOpen] = useState(false);
  const [bannerVisible, setBannerVisible] = useState(true);

  const [searchTerm, setSearchTerm] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<ProductSuggestion[]>([]);
  const searchWrapperRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchWrapperRef = useRef<HTMLDivElement | null>(null);

  const isEn = locale === 'en';
  const ForwardIcon = isEn ? ArrowRight : ArrowLeft;
  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const unreadAlertsCount = stockAlerts.filter((a) => a.status === 'notified' && !a.isRead).length;
  const isWarehouseStaff = user?.role === 'warehouse_keeper' || user?.role === 'admin';
  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    if (menuOpen) {
      setMenuPhase((prev) => (prev === 'open' || prev === 'entering' ? prev : 'entering'));
      return;
    }
    setMenuPhase((prev) => (prev === 'closed' ? 'closed' : 'closing'));
  }, [menuOpen]);

  useEffect(() => {
    if (menuPhase === 'entering') {
      void menuPanelRef.current?.offsetWidth;
      const raf = requestAnimationFrame(() => setMenuPhase('open'));
      return () => cancelAnimationFrame(raf);
    }
    if (menuPhase === 'closing') {
      const timer = setTimeout(() => setMenuPhase('closed'), 330);
      return () => clearTimeout(timer);
    }
  }, [menuPhase]);

  const menuVisible = menuPhase === 'open';
  const menuHidden = menuPhase === 'closed';

  useEffect(() => {
    const trimmed = searchTerm.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setSearchLoading(false);
      return;
    }

    const cacheKey = trimmed.toLowerCase();
    const cached = suggestCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < SUGGEST_CACHE_TTL_MS) {
      // Refresh insertion order when a cached query is reused.
      cacheSuggestions(cacheKey, cached.items);
      setSuggestions(cached.items);
      setSearchLoading(false);
      return;
    }
    if (cached) suggestCache.delete(cacheKey);

    const controller = new AbortController();
    setSearchLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.suggestProducts(trimmed, controller.signal, 7);
        if (controller.signal.aborted) return;
        const items = res.suggestions || [];
        cacheSuggestions(cacheKey, items);
        setSuggestions(items);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setSuggestions([]);
      } finally {
        if (!controller.signal.aborted) {
          setSearchLoading(false);
        }
      }
    }, 320);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchTerm]);

  useEffect(() => {
    const onDocPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const inDesktop = searchWrapperRef.current?.contains(target);
      const inMobile = mobileSearchWrapperRef.current?.contains(target);
      if (!inDesktop && !inMobile) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocPointerDown);
    return () => document.removeEventListener('mousedown', onDocPointerDown);
  }, []);

  const submitLiveSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = searchTerm.trim();
    setSearchFocused(false);
    setMobileSearchOpen(false);
    navigate(q ? { view: 'store', query: q } : { view: 'store' });
  };

  const showSuggestDropdown = searchFocused && searchTerm.trim().length > 0;

  const activeCategories =
    categories.length > 0
      ? categories
      : [
          { slug: 'laptop', name: t.navLaptops },
          { slug: 'mobile', name: t.navMobiles },
          { slug: 'accessory', name: t.navAccessories },
        ];

  const isStoreActive = route.view === 'store' || route.view === 'category';

  const mobileLinks: Array<{ label: string; target: AppRoute; active: boolean; accent?: boolean }> = [
    { label: t.navHome, target: { view: 'home' }, active: route.view === 'home' },
    { label: t.viewAllProducts, target: { view: 'store' }, active: route.view === 'store' },
    ...activeCategories.map((cat) => ({
      label: getCategoryLabel(cat.slug, categories, locale),
      target: { view: 'category', categorySlug: cat.slug } as AppRoute,
      active: route.view === 'category' && route.categorySlug === cat.slug,
    })),
    { label: t.navDeals, target: { view: 'deals' }, active: route.view === 'deals', accent: true },
    {
      label:
        compareIds.length > 0
          ? `${t.navCompare} (${formatNumber(compareIds.length, locale)})`
          : t.navCompare,
      target: { view: 'compare' },
      active: route.view === 'compare',
    },
    { label: t.navAbout, target: { view: 'about' }, active: route.view === 'about' },
    { label: t.navContact, target: { view: 'contact' }, active: route.view === 'contact' },
  ];

  const brandLabel = isEn ? t.brandName : settings.storeName || t.brandName;

  return (
    <>
      <div className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        {bannerVisible && settings.announcementText && (
          <div className="bg-slate-900 text-slate-100 text-xs py-1.5 px-4">
            <div className="max-w-[1320px] mx-auto flex items-center justify-between gap-4">
              <p className="truncate font-medium">
                {isEn
                  ? 'Official 18-month warranty & factory-sealed hardware dispatch'
                  : settings.announcementText}
              </p>
              <button
                type="button"
                onClick={() => setBannerVisible(false)}
                className="text-slate-400 hover:text-white p-0.5 shrink-0 transition-colors"
                aria-label={isEn ? 'Close announcement' : 'بستن اعلان'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        <header className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Zone 1: Mobile Hamburger + Brand Logo + Minimal Store Dropdown */}
          <div className="flex items-center gap-4 lg:gap-7 shrink-0">
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="lg:hidden p-2 -ms-2 text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                aria-label={isEn ? 'Main navigation menu' : 'منوی اصلی'}
                aria-expanded={menuOpen}
              >
                {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>

              <a
                href={routeToPath({ view: 'home' })}
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ view: 'home' });
                }}
                aria-label={brandLabel}
                className="focus-visible:outline-2 focus-visible:outline-blue-600 rounded-lg"
              >
                <BrandLogo label={brandLabel} compact />
              </a>
            </div>

            {/* Minimal Desktop Nav: Hover/Focus Store Categories Box */}
            <nav aria-label={isEn ? 'Main Navigation' : 'ناوبری اصلی'} className="hidden lg:flex items-center gap-5">
              <div
                className="relative"
                onMouseEnter={() => setStoreMenuOpen(true)}
                onMouseLeave={() => setStoreMenuOpen(false)}
              >
                <a
                  href={routeToPath({ view: 'store' })}
                  onClick={(e) => {
                    e.preventDefault();
                    setStoreMenuOpen(false);
                    navigate({ view: 'store' });
                  }}
                  onFocus={() => setStoreMenuOpen(true)}
                  aria-expanded={storeMenuOpen}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                    isStoreActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Store className="w-4 h-4 shrink-0" />
                  <span>{t.navStore}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      storeMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </a>

                {/* Category Hover Box */}
                <div
                  className={`absolute start-0 top-full pt-2 w-64 z-50 transition-all duration-200 ease-out ${
                    storeMenuOpen
                      ? 'opacity-100 translate-y-0 visible pointer-events-auto'
                      : 'opacity-0 -translate-y-1.5 invisible pointer-events-none'
                  }`}
                >
                  <div className="bg-white border border-slate-200 rounded-xl shadow-xl py-2 overflow-hidden">
                    <a
                      href={routeToPath({ view: 'store' })}
                      onClick={(e) => {
                        e.preventDefault();
                        setStoreMenuOpen(false);
                        navigate({ view: 'store' });
                      }}
                      className={`px-4 py-2.5 text-sm font-bold flex items-center justify-between transition-colors ${
                        route.view === 'store'
                          ? 'bg-blue-50 text-blue-700'
                          : 'text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <span>{t.viewAllProducts}</span>
                      <ForwardIcon className="w-3.5 h-3.5 text-slate-400" />
                    </a>

                    <div className="my-1 border-t border-slate-100" />

                    {activeCategories.map((cat) => {
                      const active = route.view === 'category' && route.categorySlug === cat.slug;
                      return (
                        <a
                          key={cat.slug}
                          href={routeToPath({ view: 'category', categorySlug: cat.slug })}
                          onClick={(e) => {
                            e.preventDefault();
                            setStoreMenuOpen(false);
                            navigate({ view: 'category', categorySlug: cat.slug });
                          }}
                          className={`px-4 py-2.5 text-sm flex items-center justify-between transition-colors ${
                            active
                              ? 'bg-blue-50 text-blue-700 font-semibold'
                              : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          <span>{getCategoryLabel(cat.slug, categories, locale)}</span>
                          <ForwardIcon className="w-3.5 h-3.5 text-slate-400" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              </div>
            </nav>
          </div>

          {/* Center Zone: Optimized Live Search (Desktop) */}
          <div ref={searchWrapperRef} className="hidden md:block relative flex-1 max-w-md mx-2">
            <form onSubmit={submitLiveSearch} className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                role="combobox"
                aria-expanded={showSuggestDropdown}
                aria-controls="desktop-live-search-results"
                aria-label={t.liveSearchPlaceholder}
                value={searchTerm}
                onFocus={() => setSearchFocused(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setSearchFocused(false);
                }}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder={t.liveSearchPlaceholder}
                className="w-full ps-9 pe-8 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-2 focus:outline-blue-600 transition-colors"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setSuggestions([]);
                  }}
                  aria-label={t.close}
                  className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {showSuggestDropdown && (
              <div
                id="desktop-live-search-results"
                role="listbox"
                className="absolute start-0 end-0 mt-2 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden"
              >
                {searchTerm.trim().length < 2 ? (
                  <p className="px-4 py-3 text-xs text-slate-500">{t.liveSearchTypingHint}</p>
                ) : searchLoading ? (
                  <p className="px-4 py-3 text-xs text-slate-500">{t.liveSearchLoading}</p>
                ) : suggestions.length === 0 ? (
                  <p className="px-4 py-4 text-xs text-slate-500 text-center">
                    {t.liveSearchEmpty}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                    {suggestions.map((item) => {
                      const effective = getEffectivePrice(item);
                      return (
                        <a
                          key={item.id}
                          href={routeToPath({ view: 'product', slugOrId: item.slug })}
                          onClick={(e) => {
                            e.preventDefault();
                            setSearchFocused(false);
                            navigate({ view: 'product', slugOrId: item.slug });
                          }}
                          className="px-3.5 py-2.5 flex items-center gap-3 hover:bg-slate-50 transition-colors"
                        >
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-11 h-9 rounded-lg object-cover bg-slate-100 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">{item.title}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {item.brand} · {getCategoryLabel(item.category, categories, locale)}
                            </p>
                          </div>
                          <div className="text-end shrink-0">
                            <p className="text-xs font-extrabold text-slate-900 tabular-nums">
                              {formatPrice(effective, locale)}
                            </p>
                            <p
                              className={`text-[10px] font-semibold ${
                                item.stock > 0 ? 'text-emerald-700' : 'text-red-600'
                              }`}
                            >
                              {item.stock > 0 ? t.inStock : t.outOfStock}
                            </p>
                          </div>
                        </a>
                      );
                    })}
                  </div>
                )}

                {searchTerm.trim().length >= 2 && (
                  <button
                    type="button"
                    onClick={() => submitLiveSearch()}
                    className="w-full px-4 py-2.5 bg-slate-50 border-t border-slate-100 text-xs font-bold text-blue-700 hover:bg-blue-50 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>{t.liveSearchViewAll}</span>
                    <ForwardIcon className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Zone 2: Minimal Utility Actions (Mobile Search + Language + Alerts + Cart + Account Username) */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen((prev) => !prev);
                setSearchFocused(true);
              }}
              aria-label={isEn ? 'Search store' : 'جستجو در فروشگاه'}
              aria-expanded={mobileSearchOpen}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors shrink-0"
            >
              <Search className="w-4 h-4" />
            </button>

            {settings.enabledLocales.length > 1 && (
              <select
                aria-label={isEn ? 'Language switcher' : 'انتخاب زبان'}
                value={locale}
                onChange={(e) => setLocale(e.target.value as LocaleCode)}
                className="hidden sm:block text-xs border border-slate-200 rounded-lg px-2 py-1.5 bg-white text-slate-700 font-medium"
              >
                {settings.enabledLocales.map((code) => (
                  <option key={code} value={code}>
                    {SUPPORTED_LOCALES[code]?.label || code}
                  </option>
                ))}
              </select>
            )}

            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setAlertsMenuOpen((prev) => !prev);
                    setAccountMenuOpen(false);
                  }}
                  className="relative inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors shrink-0"
                  aria-label={t.restockNotifications}
                  aria-expanded={alertsMenuOpen}
                >
                  <Bell className="w-4 h-4" />
                  {unreadAlertsCount > 0 && (
                    <span className="absolute -top-1.5 -start-1.5 min-w-5 h-5 px-1 rounded-full bg-emerald-600 text-white text-[11px] font-semibold flex items-center justify-center tabular-nums">
                      {formatNumber(unreadAlertsCount, locale)}
                    </span>
                  )}
                </button>

                <div
                  className={`absolute end-0 mt-2 w-72 sm:w-80 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-xl shadow-xl py-2 z-50 transition-all duration-200 ease-out origin-top ${
                    alertsMenuOpen
                      ? 'opacity-100 translate-y-0 scale-100 visible pointer-events-auto'
                      : 'opacity-0 -translate-y-1.5 scale-95 invisible pointer-events-none'
                  }`}
                  onMouseLeave={() => setAlertsMenuOpen(false)}
                >
                  <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      {t.restockNotifications}
                    </span>
                    {unreadAlertsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAlertsRead()}
                        className="text-[11px] font-semibold text-blue-700 hover:underline inline-flex items-center gap-1"
                      >
                        <Check className="w-3 h-3" />
                        <span>{t.markAllRead}</span>
                      </button>
                    )}
                  </div>

                  {stockAlerts.length === 0 ? (
                    <p className="px-4 py-6 text-center text-xs text-slate-500">
                      {t.noRestockNotifications}
                    </p>
                  ) : (
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {stockAlerts.map((alert) => (
                        <a
                          key={alert.id}
                          href={routeToPath({ view: 'product', slugOrId: alert.productSlug })}
                          onClick={(e) => {
                            e.preventDefault();
                            if (alert.status === 'notified' && !alert.isRead) {
                              void markAlertsRead(alert.id);
                            }
                            setAlertsMenuOpen(false);
                            navigate({ view: 'product', slugOrId: alert.productSlug });
                          }}
                          className={`px-4 py-2.5 flex items-center gap-3 hover:bg-slate-50 transition-colors ${
                            alert.status === 'notified' && !alert.isRead ? 'bg-emerald-50/60' : ''
                          }`}
                        >
                          <img
                            src={alert.productImage}
                            alt={alert.productTitle}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-lg object-cover bg-slate-100 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {alert.productTitle}
                            </p>
                            <p
                              className={`text-[11px] mt-0.5 font-medium ${
                                alert.status === 'notified'
                                  ? 'text-emerald-700'
                                  : 'text-slate-500'
                              }`}
                            >
                              {alert.status === 'notified'
                                ? isEn
                                  ? `Back in stock! (${alert.stock} ready)`
                                  : `دوباره موجود شد! (${formatNumber(alert.stock, locale)} عدد)`
                                : isEn
                                ? 'Waiting for restock'
                                : 'در انتظار موجود شدن در انبار'}
                            </p>
                          </div>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors shrink-0"
              aria-label={t.cart}
            >
              <ShoppingBag className="w-4 h-4" />
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -start-1.5 min-w-5 h-5 px-1 rounded-full bg-blue-700 text-white text-[11px] font-semibold flex items-center justify-center tabular-nums">
                  {formatNumber(cartCount, locale)}
                </span>
              )}
            </button>

            {!user ? (
              <button
                type="button"
                onClick={() => openAuthModal(!hasAdmin ? 'bootstrap' : 'login')}
                className="px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white bg-slate-900 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {!hasAdmin ? t.setupLogin : t.loginRegister}
              </button>
            ) : (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen((prev) => !prev);
                    setAlertsMenuOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  aria-expanded={accountMenuOpen}
                  aria-label={isEn ? 'Account menu' : 'منوی حساب کاربری'}
                >
                  <User className="w-4 h-4 text-slate-600" />
                  <span className="hidden sm:inline max-w-[120px] truncate font-mono text-xs sm:text-sm">
                    {user.username}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${
                      accountMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <div
                  className={`absolute end-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-lg py-2 z-50 transition-all duration-200 ease-out origin-top ${
                    accountMenuOpen
                      ? 'opacity-100 translate-y-0 scale-100 visible pointer-events-auto'
                      : 'opacity-0 -translate-y-1.5 scale-95 invisible pointer-events-none'
                  }`}
                  onMouseLeave={() => setAccountMenuOpen(false)}
                >
                  <div className="px-4 py-2.5 border-b border-slate-100">
                    <p className="text-sm font-semibold text-slate-900 truncate">{user.fullName}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {user.username} · {getRoleLabel(user.role, locale)}
                    </p>
                  </div>

                  <a
                    href={routeToPath({ view: 'profile' })}
                    onClick={(e) => {
                      e.preventDefault();
                      setAccountMenuOpen(false);
                      navigate({ view: 'profile' });
                    }}
                    className="w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                  >
                    <UserCog className="w-4 h-4 text-slate-500" />
                    <span>{t.navProfile}</span>
                  </a>

                  <a
                    href={routeToPath({ view: 'orders' })}
                    onClick={(e) => {
                      e.preventDefault();
                      setAccountMenuOpen(false);
                      navigate({ view: 'orders' });
                    }}
                    className="w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                  >
                    <Package className="w-4 h-4 text-slate-500" />
                    <span>{t.navOrders}</span>
                  </a>

                  <a
                    href={routeToPath({ view: 'bookmarks' })}
                    onClick={(e) => {
                      e.preventDefault();
                      setAccountMenuOpen(false);
                      navigate({ view: 'bookmarks' });
                    }}
                    className="w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                  >
                    <Bookmark className="w-4 h-4 text-slate-500" />
                    <span>
                      {t.navBookmarks} ({formatNumber(bookmarkIds.length, locale)})
                    </span>
                  </a>

                  <a
                    href={routeToPath({ view: 'contact' })}
                    onClick={(e) => {
                      e.preventDefault();
                      setAccountMenuOpen(false);
                      navigate({ view: 'contact' });
                    }}
                    className="w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="flex items-center gap-2.5">
                      <MessageSquare className="w-4 h-4 text-slate-500" />
                      <span>{isEn ? 'Support & Messages' : 'پشتیبانی و پیام‌های من'}</span>
                    </span>
                    {unreadSupportCount > 0 && (
                      <span className="min-w-5 h-5 px-1.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {formatNumber(unreadSupportCount, locale)}
                      </span>
                    )}
                  </a>

                  {isWarehouseStaff && (
                    <a
                      href={routeToPath({ view: 'warehouse' })}
                      onClick={(e) => {
                        e.preventDefault();
                        setAccountMenuOpen(false);
                        navigate({ view: 'warehouse' });
                      }}
                      className="w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                    >
                      <Warehouse className="w-4 h-4 text-slate-500" />
                      <span>{t.navWarehouse}</span>
                    </a>
                  )}

                  {isAdmin && (
                    <a
                      href={routeToPath({ view: 'admin' })}
                      onClick={(e) => {
                        e.preventDefault();
                        setAccountMenuOpen(false);
                        navigate({ view: 'admin' });
                      }}
                      className="w-full px-4 py-2 text-sm text-blue-700 font-medium hover:bg-blue-50 flex items-center gap-2.5 transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>{t.navAdmin}</span>
                    </a>
                  )}

                  <div className="my-1 border-t border-slate-100" />

                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      void logout();
                    }}
                    className="w-full px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{t.logout}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Mobile Expandable Live Search Row */}
        {mobileSearchOpen && (
          <div
            ref={mobileSearchWrapperRef}
            className="md:hidden border-t border-slate-200 bg-white px-4 py-2.5 relative"
          >
            <form onSubmit={submitLiveSearch} className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                autoFocus
                aria-label={t.liveSearchPlaceholder}
                value={searchTerm}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder={t.liveSearchPlaceholder}
                className="w-full ps-9 pe-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-2 focus:outline-blue-600"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setSuggestions([]);
                  }}
                  aria-label={t.close}
                  className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {showSuggestDropdown && (
              <div className="mt-2 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
                {searchTerm.trim().length < 2 ? (
                  <p className="px-3 py-2.5 text-xs text-slate-500">{t.liveSearchTypingHint}</p>
                ) : searchLoading ? (
                  <p className="px-3 py-2.5 text-xs text-slate-500">{t.liveSearchLoading}</p>
                ) : suggestions.length === 0 ? (
                  <p className="px-3 py-3 text-xs text-slate-500 text-center">
                    {t.liveSearchEmpty}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {suggestions.map((item) => (
                      <a
                        key={item.id}
                        href={routeToPath({ view: 'product', slugOrId: item.slug })}
                        onClick={(e) => {
                          e.preventDefault();
                          setSearchFocused(false);
                          setMobileSearchOpen(false);
                          navigate({ view: 'product', slugOrId: item.slug });
                        }}
                        className="px-3 py-2 flex items-center gap-2.5 hover:bg-slate-50"
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-10 h-8 rounded object-cover bg-slate-100 shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{item.title}</p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {formatPrice(getEffectivePrice(item), locale)}
                          </p>
                        </div>
                      </a>
                    ))}
                  </div>
                )}

                {searchTerm.trim().length >= 2 && (
                  <button
                    type="button"
                    onClick={() => submitLiveSearch()}
                    className="w-full px-3 py-2 bg-slate-50 border-t border-slate-100 text-xs font-bold text-blue-700 flex items-center justify-center gap-1"
                  >
                    <span>{t.liveSearchViewAll}</span>
                    <ForwardIcon className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Smooth Slide-Over Mobile / Tablet Navigation Drawer */}
      <div
        className={`fixed inset-0 z-50 lg:hidden flex justify-start ${
          menuHidden
            ? 'invisible pointer-events-none'
            : menuVisible
            ? 'visible pointer-events-auto'
            : 'visible pointer-events-none'
        }`}
        role="dialog"
        aria-modal={!menuHidden}
        aria-hidden={menuHidden}
        aria-label={isEn ? 'Mobile navigation menu' : 'منوی ناوبری موبایل'}
      >
        <div
          className={`fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            menuVisible ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={() => setMenuOpen(false)}
        />

        <div
          ref={menuPanelRef}
          className={`relative z-10 w-72 max-w-[85vw] h-full bg-white shadow-2xl border-e border-slate-200 flex flex-col will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            menuVisible ? 'translate-x-0' : isEn ? '-translate-x-full' : 'translate-x-full'
          }`}
        >
            <div className="px-4 py-4 border-b border-slate-100 flex items-center justify-between">
              <BrandLogo label={brandLabel} compact />
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
                aria-label={t.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {mobileLinks.map((item) => (
                <a
                  key={routeToPath(item.target)}
                  href={routeToPath(item.target)}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(item.target);
                    setMenuOpen(false);
                  }}
                  className={`block w-full text-start px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    item.active
                      ? 'bg-slate-900 text-white'
                      : item.accent
                      ? 'text-red-600 hover:bg-red-50 font-semibold'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </a>
              ))}

              {user && (
                <div className="pt-3 mt-3 border-t border-slate-100 space-y-1">
                  <a
                    href={routeToPath({ view: 'bookmarks' })}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate({ view: 'bookmarks' });
                      setMenuOpen(false);
                    }}
                    className="block px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-slate-100"
                  >
                    {t.navBookmarks} ({formatNumber(bookmarkIds.length, locale)})
                  </a>
                  <a
                    href={routeToPath({ view: 'contact' })}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate({ view: 'contact' });
                      setMenuOpen(false);
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-slate-100"
                  >
                    <span>{isEn ? 'Support & Messages' : 'پشتیبانی و پیام‌های من'}</span>
                    {unreadSupportCount > 0 && (
                      <span className="min-w-5 h-5 px-1.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {formatNumber(unreadSupportCount, locale)}
                      </span>
                    )}
                  </a>
                  {isWarehouseStaff && (
                    <a
                      href={routeToPath({ view: 'warehouse' })}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ view: 'warehouse' });
                        setMenuOpen(false);
                      }}
                      className="block px-3 py-2 rounded-lg text-sm font-medium text-slate-800 hover:bg-slate-100"
                    >
                      {t.navWarehouse}
                    </a>
                  )}
                  {isAdmin && (
                    <a
                      href={routeToPath({ view: 'admin' })}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate({ view: 'admin' });
                        setMenuOpen(false);
                      }}
                      className="block px-3 py-2 rounded-lg text-sm font-semibold text-blue-700 hover:bg-blue-50"
                    >
                      {t.navAdmin}
                    </a>
                  )}
                </div>
              )}
            </nav>

            {settings.enabledLocales.length > 1 && (
              <div className="p-4 border-t border-slate-100 flex items-center justify-between bg-slate-50">
                <span className="text-xs font-medium text-slate-600">
                  {isEn ? 'Language' : 'زبان نمایش'}
                </span>
                <select
                  aria-label={isEn ? 'Mobile language switcher' : 'انتخاب زبان موبایل'}
                  value={locale}
                  onChange={(e) => setLocale(e.target.value as LocaleCode)}
                  className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 font-medium"
                >
                  {settings.enabledLocales.map((code) => (
                    <option key={code} value={code}>
                      {SUPPORTED_LOCALES[code]?.label || code}
                    </option>
                  ))}
                </select>
              </div>
            )}
        </div>
      </div>
    </>
  );
};
