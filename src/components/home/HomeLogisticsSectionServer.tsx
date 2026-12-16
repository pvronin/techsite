import React from 'react';
import Link from 'next/link';
import { ShieldCheck, Truck, Warehouse } from 'lucide-react';
import type { LocaleCode } from '../../shared/types';

export function HomeLogisticsSectionServer({ locale }: { locale: LocaleCode }) {
  const isEn = locale === 'en';

  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 text-white border border-slate-800 rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-[0_20px_50px_-20px_rgba(15,23,42,0.45)]">
      <div className="lg:col-span-7 space-y-4">
        <p className="text-xs font-bold text-blue-300 tracking-wide">
          {isEn ? 'Integrated Sales & Smart Fulfillment' : 'زیرساخت فروش و پردازش یکپارچه'}
        </p>
        <h2 className="text-2xl sm:text-[1.75rem] font-extrabold leading-snug">
          {isEn
            ? 'Full Transparency from Spec Comparison to Official Invoice Delivery'
            : 'شفافیت کامل از مقایسه مشخصات تا تحویل با فاکتور رسمی'}
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
          {isEn
            ? 'Every item carries a verified SKU, real-time stock tracking, multi-angle photography, printable invoices, and verified buyer ratings with pros & cons.'
            : 'تمامی کالاهای ثبت‌شده در آواتک دارای کد اختصاصی (SKU)، کنترل اصالت فیزیکی، فاکتور قابل چاپ و دیدگاه‌های تخصصی خریداران با نقاط قوت و ضعف هستند.'}
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/about"
            className="px-5 py-2.5 rounded-xl bg-white text-slate-950 text-xs font-bold hover:bg-blue-50 active:scale-[0.98] transition-all shadow-xs"
          >
            {isEn ? 'About AvaTech' : 'درباره آواتک بیشتر بدانید'}
          </Link>
          <Link
            href="/contact"
            className="px-5 py-2.5 rounded-xl border border-white/20 bg-white/5 text-slate-100 text-xs font-semibold hover:bg-white/10 active:scale-[0.98] transition-all"
          >
            {isEn ? 'Pre-Sale Consultation' : 'مشاوره پیش از خرید و تماس با ما'}
          </Link>
        </div>
      </div>

      <div className="lg:col-span-5 bg-white/[0.04] border border-white/10 rounded-2xl divide-y divide-white/10 backdrop-blur-xs">
        <div className="p-4 sm:p-5 flex items-start gap-3.5">
          <span className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/25 inline-flex items-center justify-center shrink-0 mt-0.5">
            <ShieldCheck className="w-4 h-4 text-emerald-300" />
          </span>
          <div>
            <div className="text-sm font-bold text-white">
              {isEn ? 'Authenticity Guarantee' : 'تضمین اصالت و گارانتی'}
            </div>
            <p className="text-xs text-slate-300/90 mt-1 leading-relaxed">
              {isEn
                ? 'Factory seal and serial inspection prior to dispatch'
                : 'بررسی سریال و پلمپ کارخانه پیش از خروج از انبار'}
            </p>
          </div>
        </div>
        <div className="p-4 sm:p-5 flex items-start gap-3.5">
          <span className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-400/25 inline-flex items-center justify-center shrink-0 mt-0.5">
            <Warehouse className="w-4 h-4 text-blue-300" />
          </span>
          <div>
            <div className="text-sm font-bold text-white">
              {isEn ? 'Free In-Person Store Pickup' : 'تحویل حضوری یا ارسال سریع'}
            </div>
            <p className="text-xs text-slate-300/90 mt-1 leading-relaxed">
              {isEn
                ? 'Zero shipping fee on store pickup & 50% off for Mashhad/Neyshabur'
                : 'امکان خرید حضوری بدون هزینه ارسال و ۵۰٪ تخفیف ارسال برای مشهد و نیشابور'}
            </p>
          </div>
        </div>
        <div className="p-4 sm:p-5 flex items-start gap-3.5">
          <span className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/25 inline-flex items-center justify-center shrink-0 mt-0.5">
            <Truck className="w-4 h-4 text-amber-300" />
          </span>
          <div>
            <div className="text-sm font-bold text-white">
              {isEn ? 'Insured Shockproof Packaging' : 'ارسال ایمن و بیمه‌شده'}
            </div>
            <p className="text-xs text-slate-300/90 mt-1 leading-relaxed">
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
