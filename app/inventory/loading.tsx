import React from 'react';
import { AppLoader } from '@/components/ui/AppLoader';

export default function InventoryLoading() {
  return <AppLoader size="lg" fullScreen label="Loading Inventory & Stock..." />;
}
