import React from 'react';
import { AppLoader } from '@/components/ui/AppLoader';

export default function PosLoading() {
  return <AppLoader size="lg" fullScreen label="Loading POS Billing Terminal..." />;
}
