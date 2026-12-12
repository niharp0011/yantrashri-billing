'use client';

import React from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { POSView } from '@/components/pos/POSView';
import { useApp } from '@/lib/context/AppContext';

function POSContent() {
  const { user, profile } = useApp();
  return <POSView user={user} profile={profile} />;
}

export default function POSPage() {
  return (
    <AppShell>
      <POSContent />
    </AppShell>
  );
}
