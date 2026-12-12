import React from 'react';
import { ProtectedView } from '../../components/ProtectedView';
import { AdminPanel } from '../../components/AdminPanel';

export default function AdminPage() {
  return (
    <ProtectedView requirement="admin">
      <AdminPanel />
    </ProtectedView>
  );
}
