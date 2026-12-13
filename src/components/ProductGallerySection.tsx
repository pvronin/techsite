'use client';

import React from 'react';
import Image from 'next/image';
import { Cpu } from 'lucide-react';
import { formatNumber } from '../shared/i18n';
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
  specsHeading: string;
  specLabelMap: Record<string, string>;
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
  specsHeading,
  specLabelMap,
}) => (
  <div className="lg:col-span-7 space-y-8">
    <div className="space-y-3">
      <div className="relative border border-slate-200 rounded-2xl overflow-hidden aspect-[4/3] flex items-center justify-center bg-slate-100">
        {!imgError && activeImage ? (
          <Image
            src={activeImage}
            alt={`${product.title} - ${formatNumber(selectedImageIndex + 1, locale)}`}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 58vw"
            unoptimized={!activeImage.startsWith('/assets/images/')}
            onError={onImageError}
            className="object-cover"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-slate-400">
            <Cpu className="w-12 h-12 mb-2" />
            <span>{product.title}</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 overflow-x-auto pb-1">
        {galleryImages.map((imgUrl, idx) => (
          <button
            key={`${imgUrl}-${idx}`}
            type="button"
            onClick={() => onSelectImage(idx)}
            className={`relative w-24 aspect-[4/3] rounded-xl overflow-hidden border-2 shrink-0 transition-all bg-slate-100 ${
              selectedImageIndex === idx
                ? 'border-blue-700 ring-2 ring-blue-700/20'
                : 'border-slate-200 opacity-75 hover:opacity-100'
            }`}
            aria-label={`${product.title} image ${idx + 1}`}
            aria-pressed={selectedImageIndex === idx}
          >
            <Image
              src={imgUrl}
              alt={`${product.title} ${idx + 1}`}
              fill
              sizes="96px"
              unoptimized={!imgUrl.startsWith('/assets/images/')}
              className="object-cover"
            />
          </button>
        ))}
      </div>
    </div>

    <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
      <h2 className="text-lg font-bold text-slate-900">{specsHeading}</h2>
      <p className="text-sm text-slate-600 leading-relaxed">{product.description}</p>
      <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
        {Object.entries(product.specs).map(([key, val]) => {
          if (!val) return null;
          return (
            <div key={key} className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 text-sm">
              <span className="text-slate-500 font-medium">{specLabelMap[key] || key}</span>
              <span dir="auto" className="sm:col-span-2 text-slate-900 font-medium min-w-0 break-words">
                {val}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  </div>
);
