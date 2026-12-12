import React from 'react';
import { AppLoader } from '@/components/ui/AppLoader';

export default function RootLoading() {
  return (
    <AppLoader
      size="lg"
      fullScreen
      label="Loading Yantrashri POS..."
    />
  );
}
