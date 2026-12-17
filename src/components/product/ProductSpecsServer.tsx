import React from 'react';
import type { LocaleCode, Product } from '../../shared/types';

const SPEC_LABELS: Record<LocaleCode, Record<string, string>> = {
  fa: {
    processor: 'پردازنده (CPU)',
    ram: 'حافظه رم (RAM)',
    storage: 'حافظه داخلی',
    display: 'نمایشگر',
    gpu: 'پردازنده گرافیکی (GPU)',
    camera: 'دوربین',
    battery: 'باتری و شارژ',
    connectivity: 'اتصالات و شبکه',
    weight: 'وزن',
    os: 'سیستم‌عامل',
    warranty: 'گارانتی',
  },
  en: {
    processor: 'Processor (CPU)',
    ram: 'Memory (RAM)',
    storage: 'Internal Storage',
    display: 'Display',
    gpu: 'Graphics (GPU)',
    camera: 'Camera',
    battery: 'Battery & Charging',
    connectivity: 'Connectivity',
    weight: 'Weight',
    os: 'Operating System',
    warranty: 'Warranty',
  },
  ar: {
    processor: 'المعالج (CPU)',
    ram: 'الذاكرة (RAM)',
    storage: 'السعة التخزينية',
    display: 'الشاشة',
    gpu: 'معالج الرسوميات',
    camera: 'الكاميرا',
    battery: 'البطارية والشحن',
    connectivity: 'الاتصالات',
    weight: 'الوزن',
    os: 'نظام التشغيل',
    warranty: 'الضمان',
  },
};

export function ProductSpecsServer({
  product,
  locale,
  specsHeading,
}: {
  product: Product;
  locale: LocaleCode;
  specsHeading: string;
}) {
  const specLabelMap = SPEC_LABELS[locale] || SPEC_LABELS.fa;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-8 space-y-4 sm:space-y-5">
      <h2 className="text-base sm:text-lg font-bold text-slate-900">{specsHeading}</h2>
      <p className="text-sm text-slate-600 leading-relaxed">{product.description}</p>
      <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
        {Object.entries(product.specs).map(([key, val]) => {
          if (!val) return null;
          return (
            <div key={key} className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 text-sm">
              <span className="text-slate-500 font-medium">{specLabelMap[key] || key}</span>
              <span
                dir="auto"
                className="sm:col-span-2 text-slate-900 font-medium min-w-0 break-words"
              >
                {val}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
