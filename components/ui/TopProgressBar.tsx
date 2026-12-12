'use client';

import React, { useEffect, useState, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useApp } from '@/lib/context/AppContext';

function TopProgressBarInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isSlowLoading } = useApp();

  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  const thresholdTimerRef = useRef<NodeJS.Timeout | null>(null);
  const animationIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const startProgress = () => {
    setVisible(true);
    setProgress(15);

    if (animationIntervalRef.current) clearInterval(animationIntervalRef.current);
    animationIntervalRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 85) {
          if (animationIntervalRef.current) clearInterval(animationIntervalRef.current);
          return 85;
        }
        // Asymptotically slow down approaching 85%
        const step = Math.max(1, (85 - prev) * 0.15);
        return Math.min(85, prev + step);
      });
    }, 120);
  };

  const finishProgress = () => {
    if (animationIntervalRef.current) {
      clearInterval(animationIntervalRef.current);
      animationIntervalRef.current = null;
    }
    setProgress(100);
    const hideTimer = setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 220);
    return () => clearTimeout(hideTimer);
  };

  // When pathname or searchParams change, the route navigation has completed!
  useEffect(() => {
    // Clear any pending threshold timer
    if (thresholdTimerRef.current) {
      clearTimeout(thresholdTimerRef.current);
      thresholdTimerRef.current = null;
    }

    if (visible) {
      finishProgress();
    }
  }, [pathname, searchParams]);

  // Handle explicit slow-loading operations triggered via AppContext (e.g. heavy reports)
  useEffect(() => {
    if (isSlowLoading) {
      startProgress();
    } else if (visible) {
      finishProgress();
    }
  }, [isSlowLoading]);

  // Intercept internal link navigation clicks with 300ms threshold timer
  useEffect(() => {
    const handleLinkClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement).closest('a');
      if (!target) return;

      const href = target.getAttribute('href');
      if (!href) return;

      // Ignore external links, protocols, anchors, new tabs
      if (
        href.startsWith('http://') ||
        href.startsWith('https://') ||
        href.startsWith('mailto:') ||
        href.startsWith('tel:') ||
        href.startsWith('#') ||
        target.target === '_blank'
      ) {
        return;
      }

      // Ignore navigation to same current URL
      if (href === pathname || href === `${pathname}${window.location.search}`) {
        return;
      }

      // Start 300ms threshold timer: only show if navigation takes >300ms
      if (thresholdTimerRef.current) clearTimeout(thresholdTimerRef.current);
      thresholdTimerRef.current = setTimeout(() => {
        startProgress();
      }, 300);
    };

    window.addEventListener('click', handleLinkClick, { capture: true });

    return () => {
      window.removeEventListener('click', handleLinkClick, { capture: true });
      if (thresholdTimerRef.current) clearTimeout(thresholdTimerRef.current);
    };
  }, [pathname]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (thresholdTimerRef.current) clearTimeout(thresholdTimerRef.current);
      if (animationIntervalRef.current) clearInterval(animationIntervalRef.current);
    };
  }, []);

  if (!visible && progress === 0) return null;

  return (
    <div
      role="progressbar"
      aria-label="Page navigation progress"
      aria-valuenow={Math.round(progress)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="fixed top-0 left-0 right-0 z-[99999] h-[2.5px] pointer-events-none bg-transparent"
    >
      <div
        className="h-full bg-[#A66A35] transition-all duration-200 ease-out shadow-[0_0_8px_rgba(166,106,53,0.55)]"
        style={{
          width: `${progress}%`,
          opacity: visible ? 1 : 0,
        }}
      />
    </div>
  );
}

export const TopProgressBar: React.FC = () => {
  return (
    <React.Suspense fallback={null}>
      <TopProgressBarInner />
    </React.Suspense>
  );
};
