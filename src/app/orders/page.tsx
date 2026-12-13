import React from 'react';
import { ProtectedView } from '../../components/ProtectedView';
import { OrdersView } from '../../components/OrdersView';

export const dynamic = 'force-dynamic';

export default function OrdersPage() {
  return (
    <ProtectedView
      requirement="auth"
      authPromptEn="Please sign in to view your orders"
      authPromptFa="برای مشاهده تاریخچه سفارش‌ها وارد حساب کاربری شوید"
    >
      <OrdersView />
    </ProtectedView>
  );
}
