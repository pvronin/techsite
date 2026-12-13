import React from 'react';
import Link from 'next/link';
import { ShieldCheck, Truck, Warehouse } from 'lucide-react';
import type { LocaleCode } from '../../shared/types';

export function HomeLogisticsSectionServer({ locale }: { locale: LocaleCode }) {
  const isEn = locale === 'en';

  return (
    <section className="bg-slate-900 text-white rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
      <div className="lg:col-span-7 space-y-4">
        <p className="text-xs font-semibold text-blue-400">
          {isEn ? 'Integrated Sales & Smart Fulfillment' : 'زیرساخت فروش و پردازش یکپارچه'}
        </p>
        <h2 className="text-2xl font-extrabold leading-snug">
          {isEn
            ? 'Full Transparency from Spec Comparison to Official Invoice Delivery'
            : 'شفافیت کامل از مقایسه مشخصات تا تحویل با فاکتور رسمی'}
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          {isEn
            ? 'Every item carries a verified SKU, real-time stock tracking, multi-angle photography, printable invoices, and verified buyer ratings with pros & cons.'
            : 'تمامی کالاهای ثبت‌شده در آواتک دارای کد اختصاصی (SKU)، کنترل اصالت فیزیکی، فاکتور قابل چاپ و دیدگاه‌های تخصصی خریداران با نقاط قوت و ضعف هستند.'}
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/about"
            className="px-5 py-2.5 rounded-xl bg-white text-slate-900 text-xs font-bold hover:bg-blue-50 transition-colors"
          >
            {isEn ? 'About AvaTech' : 'درباره آواتک بیشتر بدانید'}
          </Link>
          <Link
            href="/contact"
            className="px-5 py-2.5 rounded-xl border border-slate-700 text-slate-100 text-xs font-semibold hover:bg-slate-800 transition-colors"
          >
            {isEn ? 'Pre-Sale Consultation' : 'مشاوره پیش از خرید و تماس با ما'}
          </Link>
        </div>
      </div>

      <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-4">
        <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-4 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-bold">
              {isEn ? 'Authenticity Guarantee' : 'تضمین اصالت و گارانتی'}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {isEn
                ? 'Factory seal and serial inspection prior to dispatch'
                : 'بررسی سریال و پلمپ کارخانه پیش از خروج از انبار'}
            </p>
          </div>
        </div>
        <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-4 flex items-start gap-3">
          <Warehouse className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-bold">
              {isEn ? 'Free In-Person Store Pickup' : 'تحویل حضوری یا ارسال سریع'}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {isEn
                ? 'Zero shipping fee on store pickup & 50% off for Mashhad/Neyshabur'
                : 'امکان خرید حضوری بدون هزینه ارسال و ۵۰٪ تخفیف ارسال برای مشهد و نیشابور'}
            </p>
          </div>
        </div>
        <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-4 flex items-start gap-3">
          <Truck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-bold">
              {isEn ? 'Insured Shockproof Packaging' : 'ارسال ایمن و بیمه‌شده'}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {isEn
                ? 'Protective packaging engineered for high-value electronics'
                : 'بسته‌بندی ضدضربه استاندارد برای تجهیزات حساس دیجیتال'}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
