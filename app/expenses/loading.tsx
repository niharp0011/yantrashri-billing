import React from 'react';
import { AppLoader } from '@/components/ui/AppLoader';

export default function ExpensesLoading() {
  return <AppLoader size="lg" fullScreen label="Loading Expenses..." />;
}
