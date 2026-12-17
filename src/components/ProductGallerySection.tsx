'use client';

import React from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, Cpu } from 'lucide-react';
import { formatNumber } from '../shared/i18n';
import { isOptimizableLocalImage } from '../shared/media';
import type { LocaleCode, Product } from '../shared/types';

interface ProductGallerySectionProps {
  product: Product;
  galleryImages: string[];
  activeImage: string;
  selectedImageIndex: number;
  onSelectImage: (index: number) => void;
  imgError: boolean;
  onImageError: () => void;
  locale: LocaleCode;
}

export const ProductGallerySection: React.FC<ProductGallerySectionProps> = ({
  product,
  galleryImages,
  activeImage,
  selectedImageIndex,
  onSelectImage,
  imgError,
  onImageError,
  locale,
}) => {
  const isEn = locale === 'en';
  const total = galleryImages.length;

  const goPrev = () => {
    if (total <= 1) return;
    onSelectImage((selectedImageIndex - 1 + total) % total);
  };

  const goNext = () => {
    if (total <= 1) return;
    onSelectImage((selectedImageIndex + 1) % total);
  };

  return (
    <div className="space-y-3">
      <div className="avatech-product-gallery-main group relative border border-slate-200/90 rounded-2xl overflow-hidden aspect-[4/3] flex items-center justify-center shadow-[var(--avatech-shadow-card)]">
        {!imgError && activeImage ? (
          <Image
            src={activeImage}
            alt={`${product.title} - ${formatNumber(selectedImageIndex + 1, locale)}`}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 58vw"
            unoptimized={!isOptimizableLocalImage(activeImage)}
            onError={onImageError}
            className="object-contain p-6 sm:p-8 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-slate-400">
            <Cpu className="w-12 h-12 mb-2" />
            <span>{product.title}</span>
          </div>
        )}

        {total > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label={isEn ? 'Previous photo' : 'تصویر قبلی'}
              className="absolute start-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl bg-white/85 backdrop-blur-md border border-white/70 text-slate-800 shadow-sm opacity-90 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-white active:scale-95 transition-all inline-flex items-center justify-center"
            >
              {isEn ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label={isEn ? 'Next photo' : 'تصویر بعدی'}
              className="absolute end-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl bg-white/85 backdrop-blur-md border border-white/70 text-slate-800 shadow-sm opacity-90 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-white active:scale-95 transition-all inline-flex items-center justify-center"
            >
              {isEn ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <div className="absolute bottom-3 end-3 px-2.5 py-1 rounded-lg bg-slate-900/75 backdrop-blur-md text-white text-[11px] font-bold tabular-nums pointer-events-none">
              {formatNumber(selectedImageIndex + 1, locale)} / {formatNumber(total, locale)}
            </div>
          </>
        )}
      </div>

      <div className="flex items-center gap-3 overflow-x-auto thin-scrollbar pb-1">
        {galleryImages.map((imgUrl, idx) => (
          <button
            key={`${imgUrl}-${idx}`}
            type="button"
            onClick={() => onSelectImage(idx)}
            className={`relative w-24 aspect-[4/3] rounded-xl overflow-hidden border-2 shrink-0 transition-all active:scale-95 bg-slate-100 ${
              selectedImageIndex === idx
                ? 'border-blue-700 ring-2 ring-blue-700/20 shadow-xs'
                : 'border-slate-200 opacity-75 hover:opacity-100 hover:border-slate-300'
            }`}
            aria-label={`${product.title} image ${idx + 1}`}
            aria-pressed={selectedImageIndex === idx}
          >
            <Image
              src={imgUrl}
              alt={`${product.title} ${idx + 1}`}
              fill
              sizes="96px"
              unoptimized={!isOptimizableLocalImage(imgUrl)}
              className="object-contain p-2"
            />
          </button>
        ))}
      </div>
    </div>
  );
};
