'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  UserPlus,
} from 'lucide-react';
import { useAuthStore, useUiStore } from '../context/StoreContext';
import { api } from '../services/api';
import { formatDate, formatNumber } from '../shared/i18n';
import { OFFICIAL_SOCIAL_CHANNELS, PERSONAL_SUPPORT_ACCOUNTS } from '../shared/social';
import { SocialPlatformIcon } from './SocialPlatformIcon';
import { ScrollReveal } from './ui/ScrollReveal';

export const ContactView: React.FC = () => {
  const { user, supportTickets, unreadSupportCount, refreshSupportTickets, markSupportRead } =
    useAuthStore();
  const { locale, settings, openAuthModal, showToast } = useUiStore();

  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isEn = locale === 'en';
  const siteName = isEn ? 'AvaTech' : settings.storeName || 'آواتک';

  useEffect(() => {
    if (user) {
      void refreshSupportTickets();
    }
  }, [user, refreshSupportTickets]);

  useEffect(() => {
    if (user && unreadSupportCount > 0) {
      void markSupportRead();
    }
  }, [user, unreadSupportCount, markSupportRead]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal('login');
      return;
    }
    setSubmitting(true);
    try {
      await api.createSupportTicket({ subject, message });
      setSubject('');
      setMessage('');
      await refreshSupportTickets();
      showToast(
        isEn
          ? 'Your support message was saved. Our specialist will reply to your account.'
          : 'پیام پشتیبانی در حساب کاربری شما ثبت شد و پاسخ مدیر به زودی همین‌جا نمایش داده می‌شود.',
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to submit support message'
            : 'خطا در ارسال پیام پشتیبانی',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-[1320px] mx-auto px-3.5 sm:px-6 py-8 sm:py-10 space-y-6 sm:space-y-8">
      <div>
        <h1 className="text-xl sm:text-3xl font-extrabold text-slate-900">
          {isEn ? 'Contact & Support Center' : 'تماس با ما و مرکز پشتیبانی'}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
          {isEn
            ? 'Connect via our official social channels, personal specialist Telegram/Bale, or send a persistent ticket inside your account.'
            : 'می‌توانید از طریق شبکه‌های اجتماعی، اکانت‌های شخصی پشتیبانی یا ارسال تیکت مستقیم در حساب کاربری با ما در ارتباط باشید.'}
        </p>
      </div>

      {/* Social Media & Personal Direct Support Channels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              {isEn ? 'Official Social Channels' : 'شبکه‌های اجتماعی رسمی آواتک'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEn
                ? 'Follow official news, restock alerts, and hardware reviews'
                : 'معرفی محصولات جدید، جشنواره‌ها و اطلاع‌رسانی موجودی در اینستاگرام، تلگرام و بله'}
            </p>
          </div>

          <div className="space-y-2.5">
            {OFFICIAL_SOCIAL_CHANNELS.map((ch) => (
              <a
                key={ch.id}
                href={ch.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 p-3 rounded-xl border border-slate-200 hover:border-blue-600 hover:bg-blue-50/30 transition-colors"
              >
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-lg text-white flex items-center justify-center shrink-0 ${
                      ch.platform === 'instagram'
                        ? 'bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600'
                        : ch.platform === 'telegram'
                          ? 'bg-sky-500'
                          : 'bg-emerald-600'
                    }`}
                  >
                    <SocialPlatformIcon platform={ch.platform} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-slate-900">
                      {isEn ? ch.titleEn : ch.titleFa}
                    </div>
                    <div className="text-[11px] text-slate-500 leading-snug">
                      {isEn ? ch.subtitleEn : ch.subtitleFa}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 self-end sm:self-auto">
                  <span
                    dir="ltr"
                    className="font-mono text-[11px] sm:text-xs font-semibold text-blue-700"
                  >
                    {ch.handle}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </div>
              </a>
            ))}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              {isEn
                ? 'Personal Direct Support Accounts'
                : 'حساب‌های شخصی کارشناسان پشتیبانی (تلگرام و بله)'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEn
                ? 'Message our dedicated sales & warranty specialists directly'
                : 'ارتباط مستقیم و سریع با کارشناس فروش و پیگیری سفارش بدون معطلی'}
            </p>
          </div>

          <div className="space-y-2.5">
            {PERSONAL_SUPPORT_ACCOUNTS.map((ch) => {
              const isTg = ch.platform === 'telegram';
              return (
                <a
                  key={ch.id}
                  href={ch.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={isEn ? ch.titleEn : ch.titleFa}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 p-3 sm:p-3.5 rounded-xl border transition-colors ${
                    isTg
                      ? 'border-sky-200 bg-sky-50/40 hover:border-sky-500 hover:bg-sky-50/80'
                      : 'border-emerald-200 bg-emerald-50/40 hover:border-emerald-600 hover:bg-emerald-50/80'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-white flex items-center justify-center shrink-0 shadow-xs ${
                        isTg ? 'bg-sky-500' : 'bg-emerald-600'
                      }`}
                    >
                      <SocialPlatformIcon
                        platform={ch.platform}
                        className="w-4 h-4 sm:w-5 sm:h-5"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-slate-900">
                        {isEn ? ch.titleEn : ch.titleFa}
                      </div>
                      <div className="text-[11px] text-slate-600 leading-snug">
                        {isEn ? ch.subtitleEn : ch.subtitleFa}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white shrink-0 self-end sm:self-auto ${
                      isTg ? 'bg-sky-600' : 'bg-emerald-700'
                    }`}
                  >
                    <SocialPlatformIcon platform={ch.platform} className="w-3.5 h-3.5" />
                    <span>{isTg ? (isEn ? 'Telegram' : 'تلگرام') : isEn ? 'Bale' : 'بله'}</span>
                    <ExternalLink className="w-3 h-3 opacity-85" />
                  </div>
                </a>
              );
            })}
          </div>

          <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-blue-700 shrink-0" />
              <span dir="ltr" className="font-mono font-semibold text-slate-800">
                021-88904510
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-blue-700 shrink-0" />
              <span dir="ltr" className="font-mono font-semibold text-slate-800">
                support@avatech.ir
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-700 shrink-0" />
              <span>{isEn ? 'Sat–Thu · 9:00 – 18:30' : 'شنبه تا پنج‌شنبه · ۹:۰۰ تا ۱۸:۳۰'}</span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-blue-700 shrink-0" />
              <span>{isEn ? 'Tehran, Valiasr St, Unit 12' : 'تهران، خیابان ولیعصر، واحد ۱۲'}</span>
            </div>
          </div>
        </section>
      </div>

      {/* Authenticated Account Support Messaging & History */}
      <ScrollReveal direction="up">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 sm:p-8 space-y-5">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-blue-700 shrink-0" />
                <span>
                  {isEn
                    ? 'Send Support Message (Account Only)'
                    : 'ارسال پیام به پشتیبانی (ویژه کاربران)'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {isEn
                  ? 'Messages are tied to your account so admin replies stay saved whenever you return.'
                  : 'پیام‌ها در حساب کاربری شما ثبت می‌شوند تا پاسخ مدیر (حتی ساعت‌ها یا روزها بعد) همیشه در دسترس شما بماند.'}
              </p>
            </div>

            {!user ? (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 sm:p-6 text-center space-y-4">
                <div className="w-11 h-11 rounded-full bg-slate-900 text-white flex items-center justify-center mx-auto">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900">
                    {isEn
                      ? 'Sign in or register to message support'
                      : 'برای ارسال پیام پشتیبانی ابتدا وارد حساب کاربری شوید'}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {isEn
                      ? 'Only signed-in members can submit support tickets so we can send replies back to your account inbox.'
                      : 'برای اینکه بتوانیم پاسخ کارشناس را مستقیم به حساب کاربری شما ارسال و ذخیره کنیم، ثبت پیام فقط با حساب کاربری امکان‌پذیر است.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => openAuthModal('login')}
                    className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 transition-colors"
                  >
                    {isEn ? 'Sign In' : 'ورود به حساب کاربری'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuthModal('register')}
                    className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-100 inline-flex items-center gap-1.5 transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Create Account' : 'ثبت‌نام سریع'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 sm:px-4 py-2.5 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0">
                    {isEn ? 'Sending as:' : 'ارسال‌کننده:'}{' '}
                    <strong className="text-slate-900">{user.fullName}</strong> ({user.username})
                  </span>
                  <span dir="ltr" className="font-mono text-slate-500 break-all">
                    {user.email}
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="support-subject"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    {isEn ? 'Subject' : 'موضوع پیام'}
                  </label>
                  <input
                    id="support-subject"
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={
                      isEn
                        ? 'e.g. Order follow-up or laptop advice'
                        : 'مثلاً: پیگیری سفارش یا مشاوره فنی پیش از خرید'
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label
                    htmlFor="support-message"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    {isEn ? 'Message' : 'متن پیام'}
                  </label>
                  <textarea
                    id="support-message"
                    required
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Write your question or order number...'
                        : 'سوال، شماره سفارش یا توضیحات خود را بنویسید...'
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 inline-flex items-center gap-2 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {submitting
                      ? isEn
                        ? 'Sending...'
                        : 'در حال ثبت...'
                      : isEn
                        ? 'Submit Support Ticket'
                        : 'ثبت و ارسال پیام به پشتیبانی'}
                  </span>
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-4 sm:p-8 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h2 className="text-[13px] sm:text-base font-bold text-slate-900 min-w-0 leading-snug whitespace-nowrap truncate">
                {isEn ? 'My Support Inbox & Replies' : 'صندوق پیام‌ها و پاسخ‌های پشتیبانی'}
              </h2>
              {user && (
                <span className="text-[11px] sm:text-xs font-semibold text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                  {formatNumber(supportTickets.length, locale)} {isEn ? 'ticket(s)' : 'پیام'}
                </span>
              )}
            </div>

            {!user ? (
              <p className="text-xs text-slate-500 py-10 text-center">
                {isEn
                  ? 'Sign in to view your submitted support messages and specialist replies.'
                  : 'پس از ورود به حساب کاربری، تاریخچه پیام‌های ارسالی و پاسخ‌های پشتیبانی اینجا نمایش داده می‌شود.'}
              </p>
            ) : supportTickets.length === 0 ? (
              <p className="text-xs text-slate-500 py-10 text-center">
                {isEn
                  ? 'You have not sent any support messages yet.'
                  : 'هنوز پیام پشتیبانی در حساب کاربری خود ثبت نکرده‌اید.'}
              </p>
            ) : (
              <div className="space-y-3.5 max-h-[520px] overflow-y-auto pe-1">
                {supportTickets.map((tk) => (
                  <article
                    key={tk.id}
                    className={`border rounded-xl p-4 space-y-2.5 ${
                      tk.status === 'answered'
                        ? 'border-emerald-200 bg-emerald-50/20'
                        : 'border-slate-200 bg-slate-50/40'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{tk.subject}</h3>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-md inline-flex items-center gap-1 ${
                          tk.status === 'answered'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {tk.status === 'answered' && <CheckCircle2 className="w-3 h-3" />}
                        <span>
                          {tk.status === 'answered'
                            ? isEn
                              ? 'Answered'
                              : 'پاسخ داده‌شده'
                            : isEn
                              ? 'Awaiting Reply'
                              : 'در انتظار پاسخ'}
                        </span>
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                      {tk.message}
                    </p>

                    <div className="text-[11px] text-slate-400">
                      {isEn ? 'Sent:' : 'زمان ثبت:'} {formatDate(tk.createdAt, locale)}
                    </div>

                    {tk.adminReply && (
                      <div className="bg-white border border-emerald-200 rounded-lg p-3 space-y-1">
                        <div className="text-[11px] font-bold text-emerald-800">
                          {isEn
                            ? `Reply from ${tk.repliedByName || 'Support'}`
                            : `پاسخ پشتیبانی (${tk.repliedByName || 'مدیر سیستم'})`}
                          {tk.repliedAt ? ` · ${formatDate(tk.repliedAt, locale)}` : ''}
                        </div>
                        <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                          {tk.adminReply}
                        </p>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </ScrollReveal>
    </main>
  );
};
