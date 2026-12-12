import type { Metadata } from 'next';
import React from 'react';
import { DealsView } from '../../components/DealsView';

export const metadata: Metadata = {
  title: 'تخفیف‌های ویژه زمان‌دار | آواتک',
  description: 'جشنواره‌های تخفیف گروهی و فروش شگفت‌انگیز زمان‌دار با قیمت مصوب در آواتک.',
};

export default function DealsPage() {
  return <DealsView />;
}
