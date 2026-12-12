'use client';

import { useEffect } from 'react';
import { Toaster, toast } from 'sonner';
import { formatErrorMessage } from '@/lib/error-formatter';

const PATCHED_KEY = '__yantrashri_safe_toast_patched__';

/**
 * Global Sonner Toaster that sanitizes any accidental raw/stack-trace strings passed to toast.error().
 */
export function SafeToaster() {
  useEffect(() => {
    const rawToast = toast as unknown as Record<string, any>;
    if (!rawToast[PATCHED_KEY]) {
      const origError = toast.error.bind(toast);
      rawToast.error = (message: unknown, data?: any) => {
        const cleanMessage =
          typeof message === 'string' || message instanceof Error
            ? formatErrorMessage(message, 'Action could not be completed. Please try again.')
            : message;
        return origError(cleanMessage as any, data);
      };
      rawToast[PATCHED_KEY] = true;
    }
  }, []);

  return (
    <Toaster
      richColors
      position="top-right"
      closeButton
      toastOptions={{
        className: 'max-w-md text-xs leading-relaxed break-words shadow-lg border border-[#E5DFD7]',
      }}
    />
  );
}
