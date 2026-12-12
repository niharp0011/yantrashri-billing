'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';

export const ReloadSplashScreen: React.FC = () => {
  const [mounted, setMounted] = useState(true);
  const [isFading, setIsFading] = useState(false);

  useEffect(() => {
    // Check reduced motion preference
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setMounted(false);
      return;
    }

    // Smooth progress completion
    const fadeTimer = setTimeout(() => {
      setIsFading(true);
    }, 600);

    // Complete unmount after fade transition
    const unmountTimer = setTimeout(() => {
      setMounted(false);
    }, 900);

    // Safety timeout to ensure no hanging under any circumstance
    const safetyTimer = setTimeout(() => {
      setMounted(false);
    }, 1200);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(unmountTimer);
      clearTimeout(safetyTimer);
    };
  }, []);

  if (!mounted) return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#FAF8F5] transition-all duration-300 ease-out select-none ${
        isFading ? 'opacity-0 scale-[0.99] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      <div className="flex flex-col items-center max-w-sm px-6 text-center">
        {/* Stylized Y Brand Symbol */}
        <div className="relative w-16 h-16 md:w-20 md:h-20 mb-4 animate-in fade-in duration-300">
          <Image
            src="/brand/yantrashri-symbol-transparent.png"
            alt="Yantrashri Symbol"
            fill
            sizes="80px"
            className="object-contain"
            priority
          />
        </div>

        {/* Wordmark Typography */}
        <div className="space-y-1 mb-6 animate-in fade-in slide-in-from-bottom-2 duration-400">
          <h1 className="text-base md:text-lg font-bold tracking-[0.18em] text-[#222222] uppercase font-sans">
            YANTRASHRI TECHNOLOGIES
          </h1>
          <p className="text-[11px] font-medium tracking-[0.25em] text-[#A66A35] uppercase">
            IDEAS INTO IMPACT
          </p>
        </div>

        {/* High-Precision Bronze Progress Track */}
        <div className="w-48 h-1 bg-[#E5DFD7] rounded-full overflow-hidden relative">
          <div className="h-full bg-[#A66A35] rounded-full animate-splash-progress" />
        </div>

        {/* Subtle System Status */}
        <span className="text-[10px] text-[#5C5852] font-mono tracking-wider mt-3">
          INITIALIZING SMART POS ENGINE...
        </span>
      </div>
    </div>
  );
};
