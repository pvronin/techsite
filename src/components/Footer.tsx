'use client';

import React from 'react';
import { Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import {
  useAuthUserStore,
  useTaxonomyStore,
  useUiActions,
  useUiCoreStore,
} from '../context/StoreContext';
import { getCategoryLabel } from '../shared/i18n';
import { routeToPath } from '../shared/routing';
import { OFFICIAL_SOCIAL_CHANNELS, PERSONAL_SUPPORT_ACCOUNTS } from '../shared/social';
import { BrandLogo } from './BrandLogo';
import { SocialPlatformIcon } from './SocialPlatformIcon';
import { ScrollReveal } from './ui/ScrollReveal';

export const Footer: React.FC = () => {
  const { categories } = useTaxonomyStore();
  const { settings, locale, t } = useUiCoreStore();
  const { navigate, openAuthModal } = useUiActions();
  const { user } = useAuthUserStore();
  const isEn = locale === 'en';
  const brandLabel = isEn ? t.brandName : settings.storeName || t.brandName;

  return (
    <footer className="avatech-footer mt-16 border-t border-slate-200/90">
      <ScrollReveal variant="subtle">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-10">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-4">
            <a
              href={routeToPath({ view: 'home' })}
              onClick={(e) => {
                e.preventDefault();
                navigate({ view: 'home' });
              }}
              className="inline-block"
            >
              <BrandLogo label={brandLabel} tagline={t.brandTagline} />
            </a>
            <p className="text-sm text-slate-600 leading-relaxed max-w-md">{t.footerDesc}</p>
            <div className="inline-flex items-center gap-2 text-xs text-emerald-700 font-semibold bg-emerald-50/70 border border-emerald-200/70 px-3 py-1.5 rounded-lg">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{t.footerWarranty}</span>
            </div>
          </div>

          {/* Categories Links */}
          <div className="md:col-span-2 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">{t.footerCategories}</h3>
            <ul className="space-y-2.5 text-xs text-slate-600">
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
            <ul className="space-y-2.5 text-xs text-slate-600">
              <li>
                <a
                  href={routeToPath({ view: 'deals' })}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate({ view: 'deals' });
                  }}
                  className="hover:text-red-700 transition-colors font-semibold text-red-600"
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
                  href={routeToPath({ view: 'bookmarks' })}
                  onClick={(e) => {
                    e.preventDefault();
                    if (!user) {
                      openAuthModal('login');
                      return;
                    }
                    navigate({ view: 'bookmarks' });
                  }}
                  className="hover:text-blue-700 transition-colors"
                >
                  {t.navBookmarks}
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
                <span dir="ltr" className="font-mono">
                  021-88904510
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                <span dir="ltr" className="font-mono">
                  support@avatech.ir
                </span>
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

            <div className="pt-2.5 border-t border-slate-100 space-y-2">
              <div className="text-[11px] font-bold text-slate-700">
                {isEn ? 'Social Channels & Direct Support' : 'شبکه‌های اجتماعی و پشتیبانی مستقیم'}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {OFFICIAL_SOCIAL_CHANNELS.map((ch) => (
                  <a
                    key={ch.id}
                    href={ch.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={isEn ? ch.titleEn : ch.titleFa}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white hover:border-slate-900 active:scale-[0.98] text-[11px] font-medium text-slate-700 transition-all"
                  >
                    <SocialPlatformIcon platform={ch.platform} className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {ch.platform === 'instagram'
                        ? isEn
                          ? 'Instagram'
                          : 'اینستاگرام'
                        : ch.platform === 'telegram'
                          ? isEn
                            ? 'Telegram'
                            : 'تلگرام'
                          : isEn
                            ? 'Bale'
                            : 'بله'}
                    </span>
                  </a>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {PERSONAL_SUPPORT_ACCOUNTS.map((sp) => {
                  const isTg = sp.platform === 'telegram';
                  return (
                    <a
                      key={sp.id}
                      href={sp.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={isEn ? sp.titleEn : sp.titleFa}
                      aria-label={isEn ? sp.titleEn : sp.titleFa}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold active:scale-[0.98] transition-all ${
                        isTg
                          ? 'border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-600 hover:text-white hover:border-sky-600'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white hover:border-emerald-600'
                      }`}
                    >
                      <SocialPlatformIcon platform={sp.platform} className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isTg
                          ? isEn
                            ? 'Telegram Support'
                            : 'تلگرام پشتیبانی'
                          : isEn
                            ? 'Bale Support'
                            : 'بله پشتیبانی'}
                      </span>
                    </a>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </ScrollReveal>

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
