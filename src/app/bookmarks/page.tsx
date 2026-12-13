import React from 'react';
import { ProtectedView } from '../../components/ProtectedView';
import { BookmarksView } from '../../components/BookmarksView';

export const dynamic = 'force-dynamic';

export default function BookmarksPage() {
  return (
    <ProtectedView
      requirement="auth"
      authPromptEn="Please sign in to view your saved products"
      authPromptFa="برای مشاهده محصولات نشان‌شده وارد حساب کاربری شوید"
    >
      <BookmarksView />
    </ProtectedView>
  );
}
