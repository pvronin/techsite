import React from 'react';
import { ProtectedView } from '../../components/ProtectedView';
import { WarehousePanel } from '../../components/WarehousePanel';

export default function WarehousePage() {
  return (
    <ProtectedView requirement="warehouse">
      <WarehousePanel />
    </ProtectedView>
  );
}
