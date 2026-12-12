'use client';

import { useEffect } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { formatErrorMessage } from '@/lib/error-formatter';

export default function AppErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Keep lightweight error digest without exposing full stack traces in UI
    console.error('[App Error Boundary]', error?.digest || formatErrorMessage(error));
  }, [error]);

  const cleanMessage = formatErrorMessage(
    error,
    'An unexpected issue occurred while loading this view.'
  );

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6 bg-[#FAF8F5]">
      <div className="w-full max-w-md bg-[#FFFFFF] border border-[#E5DFD7] rounded-2xl shadow-lg p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-base font-bold text-[#222222]">Something went wrong</h2>
          <p className="text-xs text-[#5C5852] leading-relaxed break-words">
            {cleanMessage}
          </p>
        </div>
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs shadow-2xs transition-all cursor-pointer active:scale-[0.98]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Try Again</span>
        </button>
      </div>
    </div>
  );
}
