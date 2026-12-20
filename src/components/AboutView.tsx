'use client';

import React from 'react';
import Image from 'next/image';
import { ArrowLeft, CheckCircle2, Cpu, ShieldCheck, Truck, Warehouse } from 'lucide-react';
import { useUiStore } from '../context/StoreContext';
import { routeToPath } from '../shared/routing';
import { ScrollReveal } from './ui/ScrollReveal';

export const AboutView: React.FC = () => {
  const { settings, navigate } = useUiStore();
  const siteName = settings.storeName || 'آواتک';

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10 space-y-12">
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-4">
          <p className="text-xs font-semibold text-blue-700">درباره فروشگاه تخصصی {siteName}</p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 leading-snug">
            تجربه خرید فنی، شفاف و بدون ابهام برای علاقه‌مندان و مهندسان سخت‌افزار
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {siteName} با هدف ایجاد یک مرجع تخصصی و قابل اعتماد در حوزه تامین لپ‌تاپ، تلفن همراه و
            تجهیزات جانبی شکل گرفته است. ما باور داریم خریدار سخت‌افزار حق دارد پیش از ثبت سفارش،
            مشخصات دقیق پردازنده، رم، حافظه، موجودی واقعی قفسه انبار و تجربه خریداران پیشین را بدون
            اغراق تبلیغاتی ببیند.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href={routeToPath({ view: 'store' })}
              onClick={(e) => {
                e.preventDefault();
                navigate({ view: 'store' });
              }}
              className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 inline-flex items-center gap-2"
            >
              <span>مشاهده کاتالوگ محصولات</span>
              <ArrowLeft className="w-4 h-4" />
            </a>
            <a
              href={routeToPath({ view: 'contact' })}
              onClick={(e) => {
                e.preventDefault();
                navigate({ view: 'contact' });
              }}
              className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50"
            >
              گفتگو با کارشناسان فنی
            </a>
          </div>
        </div>

        <div className="relative lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 aspect-[4/3] bg-slate-100">
          <Image
            src="/assets/images/hero_tech_studio_1796758617619.jpg"
            alt={`فضای استودیویی ${siteName}`}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 40vw"
            className="object-cover"
          />
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <ScrollReveal direction="up" delayStep={0} className="h-full">
          <div className="h-full bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <ShieldCheck className="w-6 h-6 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900">تضمین اصالت و پلمپ</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              تمامی لپ‌تاپ‌ها و گوشی‌های هوشمند با تطبیق شماره سریال، برچسب رجیستری قانونی و گارانتی
              معتبر عرضه می‌شوند.
            </p>
          </div>
        </ScrollReveal>

        <ScrollReveal direction="up" delayStep={1} className="h-full">
          <div className="h-full bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <Warehouse className="w-6 h-6 text-blue-700" />
            <h2 className="text-base font-bold text-slate-900">انبارداری متصل به لحظه</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              هر کالا دارای کد اختصاصی SKU و کد قفسه فیزیکی است تا پس از ثبت سفارش، کسر موجودی و
              بسته‌بندی بدون خطا انجام شود.
            </p>
          </div>
        </ScrollReveal>

        <ScrollReveal direction="up" delayStep={2} className="h-full">
          <div className="h-full bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <Cpu className="w-6 h-6 text-slate-900" />
            <h2 className="text-base font-bold text-slate-900">فیلتر دقیق مشخصات فنی</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              دسته‌بندی، برند، ظرفیت رم و حافظه داخلی به‌صورت استاندارد تعریف شده‌اند تا مقایسه
              محصولات دقیق و سریع باشد.
            </p>
          </div>
        </ScrollReveal>

        <ScrollReveal direction="up" delayStep={3} className="h-full">
          <div className="h-full bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <Truck className="w-6 h-6 text-amber-600" />
            <h2 className="text-base font-bold text-slate-900">ارسال مطمئن سراسری</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              بسته‌بندی چندلایه ضدضربه به همراه کد رهگیری اختصاصی در بخش «سفارش‌های من» برای کلیه
              سفارش‌ها ارائه می‌گردد.
            </p>
          </div>
        </ScrollReveal>
      </section>

      <ScrollReveal direction="up">
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">تعهدات شفافیت دیدگاه و امتیازدهی</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>هر کاربر مجاز به ثبت تنها یک دیدگاه و امتیاز (۰ تا ۵) برای هر کالا است.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                ثبت جداگانه نقاط قوت و نقاط ضعف برای تصمیم‌گیری واقع‌بینانه خریداران بعدی.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>به‌روزرسانی خودکار میانگین امتیاز محصول هم‌زمان با تایید دیدگاه‌ها.</span>
            </div>
          </div>
        </section>
      </ScrollReveal>
    </main>
  );
};
