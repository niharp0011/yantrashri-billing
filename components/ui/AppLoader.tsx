'use client';

import React from 'react';

export interface AppLoaderProps {
  size?: 'sm' | 'lg';
  label?: string;
  subLabel?: string;
  fullScreen?: boolean;
  onDark?: boolean;
  className?: string;
}

/**
 * Unified Copper Bronze (#A66A35) loader across all buttons, modals, tables, and page loads.
 * - size="sm": Compact inline spinner for buttons and badges.
 * - size="lg": Centered screen/section/table loader.
 */
export const AppLoader: React.FC<AppLoaderProps> = ({
  size = 'sm',
  label,
  subLabel,
  fullScreen = false,
  onDark = false,
  className = '',
}) => {
  if (size === 'sm') {
    const ringClasses = onDark
      ? 'border-white/35 border-t-white'
      : 'border-[#A66A35]/25 border-t-[#A66A35]';

    return (
      <span
        role="status"
        aria-label={label || 'Loading'}
        className={`inline-flex items-center justify-center shrink-0 ${className}`}
      >
        <span
          className={`w-3.5 h-3.5 rounded-full border-2 animate-spin ${ringClasses}`}
        />
      </span>
    );
  }

  const wrapperClasses = fullScreen
    ? 'h-screen w-screen flex flex-col items-center justify-center bg-[#FAF8F5] text-[#222222]'
    : 'w-full py-10 px-4 flex flex-col items-center justify-center text-center';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label || 'Loading'}
      className={`${wrapperClasses} ${className}`}
    >
      <div className="w-10 h-10 rounded-full border-[3px] border-[#E5DFD7] border-t-[#A66A35] animate-spin" />
      {label && (
        <div className="mt-3 text-xs font-semibold text-[#222222] tracking-tight">
          {label}
        </div>
      )}
      {subLabel && (
        <div className="mt-1 text-[11px] text-[#5C5852]">
          {subLabel}
        </div>
      )}
    </div>
  );
};
