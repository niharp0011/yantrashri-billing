'use client';

import React from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { ExpensesView } from '@/components/expenses/ExpensesView';
import { useApp } from '@/lib/context/AppContext';

function ExpensesContent() {
  const { profile } = useApp();
  return <ExpensesView profile={profile} />;
}

export default function ExpensesPage() {
  return (
    <AppShell>
      <ExpensesContent />
    </AppShell>
  );
}
