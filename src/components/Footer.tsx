import React from 'react';
import { Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { getCategoryLabel } from '../shared/i18n';
import { routeToPath } from '../shared/routing';

export const Footer: React.FC = () => {
  const { settings, categories, locale, t, navigate, user, openAuthModal } = useStore();
  const isEn = locale === 'en';
  const brandLabel = isEn ? t.brandName : settings.storeName || t.brandName;

  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-10">
        {/* Brand Column */}
        <div className="md:col-span-5 space-y-4">
          <div className="flex items-center gap-2">
            <span className="text-xl font-extrabold text-slate-900">{brandLabel}</span>
            <span className="text-xs text-slate-500">· {t.brandTagline}</span>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed max-w-md">{t.footerDesc}</p>
          <div className="flex items-center gap-2 text-xs text-emerald-700 font-semibold">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{t.footerWarranty}</span>
          </div>
        </div>

        {/* Categories Links */}
        <div className="md:col-span-2 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">{t.footerCategories}</h3>
          <ul className="space-y-2 text-xs text-slate-600">
            <li>
              <a
                href={routeToPath({ view: 'store' })}
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ view: 'store' });
                }}
                className="hover:text-blue-700 transition-colors"
              >
                {t.viewAllProducts}
              </a>
            </li>
            {categories.map((cat) => (
              <li key={cat.slug}>
                <a
                  href={routeToPath({ view: 'category', categorySlug: cat.slug })}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ view: 'category', categorySlug: cat.slug });
                  }}
                  className="hover:text-blue-700 transition-colors"
                >
                  {getCategoryLabel(cat.slug, categories, locale)}
                </a>
              </li>
            ))}
          </ul>
        </div>

        {/* Pages & Account Links */}
        <div className="md:col-span-2 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">{t.footerQuickLinks}</h3>
          <ul className="space-y-2 text-xs text-slate-600">
            <li>
              <a
                href={routeToPath({ view: 'deals' })}
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ view: 'deals' });
                }}
                className="hover:text-blue-700 transition-colors font-semibold text-red-600"
              >
                {t.navDeals}
              </a>
            </li>
            <li>
              <a
                href={routeToPath({ view: 'compare' })}
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ view: 'compare' });
                }}
                className="hover:text-blue-700 transition-colors"
              >
                {t.navCompare}
              </a>
            </li>
            <li>
              <a
                href={routeToPath({ view: 'about' })}
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ view: 'about' });
                }}
                className="hover:text-blue-700 transition-colors"
              >
                {t.navAbout}
              </a>
            </li>
            <li>
              <a
                href={routeToPath({ view: 'contact' })}
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ view: 'contact' });
                }}
                className="hover:text-blue-700 transition-colors"
              >
                {t.navContact}
              </a>
            </li>
            <li>
              <a
                href={routeToPath({ view: 'orders' })}
                onClick={(e) => {
                  e.preventDefault();
                  if (!user) {
                    openAuthModal('login');
                    return;
                  }
                  navigate({ view: 'orders' });
                }}
                className="hover:text-blue-700 transition-colors"
              >
                {t.navOrders}
              </a>
            </li>
            <li>
              <a
                href={routeToPath({ view: 'profile' })}
                onClick={(e) => {
                  e.preventDefault();
                  if (!user) {
                    openAuthModal('login');
                    return;
                  }
                  navigate({ view: 'profile' });
                }}
                className="hover:text-blue-700 transition-colors"
              >
                {t.navProfile}
              </a>
            </li>
          </ul>
        </div>

        {/* Contact Info */}
        <div className="md:col-span-3 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">{t.footerContact}</h3>
          <ul className="space-y-2.5 text-xs text-slate-600">
            <li className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-slate-400 shrink-0" />
              <span dir="ltr" className="font-mono">021-88904510</span>
            </li>
            <li className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-slate-400 shrink-0" />
              <span dir="ltr" className="font-mono">support@avatech.ir</span>
            </li>
            <li className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <span>
                {isEn
                  ? 'Tehran, Valiasr St, AvaTech Hardware Center, Unit 12'
                  : 'تهران، خیابان ولیعصر، مرکز فناوری آواتک، واحد ۱۲'}
              </span>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-100 bg-slate-50/70">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-4 flex items-center justify-center sm:justify-between text-xs text-slate-500">
          <span>
            © {isEn ? '2026' : '۱۴۰۵'} {brandLabel} — {t.footerCopyright}
          </span>
        </div>
      </div>
    </footer>
  );
};
