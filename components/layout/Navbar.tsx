'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useLanguage, LanguageSelector } from '@/lib/i18n/LanguageContext';
import { isAdminOrOwnerRole } from '@/lib/auth/roles';
import {
  Search,
  PlusCircle,
  LogOut,
  Wifi,
  WifiOff,
  User,
  Shield,
  HelpCircle,
  Menu,
} from 'lucide-react';

interface NavbarProps {
  user: any;
  onLogout: () => void;
  isOnline: boolean;
  onOpenSearch: () => void;
  onOpenMobileDrawer?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  user,
  onLogout,
  isOnline,
  onOpenSearch,
  onOpenMobileDrawer,
}) => {
  const { t } = useLanguage();

  return (
    <header className="h-14 lg:h-16 border-b border-[#E5DFD7] bg-[#FFFFFF] px-3 lg:px-6 flex items-center justify-between sticky top-0 z-30 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      {/* Left: Mobile Drawer Trigger, Brand Identity & Desktop Quick Sale button */}
      <div className="flex items-center gap-2 lg:gap-4 min-w-0">
        {/* Hamburger Menu Button (< lg) */}
        <button
          type="button"
          onClick={onOpenMobileDrawer}
          className="lg:hidden inline-flex items-center justify-center w-10 h-10 -ml-1 rounded-md text-[#5C5852] hover:text-[#222222] hover:bg-[#F2EEE8] cursor-pointer shrink-0"
          aria-label="Open navigation menu"
          title="Open Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <Link href="/" className="flex items-center gap-2.5 lg:gap-3 group min-w-0">
          <div className="relative w-8 h-8 rounded-md overflow-hidden bg-[#FAF8F5] flex items-center justify-center p-1 border border-[#E5DFD7] shrink-0">
            <Image
              src="/brand/yantrashri-symbol-transparent.png"
              alt="Yantrashri Symbol"
              width={24}
              height={24}
              className="object-contain"
              priority
            />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm text-[#222222] tracking-tight flex items-center gap-1.5 font-sans whitespace-nowrap">
              <span className="truncate max-w-[155px] sm:max-w-none">{t('brandName')}</span>

            </div>
            <div className="hidden lg:block text-[10px] text-[#5C5852] font-semibold tracking-wide uppercase">
              Ideas Into Impact
            </div>
          </div>
        </Link>

        {/* Desktop Quick Sale / New Bill Button (Hidden on < lg since Mobile Bottom Nav handles POS 1-tap) */}
        <Link
          href="/pos"
          className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#A66A35] hover:bg-[#805025] text-white font-medium text-xs shadow-xs transition-all active:scale-98"
          title="Shortcut: F2"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span>{t('quickSale')}</span>
          <kbd className="hidden lg:inline-block ml-1 text-[9px] font-mono bg-[#805025]/60 px-1 rounded text-white/90">
            F2
          </kbd>
        </Link>
      </div>

      {/* Middle: Universal Quick Search Bar (Desktop lg: only) */}
      <div className="flex-1 max-w-md mx-4 hidden lg:block">
        <button
          type="button"
          onClick={onOpenSearch}
          className="w-full flex items-center justify-between px-3.5 py-1.5 rounded-md border border-[#E5DFD7] bg-[#FAF8F5] text-[#626262] hover:border-[#A66A35] text-xs transition-all text-left cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-[#626262]" />
            <span>{t('searchPlaceholder')}</span>
          </span>
          <kbd className="px-1.5 py-0.5 rounded bg-[#F2EEE8] text-[10px] font-mono text-[#222222] border border-[#E5DFD7]">
            Ctrl+K
          </kbd>
        </button>
      </div>

      {/* Right: Mobile Compact Search Icon (< lg) & Original Desktop Controls (lg:) */}
      <div className="flex items-center shrink-0">
        {/* Compact Search Icon Button (< lg) */}
        <button
          type="button"
          onClick={onOpenSearch}
          className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-md text-[#5C5852] hover:text-[#222222] hover:bg-[#F2EEE8] cursor-pointer"
          aria-label="Open search"
          title="Search (Ctrl+K)"
        >
          <Search className="w-5 h-5" />
        </button>

        {/* Desktop Controls (exact original layout & spacing) */}
        <div className="hidden lg:flex items-center gap-3">
          {/* Network Online / Offline Pill */}
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${isOnline
                ? 'bg-[#F0FDF4] text-[#1E6F50] border-[#BBF7D0]'
                : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
              }`}
            title={isOnline ? 'Online Sync Active' : 'Offline Mode: Local Queue Active'}
          >
            {isOnline ? <Wifi className="w-3 h-3 text-[#1E6F50]" /> : <WifiOff className="w-3 h-3 text-[#B45309]" />}
            <span>{isOnline ? 'Online' : 'Offline'}</span>
          </div>

          {/* 1-Click Multi-Language Switcher (EN | हिंदी | ગુજરાતી) */}
          <LanguageSelector />

          {/* Support & Contact Link */}
          <a
            href="https://yantrashri.vercel.app/contact"
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              if (typeof window !== 'undefined' && (window as any).electron?.openExternal) {
                e.preventDefault();
                (window as any).electron.openExternal('https://yantrashri.vercel.app/contact');
              }
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold text-[#805025] hover:text-[#503015] bg-[#F5ECE2] hover:bg-[#EBDDCF] border border-[#E5DFD7] transition-all cursor-pointer active:scale-[0.98]"
            title="Contact Yantrashri Technologies Support"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#A66A35]" />
            <span>Support</span>
          </a>

          {/* User Role & Profile */}
          <div className="flex items-center gap-2 pl-2 border-l border-[#E5DFD7]">
            <div className="w-8 h-8 rounded-md bg-[#F2EEE8] border border-[#E5DFD7] flex items-center justify-center text-[#222222]">
              {isAdminOrOwnerRole(user?.role) ? (
                <Shield className="w-4 h-4 text-[#A66A35]" />
              ) : (
                <User className="w-4 h-4 text-[#626262]" />
              )}
            </div>
            <div className="text-left">
              <div className="text-xs font-semibold text-[#222222] leading-tight">
                {user?.name || 'Authorized Staff'}
              </div>
              <div className="text-[10px] text-[#A66A35] font-medium leading-tight">
                {user?.role || 'CASHIER'}
              </div>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="p-1.5 rounded-md text-[#626262] hover:text-[#B91C1C] hover:bg-[#FEE2E2] transition-all ml-1 cursor-pointer"
              title={t('logout')}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
