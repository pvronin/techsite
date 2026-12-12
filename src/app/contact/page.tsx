import type { Metadata } from 'next';
import React from 'react';
import { ContactView } from '../../components/ContactView';

export const metadata: Metadata = {
  title: 'تماس با ما و پشتیبانی تخصصی | آواتک',
  description: 'ارسال پیام، مشاوره پیش از خرید لپ‌تاپ و موبایل و پیگیری پشتیبانی مشتریان در آواتک.',
};

export default function ContactPage() {
  return <ContactView />;
}
