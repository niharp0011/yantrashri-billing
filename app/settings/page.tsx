'use client';

import React from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { SettingsView } from '@/components/settings/SettingsView';
import { useApp } from '@/lib/context/AppContext';

function SettingsContent() {
  const { profile, refreshProfile } = useApp();
  return <SettingsView profile={profile} onProfileUpdated={refreshProfile} />;
}

export default function SettingsPage() {
  return (
    <AppShell>
      <SettingsContent />
    </AppShell>
  );
}
