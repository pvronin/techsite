'use client';

import React, { useState } from 'react';
import { api } from '../../services/api';
import { SUPPORTED_LOCALES } from '../../shared/i18n';
import type { LocaleCode, StoreSettings } from '../../shared/types';

interface AdminSettingsSectionProps {
  storeConfig: StoreSettings;
  onChange: (next: StoreSettings) => void;
  onSaved: (settings: StoreSettings) => Promise<void>;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const AdminSettingsSection: React.FC<AdminSettingsSectionProps> = ({
  storeConfig,
  onChange,
  onSaved,
  showToast,
}) => {
  const [saving, setSaving] = useState(false);

  const toggleLocaleEnabled = (code: LocaleCode) => {
    if (code === 'fa') return;
    const exists = storeConfig.enabledLocales.includes(code);
    const next = exists
      ? storeConfig.enabledLocales.filter((c) => c !== code)
      : [...storeConfig.enabledLocales, code];
    onChange({ ...storeConfig, enabledLocales: next });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateAdminSettings(storeConfig);
      await onSaved(res.settings);
      showToast('تنظیمات کل فروشگاه ذخیره شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSaveSettings}
      className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
    >
      <div>
        <h2 className="text-lg font-bold text-slate-900">تنظیمات کل فروشگاه و زبان‌ها</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          مدیریت نام برند، پیام اطلاع‌رسانی، هزینه ارسال و آماده‌سازی چندزبانه
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">نام فروشگاه</label>
          <input
            type="text"
            value={storeConfig.storeName}
            onChange={(e) => onChange({ ...storeConfig, storeName: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            سقف ارسال رایگان (تومان)
          </label>
          <input
            type="number"
            min={0}
            value={storeConfig.freeShippingThreshold}
            onChange={(e) =>
              onChange({
                ...storeConfig,
                freeShippingThreshold: Number(e.target.value),
              })
            }
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
          />
          <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
            اگر جمع سبد خرید پس از تخفیف به این مبلغ برسد، هزینه ارسال صفر می‌شود؛ برای مشهد و
            نیشابور زیر این سقف ۵۰٪ تخفیف ارسال اعمال می‌شود و در خرید حضوری همیشه رایگان است.
          </p>
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          متن نوار اطلاع‌رسانی بالای سایت
        </label>
        <input
          type="text"
          value={storeConfig.announcementText}
          onChange={(e) => onChange({ ...storeConfig, announcementText: e.target.value })}
          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            هزینه ارسال عادی (تومان)
          </label>
          <input
            type="number"
            min={0}
            value={storeConfig.shippingFee}
            onChange={(e) => onChange({ ...storeConfig, shippingFee: Number(e.target.value) })}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
          />
        </div>
        <label className="flex items-center gap-2.5 pt-5 cursor-pointer">
          <input
            type="checkbox"
            checked={storeConfig.allowRegistration}
            onChange={(e) => onChange({ ...storeConfig, allowRegistration: e.target.checked })}
            className="w-4 h-4 accent-blue-700"
          />
          <span className="text-sm font-medium text-slate-800">
            امکان ثبت‌نام کاربران جدید فعال باشد
          </span>
        </label>
      </div>

      <div className="pt-3 border-t border-slate-100 space-y-2">
        <span className="block text-xs font-semibold text-slate-700">
          زبان‌های فعال فروشگاه (فارسی پیش‌فرض + آماده توسعه برای دو زبان دیگر)
        </span>
        <div className="flex flex-wrap gap-3">
          {(['fa', 'en', 'ar'] as LocaleCode[]).map((code) => (
            <label
              key={code}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer"
            >
              <input
                type="checkbox"
                disabled={code === 'fa'}
                checked={storeConfig.enabledLocales.includes(code)}
                onChange={() => toggleLocaleEnabled(code)}
                className="w-4 h-4 accent-blue-700"
              />
              <span>{SUPPORTED_LOCALES[code].label}</span>
            </label>
          ))}
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="px-6 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
      >
        {saving ? 'در حال ذخیره...' : 'ذخیره تنظیمات فروشگاه'}
      </button>
    </form>
  );
};
