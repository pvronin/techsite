import type { Metadata } from 'next';
import React from 'react';
import { CompareView } from '../../components/CompareView';

export const metadata: Metadata = {
  title: 'مقایسه هم‌زمان دو محصول | آواتک',
  description:
    'مقایسه دقیق مشخصات فنی، پردازنده، رم، قیمت و امتیاز کاربران دو محصول در فروشگاه آواتک.',
};

export default function ComparePage() {
  return <CompareView />;
}
