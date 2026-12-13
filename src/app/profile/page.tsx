import React from 'react';
import { ProtectedView } from '../../components/ProtectedView';
import { ProfileView } from '../../components/ProfileView';

export const dynamic = 'force-dynamic';

export default function ProfilePage() {
  return (
    <ProtectedView
      requirement="auth"
      authPromptEn="Please sign in to view or edit your profile"
      authPromptFa="برای مشاهده و ویرایش پروفایل وارد حساب کاربری شوید"
    >
      <ProfileView />
    </ProtectedView>
  );
}
