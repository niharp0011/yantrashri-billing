'use client';

import React from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { PurchasesView } from '@/components/purchases/PurchasesView';

export default function PurchasesPage() {
  return (
    <AppShell>
      <PurchasesView />
    </AppShell>
  );
}
