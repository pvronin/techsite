import React, { useEffect, useState } from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { StorefrontView } from './components/StorefrontView';
import { ProductDetailView } from './components/ProductDetailView';
import { CompareView } from './components/CompareView';
import { CompareDock } from './components/CompareDock';
import { DealsView } from './components/DealsView';
import { NotFoundView } from './components/NotFoundView';
import { AboutView } from './components/AboutView';
import { ContactView } from './components/ContactView';
import { ProfileView } from './components/ProfileView';
import { BookmarksView } from './components/BookmarksView';
import { OrdersView } from './components/OrdersView';
import { WarehousePanel } from './components/WarehousePanel';
import { AdminPanel } from './components/AdminPanel';
import { AuthModal } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';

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
  const { user, route, locale, t, toastMessage, navigate, openAuthModal } = useStore();
  const isEn = locale === 'en';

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
        return <StorefrontView />;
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
      <Navbar />

      <div className="flex-1">{renderMain()}</div>

      <CompareDock />

      <Footer />

      <AuthModal />
      <CartDrawer />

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
