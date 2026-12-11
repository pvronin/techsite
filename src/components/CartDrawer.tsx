import React, { useEffect, useRef, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  FileText,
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
import { useAuthStore, useCatalogStore, useCartStore, useUiStore } from '../context/StoreContext';
import { api } from '../services/api';
import {
  IRAN_CITIES,
  calculateShippingCost,
  getEffectivePrice,
  isHalfShippingCity,
} from '../shared/catalog';
import { formatNumber, formatPrice } from '../shared/i18n';
import {
  type InstallmentTermMonths,
  calculateAllInstallmentPlans,
} from '../shared/installments';
import type { DeliveryMethod, Order, PaymentMethod, UserAddress } from '../shared/types';
import { validateNationalCode } from '../shared/validators';
import { InvoiceModal } from './InvoiceModal';

export const CartDrawer: React.FC = () => {
  const { user, addresses } = useAuthStore();
  const { products, refreshProducts } = useCatalogStore();
  const { cart, cartOpen, setCartOpen, updateCartQuantity, removeFromCart, clearCart } = useCartStore();
  const { settings, locale, t, openAuthModal, navigate, showToast } = useUiStore();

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

  const resolvedCart = cart.map((item) => ({
    ...item,
    product: products.find((p) => p.id === item.product.id) || item.product,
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
  const hasLegacyCity = Boolean(
    shippingCity && !IRAN_CITIES.some((c) => c.value === shippingCity)
  );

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
        isEn
          ? `Coupon ${res.coupon.code} applied`
          : `کد تخفیف ${res.coupon.code} اعمال شد`,
        'success'
      );
    } catch (err) {
      setAppliedCoupon(null);
      showToast(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Invalid coupon code'
          : 'کد تخفیف معتبر نیست',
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
      showToast(
        isEn ? 'Your order has been placed' : 'سفارش شما با موفقیت ثبت شد',
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : isEn
          ? 'Failed to submit order'
          : 'خطا در ثبت سفارش',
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
          className={`relative bg-white w-full max-w-md h-full z-10 flex flex-col shadow-2xl border-s border-slate-200 will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isDrawerVisible ? 'translate-x-0' : isEn ? 'translate-x-full' : '-translate-x-full'
          }`}
        >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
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
              <button
                type="button"
                onClick={handleClose}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                aria-label={isEn ? 'Close cart' : 'بستن سبد خرید'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {step === 'success' && confirmedOrder ? (
                <div className="py-6 text-center space-y-5">
                  <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto" />
                  <div className="space-y-1">
                    <h3 className="text-lg font-extrabold text-slate-900">
                      {isEn ? 'Order Placed Successfully' : 'سفارش با موفقیت ثبت شد'}
                    </h3>
                    <p className="text-sm text-slate-600">
                      {isEn ? 'Order ID: ' : 'شماره پیگیری: '}
                      <span className="font-mono font-bold">{confirmedOrder.orderNumber}</span>
                    </p>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-start text-xs space-y-2">
                    <div className="flex justify-between">
                      <span className="text-slate-500">{isEn ? 'Recipient:' : 'تحویل‌گیرنده:'}</span>
                      <span className="font-semibold text-slate-900">{confirmedOrder.customerName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{isEn ? 'Delivery:' : 'شیوه تحویل:'}</span>
                      <span className="font-semibold text-slate-900">
                        {confirmedOrder.deliveryMethod === 'in_person'
                          ? t.shippingMethodPickup
                          : `${t.shippingMethodDelivery} (${confirmedOrder.shippingCity})`}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{isEn ? 'Shipping:' : 'هزینه ارسال:'}</span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {confirmedOrder.shippingCost === 0
                          ? t.freeShipping
                          : formatPrice(confirmedOrder.shippingCost, locale)}
                      </span>
                    </div>
                    {confirmedOrder.discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-700 font-semibold">
                        <span>
                          {isEn ? 'Discount' : 'تخفیف'} ({confirmedOrder.couponCode}):
                        </span>
                        <span className="tabular-nums">
                          -{formatPrice(confirmedOrder.discountAmount, locale)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-slate-200">
                      <span className="text-slate-700 font-bold">{isEn ? 'Total:' : 'مبلغ کل:'}</span>
                      <span className="font-extrabold text-slate-900 tabular-nums">
                        {formatPrice(confirmedOrder.totalAmount, locale)}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setInvoiceOrder(confirmedOrder)}
                      className="w-full py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 inline-flex items-center justify-center gap-2"
                    >
                      <FileText className="w-4 h-4" />
                      <span>{t.printInvoice}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        navigate({ view: 'orders' });
                      }}
                      className="w-full py-3 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-blue-700"
                    >
                      {isEn ? 'Track in My Orders' : 'پیگیری در سفارش‌های من'}
                    </button>
                  </div>
                </div>
              ) : cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-12">
                  <ShoppingBag className="w-12 h-12 text-slate-300" />
                  <p className="text-sm font-semibold text-slate-700">
                    {isEn ? 'Your cart is empty' : 'سبد خرید شما خالی است'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {isEn
                      ? 'Browse our catalog to add laptops, smartphones, or studio accessories.'
                      : 'برای افزودن لپ‌تاپ، موبایل یا لوازم جانبی، محصولات فروشگاه را بررسی کنید.'}
                  </p>
                </div>
              ) : step === 'cart' ? (
                <div className="space-y-4">
                  {resolvedCart.map((item) => {
                    const unitPrice = getEffectivePrice(item.product);
                    return (
                      <div
                        key={item.product.id}
                        className="border border-slate-200 rounded-xl p-3.5 flex gap-3.5 items-center"
                      >
                        <img
                          src={item.product.images?.[0] || item.product.imageUrl}
                          alt={item.product.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-20 h-16 object-cover rounded-lg bg-slate-100 shrink-0"
                        />
                        <div className="flex-1 min-w-0 space-y-1">
                          <h3 className="text-xs font-bold text-slate-900 truncate">
                            {item.product.title}
                          </h3>
                          <div className="text-xs font-semibold text-slate-700 tabular-nums">
                            {formatPrice(unitPrice, locale)}
                          </div>
                          <div className="flex items-center justify-between pt-1">
                            <div className="inline-flex items-center gap-2 border border-slate-200 rounded-lg px-2 py-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  updateCartQuantity(item.product.id, item.quantity - 1)
                                }
                                aria-label={isEn ? `Decrease ${item.product.title}` : `کاهش تعداد ${item.product.title}`}
                                className="text-slate-600 hover:text-slate-900"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="text-xs font-bold tabular-nums w-5 text-center">
                                {formatNumber(item.quantity, locale)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateCartQuantity(item.product.id, item.quantity + 1)
                                }
                                aria-label={isEn ? `Increase ${item.product.title}` : `افزایش تعداد ${item.product.title}`}
                                className="text-slate-600 hover:text-slate-900"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeFromCart(item.product.id)}
                              aria-label={isEn ? `Remove ${item.product.title}` : `حذف ${item.product.title}`}
                              className="text-slate-400 hover:text-red-600 p-1"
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
                <form id="checkout-form" onSubmit={handleSubmitOrder} className="space-y-4">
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
                    <label htmlFor="chk-name" className="block text-xs font-semibold text-slate-700 mb-1">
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
                      <label htmlFor="chk-phone" className="block text-xs font-semibold text-slate-700 mb-1">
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
                        <label htmlFor="chk-city" className="block text-xs font-semibold text-slate-700 mb-1">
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
                        <label htmlFor="chk-address" className="block text-xs font-semibold text-slate-700 mb-1">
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
                        <label htmlFor="chk-postal" className="block text-xs font-semibold text-slate-700 mb-1">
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
                    <label htmlFor="chk-national-code" className="block text-xs font-semibold text-slate-700 mb-1">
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
                    <label htmlFor="chk-coupon" className="block text-xs font-semibold text-slate-700">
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
                  {deliveryMethod === 'in_person' && (() => {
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
              <div className="p-6 border-t border-slate-200 bg-slate-50 space-y-4">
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
                    className="w-full py-3 rounded-xl bg-blue-700 text-white text-sm font-bold hover:bg-blue-800 transition-colors"
                  >
                    {isEn ? 'Proceed to Checkout' : 'ادامه و ثبت سفارش'}
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setStep('cart')}
                      className="px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-medium"
                    >
                      {isEn ? 'Back' : 'بازگشت'}
                    </button>
                    <button
                      type="submit"
                      form="checkout-form"
                      disabled={submitting}
                      className="flex-1 py-3 rounded-xl bg-blue-700 text-white text-sm font-bold hover:bg-blue-800 disabled:opacity-50"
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

      {invoiceOrder && (
        <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />
      )}
    </>
  );
};
