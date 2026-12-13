import type { Metadata } from 'next';
import React from 'react';
import { AboutView } from '../../components/AboutView';

export const revalidate = 300;

export const metadata: Metadata = {
  title: 'درباره ما و تضمین اصالت | آواتک',
  description:
    'آشنایی با استانداردهای کنترل کیفیت، گارانتی رسمی و زیرساخت لجستیک و انبارداری هوشمند آواتک.',
  alternates: { canonical: '/about' },
  openGraph: {
    title: 'درباره ما و تضمین اصالت | آواتک',
    description:
      'آشنایی با استانداردهای کنترل کیفیت، گارانتی رسمی و زیرساخت لجستیک و انبارداری هوشمند آواتک.',
    url: '/about',
  },
};

export default function AboutPage() {
  return <AboutView />;
}
