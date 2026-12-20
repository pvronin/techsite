'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Bookmark,
  Bot,
  CheckCircle2,
  Copy,
  Edit3,
  KeyRound,
  Link2,
  MapPin,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuthStore, useUiStore } from '../context/StoreContext';
import { api } from '../services/api';
import { IRAN_CITIES, isHalfShippingCity } from '../shared/catalog';
import { formatNumber, getRoleLabel } from '../shared/i18n';
import { validateNationalCode, validatePasswordStrength } from '../shared/validators';
import type { TelegramLinkInfo, TelegramProfileStatus, UserAddress } from '../shared/types';
import { SeoHead } from './SeoHead';
import { Button, PageHeader } from './ui/Primitives';
import { ScrollReveal } from './ui/ScrollReveal';

export const ProfileView: React.FC = () => {
  const {
    user,
    addresses,
    stockAlerts,
    supportTickets,
    unreadSupportCount,
    updateUserLocal,
    setAddressesLocal,
    toggleStockAlert,
    markAlertsRead,
  } = useAuthStore();
  const { locale, t, navigate, showToast } = useUiStore();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [nationalCode, setNationalCode] = useState(user?.nationalCode || '');
  const [city, setCity] = useState(user?.city || '');
  const [address, setAddress] = useState(user?.address || '');
  const [postalCode, setPostalCode] = useState(user?.postalCode || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  // Multi-Address Form State
  const [addrFormOpen, setAddrFormOpen] = useState(false);
  const [editingAddrId, setEditingAddrId] = useState<number | null>(null);
  const [addrLabel, setAddrLabel] = useState('');
  const [addrRecipient, setAddrRecipient] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrCity, setAddrCity] = useState('تهران');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrPostal, setAddrPostal] = useState('');
  const [addrDefault, setAddrDefault] = useState(false);
  const [savingAddr, setSavingAddr] = useState(false);

  // Telegram Account Link State
  const [tgStatus, setTgStatus] = useState<TelegramProfileStatus | null>(null);
  const [tgLinkInfo, setTgLinkInfo] = useState<TelegramLinkInfo | null>(null);
  const [tgBusy, setTgBusy] = useState(false);

  const isEn = locale === 'en';
  const BackIcon = isEn ? ArrowLeft : ArrowRight;

  const loadTelegramStatus = async () => {
    try {
      const status = await api.getTelegramProfileStatus();
      setTgStatus(status);
    } catch {
      // keep silent if unavailable
    }
  };

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone || '');
      setNationalCode(user.nationalCode || '');
      setCity(user.city || '');
      setAddress(user.address || '');
      setPostalCode(user.postalCode || '');
      void loadTelegramStatus();
    }
  }, [user]);

  if (!user) return null;

  const handleGenerateTelegramLink = async () => {
    setTgBusy(true);
    try {
      const res = await api.createTelegramLinkCode();
      setTgLinkInfo(res.link);
      showToast(
        isEn ? 'One-time Telegram link created' : 'لینک اتصال یک‌بارمصرف تلگرام ساخته شد',
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Telegram bot is not configured yet'
            : 'ربات تلگرام هنوز فعال یا پیکربندی نشده است',
        'error'
      );
    } finally {
      setTgBusy(false);
    }
  };

  const handleUnlinkTelegram = async () => {
    setTgBusy(true);
    try {
      await api.unlinkTelegramAccount();
      setTgLinkInfo(null);
      await loadTelegramStatus();
      showToast(isEn ? 'Telegram disconnected' : 'اتصال حساب تلگرام قطع شد', 'info');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : isEn ? 'Failed to disconnect' : 'خطا در قطع اتصال',
        'error'
      );
    } finally {
      setTgBusy(false);
    }
  };

  const handleCopyTelegramCmd = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      showToast(isEn ? 'Command copied' : 'دستور اتصال کپی شد', 'success');
    } catch {
      showToast(isEn ? 'Copy command manually' : 'لطفاً دستور را دستی کپی کنید', 'info');
    }
  };

  const hasCustomLegacyCity = Boolean(city && !IRAN_CITIES.some((c) => c.value === city));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const ncCheck = validateNationalCode(nationalCode);
    if (!ncCheck.valid) {
      showToast(
        isEn
          ? 'Please enter a valid 10-digit Iranian National Code'
          : ncCheck.error || 'کد ملی معتبر نیست',
        'error'
      );
      return;
    }
    if (newPassword) {
      const check = validatePasswordStrength(newPassword);
      if (!check.valid) {
        showToast(check.errors[0], 'error');
        return;
      }
    }
    setSaving(true);
    try {
      const res = await api.updateProfile({
        fullName,
        phone,
        nationalCode: ncCheck.normalized,
        city,
        address,
        postalCode,
        ...(newPassword ? { currentPassword, newPassword } : {}),
      });
      updateUserLocal(res.user);
      setNationalCode(res.user.nationalCode || '');
      setCurrentPassword('');
      setNewPassword('');
      showToast(isEn ? 'Profile details saved' : 'اطلاعات حساب کاربری ذخیره شد', 'success');
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to update profile'
            : 'خطا در به‌روزرسانی پروفایل',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const openNewAddressForm = () => {
    setEditingAddrId(null);
    setAddrLabel('');
    setAddrRecipient(user.fullName || '');
    setAddrPhone(user.phone || '');
    setAddrCity(user.city || 'تهران');
    setAddrStreet('');
    setAddrPostal('');
    setAddrDefault(addresses.length === 0);
    setAddrFormOpen(true);
  };

  const openEditAddressForm = (item: UserAddress) => {
    setEditingAddrId(item.id);
    setAddrLabel(item.label);
    setAddrRecipient(item.recipientName);
    setAddrPhone(item.phone);
    setAddrCity(item.city);
    setAddrStreet(item.address);
    setAddrPostal(item.postalCode);
    setAddrDefault(item.isDefault);
    setAddrFormOpen(true);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAddr(true);
    try {
      const payload = {
        label: addrLabel,
        recipientName: addrRecipient,
        phone: addrPhone,
        city: addrCity,
        address: addrStreet,
        postalCode: addrPostal,
        isDefault: addrDefault,
      };
      const res = editingAddrId
        ? await api.updateAddress(editingAddrId, payload)
        : await api.createAddress(payload);
      setAddressesLocal(res.addresses);
      setAddrFormOpen(false);
      showToast(
        editingAddrId
          ? isEn
            ? 'Address updated'
            : 'آدرس ویرایش شد'
          : isEn
            ? 'Address added to address book'
            : 'آدرس جدید به دفترچه آدرس‌ها اضافه شد',
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : isEn ? 'Failed to save address' : 'خطا در ذخیره آدرس',
        'error'
      );
    } finally {
      setSavingAddr(false);
    }
  };

  const handleMakeDefault = async (id: number) => {
    try {
      const res = await api.setDefaultAddress(id);
      setAddressesLocal(res.addresses);
      showToast(isEn ? 'Default address updated' : 'آدرس پیش‌فرض تغییر یافت', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر آدرس پیش‌فرض', 'error');
    }
  };

  const handleDeleteAddress = async (id: number) => {
    try {
      const res = await api.deleteAddress(id);
      setAddressesLocal(res.addresses);
      showToast(isEn ? 'Address removed' : 'آدرس حذف شد', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در حذف آدرس', 'error');
    }
  };

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <SeoHead
        title={isEn ? 'Profile & Address Book | AvaTech' : 'پروفایل و دفترچه آدرس‌ها | آواتک'}
        description={
          isEn
            ? 'Manage account profile, multiple saved shipping addresses, and back-in-stock alerts on AvaTech.'
            : 'مدیریت اطلاعات حساب کاربری، دفترچه آدرس‌های متعدد و اطلاعیه‌های موجودی کالا در آواتک'
        }
        canonicalPath="/profile"
      />

      <PageHeader
        title={isEn ? 'Profile & Saved Addresses' : 'پروفایل و دفترچه آدرس‌های ارسال'}
        description={
          isEn
            ? 'Save multiple delivery addresses (home, office, Mashhad, Tehran) for one-click checkout.'
            : 'می‌توانید چند نشانی مختلف (منزل، محل کار، شهرهای مختلف) ثبت کنید و هنگام خرید با یک کلیک انتخاب نمایید.'
        }
        actions={
          <>
            <Button
              size="sm"
              variant="secondary"
              leadingIcon={<Bookmark className="w-3.5 h-3.5" />}
              onClick={() => navigate({ view: 'bookmarks' })}
            >
              {t.navBookmarks}
            </Button>
            <Button
              size="sm"
              leadingIcon={<BackIcon className="w-4 h-4" />}
              onClick={() => navigate({ view: 'store' })}
            >
              {t.navStore}
            </Button>
          </>
        }
      />

      {/* Support Inbox Summary Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {isEn ? 'Support Messages & Specialist Replies' : 'پیام‌ها و پاسخ‌های پشتیبانی'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {unreadSupportCount > 0
                ? isEn
                  ? `${unreadSupportCount} new reply from support`
                  : `${formatNumber(unreadSupportCount, locale)} پاسخ جدید از پشتیبانی دارید`
                : isEn
                  ? `${supportTickets.length} submitted ticket(s) in your inbox`
                  : `${formatNumber(supportTickets.length, locale)} پیام ثبت‌شده در حساب کاربری شما`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate({ view: 'contact' })}
          className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 transition-colors"
        >
          {isEn ? 'Open Support Inbox' : 'مشاهده پیام‌ها و ارسال تیکت'}
        </button>
      </section>

      {/* Telegram Bot Pairing Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {isEn
                  ? 'Telegram Bot & Personal Notification Preferences'
                  : 'ربات تلگرام و شخصی‌سازی اعلان‌ها'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {tgStatus?.linked && tgStatus.subscriber
                  ? isEn
                    ? `Connected (Chat ID: ${tgStatus.subscriber.chatId}). Send /settings inside the Telegram bot to toggle notifications.`
                    : `متصل به تلگرام (شناسه: ${tgStatus.subscriber.chatId}) — برای روشن یا خاموش کردن هر اعلان، داخل ربات دستور /settings را بزنید.`
                  : isEn
                    ? 'Link your Telegram account to track orders, get back-in-stock alerts, and customize notifications inside Telegram.'
                    : 'حساب تلگرام خود را متصل کنید تا وضعیت سفارش‌ها و شارژ شدن کالاها را دریافت کنید و نوع اعلان‌ها را داخل تلگرام انتخاب نمایید.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tgStatus?.linked ? (
              <>
                {tgStatus.botUsername && (
                  <a
                    href={`https://t.me/${tgStatus.botUsername}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Open Bot' : 'باز کردن ربات'}</span>
                  </a>
                )}
                <button
                  type="button"
                  disabled={tgBusy}
                  onClick={() => void handleUnlinkTelegram()}
                  className="px-3.5 py-2 rounded-xl border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 disabled:opacity-50"
                >
                  {isEn ? 'Disconnect Telegram' : 'قطع اتصال تلگرام'}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={tgBusy}
                  onClick={() => void handleGenerateTelegramLink()}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Generate Telegram Link Code' : 'ساخت لینک اتصال به تلگرام'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void loadTelegramStatus()}
                  aria-label={isEn ? 'Refresh Telegram status' : 'بررسی وضعیت اتصال تلگرام'}
                  className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {tgLinkInfo && !tgStatus?.linked && (
          <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 space-y-2">
            <div className="text-xs font-bold text-sky-900">
              {isEn
                ? 'Send this one-time command to the store Telegram bot (valid 15 minutes):'
                : 'این دستور یک‌بارمصرف را در ربات تلگرام فروشگاه ارسال کنید (اعتبار ۱۵ دقیقه):'}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <code
                dir="ltr"
                className="px-3 py-1.5 rounded-lg bg-white border border-sky-200 text-xs font-mono text-slate-900"
              >
                {tgLinkInfo.command}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyTelegramCmd(tgLinkInfo.command)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{isEn ? 'Copy' : 'کپی دستور'}</span>
              </button>
              {tgLinkInfo.deepLinkUrl && (
                <a
                  href={tgLinkInfo.deepLinkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1 hover:bg-sky-800"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Connect via Telegram' : 'اتصال مستقیم در تلگرام'}</span>
                </a>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Multi-Address Book Section */}
      <ScrollReveal variant="section">
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <MapPin className="w-5 h-5 text-blue-700" />
              <div>
                <h2 className="text-lg font-bold text-slate-900">{t.addressesTitle}</h2>
                <p className="text-xs text-slate-500">
                  {isEn
                    ? `${addresses.length} saved shipping address(es)`
                    : `${formatNumber(addresses.length, locale)} آدرس ثبت‌شده`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={openNewAddressForm}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'Add New Address' : 'افزودن آدرس جدید'}</span>
            </button>
          </div>

          {addrFormOpen && (
            <form
              onSubmit={handleSaveAddress}
              className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  {editingAddrId
                    ? isEn
                      ? 'Edit Saved Address'
                      : 'ویرایش آدرس'
                    : isEn
                      ? 'New Shipping Address'
                      : 'ثبت آدرس جدید'}
                </h3>
                <button
                  type="button"
                  onClick={() => setAddrFormOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                  aria-label={t.close}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="addr-label"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    {isEn ? 'Label (e.g. Home, Office)' : 'عنوان آدرس (مثلاً: منزل، دفتر)'}
                  </label>
                  <input
                    id="addr-label"
                    type="text"
                    required
                    value={addrLabel}
                    onChange={(e) => setAddrLabel(e.target.value)}
                    placeholder={isEn ? 'Home' : 'منزل'}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label
                    htmlFor="addr-recipient"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    {isEn ? 'Recipient Name' : 'نام تحویل‌گیرنده'}
                  </label>
                  <input
                    id="addr-recipient"
                    type="text"
                    required
                    value={addrRecipient}
                    onChange={(e) => setAddrRecipient(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label
                    htmlFor="addr-phone"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    {isEn ? 'Phone Number' : 'شماره تماس'}
                  </label>
                  <input
                    id="addr-phone"
                    type="tel"
                    required
                    dir="ltr"
                    value={addrPhone}
                    onChange={(e) => setAddrPhone(e.target.value)}
                    placeholder="09120000000"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="addr-city"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    {isEn ? 'City' : 'شهر مقصد'}
                  </label>
                  <select
                    id="addr-city"
                    required
                    value={addrCity}
                    onChange={(e) => setAddrCity(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    {IRAN_CITIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {isEn ? c.en : c.fa}
                      </option>
                    ))}
                  </select>
                  {isHalfShippingCity(addrCity) && (
                    <p className="text-[11px] text-emerald-700 mt-1 font-medium">
                      {t.mashhadHalfNote}
                    </p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="addr-postal"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    {isEn ? 'Postal Code' : 'کد پستی (۱۰ رقمی)'}
                  </label>
                  <input
                    id="addr-postal"
                    type="text"
                    dir="ltr"
                    value={addrPostal}
                    onChange={(e) => setAddrPostal(e.target.value)}
                    placeholder="1234567890"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="addr-street"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {isEn ? 'Full Street Address' : 'نشانی دقیق پستی'}
                </label>
                <textarea
                  id="addr-street"
                  rows={2}
                  required
                  value={addrStreet}
                  onChange={(e) => setAddrStreet(e.target.value)}
                  placeholder={isEn ? 'Street, alley, building, unit' : 'خیابان، کوچه، پلاک، واحد'}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addrDefault}
                  onChange={(e) => setAddrDefault(e.target.checked)}
                  className="w-4 h-4 accent-blue-700"
                />
                <span>
                  {isEn ? 'Set as default checkout address' : 'تنظیم به عنوان آدرس پیش‌فرض'}
                </span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAddrFormOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
                >
                  {t.cancelLabel}
                </button>
                <button
                  type="submit"
                  disabled={savingAddr}
                  className="px-5 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 disabled:opacity-50"
                >
                  {savingAddr
                    ? isEn
                      ? 'Saving...'
                      : 'در حال ذخیره...'
                    : isEn
                      ? 'Save Address'
                      : 'ثبت آدرس'}
                </button>
              </div>
            </form>
          )}

          {addresses.length === 0 ? (
            <div className="border border-dashed border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500">
              {isEn
                ? 'No saved addresses yet. Click "Add New Address" to save your first shipping address.'
                : 'هنوز آدرسی در دفترچه شما ثبت نشده است. با دکمه «افزودن آدرس جدید» نشانی خود را اضافه کنید.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {addresses.map((item) => (
                <article
                  key={item.id}
                  className={`border rounded-xl p-4 space-y-2.5 flex flex-col justify-between ${
                    item.isDefault ? 'border-blue-600 bg-blue-50/30' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">{item.label}</span>
                      {item.isDefault && (
                        <span className="text-[11px] font-semibold text-blue-700 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Default' : 'پیش‌فرض'}</span>
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-700 font-medium">
                      {item.recipientName} ·{' '}
                      <span dir="ltr" className="font-mono">
                        {item.phone}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {item.city} — {item.address}
                    </p>
                    {item.postalCode && (
                      <div className="text-[11px] text-slate-400 font-mono">
                        {isEn ? 'Postal:' : 'کد پستی:'} {item.postalCode}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    {!item.isDefault ? (
                      <button
                        type="button"
                        onClick={() => void handleMakeDefault(item.id)}
                        className="text-xs font-semibold text-blue-700 hover:underline"
                      >
                        {isEn ? 'Make Default' : 'انتخاب به عنوان پیش‌فرض'}
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        {isEn ? 'Auto-selected at checkout' : 'انتخاب خودکار در سبد خرید'}
                      </span>
                    )}

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditAddressForm(item)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                        aria-label={`${isEn ? 'Edit' : 'ویرایش'} ${item.label}`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAddress(item.id)}
                        className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                        aria-label={`${isEn ? 'Delete' : 'حذف'} ${item.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </ScrollReveal>

      {/* After-Sales Returns & Warranty Quick Access */}
      <ScrollReveal variant="subtle">
        <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {isEn ? 'Returns & Warranty Services' : 'خدمات پس از فروش، مرجوعی و گارانتی'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {isEn
                  ? 'Submit return or official warranty claims on delivered orders and track technical inspection.'
                  : 'ثبت درخواست مرجوعی یا گارانتی برای سفارش‌های تحویل‌شده و مشاهده تاریخچه کارشناسی فنی.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate({ view: 'orders' })}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white text-xs font-semibold text-slate-800 transition-colors"
          >
            {isEn ? 'View Orders & Warranty History' : 'مشاهده سفارش‌ها و سوابق گارانتی'}
          </button>
        </section>
      </ScrollReveal>

      {/* Back-in-Stock Notifications Section */}
      {stockAlerts.length > 0 && (
        <ScrollReveal variant="section">
          <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-emerald-700" />
                <h2 className="text-base font-bold text-slate-900">{t.restockNotifications}</h2>
              </div>
              {stockAlerts.some((a) => a.status === 'notified' && !a.isRead) && (
                <button
                  type="button"
                  onClick={() => void markAlertsRead()}
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  {t.markAllRead}
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-100">
              {stockAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={alert.productImage}
                      alt={alert.productTitle}
                      referrerPolicy="no-referrer"
                      className="w-12 h-10 rounded-lg object-cover bg-slate-100"
                    />
                    <div>
                      <a
                        href={`/product/${alert.productSlug}`}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate({ view: 'product', slugOrId: alert.productSlug });
                        }}
                        className="text-sm font-bold text-slate-900 hover:text-blue-700"
                      >
                        {alert.productTitle}
                      </a>
                      <div
                        className={`text-xs font-medium ${
                          alert.status === 'notified' ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {alert.status === 'notified'
                          ? isEn
                            ? `Back in stock (${alert.stock} units available)`
                            : `موجود شد! (${formatNumber(alert.stock, locale)} عدد آماده سفارش)`
                          : isEn
                            ? 'Subscribed — waiting for restock'
                            : 'در صف اطلاع‌رسانی هنگام شارژ انبار'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void toggleStockAlert(alert.productId)}
                    className="text-xs text-red-600 hover:underline"
                  >
                    {isEn ? 'Remove' : 'لغو'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </ScrollReveal>
      )}

      {/* Account Info & Password Form */}
      <ScrollReveal variant="section">
        <form
          onSubmit={handleSave}
          className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-slate-900">{user.fullName}</div>
                <div className="text-xs text-slate-500 font-mono">
                  {user.username} · {user.email}
                </div>
              </div>
            </div>
            <span className="text-xs font-semibold text-blue-700">
              {getRoleLabel(user.role, locale)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="prof-fullname"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {isEn ? 'Full Name' : 'نام و نام خانوادگی'}
              </label>
              <input
                id="prof-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label
                htmlFor="prof-phone"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {isEn ? 'Primary Phone Number' : 'شماره تماس اصلی'}
              </label>
              <input
                id="prof-phone"
                type="tel"
                dir="ltr"
                placeholder="09120000000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="prof-national-code"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {t.nationalCodeLabel}
              </label>
              <input
                id="prof-national-code"
                type="text"
                inputMode="numeric"
                dir="ltr"
                maxLength={12}
                placeholder={t.nationalCodePlaceholder}
                value={nationalCode}
                onChange={(e) => setNationalCode(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="prof-city"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {isEn ? 'Fallback City' : 'شهر پروفایل'}
              </label>
              <select
                id="prof-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="">{isEn ? 'Select city...' : 'انتخاب شهر...'}</option>
                {hasCustomLegacyCity && <option value={city}>{city}</option>}
                {IRAN_CITIES.map((cityOpt) => (
                  <option key={cityOpt.value} value={cityOpt.value}>
                    {isEn ? cityOpt.en : cityOpt.fa}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="prof-postal"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {isEn ? 'Postal Code (10 digits)' : 'کد پستی (۱۰ رقمی)'}
              </label>
              <input
                id="prof-postal"
                type="text"
                dir="ltr"
                placeholder="1234567890"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="prof-address"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              {isEn ? 'Primary Address' : 'نشانی اصلی'}
            </label>
            <textarea
              id="prof-address"
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={isEn ? 'Street, building, unit...' : 'خیابان، کوچه، پلاک، واحد'}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <KeyRound className="w-4 h-4 text-slate-500" />
              <span>{isEn ? 'Change Password (optional)' : 'تغییر رمز عبور (اختیاری)'}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="prof-cur-pw"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {isEn ? 'Current Password' : 'رمز عبور فعلی'}
                </label>
                <input
                  id="prof-cur-pw"
                  type="password"
                  dir="ltr"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="prof-new-pw"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {isEn
                    ? 'New Password (8+ chars, upper/lower + digit)'
                    : 'رمز عبور جدید (حداقل ۸ کاراکتر + حروف بزرگ و کوچک + عدد)'}
                </label>
                <input
                  id="prof-new-pw"
                  type="password"
                  dir="ltr"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-blue-700 inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>
              {saving
                ? isEn
                  ? 'Saving...'
                  : 'در حال ذخیره...'
                : isEn
                  ? 'Save Profile'
                  : 'ذخیره اطلاعات پروفایل'}
            </span>
          </button>
        </form>
      </ScrollReveal>
    </main>
  );
};
