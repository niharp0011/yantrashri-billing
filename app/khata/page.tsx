'use client';

import React from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { KhataView } from '@/components/khata/KhataView';
import { useApp } from '@/lib/context/AppContext';

function KhataContent() {
  const { profile } = useApp();
  return <KhataView profile={profile} />;
}

export default function KhataPage() {
  return (
    <AppShell>
      <KhataContent />
    </AppShell>
  );
}
