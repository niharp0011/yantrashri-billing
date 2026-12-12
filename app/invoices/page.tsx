'use client';

import React from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { InvoicesView } from '@/components/invoices/InvoicesView';
import { useApp } from '@/lib/context/AppContext';

function InvoicesContent() {
  const { user, profile } = useApp();
  return <InvoicesView user={user} profile={profile} />;
}

export default function InvoicesPage() {
  return (
    <AppShell>
      <InvoicesContent />
    </AppShell>
  );
}
