'use client';

import { formatErrorMessage } from '@/lib/error-formatter';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const cleanMessage = formatErrorMessage(
    error,
    'An unexpected application error occurred. Please reload.'
  );

  return (
    <html lang="en">
      <body className="min-h-screen flex items-center justify-center p-6 bg-[#FAF8F5] text-[#222222] font-sans">
        <div className="w-full max-w-md bg-[#FFFFFF] border border-[#E5DFD7] rounded-2xl shadow-lg p-6 text-center space-y-4">
          <h2 className="text-base font-bold text-[#B91C1C]">Application Error</h2>
          <p className="text-xs text-[#5C5852] leading-relaxed break-words">{cleanMessage}</p>
          <button
            type="button"
            onClick={() => reset()}
            className="px-4 py-2 rounded-lg bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs cursor-pointer"
          >
            Reload Application
          </button>
        </div>
      </body>
    </html>
  );
}
