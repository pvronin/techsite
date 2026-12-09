import React, { useState } from 'react';
import { CheckCircle2, Clock, Mail, MapPin, Phone, Send } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { api } from '../services/api';
import { SeoHead } from './SeoHead';

export const ContactView: React.FC = () => {
  const { user, settings, showToast } = useStore();
  const [name, setName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const siteName = settings.storeName || 'آواتک';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.submitContact({ name, email, phone, subject, message });
      setSubmitted(true);
      setSubject('');
      setMessage('');
      showToast('پیام شما با موفقیت برای پشتیبانی ارسال شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ارسال پیام', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10 space-y-8">
      <SeoHead
        title={`تماس با ما و پشتیبانی مشتریان | ${siteName}`}
        description={`ارسال درخواست مشاوره خرید لپ‌تاپ و موبایل، پیگیری سفارش و ارتباط مستقیم با تیم پشتیبانی ${siteName}.`}
        canonicalPath="/contact"
      />

      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">تماس با ما</h1>
        <p className="text-sm text-slate-500 mt-1">
          سوالات فنی پیش از خرید، پیگیری گارانتی یا پیشنهادهای خود را مستقیم برای تیم ما ارسال کنید.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <h2 className="text-base font-bold text-slate-900">اطلاعات تماس فروشگاه</h2>
          <div className="space-y-4 text-sm text-slate-600">
            <div className="flex items-start gap-3">
              <Phone className="w-4 h-4 text-blue-700 shrink-0 mt-1" />
              <div>
                <div className="font-semibold text-slate-900">تلفن پشتیبانی و مشاوره</div>
                <div dir="ltr" className="font-mono text-xs mt-0.5 text-right">
                  021-88904510
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Mail className="w-4 h-4 text-blue-700 shrink-0 mt-1" />
              <div>
                <div className="font-semibold text-slate-900">پست الکترونیک</div>
                <div dir="ltr" className="font-mono text-xs mt-0.5 text-right">
                  support@avatech.ir
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Clock className="w-4 h-4 text-blue-700 shrink-0 mt-1" />
              <div>
                <div className="font-semibold text-slate-900">ساعات پاسخ‌گویی</div>
                <div className="text-xs mt-0.5">شنبه تا پنج‌شنبه · ۹:۰۰ تا ۱۸:۳۰</div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-blue-700 shrink-0 mt-1" />
              <div>
                <div className="font-semibold text-slate-900">دفتر مرکزی و مرکز تحویل</div>
                <div className="text-xs mt-0.5">تهران، خیابان ولیعصر، مرکز فناوری آواتک، واحد ۱۲</div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          {submitted ? (
            <div className="py-10 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h2 className="text-lg font-extrabold text-slate-900">پیام شما ثبت شد</h2>
              <p className="text-sm text-slate-600">
                کارشناسان پشتیبانی و فنی {siteName} پیام شما را در پنل مدیریت بررسی و در اولین فرصت
                پاسخ خواهند داد.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700"
              >
                ارسال پیام جدید
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="text-base font-bold text-slate-900">فرم ارسال پیام مستقیم</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-name" className="block text-xs font-semibold text-slate-700 mb-1">
                    نام و نام خانوادگی
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="مثلاً: علی محمدی"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="contact-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                    شماره تماس (اختیاری)
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09120000000"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-email" className="block text-xs font-semibold text-slate-700 mb-1">
                    ایمیل
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="user@example.com"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="contact-subject" className="block text-xs font-semibold text-slate-700 mb-1">
                    موضوع پیام
                  </label>
                  <input
                    id="contact-subject"
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="مثلاً: مشاوره خرید لپ‌تاپ برنامه‌نویسی"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="contact-message" className="block text-xs font-semibold text-slate-700 mb-1">
                  متن پیام
                </label>
                <textarea
                  id="contact-message"
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="توضیحات، شماره سفارش یا سوال خود را بنویسید..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 inline-flex items-center gap-2 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'در حال ارسال...' : 'ارسال پیام'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
};
