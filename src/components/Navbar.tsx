import React, { useState } from 'react';
import {
  Bell,
  Bookmark,
  Check,
  ChevronDown,
  LogOut,
  Menu,
  Package,
  ShieldCheck,
  ShoppingBag,
  User,
  UserCog,
  Warehouse,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  SUPPORTED_LOCALES,
  formatNumber,
  getCategoryLabel,
  getRoleLabel,
} from '../shared/i18n';
import { type AppRoute, routeToPath } from '../shared/routing';
import type { LocaleCode } from '../shared/types';

export const Navbar: React.FC = () => {
  const {
    user,
    hasAdmin,
    categories,
    bookmarkIds,
    stockAlerts,
    compareIds,
    cart,
    settings,
    locale,
    t,
    route,
    setLocale,
    navigate,
    openAuthModal,
    setCartOpen,
    markAlertsRead,
    logout,
  } = useStore();

  const [menuOpen, setMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [alertsMenuOpen, setAlertsMenuOpen] = useState(false);
  const [bannerVisible, setBannerVisible] = useState(true);

  const isEn = locale === 'en';
  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const unreadAlertsCount = stockAlerts.filter((a) => a.status === 'notified' && !a.isRead).length;
  const isWarehouseStaff = user?.role === 'warehouse_keeper' || user?.role === 'admin';
  const isAdmin = user?.role === 'admin';

  const topCategories =
    categories.length > 0
      ? categories.slice(0, 3)
      : [
          { slug: 'laptop', name: t.navLaptops },
          { slug: 'mobile', name: t.navMobiles },
          { slug: 'accessory', name: t.navAccessories },
        ];

  const compareLabel =
    compareIds.length > 0
      ? `${t.navCompare} (${formatNumber(compareIds.length, locale)})`
      : t.navCompare;

  const navItems: Array<{ label: string; target: AppRoute; active: boolean; accent?: boolean }> = [
    {
      label: t.navHome,
      target: { view: 'home' },
      active: route.view === 'home',
    },
    {
      label: t.navStore,
      target: { view: 'store' },
      active: route.view === 'store',
    },
    ...topCategories.map((cat) => ({
      label: getCategoryLabel(cat.slug, categories, locale),
      target: { view: 'category', categorySlug: cat.slug } as AppRoute,
      active: route.view === 'category' && route.categorySlug === cat.slug,
    })),
    {
      label: t.navDeals,
      target: { view: 'deals' },
      active: route.view === 'deals',
      accent: true,
    },
    {
      label: compareLabel,
      target: { view: 'compare' },
      active: route.view === 'compare',
    },
    {
      label: t.navAbout,
      target: { view: 'about' },
      active: route.view === 'about',
    },
    {
      label: t.navContact,
      target: { view: 'contact' },
      active: route.view === 'contact',
    },
  ];

  if (isWarehouseStaff) {
    navItems.push({
      label: t.navWarehouse,
      target: { view: 'warehouse' },
      active: route.view === 'warehouse',
    });
  }

  if (isAdmin) {
    navItems.push({
      label: t.navAdmin,
      target: { view: 'admin' },
      active: route.view === 'admin',
      accent: true,
    });
  }

  return (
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
              className="text-slate-400 hover:text-white p-0.5 shrink-0"
              aria-label={isEn ? 'Close announcement' : 'بستن اعلان'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <header className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="lg:hidden p-2 -ms-2 text-slate-700 hover:bg-slate-100 rounded-lg"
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
            className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
          >
            {isEn ? t.brandName : settings.storeName || t.brandName}
          </a>
        </div>

        {/* Zone 2: Concise Semantic Nav Links */}
        <nav
          aria-label={isEn ? 'Main Navigation' : 'ناوبری اصلی'}
          className="hidden lg:flex items-center gap-4 xl:gap-5 text-[13px] font-medium text-slate-600"
        >
          {navItems.map((item) => (
            <a
              key={routeToPath(item.target)}
              href={routeToPath(item.target)}
              onClick={(e) => {
                e.preventDefault();
                navigate(item.target);
              }}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                item.active
                  ? item.accent
                    ? 'text-blue-700 border-blue-700 font-semibold'
                    : 'text-slate-900 border-blue-700 font-semibold'
                  : item.accent
                  ? 'border-transparent text-blue-700/85 hover:text-blue-800 hover:border-blue-300'
                  : 'border-transparent hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Primary Actions */}
        <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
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
                className="relative inline-flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors shrink-0"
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

              {alertsMenuOpen && (
                <div
                  className="absolute end-0 mt-2 w-72 sm:w-80 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-xl shadow-xl py-2 z-50"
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
                          className={`px-4 py-2.5 flex items-center gap-3 hover:bg-slate-50 ${
                            alert.status === 'notified' && !alert.isRead ? 'bg-emerald-50/60' : ''
                          }`}
                        >
                          <img
                            src={alert.productImage}
                            alt={alert.productTitle}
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
              )}
            </div>
          )}

          <a
            href={routeToPath({ view: 'bookmarks' })}
            onClick={(e) => {
              e.preventDefault();
              if (!user) {
                openAuthModal('login');
                return;
              }
              navigate({ view: 'bookmarks' });
            }}
            className="relative inline-flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors shrink-0"
            aria-label={t.navBookmarks}
          >
            <Bookmark className="w-4 h-4" />
            {bookmarkIds.length > 0 && (
              <span className="absolute -top-1.5 -start-1.5 min-w-5 h-5 px-1 rounded-full bg-slate-900 text-white text-[11px] font-semibold flex items-center justify-center tabular-nums">
                {formatNumber(bookmarkIds.length, locale)}
              </span>
            )}
          </a>

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="relative inline-flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors shrink-0"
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
              className="px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {!hasAdmin ? t.setupLogin : t.loginRegister}
            </button>
          ) : (
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0"
                aria-expanded={accountMenuOpen}
                aria-label={isEn ? 'Account menu' : 'منوی حساب کاربری'}
              >
                <User className="w-4 h-4 text-slate-600" />
                <span className="hidden sm:inline max-w-[110px] truncate">{user.fullName}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>

              {accountMenuOpen && (
                <div
                  className="absolute end-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-lg py-2 z-50"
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
                    className="w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2.5"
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
                    className="w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2.5"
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
                    className="w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2.5"
                  >
                    <Bookmark className="w-4 h-4 text-slate-500" />
                    <span>
                      {t.navBookmarks} ({formatNumber(bookmarkIds.length, locale)})
                    </span>
                  </a>

                  {isWarehouseStaff && (
                    <a
                      href={routeToPath({ view: 'warehouse' })}
                      onClick={(e) => {
                        e.preventDefault();
                        setAccountMenuOpen(false);
                        navigate({ view: 'warehouse' });
                      }}
                      className="w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2.5"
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
                      className="w-full px-4 py-2 text-sm text-blue-700 font-medium hover:bg-blue-50 flex items-center gap-2.5"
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
                    className="w-full px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2.5"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{t.logout}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Mobile / Tablet Navigation Drawer */}
      {menuOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
          {navItems.map((item) => (
            <a
              key={routeToPath(item.target)}
              href={routeToPath(item.target)}
              onClick={(e) => {
                e.preventDefault();
                navigate(item.target);
                setMenuOpen(false);
              }}
              className={`block w-full text-start px-3 py-2.5 rounded-lg text-sm font-medium ${
                item.active
                  ? 'bg-slate-100 text-slate-900'
                  : item.accent
                  ? 'text-blue-700 hover:bg-blue-50'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item.label}
            </a>
          ))}

          {settings.enabledLocales.length > 1 && (
            <div className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between px-3 py-1.5">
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
      )}
    </div>
  );
};
