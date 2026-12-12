'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/lib/i18n/LanguageContext';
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
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

interface SidebarProps {
  userRole?: string;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  userRole = 'CASHIER',
  isCollapsed,
  onToggleCollapse,
}) => {
  const { t } = useLanguage();
  const pathname = usePathname();
  const isOwnerOrAdmin = isAdminOrOwnerRole(userRole);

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

  return (
    <aside
      className={`bg-[#FAF8F5] border-r border-[#E5DFD7] text-[#222222] flex flex-col transition-all duration-200 ease-out select-none ${isCollapsed ? 'w-18' : 'w-60'
        }`}
    >
      {/* Navigation List */}
      <nav className="flex-1 py-3 px-2.5 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          if (item.ownerOnly && !isOwnerOrAdmin) return null;

          const isActive = pathname === item.href;
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs transition-all group relative ${isActive
                ? 'bg-[#F5ECE2] text-[#805025] font-bold border-l-4 border-[#A66A35] shadow-2xs'
                : 'text-[#5C5852] hover:text-[#222222] hover:bg-[#F2EEE8] font-medium'
                }`}
              title={isCollapsed ? item.label : undefined}
            >
              <Icon
                className={`w-4 h-4 shrink-0 transition-colors ${isActive ? 'text-[#A66A35]' : 'text-[#5C5852] group-hover:text-[#222222]'
                  }`}
              />

              {!isCollapsed && (
                <span className="truncate flex-1 text-left">{item.label}</span>
              )}

              {!isCollapsed && item.shortcut && (
                <kbd
                  className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${isActive
                    ? 'bg-[#E5DFD7] text-[#805025] border-[#D4CCC0]'
                    : 'bg-[#F2EEE8] text-[#5C5852] border-[#E5DFD7]'
                    }`}
                >
                  {item.shortcut}
                </kbd>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Developed by Yantrashri Technologies & Support Links */}
      {!isCollapsed ? (
        <div className="px-3 py-2 border-t border-[#E5DFD7] bg-[#FAF8F5] text-[10px] text-[#8A8278] flex flex-col gap-1 transition-opacity duration-200">
          <div className="flex items-center justify-between">
            <span className="text-[#5C5852]">Developed by</span>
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
              className="font-bold text-[#A66A35] hover:text-[#805025] hover:underline transition-colors cursor-pointer"
            >
              Yantrashri Technologies
            </a>
          </div>
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[#8A8278]">Need help ?</span>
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
              className="font-semibold text-[#805025] hover:underline transition-colors cursor-pointer"
            >
              Support & Contact
            </a>
          </div>
        </div>
      ) : (
        <div className="py-1.5 flex justify-center border-t border-[#E5DFD7] bg-[#FAF8F5]">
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
            title="Contact Yantrashri Support"
            className="text-[10px] font-bold text-[#A66A35] hover:text-[#805025] p-1 cursor-pointer"
          >
            YT
          </a>
        </div>
      )}

      {/* Collapse Toggle Footer */}
      <div className="p-2 border-t border-[#E5DFD7] bg-[#FFFFFF]">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="w-full flex items-center justify-center p-2 rounded-md text-[#5C5852] hover:text-[#222222] hover:bg-[#F2EEE8] text-xs font-medium transition-all cursor-pointer active:scale-[0.98]"
          title={isCollapsed ? t('expandRail') : t('collapseRail')}
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          {!isCollapsed && <span className="ml-2 text-[11px] font-semibold">{t('collapseRail')}</span>}
        </button>
      </div>
    </aside>
  );
};
