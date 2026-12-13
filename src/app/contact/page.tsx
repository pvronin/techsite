import type { Metadata } from 'next';
import React from 'react';
import { ContactView } from '../../components/ContactView';

export const revalidate = 300;

export const metadata: Metadata = {
  title: 'تماس با ما و پشتیبانی تخصصی | آواتک',
  description: 'ارسال پیام، مشاوره پیش از خرید لپ‌تاپ و موبایل و پیگیری پشتیبانی مشتریان در آواتک.',
  alternates: { canonical: '/contact' },
  openGraph: {
    title: 'تماس با ما و پشتیبانی تخصصی | آواتک',
    description:
      'ارسال پیام، مشاوره پیش از خرید لپ‌تاپ و موبایل و پیگیری پشتیبانی مشتریان در آواتک.',
    url: '/contact',
  },
};

export default function ContactPage() {
  return <ContactView />;
}
