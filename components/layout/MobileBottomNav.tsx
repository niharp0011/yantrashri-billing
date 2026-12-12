'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import {
  LayoutDashboard,
  ShoppingCart,
  FileText,
  Boxes,
  Menu,
} from 'lucide-react';

interface MobileBottomNavProps {
  onOpenDrawer: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ onOpenDrawer }) => {
  const { t } = useLanguage();
  const pathname = usePathname();

  const navTabs = [
    {
      href: '/',
      label: t('navDashboard'),
      icon: LayoutDashboard,
    },
    {
      href: '/pos',
      label: t('navPOS'),
      icon: ShoppingCart,
      isPrimary: true,
    },
    {
      href: '/invoices',
      label: t('navInvoices'),
      icon: FileText,
    },
    {
      href: '/inventory',
      label: t('navInventory'),
      icon: Boxes,
    },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[#FFFFFF] border-t border-[#E5DFD7] flex items-center justify-around px-1 shadow-[0_-2px_10px_rgba(0,0,0,0.05)] select-none safe-bottom"
    >
      {navTabs.map((tab) => {
        const isActive = pathname === tab.href;
        const Icon = tab.icon;

        if (tab.isPrimary) {
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className="flex flex-col items-center justify-center flex-1 h-full py-1 text-center group cursor-pointer active:scale-95 transition-transform"
            >
              <div
                className={`w-10 h-8 rounded-full flex items-center justify-center transition-all ${isActive
                  ? 'bg-[#A66A35] text-white shadow-xs'
                  : 'bg-[#F5ECE2] text-[#805025] group-hover:bg-[#A66A35] group-hover:text-white'
                  }`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <span
                className={`text-[10px] mt-0.5 font-bold tracking-tight ${isActive ? 'text-[#805025]' : 'text-[#5C5852]'
                  }`}
              >
                {tab.label}
              </span>
            </Link>
          );
        }

        return (
          <Link
            key={tab.href}
            href={tab.href}
            className="flex flex-col items-center justify-center flex-1 h-full py-1 text-center group cursor-pointer active:scale-95 transition-transform"
          >
            <div
              className={`p-1 rounded-md transition-colors ${isActive ? 'text-[#A66A35]' : 'text-[#5C5852] group-hover:text-[#222222]'
                }`}
            >
              <Icon className="w-5 h-5" />
            </div>
            <span
              className={`text-[10px] font-semibold tracking-tight ${isActive ? 'text-[#805025] font-bold' : 'text-[#5C5852]'
                }`}
            >
              {tab.label}
            </span>
          </Link>
        );
      })}

      {/* 5th Tab: Drawer / More Menu */}
      <button
        type="button"
        onClick={onOpenDrawer}
        className="flex flex-col items-center justify-center flex-1 h-full py-1 text-center text-[#5C5852] hover:text-[#222222] cursor-pointer active:scale-95 transition-transform"
        aria-label="Open full menu"
      >
        <div className="p-1 rounded-md">
          <Menu className="w-5 h-5" />
        </div>
        <span className="text-[10px] font-semibold tracking-tight">More</span>
      </button>
    </nav>
  );
};
