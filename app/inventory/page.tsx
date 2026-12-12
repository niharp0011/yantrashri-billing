'use client';

import React from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { InventoryView } from '@/components/inventory/InventoryView';
import { useApp } from '@/lib/context/AppContext';

function InventoryContent() {
  const { profile } = useApp();
  return <InventoryView profile={profile} />;
}

export default function InventoryPage() {
  return (
    <AppShell>
      <InventoryContent />
    </AppShell>
  );
}
