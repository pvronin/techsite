import type { Metadata } from 'next';
import React from 'react';
import '@fontsource/vazirmatn/400.css';
import '@fontsource/vazirmatn/500.css';
import '@fontsource/vazirmatn/600.css';
import '@fontsource/vazirmatn/700.css';
import '@fontsource/vazirmatn/800.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/600.css';
import './globals.css';
import { getPublicBootstrapData } from '../../server/services/storefront-data';
import { StoreProvider } from '../context/StoreContext';
import { AppChrome } from '../components/AppChrome';

export const dynamic = 'force-dynamic';

const rawAppUrl = process.env.APP_URL?.trim();
const safeAppUrl =
  rawAppUrl && rawAppUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(rawAppUrl)
    ? rawAppUrl
    : 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(safeAppUrl),
  title: 'آواتک | فروشگاه تخصصی لپ‌تاپ، موبایل و لوازم جانبی',
  description:
    'فروشگاه تخصصی خرید و فروش لپ‌تاپ، موبایل و لوازم جانبی با پنل مدیریت جامع، پنل انبارداری، گارانتی اصالت و موجودی لحظه‌ای.',
  openGraph: {
    title: 'آواتک | فروشگاه تخصصی لپ‌تاپ، موبایل و لوازم جانبی',
    description:
      'فروشگاه تخصصی خرید و فروش لپ‌تاپ، موبایل و لوازم جانبی با پنل مدیریت جامع، پنل انبارداری، گارانتی اصالت و موجودی لحظه‌ای.',
    type: 'website',
    images: ['/assets/images/hero_tech_studio_1796758617619.jpg'],
  },
  icons: {
    icon: '/favicon.svg',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const initialBootstrap = getPublicBootstrapData();
  const defaultLocale = initialBootstrap.settings.defaultLocale || 'fa';
  const dir = defaultLocale === 'en' ? 'ltr' : 'rtl';

  return (
    <html lang={defaultLocale} dir={dir} data-scroll-behavior="smooth">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <StoreProvider initialBootstrap={initialBootstrap}>
          <AppChrome>{children}</AppChrome>
        </StoreProvider>
      </body>
    </html>
  );
}
