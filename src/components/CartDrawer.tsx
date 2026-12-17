'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  useAuthInboxStore,
  useAuthUserStore,
  useCartActions,
  useCartItems,
  useCatalogStore,
  useUiActions,
  useUiCoreStore,
} from '../context/StoreContext';
import { useProductsByIds } from '../hooks/useProductsByIds';
import { api } from '../services/api';
import {
  IRAN_CITIES,
  calculateShippingCost,
  getEffectivePrice,
  isHalfShippingCity,
} from '../shared/catalog';
import { formatNumber, formatPrice } from '../shared/i18n';
import { type InstallmentTermMonths, calculateAllInstallmentPlans } from '../shared/installments';
import type { DeliveryMethod, Order, PaymentMethod, UserAddress } from '../shared/types';
import { validateNationalCode } from '../shared/validators';
import { InvoiceModal } from './InvoiceModal';
import { CartDrawerOrderSuccess } from './CartDrawerOrderSuccess';

export const CartDrawer: React.FC = () => {
  const { user } = useAuthUserStore();
  const { addresses } = useAuthInboxStore();
  const { products, refreshProducts } = useCatalogStore();
  const { cart, cartOpen } = useCartItems();
  const { setCartOpen, updateCartQuantity, removeFromCart, clearCart, syncCartProducts } =
    useCartActions();
  const { settings, locale, t } = useUiCoreStore();
  const { openAuthModal, navigate, showToast } = useUiActions();

  const [step, setStep] = useState<'cart' | 'checkout' | 'success'>('cart');
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [customerName, setCustomerName] = useState(user?.fullName || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [customerNationalCode, setCustomerNationalCode] = useState(user?.nationalCode || '');
  const [shippingCity, setShippingCity] = useState(user?.city || 'تهران');
  const [shippingAddress, setShippingAddress] = useState(user?.address || '');
  const [postalCode, setPostalCode] = useState(user?.postalCode || '');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('delivery');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('online');
  const [installmentTerm, setInstallmentTerm] = useState<InstallmentTermMonths>(3);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
  } | null>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  const [phase, setPhase] = useState<'closed' | 'entering' | 'open' | 'closing'>(
    cartOpen ? 'open' : 'closed'
  );
  const panelRef = useRef<HTMLDivElement | null>(null);

  const isEn = locale === 'en';

  useEffect(() => {
    if (cartOpen) {
      setPhase((prev) => (prev === 'open' || prev === 'entering' ? prev : 'entering'));
      return;
    }
    setPhase((prev) => (prev === 'closed' ? 'closed' : 'closing'));
  }, [cartOpen]);

  useEffect(() => {
    if (phase === 'entering') {
      void panelRef.current?.offsetWidth;
      const raf = requestAnimationFrame(() => setPhase('open'));
      return () => cancelAnimationFrame(raf);
    }
    if (phase === 'closing') {
      const timer = setTimeout(() => setPhase('closed'), 330);
      return () => clearTimeout(timer);
    }
  }, [phase]);

  const liveCartProducts = useProductsByIds(
    cartOpen && cart.length > 0 ? cart.map((item) => item.product.id) : []
  );

  useEffect(() => {
    if (liveCartProducts.length > 0) {
      syncCartProducts(liveCartProducts);
    }
  }, [liveCartProducts, syncCartProducts]);

  const resolvedCart = cart.map((item) => ({
    ...item,
    product:
      liveCartProducts.find((p) => p.id === item.product.id) ||
      products.find((p) => p.id === item.product.id) ||
      item.product,
  }));

  const subtotal = resolvedCart.reduce(
    (acc, item) => acc + getEffectivePrice(item.product) * item.quantity,
    0
  );

  useEffect(() => {
    if (!appliedCoupon) return;
    if (subtotal <= 0) {
      setAppliedCoupon(null);
      return;
    }
    api
      .validateCoupon(appliedCoupon.code, subtotal)
      .then((res) => {
        setAppliedCoupon({ code: res.coupon.code, discountAmount: res.discountAmount });
      })
      .catch(() => {
        setAppliedCoupon(null);
      });
  }, [subtotal]); // eslint-disable-line react-hooks/exhaustive-deps

  const isDrawerVisible = phase === 'open';
  const isDrawerHidden = phase === 'closed';

  const discountAmount = appliedCoupon?.discountAmount || 0;
  const discountedSubtotal = Math.max(0, subtotal - discountAmount);
  const shippingCost = calculateShippingCost(
    discountedSubtotal,
    settings.freeShippingThreshold,
    settings.shippingFee,
    shippingCity,
    deliveryMethod
  );
  const total = discountedSubtotal + shippingCost;
  const totalCartItems = resolvedCart.reduce((acc, item) => acc + item.quantity, 0);
  const freeThreshold = settings.freeShippingThreshold;
  const remainingForFreeShipping =
    freeThreshold > 0 ? Math.max(0, freeThreshold - discountedSubtotal) : 0;
  const freeShippingProgressPct =
    freeThreshold > 0 ? Math.min(100, Math.round((discountedSubtotal / freeThreshold) * 100)) : 100;
  const hasLegacyCity = Boolean(shippingCity && !IRAN_CITIES.some((c) => c.value === shippingCity));

  const handleSelectDeliveryMethod = (method: DeliveryMethod) => {
    setDeliveryMethod(method);
    if (method === 'in_person' && paymentMethod === 'cod') {
      setPaymentMethod('in_person');
    } else if (method === 'delivery' && paymentMethod === 'in_person') {
      setPaymentMethod('online');
    }
  };

  const handleClose = () => {
    setCartOpen(false);
    if (step === 'success') {
      setStep('cart');
      setConfirmedOrder(null);
      setAppliedCoupon(null);
      setCouponInput('');
    }
  };

  const applySavedAddress = (addr: UserAddress) => {
    setSelectedAddressId(addr.id);
    setCustomerName(addr.recipientName);
    setCustomerPhone(addr.phone);
    setShippingCity(addr.city);
    setShippingAddress(addr.address);
    setPostalCode(addr.postalCode || '');
  };

  const handleProceedCheckout = () => {
    if (!user) {
      openAuthModal('login');
      showToast(
        isEn
          ? 'Please sign in first to complete checkout'
          : 'برای تکمیل خرید ابتدا وارد حساب کاربری خود شوید',
        'info'
      );
      return;
    }
    const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0] || null;
    if (defaultAddr) {
      applySavedAddress(defaultAddr);
    } else {
      setSelectedAddressId(null);
      setCustomerName(user.fullName || '');
      if (user.phone) setCustomerPhone(user.phone);
      setShippingCity(user.city || 'تهران');
      if (user.address) setShippingAddress(user.address);
      if (user.postalCode) setPostalCode(user.postalCode);
    }
    if (user.nationalCode) {
      setCustomerNationalCode(user.nationalCode);
    }
    setStep('checkout');
  };

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    if (!user) {
      openAuthModal('login');
      showToast(
        isEn
          ? 'Sign in first to apply a discount code'
          : 'برای اعمال کد تخفیف ابتدا وارد حساب کاربری شوید',
        'info'
      );
      return;
    }
    setApplyingCoupon(true);
    try {
      const res = await api.validateCoupon(couponInput, subtotal);
      setAppliedCoupon({ code: res.coupon.code, discountAmount: res.discountAmount });
      showToast(
        isEn ? `Coupon ${res.coupon.code} applied` : `کد تخفیف ${res.coupon.code} اعمال شد`,
        'success'
      );
    } catch (err) {
      setAppliedCoupon(null);
      showToast(
        err instanceof Error ? err.message : isEn ? 'Invalid coupon code' : 'کد تخفیف معتبر نیست',
        'error'
      );
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const nidCheck = validateNationalCode(customerNationalCode, { required: false });
    if (!nidCheck.valid) {
      showToast(nidCheck.error || 'کد ملی معتبر نیست', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.createOrder({
        customerName,
        customerPhone,
        customerNationalCode: nidCheck.normalized,
        deliveryMethod,
        shippingCity: deliveryMethod === 'in_person' ? 'تهران' : shippingCity,
        shippingAddress:
          deliveryMethod === 'in_person'
            ? shippingAddress.trim() || 'تحویل حضوری در فروشگاه مرکزی آواتک'
            : shippingAddress,
        postalCode,
        paymentMethod,
        ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
        items: cart.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
        })),
      });
      setConfirmedOrder(res.order);
      clearCart();
      setAppliedCoupon(null);
      setCouponInput('');
      await refreshProducts();
      setStep('success');
      showToast(isEn ? 'Your order has been placed' : 'سفارش شما با موفقیت ثبت شد', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : isEn ? 'Failed to submit order' : 'خطا در ثبت سفارش',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div
        className={`no-print fixed inset-0 z-50 flex justify-end ${
          isDrawerHidden
            ? 'invisible pointer-events-none'
            : isDrawerVisible
              ? 'visible pointer-events-auto'
              : 'visible pointer-events-none'
        }`}
        role="dialog"
        aria-modal={!isDrawerHidden}
        aria-hidden={isDrawerHidden}
        aria-label={t.cart}
      >
        <div
          className={`fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isDrawerVisible ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={handleClose}
        />

        <div
          ref={panelRef}
          className={`avatech-cart-drawer-panel relative bg-white w-full max-w-md sm:max-w-lg h-dvh max-h-dvh min-h-0 z-10 flex flex-col shadow-2xl border-s border-slate-200 will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isDrawerVisible ? 'translate-x-0' : isEn ? 'translate-x-full' : '-translate-x-full'
          }`}
        >
          <div className="avatech-cart-drawer-header px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                {step === 'cart'
                  ? t.cart
                  : step === 'checkout'
                    ? isEn
                      ? 'Shipping & Payment'
                      : 'اطلاعات ارسال و پرداخت'
                    : isEn
                      ? 'Order Confirmation'
                      : 'تاییدیه ثبت سفارش'}
              </h2>
              {step === 'cart' && totalCartItems > 0 && (
                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  ({formatNumber(totalCartItems, locale)} {t.unitsLabel})
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="w-10 h-10 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-xl transition-colors"
              aria-label={isEn ? 'Close cart' : 'بستن سبد خرید'}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {cart.length > 0 && step !== 'success' && (
            <div className="px-6 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center gap-3 text-xs">
              <span
                aria-current={step === 'cart' ? 'step' : undefined}
                className={`inline-flex items-center gap-1.5 font-bold ${
                  step === 'cart' ? 'text-blue-700' : 'text-emerald-700'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[11px] inline-flex items-center justify-center tabular-nums ${
                    step === 'cart' ? 'bg-blue-700 text-white' : 'bg-emerald-600 text-white'
                  }`}
                >
                  {formatNumber(1, locale)}
                </span>
                <span>{t.cart}</span>
              </span>
              <span className="flex-1 h-px bg-slate-200" aria-hidden="true" />
              <span
                aria-current={step === 'checkout' ? 'step' : undefined}
                className={`inline-flex items-center gap-1.5 font-bold ${
                  step === 'checkout' ? 'text-blue-700' : 'text-slate-400'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[11px] inline-flex items-center justify-center tabular-nums ${
                    step === 'checkout' ? 'bg-blue-700 text-white' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {formatNumber(2, locale)}
                </span>
                <span>{isEn ? 'Checkout' : 'ارسال و پرداخت'}</span>
              </span>
            </div>
          )}

          <div className="flex-1 overflow-y-auto thin-scrollbar p-4 sm:p-6">
            {step === 'success' && confirmedOrder ? (
              <CartDrawerOrderSuccess
                order={confirmedOrder}
                locale={locale}
                isEn={isEn}
                shippingMethodPickup={t.shippingMethodPickup}
                shippingMethodDelivery={t.shippingMethodDelivery}
                freeShipping={t.freeShipping}
                printInvoice={t.printInvoice}
                onPrintInvoice={() => setInvoiceOrder(confirmedOrder)}
                onTrackOrders={() => {
                  handleClose();
                  navigate({ view: 'orders' });
                }}
              />
            ) : cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-12">
                <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <div className="space-y-1.5 max-w-xs">
                  <p className="text-sm font-bold text-slate-800">
                    {isEn ? 'Your cart is empty' : 'سبد خرید شما خالی است'}
                  </p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {isEn
                      ? 'Browse our catalog to add laptops, smartphones, or studio accessories.'
                      : 'برای افزودن لپ‌تاپ، موبایل یا لوازم جانبی، محصولات فروشگاه را بررسی کنید.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    navigate({ view: 'store' });
                  }}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-blue-700 active:scale-[0.98] transition-all"
                >
                  {isEn ? 'Browse Store' : 'مشاهده محصولات فروشگاه'}
                </button>
              </div>
            ) : step === 'cart' ? (
              <div className="space-y-4">
                {freeThreshold > 0 && (
                  <div
                    className={`rounded-xl border p-3 space-y-2 ${
                      remainingForFreeShipping === 0
                        ? 'bg-emerald-50/80 border-emerald-200/80'
                        : 'bg-blue-50/60 border-blue-200/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold ${
                          remainingForFreeShipping === 0 ? 'text-emerald-800' : 'text-slate-800'
                        }`}
                      >
                        {remainingForFreeShipping === 0 ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <Truck className="w-4 h-4 text-blue-700 shrink-0" />
                        )}
                        <span>
                          {remainingForFreeShipping === 0
                            ? isEn
                              ? 'Your order qualifies for free shipping!'
                              : 'تبریک! سفارش شما شامل ارسال رایگان است.'
                            : isEn
                              ? `Add ${formatPrice(remainingForFreeShipping, locale)} more for free shipping`
                              : `${formatPrice(remainingForFreeShipping, locale)} تا ارسال رایگان باقی مانده`}
                        </span>
                      </span>
                      <span className="text-[11px] font-bold tabular-nums text-slate-600 shrink-0">
                        {formatNumber(freeShippingProgressPct, locale)}
                        {isEn ? '%' : '٪'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/80 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          remainingForFreeShipping === 0 ? 'bg-emerald-600' : 'bg-blue-600'
                        }`}
                        style={{ width: `${freeShippingProgressPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {resolvedCart.map((item) => {
                  const unitPrice = getEffectivePrice(item.product);
                  const lineTotal = unitPrice * item.quantity;
                  return (
                    <div
                      key={item.product.id}
                      className="border border-slate-200/90 rounded-xl p-3.5 flex gap-3.5 items-center hover:border-slate-300 transition-colors"
                    >
                      <img
                        src={item.product.images?.[0] || item.product.imageUrl}
                        alt={item.product.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="avatech-cart-image w-20 h-16 rounded-lg border border-slate-100 shrink-0"
                      />
                      <div className="flex-1 min-w-0 space-y-1">
                        <h3 className="text-xs font-bold text-slate-900 truncate">
                          {item.product.title}
                        </h3>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-700 tabular-nums">
                            {formatPrice(lineTotal, locale)}
                          </span>
                          {item.quantity > 1 && (
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              {formatNumber(item.quantity, locale)} ×{' '}
                              {formatPrice(unitPrice, locale)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <div className="inline-flex items-center gap-1 border border-slate-200 bg-slate-50 rounded-lg p-0.5">
                            <button
                              type="button"
                              onClick={() => updateCartQuantity(item.product.id, item.quantity - 1)}
                              aria-label={
                                isEn
                                  ? `Decrease ${item.product.title}`
                                  : `کاهش تعداد ${item.product.title}`
                              }
                              className="w-9 h-9 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center text-slate-600 hover:text-slate-900 active:scale-95 transition-all"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="text-xs font-bold tabular-nums w-6 text-center">
                              {formatNumber(item.quantity, locale)}
                            </span>
                            <button
                              type="button"
                              disabled={item.quantity >= item.product.stock}
                              onClick={() => updateCartQuantity(item.product.id, item.quantity + 1)}
                              aria-label={
                                isEn
                                  ? `Increase ${item.product.title}`
                                  : `افزایش تعداد ${item.product.title}`
                              }
                              className="w-9 h-9 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center text-slate-600 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed active:scale-95 transition-all"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeFromCart(item.product.id)}
                            aria-label={
                              isEn ? `Remove ${item.product.title}` : `حذف ${item.product.title}`
                            }
                            className="w-10 h-10 inline-flex items-center justify-center text-slate-400 hover:text-red-600 rounded-xl transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <form
                id="checkout-form"
                onSubmit={handleSubmitOrder}
                className="avatech-checkout-form space-y-5"
              >
                {/* Delivery Method Toggle */}
                <div>
                  <span className="block text-xs font-semibold text-slate-700 mb-2">
                    {isEn ? 'Delivery Method' : 'نحوه تحویل سفارش'}
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectDeliveryMethod('delivery')}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                        deliveryMethod === 'delivery'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>{t.shippingMethodDelivery}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectDeliveryMethod('in_person')}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                        deliveryMethod === 'in_person'
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Store className="w-3.5 h-3.5" />
                      <span>{t.shippingMethodPickup}</span>
                    </button>
                  </div>
                  {deliveryMethod === 'in_person' && (
                    <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 mt-2 font-medium">
                      {t.pickupFreeNote} —{' '}
                      {isEn
                        ? 'Tehran, Valiasr St, AvaTech Hardware Center, Unit 12'
                        : 'تهران، خیابان ولیعصر، مرکز فناوری آواتک، واحد ۱۲'}
                    </p>
                  )}
                </div>

                {/* Quick-Select from Multi-Address Book */}
                {deliveryMethod === 'delivery' && addresses.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-blue-700" />
                        <span>
                          {isEn ? 'Choose from Saved Addresses' : 'انتخاب سریع از دفترچه آدرس‌ها'}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCartOpen(false);
                          navigate({ view: 'profile' });
                        }}
                        className="text-[11px] font-semibold text-blue-700 hover:underline"
                      >
                        {isEn ? 'Manage' : 'مدیریت آدرس‌ها'}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto">
                      {addresses.map((addr) => {
                        const active = selectedAddressId === addr.id;
                        return (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => applySavedAddress(addr)}
                            className={`text-start px-3 py-2 rounded-xl border text-xs transition-colors ${
                              active
                                ? 'border-blue-600 bg-blue-50/70 text-slate-900'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center justify-between font-bold">
                              <span>{addr.label}</span>
                              <span className="text-[11px] text-slate-500">{addr.city}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {addr.recipientName} · {addr.address}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="chk-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    {isEn ? 'Recipient Full Name' : 'نام و نام خانوادگی تحویل‌گیرنده'}
                  </label>
                  <input
                    id="chk-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>

                <div className={deliveryMethod === 'delivery' ? 'grid grid-cols-2 gap-3' : ''}>
                  <div>
                    <label
                      htmlFor="chk-phone"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      {isEn ? 'Phone Number' : 'شماره تماس'}
                    </label>
                    <input
                      id="chk-phone"
                      type="tel"
                      required
                      dir="ltr"
                      placeholder="09120000000"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  {deliveryMethod === 'delivery' && (
                    <div>
                      <label
                        htmlFor="chk-city"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        {isEn ? 'City' : 'شهر'}
                      </label>
                      <select
                        id="chk-city"
                        required
                        value={shippingCity}
                        onChange={(e) => setShippingCity(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="">{isEn ? 'Select city...' : 'انتخاب شهر...'}</option>
                        {hasLegacyCity && <option value={shippingCity}>{shippingCity}</option>}
                        {IRAN_CITIES.map((cityOpt) => (
                          <option key={cityOpt.value} value={cityOpt.value}>
                            {isEn ? cityOpt.en : cityOpt.fa}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {deliveryMethod === 'delivery' && isHalfShippingCity(shippingCity) && (
                  <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 font-medium">
                    {t.mashhadHalfNote}
                  </p>
                )}

                {deliveryMethod === 'delivery' && (
                  <>
                    <div>
                      <label
                        htmlFor="chk-address"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        {isEn ? 'Full Street Address' : 'آدرس دقیق پستی'}
                      </label>
                      <textarea
                        id="chk-address"
                        required
                        rows={2}
                        value={shippingAddress}
                        onChange={(e) => setShippingAddress(e.target.value)}
                        placeholder={isEn ? 'Street, building, unit' : 'خیابان، کوچه، پلاک، واحد'}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="chk-postal"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        {isEn ? 'Postal Code (10 digits)' : 'کد پستی (۱۰ رقمی)'}
                      </label>
                      <input
                        id="chk-postal"
                        type="text"
                        dir="ltr"
                        value={postalCode}
                        onChange={(e) => setPostalCode(e.target.value)}
                        placeholder="1234567890"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label
                    htmlFor="chk-national-code"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    {t.nationalCodeLabel}
                  </label>
                  <input
                    id="chk-national-code"
                    type="text"
                    dir="ltr"
                    value={customerNationalCode}
                    onChange={(e) => setCustomerNationalCode(e.target.value)}
                    placeholder={t.nationalCodePlaceholder}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>

                {/* Coupon Input */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <label
                    htmlFor="chk-coupon"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {isEn ? 'Discount Code (optional)' : 'کد تخفیف (اختیاری)'}
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="w-3.5 h-3.5 text-slate-400 absolute end-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="chk-coupon"
                        type="text"
                        dir="ltr"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder="AVA10"
                        className="w-full pe-8 ps-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={applyingCoupon || !couponInput.trim()}
                      onClick={() => void handleApplyCoupon()}
                      className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-40 whitespace-nowrap"
                    >
                      {applyingCoupon ? '...' : isEn ? 'Apply' : 'اعمال کد'}
                    </button>
                  </div>
                  {appliedCoupon && (
                    <div className="flex items-center justify-between text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-1.5 rounded-lg">
                      <span>
                        {isEn ? 'Coupon' : 'کد'}{' '}
                        <strong className="font-mono">{appliedCoupon.code}</strong>{' '}
                        {isEn ? 'active' : 'فعال شد'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedCoupon(null);
                          setCouponInput('');
                        }}
                        className="text-red-600 hover:underline"
                      >
                        {isEn ? 'Remove' : 'حذف'}
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <p className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
                    {t.demoPaymentNotice}
                  </p>
                  <span className="block text-xs font-semibold text-slate-700 mb-2">
                    {isEn ? 'Payment Method' : 'روش پرداخت'}
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('online')}
                      className={`py-2.5 px-3 rounded-lg border text-xs font-semibold ${
                        paymentMethod === 'online'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {t.paymentOnline}
                    </button>
                    {deliveryMethod === 'in_person' ? (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('in_person')}
                        className={`py-2.5 px-3 rounded-lg border text-xs font-semibold ${
                          paymentMethod === 'in_person'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {t.paymentInPerson}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('cod')}
                        className={`py-2.5 px-3 rounded-lg border text-xs font-semibold ${
                          paymentMethod === 'cod'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {t.paymentCod}
                      </button>
                    )}
                  </div>
                </div>
                {/* In-Person Store Installment Calculator — Shown ONLY when deliveryMethod === 'in_person' */}
                {deliveryMethod === 'in_person' &&
                  (() => {
                    const plans = calculateAllInstallmentPlans(total);
                    const activePlan = plans.find((p) => p.months === installmentTerm) || plans[0];
                    return (
                      <div
                        data-testid="cart-installment-calculator"
                        className="bg-blue-50/70 border border-blue-200 rounded-xl p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                          <Calculator className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                          <span>{t.installmentTitle}</span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {plans.map((plan) => {
                            const selected = plan.months === activePlan.months;
                            return (
                              <button
                                key={plan.months}
                                type="button"
                                onClick={() => setInstallmentTerm(plan.months)}
                                aria-pressed={selected}
                                className={`py-1.5 px-1.5 rounded-lg text-[11px] font-bold border transition-colors tabular-nums ${
                                  selected
                                    ? 'bg-slate-900 text-white border-slate-900'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                }`}
                              >
                                {formatNumber(plan.months, locale)} {t.installmentMonthsUnit} (+
                                {formatNumber(plan.surchargePercent, locale)}
                                {isEn ? '%' : '٪'})
                              </button>
                            );
                          })}
                        </div>
                        <div className="bg-white border border-blue-100 rounded-lg p-2.5 space-y-1 text-[11px]">
                          <div className="flex justify-between text-slate-600">
                            <span>{t.installmentTotalLabel}</span>
                            <span className="font-bold text-slate-900 tabular-nums">
                              {formatPrice(activePlan.totalPayable, locale)}
                            </span>
                          </div>
                          <div className="flex justify-between text-blue-800 font-extrabold">
                            <span>{t.installmentMonthlyLabel}</span>
                            <span className="tabular-nums">
                              {formatPrice(activePlan.monthlyPayment, locale)}
                            </span>
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          {t.installmentOnlyNote}
                        </p>
                      </div>
                    );
                  })()}
              </form>
            )}
          </div>

          {cart.length > 0 && step !== 'success' && (
            <div className="p-4 sm:p-6 border-t border-slate-200 bg-slate-50 space-y-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>{isEn ? 'Items Subtotal' : 'جمع کالاها'}</span>
                  <span className="tabular-nums">{formatPrice(subtotal, locale)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>
                      {isEn ? 'Discount' : 'تخفیف'} ({appliedCoupon?.code})
                    </span>
                    <span className="tabular-nums">-{formatPrice(discountAmount, locale)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>{isEn ? 'Shipping' : 'هزینه ارسال'}</span>
                  <span className="tabular-nums">
                    {shippingCost === 0 ? t.freeShipping : formatPrice(shippingCost, locale)}
                  </span>
                </div>
                <div className="flex justify-between font-extrabold text-slate-900 text-base pt-2 border-t border-slate-200">
                  <span>{isEn ? 'Total Payable' : 'مبلغ قابل پرداخت'}</span>
                  <span className="tabular-nums">{formatPrice(total, locale)}</span>
                </div>
              </div>

              {step === 'cart' ? (
                <button
                  type="button"
                  onClick={handleProceedCheckout}
                  className="w-full py-3 rounded-xl bg-blue-700 text-white text-sm font-bold hover:bg-blue-800 active:scale-[0.98] transition-all shadow-xs"
                >
                  {isEn ? 'Proceed to Checkout' : 'ادامه و ثبت سفارش'}
                </button>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep('cart')}
                    className="px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 active:scale-[0.98] text-sm font-medium transition-all"
                  >
                    {isEn ? 'Back' : 'بازگشت'}
                  </button>
                  <button
                    type="submit"
                    form="checkout-form"
                    disabled={submitting}
                    className="flex-1 py-3 rounded-xl bg-blue-700 text-white text-sm font-bold hover:bg-blue-800 active:scale-[0.98] disabled:opacity-50 transition-all shadow-xs"
                  >
                    {submitting
                      ? isEn
                        ? 'Placing order...'
                        : 'در حال ثبت سفارش...'
                      : isEn
                        ? 'Confirm & Place Order'
                        : 'تایید و ثبت نهایی'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {invoiceOrder && <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />}
    </>
  );
};
