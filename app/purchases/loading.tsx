import React from 'react';
import { AppLoader } from '@/components/ui/AppLoader';

export default function PurchasesLoading() {
  return <AppLoader size="lg" fullScreen label="Loading Purchases..." />;
}
