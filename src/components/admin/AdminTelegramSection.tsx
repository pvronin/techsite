'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Link2,
  Power,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Webhook,
  XCircle,
} from 'lucide-react';
import { api } from '../../services/api';
import { ROLE_LABELS, formatDate, formatNumber } from '../../shared/i18n';
import type { TelegramEventDefinition } from '../../shared/telegram';
import type {
  LocaleCode,
  TelegramAdminConfig,
  TelegramDeliveryLog,
  TelegramLinkInfo,
  TelegramPollerStatus,
  TelegramSubscriber,
  UserProfile,
} from '../../shared/types';

type Props = {
  locale: LocaleCode;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
};

export const AdminTelegramSection: React.FC<Props> = ({ locale, showToast }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  const [config, setConfig] = useState<TelegramAdminConfig | null>(null);
  const [pollerStatus, setPollerStatus] = useState<TelegramPollerStatus | null>(null);
  const [subscribers, setSubscribers] = useState<TelegramSubscriber[]>([]);
  const [logs, setLogs] = useState<TelegramDeliveryLog[]>([]);
  const [workerTemplate, setWorkerTemplate] = useState('');
  const [eventDefinitions, setEventDefinitions] = useState<TelegramEventDefinition[]>([]);
  const [staffUsers, setStaffUsers] = useState<UserProfile[]>([]);

  // Form state
  const [enabled, setEnabled] = useState(false);
  const [connectionMode, setConnectionMode] = useState<'direct' | 'cloudflare_worker'>('direct');
  const [receiveMode, setReceiveMode] = useState<'polling' | 'webhook'>('polling');
  const [botTokenInput, setBotTokenInput] = useState('');
  const [botUsername, setBotUsername] = useState('');
  const [proxyUrl, setProxyUrl] = useState('');
  const [proxySecretInput, setProxySecretInput] = useState('');
  const [storeChannelId, setStoreChannelId] = useState('');
  const [webhookUrlInput, setWebhookUrlInput] = useState('');
  const [webhookSecretInput, setWebhookSecretInput] = useState('');
  const [nightlyHour, setNightlyHour] = useState('22');
  const [nightlyMinute, setNightlyMinute] = useState('0');
  const [autoPostCampaigns, setAutoPostCampaigns] = useState(false);
  const [autoPostCoupons, setAutoPostCoupons] = useState(false);

  const [testChatId, setTestChatId] = useState('');
  const [showWorkerCode, setShowWorkerCode] = useState(false);
  const [myLink, setMyLink] = useState<TelegramLinkInfo | null>(null);

  // Manual bind form
  const [bindUserId, setBindUserId] = useState('');
  const [bindChatId, setBindChatId] = useState('');
  const [bindLabel, setBindLabel] = useState('');

  const hydrateFromConfig = useCallback((cfg: TelegramAdminConfig) => {
    setConfig(cfg);
    setEnabled(cfg.enabled);
    setConnectionMode(cfg.connectionMode);
    setReceiveMode(cfg.receiveMode || 'polling');
    setBotUsername(cfg.botUsername);
    setProxyUrl(cfg.proxyUrl);
    setStoreChannelId(cfg.storeChannelId);
    setNightlyHour(String(cfg.nightlyReportHour));
    setNightlyMinute(String(cfg.nightlyReportMinute));
    setAutoPostCampaigns(cfg.channelAutoPostCampaigns);
    setAutoPostCoupons(cfg.channelAutoPostCoupons);
    setWebhookUrlInput((prev) => prev || cfg.recommendedWebhookUrl);
  }, []);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    try {
      const [overviewRes, usersRes] = await Promise.all([
        api.getAdminTelegramOverview(),
        api.getAdminUsers({ page: 1, pageSize: 100 }),
      ]);
      hydrateFromConfig(overviewRes.config);
      setPollerStatus(overviewRes.pollerStatus || null);
      setSubscribers(overviewRes.subscribers);
      setLogs(overviewRes.logs);
      setWorkerTemplate(overviewRes.workerTemplate);
      setEventDefinitions(overviewRes.eventDefinitions);
      setStaffUsers(usersRes.items);
      if (!bindUserId && usersRes.items.length > 0) {
        const preferred = usersRes.items.find((u) => u.role === 'admin') || usersRes.items[0];
        setBindUserId(String(preferred.id));
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در دریافت تنظیمات تلگرام', 'error');
    } finally {
      setLoading(false);
    }
  }, [bindUserId, hydrateFromConfig, showToast]);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showToast(`${label} در حافظه کپی شد`, 'success');
    } catch {
      showToast('امکان کپی خودکار وجود ندارد؛ متن را دستی کپی کنید.', 'info');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (
        connectionMode === 'cloudflare_worker' &&
        !proxySecretInput.trim() &&
        !config?.hasProxySecret
      ) {
        showToast(
          'در حالت Cloudflare Worker، رمز امنیتی پروکسی (PROXY_SECRET) الزامی است. از دکمه «ساخت رمز تصادفی» استفاده کنید.',
          'error'
        );
        return;
      }

      const payload: Record<string, unknown> = {
        enabled,
        connectionMode,
        receiveMode,
        botUsername,
        proxyUrl,
        storeChannelId,
        nightlyReportHour: Number(nightlyHour),
        nightlyReportMinute: Number(nightlyMinute),
        channelAutoPostCampaigns: autoPostCampaigns,
        channelAutoPostCoupons: autoPostCoupons,
      };
      if (botTokenInput.trim()) payload.botToken = botTokenInput.trim();
      if (proxySecretInput.trim()) payload.proxySecret = proxySecretInput.trim();
      if (webhookSecretInput.trim()) payload.webhookSecret = webhookSecretInput.trim();

      const res = await api.updateAdminTelegramConfig(payload);
      hydrateFromConfig(res.config);
      if (res.pollerStatus) setPollerStatus(res.pollerStatus);
      setBotTokenInput('');
      setProxySecretInput('');
      setWebhookSecretInput('');
      if (res.warning) {
        showToast(res.warning, 'error');
      } else {
        showToast('تنظیمات ربات تلگرام با موفقیت ذخیره شد', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات تلگرام', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClearSecret = async (
    field: 'clearBotToken' | 'clearProxySecret' | 'clearWebhookSecret'
  ) => {
    setActionBusy(field);
    try {
      const res = await api.updateAdminTelegramConfig({ [field]: true });
      hydrateFromConfig(res.config);
      if (res.pollerStatus) setPollerStatus(res.pollerStatus);
      showToast('مقدار ذخیره‌شده با موفقیت پاک شد', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در حذف مقدار', 'error');
    } finally {
      setActionBusy(null);
    }
  };

  const generateWebhookSecretDraft = () => {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 32);
    setWebhookSecretInput(token);
  };

  const generateProxySecretDraft = () => {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 32);
    setProxySecretInput(token);
  };

  const handleRunAction = async (
    action: 'test' | 'set_webhook' | 'poll_updates' | 'send_nightly_report'
  ) => {
    setActionBusy(action);
    try {
      const payload: Record<string, unknown> = { action };
      if (action === 'test' && testChatId.trim()) {
        payload.chatId = testChatId.trim();
      }
      if (action === 'set_webhook' && webhookUrlInput.trim()) {
        payload.webhookUrl = webhookUrlInput.trim();
      }
      const res = await api.runAdminTelegramAction(payload);
      if (res.config) {
        hydrateFromConfig(res.config);
      }
      if (res.pollerStatus) {
        setPollerStatus(res.pollerStatus);
      }

      if (action === 'test') {
        showToast(
          res.testMessageSent
            ? `اتصال به @${res.botUsername || 'bot'} موفق بود و پیام آزمایشی ارسال شد`
            : `اتصال به ربات @${res.botUsername || 'bot'} تایید شد`,
          'success'
        );
      } else if (action === 'set_webhook') {
        showToast(`Webhook روی آدرس ${res.webhookUrl || ''} ثبت شد`, 'success');
      } else if (action === 'poll_updates') {
        showToast(
          `${formatNumber(Number(res.processed || 0), locale)} پیام جدید از تلگرام دریافت و پردازش شد`,
          'success'
        );
        await fetchOverview();
      } else if (action === 'send_nightly_report') {
        if (Number(res.sent || 0) > 0) {
          showToast(
            `گزارش شبانه به ${formatNumber(Number(res.sent), locale)} عضو ارسال شد`,
            'success'
          );
        } else {
          showToast(res.skippedReason || 'گیرنده فعالی برای گزارش شبانه پیدا نشد', 'info');
        }
        await fetchOverview();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'اجرای عملیات ناموفق بود', 'error');
    } finally {
      setActionBusy(null);
    }
  };

  const handleGenerateMyLink = async () => {
    setActionBusy('create_link');
    try {
      const res = await api.createTelegramLinkCode();
      setMyLink(res.link);
      showToast('لینک اتصال یک‌بارمصرف ساخته شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ساخت لینک اتصال', 'error');
    } finally {
      setActionBusy(null);
    }
  };

  const handleManualBind = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bindUserId || !bindChatId.trim()) {
      showToast('کاربر و Chat ID را وارد کنید', 'error');
      return;
    }
    setActionBusy('upsert_subscriber');
    try {
      await api.runAdminTelegramAction({
        action: 'upsert_subscriber',
        userId: Number(bindUserId),
        chatId: bindChatId.trim(),
        displayLabel: bindLabel.trim(),
      });
      setBindChatId('');
      setBindLabel('');
      await fetchOverview();
      showToast('حساب کاربر به تلگرام متصل شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در اتصال کاربر', 'error');
    } finally {
      setActionBusy(null);
    }
  };

  const handleToggleSubscriberActive = async (sub: TelegramSubscriber) => {
    try {
      await api.updateAdminTelegramSubscriber(sub.id, { isActive: !sub.isActive });
      await fetchOverview();
      showToast(
        sub.isActive
          ? `اعلان‌های ${sub.displayLabel} موقتاً متوقف شد`
          : `اعلان‌های ${sub.displayLabel} دوباره فعال شد`,
        'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت عضو', 'error');
    }
  };

  const handleDeleteSubscriber = async (sub: TelegramSubscriber) => {
    try {
      await api.deleteAdminTelegramSubscriber(sub.id);
      await fetchOverview();
      showToast(`اتصال تلگرام ${sub.displayLabel} حذف شد`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در حذف اتصال', 'error');
    }
  };

  if (loading && !config) {
    return <div className="bg-white border border-slate-200 rounded-2xl h-96 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      {/* Header & Connection Status */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                ربات تلگرام، وب‌هوک و سیستم اعلان هوشمند
              </h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                اتصال دوطرفه از طریق API مستقیم یا Cloudflare Worker، تایید دیدگاه و پاسخ به تیکت از
                داخل تلگرام، و شخصی‌سازی اعلان‌ها برای هر کاربر به‌صورت مجزا
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void fetchOverview()}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>بروزرسانی</span>
          </button>
        </div>

        {config && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 pt-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
              <div className="text-[11px] text-slate-500">وضعیت ربات</div>
              <div className="mt-1 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                {config.enabled && config.hasBotToken ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-700">فعال و آماده ارسال</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-slate-400" />
                    <span className="text-slate-600">غیرفعال / ناقص</span>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
              <div className="text-[11px] text-slate-500">دریافت پیام‌ها و دکمه‌ها</div>
              <div className="mt-1 text-sm font-bold text-slate-900">
                {config.receiveMode === 'webhook' ? (
                  <span className="text-blue-700">حالت Webhook (دامنه HTTPS)</span>
                ) : pollerStatus?.running ? (
                  <span className="text-emerald-700">گوش‌به‌زنگ آنی (Long Polling فعال)</span>
                ) : (
                  <span className="text-slate-600">Long Polling (متوقف)</span>
                )}
              </div>
              {config.receiveMode === 'polling' && pollerStatus?.lastError && (
                <div
                  className="mt-1 text-[11px] text-amber-700 truncate"
                  title={pollerStatus.lastError}
                >
                  {pollerStatus.lastError}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
              <div className="text-[11px] text-slate-500">
                مسیر اتصال (
                {config.connectionMode === 'cloudflare_worker' ? 'Cloudflare Worker' : 'مستقیم'})
              </div>
              <div className="mt-1 text-xs font-bold text-slate-800 truncate" dir="ltr">
                {config.hasBotToken
                  ? `${config.botTokenMasked} (${config.botTokenSource === 'env' ? '.env' : 'Panel'})`
                  : 'توکن ثبت نشده'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
              <div className="text-[11px] text-slate-500">آخرین گزارش شبانه</div>
              <div className="mt-1 text-sm font-bold text-slate-900">
                {config.lastNightlyReportDate || 'هنوز ارسال نشده'}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Main Config Form */}
      <form
        onSubmit={handleSaveConfig}
        className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              پیکربندی اتصال، پروکسی و زمان‌بندی
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              توکن ربات و رمزها در پایگاه داده به‌صورت رمزنگاری‌شده (AES-256-GCM) نگهداری می‌شوند و
              هیچ‌گاه به‌صورت خام برگردانده نمی‌شوند.
            </p>
          </div>

          <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            <span className="text-xs font-bold text-slate-800">فعال‌سازی ربات تلگرام</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="tg-receive-mode"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              نحوه دریافت پیام و دکمه‌های ربات
            </label>
            <select
              id="tg-receive-mode"
              value={receiveMode}
              onChange={(e) => setReceiveMode(e.target.value as 'polling' | 'webhook')}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="polling">
                دریافت خودکار آنی (Long Polling — بدون نیاز به دامین/وب‌هوک)
              </option>
              <option value="webhook">Webhook (برای سرور عمومی دارای دامنه HTTPS)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="tg-connection-mode"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              مسیر اتصال سرور سایت به تلگرام
            </label>
            <select
              id="tg-connection-mode"
              value={connectionMode}
              onChange={(e) => setConnectionMode(e.target.value as 'direct' | 'cloudflare_worker')}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="direct">
                اتصال مستقیم به api.telegram.org (سرور خارج یا دارای دسترسی)
              </option>
              <option value="cloudflare_worker">
                از طریق Cloudflare Worker Proxy (سرور ایران / عبور از محدودیت)
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="tg-bot-username"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              نام کاربری ربات (Bot Username بدون @)
            </label>
            <input
              id="tg-bot-username"
              type="text"
              dir="ltr"
              placeholder="AvaTechStoreBot"
              value={botUsername}
              onChange={(e) => setBotUsername(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="tg-bot-token" className="block text-xs font-semibold text-slate-700">
                توکن ربات تلگرام (BotFather Token)
              </label>
              {config?.botTokenSource === 'panel' && (
                <button
                  type="button"
                  onClick={() => void handleClearSecret('clearBotToken')}
                  disabled={actionBusy !== null}
                  className="text-[11px] font-semibold text-red-600 hover:underline"
                >
                  حذف توکن ذخیره‌شده
                </button>
              )}
            </div>
            <input
              id="tg-bot-token"
              type="password"
              dir="ltr"
              autoComplete="new-password"
              placeholder={
                config?.hasBotToken
                  ? `ذخیره شده (${config.botTokenMasked}) — برای تغییر وارد کنید`
                  : '123456789:AAHxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
              }
              value={botTokenInput}
              onChange={(e) => setBotTokenInput(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label
              htmlFor="tg-store-channel"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              شناسه کانال یا گروه عمومی فروشگاه (اختیاری)
            </label>
            <input
              id="tg-store-channel"
              type="text"
              dir="ltr"
              placeholder="@avatech_shop یا -1001234567890"
              value={storeChannelId}
              onChange={(e) => setStoreChannelId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        {connectionMode === 'cloudflare_worker' && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-blue-900">
                تنظیمات پل ارتباطی Cloudflare Worker
              </div>
              <button
                type="button"
                onClick={() => setShowWorkerCode((prev) => !prev)}
                className="px-3 py-1.5 rounded-lg bg-white border border-blue-200 text-xs font-semibold text-blue-700 hover:bg-blue-50"
              >
                {showWorkerCode ? 'بستن کد Worker' : 'مشاهده و کپی کد آماده Worker'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="tg-proxy-url"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  آدرس Cloudflare Worker (Worker URL)
                </label>
                <input
                  id="tg-proxy-url"
                  type="url"
                  dir="ltr"
                  placeholder="https://avatech-tg-relay.username.workers.dev"
                  value={proxyUrl}
                  onChange={(e) => setProxyUrl(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="tg-proxy-secret"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    رمز امنیتی پروکسی (PROXY_SECRET — الزامی در حالت ورکر)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={generateProxySecretDraft}
                      className="text-[11px] font-semibold text-blue-700 hover:underline inline-flex items-center gap-1"
                    >
                      <KeyRound className="w-3 h-3" />
                      <span>ساخت رمز تصادفی</span>
                    </button>
                    {proxySecretInput.trim() && (
                      <button
                        type="button"
                        onClick={() => void copyText(proxySecretInput.trim(), 'رمز PROXY_SECRET')}
                        className="text-[11px] font-semibold text-slate-700 hover:underline inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        <span>کپی رمز</span>
                      </button>
                    )}
                    {config?.hasProxySecret && connectionMode !== 'cloudflare_worker' && (
                      <button
                        type="button"
                        onClick={() => void handleClearSecret('clearProxySecret')}
                        className="text-[11px] font-semibold text-red-600 hover:underline"
                      >
                        پاک کردن رمز
                      </button>
                    )}
                  </div>
                </div>
                <input
                  id="tg-proxy-secret"
                  type="text"
                  dir="ltr"
                  autoComplete="off"
                  placeholder={
                    config?.hasProxySecret
                      ? 'رمز ذخیره شده — برای جایگزینی مقدار جدید وارد کنید'
                      : 'حداقل ۸ کاراکتر؛ دقیقاً همین مقدار را در PROXY_SECRET ورکر قرار دهید'
                  }
                  value={proxySecretInput}
                  onChange={(e) => setProxySecretInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                />
              </div>
            </div>

            {showWorkerCode && workerTemplate && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-600">
                    این کد را در داشبورد Cloudflare Workers → Create Worker جایگذاری و Deploy کنید:
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText(workerTemplate, 'کد Cloudflare Worker')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold"
                  >
                    <Copy className="w-3 h-3" />
                    <span>کپی کد</span>
                  </button>
                </div>
                <pre
                  dir="ltr"
                  className="p-3 rounded-xl bg-slate-900 text-slate-100 text-[11px] overflow-x-auto leading-relaxed"
                >
                  <code>{workerTemplate}</code>
                </pre>
              </div>
            )}
          </div>
        )}

        {/* Channel Auto-Post & Nightly Report */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="text-xs font-bold text-slate-800">انتشار خودکار در کانال فروشگاه</div>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={autoPostCampaigns}
                onChange={(e) => setAutoPostCampaigns(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>ارسال خودکار جشنواره‌های تخفیف جدید (با قیمت قبل/بعد و لینک) به کانال</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={autoPostCoupons}
                onChange={(e) => setAutoPostCoupons(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>ارسال خودکار کدهای تخفیف جدید به کانال فروشگاه</span>
            </label>
          </div>

          <div className="rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Clock className="w-4 h-4 text-slate-500" />
                <span>ساعت گزارش خودکار آخر شب (به وقت تهران)</span>
              </div>
              <button
                type="button"
                onClick={() => void handleRunAction('send_nightly_report')}
                disabled={actionBusy !== null}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-800"
              >
                ارسال گزارش همین الان
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tg-nightly-hour" className="block text-[11px] text-slate-600 mb-1">
                  ساعت (۰ تا ۲۳)
                </label>
                <input
                  id="tg-nightly-hour"
                  type="number"
                  min={0}
                  max={23}
                  value={nightlyHour}
                  onChange={(e) => setNightlyHour(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="tg-nightly-minute"
                  className="block text-[11px] text-slate-600 mb-1"
                >
                  دقیقه (۰ تا ۵۹)
                </label>
                <input
                  id="tg-nightly-minute"
                  type="number"
                  min={0}
                  max={59}
                  value={nightlyMinute}
                  onChange={(e) => setNightlyMinute(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            {!config?.hasCronSecret && (
              <p className="text-[11px] text-amber-700 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  برای اجرای زمان‌بندی خودکار، متغیر CRON_SECRET با حداقل ۳۲ کاراکتر را در سرور
                  تنظیم و مسیر <code dir="ltr">/api/cron/telegram-nightly</code> را زمان‌بندی کنید.
                </span>
              </p>
            )}
          </div>
        </div>

        {/* Receive Diagnostics & Webhook */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <Webhook className="w-4 h-4 text-blue-700" />
              <span>
                {receiveMode === 'polling'
                  ? 'وضعیت گوش‌به‌زنگ خودکار (Long Polling) و تست اتصال'
                  : 'تنظیم Webhook عمومی و تست اتصال'}
              </span>
            </div>
            {receiveMode === 'polling' && (
              <span className="text-[11px] font-semibold text-emerald-700">
                نیاز به کلیک دستی نیست؛ پیام‌ها و دکمه‌ها خودکار و آنی پردازش می‌شوند
              </span>
            )}
          </div>

          {receiveMode === 'polling' ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900 leading-relaxed">
              سرور فروشگاه به‌صورت خودکار با Long Polling به تلگرام متصل می‌ماند؛ بنابراین پس از
              ذخیره تنظیمات و زدن «فعال‌سازی ربات تلگرام»، تمام پیام‌ها، دستور{' '}
              <code dir="ltr">/settings</code> و دکمه‌های شیشه‌ای بدون نیاز به وب‌هوک یا دامین HTTPS
              در لحظه پاسخ داده می‌شوند و زمان‌بندی گزارش شبانه نیز تا زمانی که سرور روشن است خودکار
              بررسی می‌شود.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="tg-webhook-url"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  آدرس Webhook عمومی (HTTPS)
                </label>
                <input
                  id="tg-webhook-url"
                  type="url"
                  dir="ltr"
                  value={webhookUrlInput}
                  onChange={(e) => setWebhookUrlInput(e.target.value)}
                  placeholder="https://yourdomain.com/api/telegram/webhook"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="tg-webhook-secret"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    رمز امنیتی وب‌هوک (Secret Token)
                  </label>
                  <button
                    type="button"
                    onClick={generateWebhookSecretDraft}
                    className="text-[11px] font-semibold text-blue-700 hover:underline inline-flex items-center gap-1"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>ساخت رمز تصادفی</span>
                  </button>
                </div>
                <input
                  id="tg-webhook-secret"
                  type="text"
                  dir="ltr"
                  placeholder={
                    config?.hasWebhookSecret
                      ? 'ذخیره شده — در صورت نیاز مقدار جدید بنویسید'
                      : 'حداقل ۱۲ کاراکتر انگلیسی/عدد'
                  }
                  value={webhookSecretInput}
                  onChange={(e) => setWebhookSecretInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-end gap-2.5">
            <div className="flex-1 min-w-[220px]">
              <label
                htmlFor="tg-test-chat-id"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Chat ID برای ارسال پیام آزمایشی (اختیاری)
              </label>
              <input
                id="tg-test-chat-id"
                type="text"
                dir="ltr"
                placeholder="مثلاً 123456789"
                value={testChatId}
                onChange={(e) => setTestChatId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              />
            </div>

            <button
              type="button"
              onClick={() => void handleRunAction('test')}
              disabled={actionBusy !== null}
              className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 hover:bg-slate-100 inline-flex items-center justify-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{actionBusy === 'test' ? 'در حال بررسی...' : 'تست اتصال ربات'}</span>
            </button>

            {receiveMode === 'webhook' && (
              <button
                type="button"
                onClick={() => void handleRunAction('set_webhook')}
                disabled={actionBusy !== null}
                className="px-4 py-2.5 rounded-xl border border-blue-200 bg-blue-50 text-xs font-bold text-blue-800 hover:bg-blue-100 inline-flex items-center justify-center gap-1.5"
              >
                <Webhook className="w-3.5 h-3.5" />
                <span>{actionBusy === 'set_webhook' ? 'در حال ثبت...' : 'ثبت خودکار Webhook'}</span>
              </button>
            )}

            {enabled &&
              config?.enabled &&
              receiveMode === 'polling' &&
              config?.receiveMode === 'polling' && (
                <button
                  type="button"
                  onClick={() => void handleRunAction('poll_updates')}
                  disabled={actionBusy !== null}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 hover:bg-slate-100 inline-flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {actionBusy === 'poll_updates'
                      ? 'در حال همگام‌سازی...'
                      : 'همگام‌سازی دستی یک‌باره'}
                  </span>
                </button>
              )}
          </div>
          {receiveMode === 'polling' && (!enabled || !config?.enabled) && (
            <p className="text-[11px] text-amber-700">
              ربات غیرفعال است؛ برای دریافت دستی یا خودکار پیام‌ها، ابتدا تیک «فعال‌سازی ربات
              تلگرام» را بزنید و تنظیمات را ذخیره کنید.
            </p>
          )}
          {enabled &&
            config?.enabled &&
            receiveMode === 'polling' &&
            config.receiveMode !== 'polling' && (
              <p className="text-[11px] text-amber-700">
                برای فعال‌سازی دریافت دستی و خودکار Polling، ابتدا روی «ذخیره تنظیمات ربات تلگرام»
                کلیک کنید.
              </p>
            )}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-blue-700 inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'در حال ذخیره...' : 'ذخیره تنظیمات ربات تلگرام'}</span>
          </button>
        </div>
      </form>

      {/* Personalization & Pairing Section */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              اعضای متصل و شخصی‌سازی اعلان‌ها در تلگرام
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              هر فرد (مدیر، انباردار یا مشتری) با باز کردن ربات و ارسال{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800" dir="ltr">
                /settings
              </code>{' '}
              یا لمس دکمه «⚙️ تنظیمات اعلان‌های من» می‌تواند نوع اعلان‌های دلخواه خودش را بدون تأثیر
              روی حساب بقیه، داخل تلگرام فعال یا قطع کند.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleGenerateMyLink()}
            disabled={actionBusy !== null}
            className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-bold hover:bg-blue-800 inline-flex items-center gap-1.5 shrink-0"
          >
            <Link2 className="w-4 h-4" />
            <span>ساخت لینک اتصال سریع برای حساب من</span>
          </button>
        </div>

        {myLink && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2.5">
            <div className="text-xs font-bold text-emerald-900">
              لینک و دستور اتصال یک‌بارمصرف شما (معتبر به مدت ۱۵ دقیقه):
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <code
                dir="ltr"
                className="px-3 py-1.5 rounded-lg bg-white border border-emerald-200 text-xs font-mono text-slate-900"
              >
                {myLink.command}
              </code>
              <button
                type="button"
                onClick={() => void copyText(myLink.command, 'دستور اتصال')}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>کپی دستور</span>
              </button>
              {myLink.deepLinkUrl && (
                <a
                  href={myLink.deepLinkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 hover:bg-emerald-800"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>باز کردن مستقیم در تلگرام</span>
                </a>
              )}
            </div>
          </div>
        )}

        {/* Manual bind form */}
        <form
          onSubmit={handleManualBind}
          className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <UserPlus className="w-4 h-4 text-slate-600" />
            <span>اتصال دستی کاربر به Chat ID تلگرام</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-[1.3fr_1fr_1fr_auto] gap-3 items-end">
            <div>
              <label htmlFor="tg-bind-user" className="block text-[11px] text-slate-600 mb-1">
                انتخاب کاربر سایت
              </label>
              <select
                id="tg-bind-user"
                value={bindUserId}
                onChange={(e) => setBindUserId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {staffUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} ({u.username}) — {ROLE_LABELS[u.role]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tg-bind-chat" className="block text-[11px] text-slate-600 mb-1">
                شناسه عددی Chat ID تلگرام
              </label>
              <input
                id="tg-bind-chat"
                type="text"
                dir="ltr"
                required
                placeholder="مثلاً 123456789"
                value={bindChatId}
                onChange={(e) => setBindChatId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              />
            </div>
            <div>
              <label htmlFor="tg-bind-label" className="block text-[11px] text-slate-600 mb-1">
                برچسب نمایشی (اختیاری)
              </label>
              <input
                id="tg-bind-label"
                type="text"
                placeholder="مثلاً گوشی مدیریت"
                value={bindLabel}
                onChange={(e) => setBindLabel(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={actionBusy !== null}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-blue-700"
            >
              ثبت اتصال
            </button>
          </div>
        </form>

        {/* Subscribers List */}
        {subscribers.length === 0 ? (
          <div className="text-center py-8 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
            هنوز هیچ حسابی به ربات تلگرام متصل نشده است. از دکمه «ساخت لینک اتصال سریع» یا فرم اتصال
            دستی بالا استفاده کنید.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-right">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-3 font-bold">کاربر / برچسب</th>
                  <th className="py-3 px-3 font-bold">نقش</th>
                  <th className="py-3 px-3 font-bold">Chat ID تلگرام</th>
                  <th className="py-3 px-3 font-bold">اعلان‌های فعال شخصی</th>
                  <th className="py-3 px-3 font-bold">وضعیت</th>
                  <th className="py-3 px-3 font-bold">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subscribers.map((sub) => {
                  const allowedEvents = eventDefinitions.filter((def) =>
                    def.allowedRoles.includes(sub.userRole)
                  );
                  const activeLabels = allowedEvents.filter(
                    (def) => sub.preferences[def.key] === true
                  );
                  return (
                    <tr key={sub.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">{sub.displayLabel}</div>
                        <div className="text-[11px] text-slate-500" dir="ltr">
                          @{sub.username}
                          {sub.telegramUsername ? ` · tg: @${sub.telegramUsername}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                          <ShieldCheck className="w-3 h-3" />
                          {ROLE_LABELS[sub.userRole]}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-700" dir="ltr">
                        {sub.chatId}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-800">
                          {formatNumber(activeLabels.length, locale)} از{' '}
                          {formatNumber(allowedEvents.length, locale)} رویداد فعال
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 max-w-xs truncate">
                          {activeLabels.length > 0
                            ? activeLabels.map((d) => d.shortLabelFa).join('، ')
                            : 'همه اعلان‌ها خاموش'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md font-semibold ${
                            sub.isActive
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {sub.isActive ? 'فعال' : 'متوقف'}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleSubscriberActive(sub)}
                            aria-label={
                              sub.isActive
                                ? `توقف اعلان‌های ${sub.displayLabel}`
                                : `فعال‌سازی اعلان‌های ${sub.displayLabel}`
                            }
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSubscriber(sub)}
                            aria-label={`حذف اتصال ${sub.displayLabel}`}
                            className="p-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Delivery Logs */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">تاریخچه ارسال پیام‌های تلگرام</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              نمایش ۶۰ ارسال اخیر برای بررسی سریع وضعیت وب‌هوک، پروکسی و کانال
            </p>
          </div>
        </div>

        {logs.length === 0 ? (
          <div className="text-center py-6 text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
            هنوز پیامی از طریق ربات تلگرام ارسال نشده است.
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-right">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-bold">زمان</th>
                  <th className="py-2.5 px-3 font-bold">رویداد</th>
                  <th className="py-2.5 px-3 font-bold">مقصد</th>
                  <th className="py-2.5 px-3 font-bold">وضعیت</th>
                  <th className="py-2.5 px-3 font-bold">شرح / خطا</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                      {formatDate(log.createdAt, locale)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700" dir="ltr">
                      {log.eventType}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-700" dir="ltr">
                      {log.chatId}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md font-semibold ${
                          log.status === 'sent'
                            ? 'bg-emerald-50 text-emerald-700'
                            : log.status === 'failed'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {log.status === 'sent'
                          ? 'ارسال شد'
                          : log.status === 'failed'
                            ? 'ناموفق'
                            : 'رد شد'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      <div>{log.summary}</div>
                      {log.errorMessage && (
                        <div className="text-[11px] text-red-600 mt-0.5" dir="ltr">
                          {log.errorMessage}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
