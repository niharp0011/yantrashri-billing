import React from 'react';
import { AppLoader } from '@/components/ui/AppLoader';

export default function LoginLoading() {
  return <AppLoader size="lg" fullScreen label="Preparing Sign In..." />;
}
