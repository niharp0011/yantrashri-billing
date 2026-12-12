'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useLanguage, LanguageSelector } from '@/lib/i18n/LanguageContext';
import { isAdminOrOwnerRole } from '@/lib/auth/roles';
import {
  LayoutDashboard,
  ShoppingCart,
  FileText,
  Boxes,
  Users,
  PackagePlus,
  Wallet,
  BarChart3,
  Settings,
  X,
  LogOut,
  Shield,
  User,
  HelpCircle,
  Wifi,
  WifiOff,
} from 'lucide-react';

interface MobileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  userRole?: string;
  userName?: string;
  isOnline?: boolean;
  onLogout: () => void;
}

export const MobileDrawer: React.FC<MobileDrawerProps> = ({
  isOpen,
  onClose,
  userRole = 'CASHIER',
  userName = 'Staff',
  isOnline = true,
  onLogout,
}) => {
  const { t } = useLanguage();
  const pathname = usePathname();
  const isOwnerOrAdmin = isAdminOrOwnerRole(userRole);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  const navItems = [
    {
      href: '/',
      label: t('navDashboard'),
      icon: LayoutDashboard,
      ownerOnly: false,
    },
    {
      href: '/pos',
      label: t('navPOS'),
      icon: ShoppingCart,
      shortcut: 'F2',
      ownerOnly: false,
    },
    {
      href: '/invoices',
      label: t('navInvoices'),
      icon: FileText,
      ownerOnly: false,
    },
    {
      href: '/purchases',
      label: t('navPurchases'),
      icon: PackagePlus,
      ownerOnly: false,
    },
    {
      href: '/khata',
      label: t('navCustomers'),
      icon: Users,
      ownerOnly: false,
    },
    {
      href: '/inventory',
      label: t('navInventory'),
      icon: Boxes,
      ownerOnly: false,
    },
    {
      href: '/expenses',
      label: t('navExpenses'),
      icon: Wallet,
      ownerOnly: false,
    },
    {
      href: '/reports',
      label: t('navReports'),
      icon: BarChart3,
      ownerOnly: true,
    },
    {
      href: '/settings',
      label: t('navSettings'),
      icon: Settings,
      ownerOnly: true,
    },
  ];

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] lg:hidden flex">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#222222]/60 backdrop-blur-xs transition-opacity duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Container */}
      <div
        role="dialog"
        aria-label="Navigation Menu"
        className="relative w-72 max-w-[85vw] bg-[#FAF8F5] h-full flex flex-col shadow-2xl border-r border-[#E5DFD7] z-10 transition-transform duration-200 ease-out"
      >
        {/* Drawer Header */}
        <div className="p-4 border-b border-[#E5DFD7] bg-[#FFFFFF] flex items-center justify-between gap-2">
          <Link href="/" onClick={onClose} className="flex items-center gap-2.5 min-w-0">
            <div className="relative w-8 h-8 rounded-md bg-[#FAF8F5] flex items-center justify-center p-1 border border-[#E5DFD7] shrink-0">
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
              <div className="font-bold text-xs text-[#222222] tracking-tight truncate">
                {t('brandName')}
              </div>
              <div className="text-[9px] text-[#5C5852] font-semibold uppercase tracking-wider truncate">
                Smart POS & Billing
              </div>
            </div>
          </Link>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#5C5852] hover:text-[#222222] hover:bg-[#F2EEE8] transition-colors cursor-pointer shrink-0"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* User Identity Pill & Language Selector */}
        <div className="px-4 py-3 border-b border-[#E5DFD7] bg-[#F2EEE8]/60 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-md bg-[#FFFFFF] border border-[#E5DFD7] flex items-center justify-center text-[#222222] shrink-0">
                {isOwnerOrAdmin ? (
                  <Shield className="w-3.5 h-3.5 text-[#A66A35]" />
                ) : (
                  <User className="w-3.5 h-3.5 text-[#626262]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#222222] truncate">{userName}</div>
                <div className="text-[10px] text-[#A66A35] font-semibold uppercase tracking-wider leading-tight">
                  {userRole}
                </div>
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border shrink-0 ${
                isOnline
                  ? 'bg-[#F0FDF4] text-[#1E6F50] border-[#BBF7D0]'
                  : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
              }`}
            >
              {isOnline ? <Wifi className="w-2.5 h-2.5" /> : <WifiOff className="w-2.5 h-2.5" />}
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5DFD7]/70">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5C5852]">
              {t('language')}
            </span>
            <LanguageSelector />
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
            if (item.ownerOnly && !isOwnerOrAdmin) return null;
            const isActive = pathname === item.href;
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs transition-all active:scale-[0.98] ${
                  isActive
                    ? 'bg-[#F5ECE2] text-[#805025] font-bold border-l-4 border-[#A66A35] shadow-2xs'
                    : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222] font-medium'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[#A66A35]' : 'text-[#5C5852]'
                  }`}
                />
                <span className="flex-1 truncate text-left">{item.label}</span>
                {item.shortcut && (
                  <kbd className="text-[9px] font-mono px-1.5 py-0.5 rounded border bg-[#F2EEE8] text-[#5C5852] border-[#E5DFD7]">
                    {item.shortcut}
                  </kbd>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Drawer Footer Branding, Support & Logout */}
        <div className="p-3 border-t border-[#E5DFD7] bg-[#FFFFFF] space-y-2 text-xs">
          <div className="flex items-center justify-between text-[10px] text-[#5C5852]">
            <span>Developed by</span>
            <a
              href="https://yantrashri.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (typeof window !== 'undefined' && (window as any).electron?.openExternal) {
                  e.preventDefault();
                  (window as any).electron.openExternal('https://yantrashri.vercel.app/');
                }
              }}
              className="font-bold text-[#A66A35] hover:underline cursor-pointer"
            >
              Yantrashri Technologies
            </a>
          </div>

          <div className="flex items-center justify-between text-[10px]">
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
              className="inline-flex items-center gap-1 font-semibold text-[#805025] hover:underline cursor-pointer"
            >
              <HelpCircle className="w-3 h-3 text-[#A66A35]" />
              <span>Support & Contact ↗</span>
            </a>

            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B91C1C] hover:bg-[#FEE2E2] px-2 py-1 rounded transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t('logout')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
