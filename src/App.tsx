import React, { Suspense, lazy, useEffect, useState } from 'react';
import { StoreProvider, useAuthStore, useUiStore } from './context/StoreContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { CompareDock } from './components/CompareDock';

const StorefrontView = lazy(() =>
  import('./components/StorefrontView').then((m) => ({ default: m.StorefrontView }))
);
const ProductDetailView = lazy(() =>
  import('./components/ProductDetailView').then((m) => ({ default: m.ProductDetailView }))
);
const CompareView = lazy(() =>
  import('./components/CompareView').then((m) => ({ default: m.CompareView }))
);
const DealsView = lazy(() =>
  import('./components/DealsView').then((m) => ({ default: m.DealsView }))
);
const NotFoundView = lazy(() =>
  import('./components/NotFoundView').then((m) => ({ default: m.NotFoundView }))
);
const AboutView = lazy(() =>
  import('./components/AboutView').then((m) => ({ default: m.AboutView }))
);
const ContactView = lazy(() =>
  import('./components/ContactView').then((m) => ({ default: m.ContactView }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const BookmarksView = lazy(() =>
  import('./components/BookmarksView').then((m) => ({ default: m.BookmarksView }))
);
const OrdersView = lazy(() =>
  import('./components/OrdersView').then((m) => ({ default: m.OrdersView }))
);
const WarehousePanel = lazy(() =>
  import('./components/WarehousePanel').then((m) => ({ default: m.WarehousePanel }))
);
const AdminPanel = lazy(() =>
  import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const CartDrawer = lazy(() =>
  import('./components/CartDrawer').then((m) => ({ default: m.CartDrawer }))
);

const RouteLoadingFallback: React.FC = () => (
  <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10">
    <div className="bg-white border border-slate-200 rounded-2xl h-72 animate-pulse" />
  </main>
);

const CenterTopToast: React.FC<{
  toast: { id: number; text: string; type: 'success' | 'error' | 'info' } | null;
}> = ({ toast }) => {
  const [rendered, setRendered] = useState(toast);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (toast) {
      setRendered(toast);
      const raf = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf);
    }
    setVisible(false);
    const t = setTimeout(() => setRendered(null), 280);
    return () => clearTimeout(t);
  }, [toast]);

  if (!rendered) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`no-print fixed top-5 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-xl shadow-lg border text-xs sm:text-sm font-semibold max-w-[90vw] sm:max-w-md text-center transition-all duration-300 ease-out pointer-events-none ${
        visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 -translate-y-4 scale-95'
      } ${
        rendered.type === 'error'
          ? 'bg-red-50 border-red-200 text-red-800'
          : rendered.type === 'success'
          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
          : 'bg-slate-900 border-slate-800 text-white'
      }`}
    >
      {rendered.text}
    </div>
  );
};

const AppShell: React.FC = () => {
  const { user } = useAuthStore();
  const { route, locale, t, toastMessage, navigate, openAuthModal } = useUiStore();
  const isEn = locale === 'en';

  const isFullscreenPanel =
    (route.view === 'admin' && user?.role === 'admin') ||
    (route.view === 'warehouse' && (user?.role === 'warehouse_keeper' || user?.role === 'admin'));

  const renderAuthRequired = (message: string) => (
    <main className="max-w-lg mx-auto my-16 bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
      <p className="text-base font-bold text-slate-900">{message}</p>
      <button
        type="button"
        onClick={() => openAuthModal('login')}
        className="px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold"
      >
        {t.loginRegister}
      </button>
    </main>
  );

  const renderMain = () => {
    switch (route.view) {
      case 'home':
        return <HomeView />;
      case 'store':
        return <StorefrontView initialQuery={route.query} />;
      case 'category':
        return <StorefrontView categorySlug={route.categorySlug} />;
      case 'product':
        return <ProductDetailView slugOrId={route.slugOrId} />;
      case 'deals':
        return <DealsView />;
      case 'compare':
        return <CompareView />;
      case 'about':
        return <AboutView />;
      case 'contact':
        return <ContactView />;
      case 'profile':
        if (!user) {
          return renderAuthRequired(
            isEn
              ? 'Please sign in to view or edit your profile'
              : 'برای مشاهده و ویرایش پروفایل وارد حساب کاربری شوید'
          );
        }
        return <ProfileView />;
      case 'bookmarks':
        if (!user) {
          return renderAuthRequired(
            isEn
              ? 'Please sign in to view your bookmarks'
              : 'برای مشاهده علاقه‌مندی‌ها وارد حساب کاربری شوید'
          );
        }
        return <BookmarksView />;
      case 'orders':
        if (!user) {
          return renderAuthRequired(
            isEn
              ? 'Please sign in to view your orders'
              : 'برای مشاهده سفارش‌ها وارد حساب کاربری شوید'
          );
        }
        return <OrdersView />;
      case 'warehouse':
        if (user?.role !== 'warehouse_keeper' && user?.role !== 'admin') {
          return (
            <main className="max-w-lg mx-auto my-16 bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
              <p className="text-base font-bold text-slate-900">
                {isEn
                  ? 'Access to warehouse panel is restricted'
                  : 'دسترسی به پنل انباردار مجاز نیست'}
              </p>
              <button
                type="button"
                onClick={() => navigate({ view: 'home' })}
                className="px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold"
              >
                {t.backHome}
              </button>
            </main>
          );
        }
        return <WarehousePanel />;
      case 'admin':
        if (user?.role !== 'admin') {
          return (
            <main className="max-w-lg mx-auto my-16 bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
              <p className="text-base font-bold text-slate-900">
                {isEn
                  ? 'Admin dashboard access is restricted to administrators'
                  : 'دسترسی به پنل مدیریت فقط برای مدیر سایت مجاز است'}
              </p>
              <button
                type="button"
                onClick={() => navigate({ view: 'home' })}
                className="px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold"
              >
                {t.backHome}
              </button>
            </main>
          );
        }
        return <AdminPanel />;
      case 'not_found':
        return <NotFoundView path={route.path} />;
      default:
        return <NotFoundView path="" />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {!isFullscreenPanel && <Navbar />}

      <div className="flex-1 min-w-0 w-full">
        <Suspense fallback={<RouteLoadingFallback />}>{renderMain()}</Suspense>
      </div>

      {!isFullscreenPanel && <CompareDock />}

      {!isFullscreenPanel && <Footer />}

      <Suspense fallback={null}>
        <AuthModal />
        <CartDrawer />
      </Suspense>

      <CenterTopToast toast={toastMessage} />
    </div>
  );
};

export default function App() {
  return (
    <StoreProvider>
      <AppShell />
    </StoreProvider>
  );
}
