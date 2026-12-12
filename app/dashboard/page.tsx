'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/lib/context/AppContext';
import { getPostLoginRedirectPath } from '@/lib/auth/roles';
import { AppLoader } from '@/components/ui/AppLoader';

export default function DashboardRedirectPage() {
  const router = useRouter();
  const { user, authInitialized } = useApp();

  useEffect(() => {
    if (!authInitialized) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    router.replace(getPostLoginRedirectPath(user.role));
  }, [authInitialized, user, router]);

  return (
    <AppLoader
      size="lg"
      fullScreen
      label="Redirecting to workspace..."
    />
  );
}
