'use client';

import React from 'react';
import Image from 'next/image';
import { Cpu } from 'lucide-react';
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
}) => (
  <div className="space-y-3">
    <div className="relative border border-slate-200 rounded-2xl overflow-hidden aspect-[4/3] flex items-center justify-center bg-slate-100">
      {!imgError && activeImage ? (
        <Image
          src={activeImage}
          alt={`${product.title} - ${formatNumber(selectedImageIndex + 1, locale)}`}
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 58vw"
          unoptimized={!isOptimizableLocalImage(activeImage)}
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
            unoptimized={!isOptimizableLocalImage(imgUrl)}
            className="object-cover"
          />
        </button>
      ))}
    </div>
  </div>
);
