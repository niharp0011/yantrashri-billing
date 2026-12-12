'use client';

import React, { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, usePathname } from 'next/navigation';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { Navbar } from '@/components/layout/Navbar';
import { Sidebar } from '@/components/layout/Sidebar';
import { MobileDrawer } from '@/components/layout/MobileDrawer';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { useApp } from '@/lib/context/AppContext';
import { Search, X, ShoppingCart, User, FileText, Boxes } from 'lucide-react';
import { toast } from 'sonner';
import { AppLoader } from '@/components/ui/AppLoader';
import { isCashierRole } from '@/lib/auth/roles';

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const { t } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();

  const {
    user,
    setUser,
    profile,
    authInitialized,
    isOnline,
    isSidebarCollapsed,
    toggleSidebar,
  } = useApp();

  // Mobile Navigation Slide-Over Drawer
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Quick Search Dialog (Ctrl+K)
  const [showQuickSearch, setShowQuickSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ products: any[]; customers: any[]; invoices: any[] }>({
    products: [],
    customers: [],
    invoices: [],
  });

  useEffect(() => {
    // If auth has resolved and user is not logged in, redirect to login page
    if (authInitialized && !user && pathname !== '/login') {
      router.replace('/login');
      return;
    }

    // Keep Cashiers out of Admin-only sections (/reports, /settings) without redirect loops
    if (authInitialized && user && isCashierRole(user.role)) {
      if (pathname === '/reports' || pathname === '/settings' || pathname === '/dashboard') {
        router.replace('/pos');
      }
    }
  }, [authInitialized, user, pathname, router]);

  useEffect(() => {
    // Global Key Listener for Quick Search (Ctrl+K) & Shortcuts
    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowQuickSearch((prev) => !prev);
      }
      if (e.key === 'F2') {
        e.preventDefault();
        router.push('/pos');
      }
    };
    window.addEventListener('keydown', handleGlobalKey);

    // Electron desktop IPC shortcuts listener
    if (typeof window !== 'undefined' && (window as any).electronAPI?.onShortcut) {
      (window as any).electronAPI.onShortcut((shortcut: string) => {
        if (shortcut === 'pos') router.push('/pos');
        if (shortcut === 'invoices') router.push('/invoices');
      });
    }

    return () => {
      window.removeEventListener('keydown', handleGlobalKey);
    };
  }, [router]);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/me', { method: 'POST' });
      setUser(null);
      toast.info('Logged out');
      router.push('/login');
    } catch {
      setUser(null);
      router.push('/login');
    }
  };

  // Quick Search Query
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults({ products: [], customers: [], invoices: [] });
      return;
    }

    const timer = setTimeout(async () => {
      try {
        const [pRes, cRes, iRes] = await Promise.all([
          fetch(`/api/products?search=${encodeURIComponent(searchQuery)}`),
          fetch(`/api/customers?search=${encodeURIComponent(searchQuery)}`),
          fetch(`/api/invoices?search=${encodeURIComponent(searchQuery)}`),
        ]);
        const pData = await pRes.json();
        const cData = await cRes.json();
        const iData = await iRes.json();

        setSearchResults({
          products: pData.products?.slice(0, 5) || [],
          customers: cData.customers?.slice(0, 4) || [],
          invoices: iData.invoices?.slice(0, 4) || [],
        });
      } catch {
        // ignore
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  if (!authInitialized && !user) {
    return (
      <AppLoader
        size="lg"
        fullScreen
        label={`${t('brandName')} PRO`}
        subLabel="Starting POS Terminal Engine..."
      />
    );
  }

  // If user is not authenticated and still on this page, render empty while redirecting
  if (!user && pathname !== '/login') {
    return null;
  }

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#FAF8F5] text-[#222222] font-sans antialiased">
      {/* Top Navigation Bar */}
      <Navbar
        user={user}
        onLogout={handleLogout}
        isOnline={isOnline}
        onOpenSearch={() => setShowQuickSearch(true)}
        onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
      />

      {/* Main Layout Body */}
      <div className="flex-1 flex overflow-hidden">
        {/* Charcoal & Copper Bronze Sidebar (Desktop lg: and above only) */}
        <div className="hidden lg:flex shrink-0">
          <Sidebar
            userRole={user?.role}
            isCollapsed={isSidebarCollapsed}
            onToggleCollapse={toggleSidebar}
          />
        </div>

        {/* Dynamic Route Content (pb-16 only on < md for Mobile Bottom Bar) */}
        <main className="flex-1 flex flex-col overflow-hidden bg-[#FAF8F5] pb-16 md:pb-0">
          {children}
        </main>
      </div>

      {/* Mobile Slide-Over Drawer (< lg) */}
      <MobileDrawer
        isOpen={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        userRole={user?.role}
        userName={user?.name}
        isOnline={isOnline}
        onLogout={handleLogout}
      />

      {/* Sticky Mobile Bottom Navigation Bar (< md) */}
      <MobileBottomNav onOpenDrawer={() => setMobileDrawerOpen(true)} />

        {/* Quick Search Spotlight Modal (Ctrl+K) */}
        {showQuickSearch && (
          <div
            className="fixed inset-0 z-50 flex items-start justify-center pt-4 sm:pt-20 bg-[#222222]/70 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in duration-150"
            onClick={() => setShowQuickSearch(false)}
          >
            <div
              className="w-[95vw] sm:w-full max-w-xl bg-[#FFFFFF] rounded-lg shadow-2xl border border-[#E5DFD7] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-3 border-b border-[#E5DFD7] flex items-center gap-2 bg-[#FAF8F5]">
                <Search className="w-4 h-4 text-[#626262]" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Type to search items, customers, or bills (e.g. Havells, Gujarat, 1001)..."
                  className="w-full bg-transparent text-sm text-[#222222] focus:outline-hidden font-medium"
                />
                <button
                  type="button"
                  onClick={() => setShowQuickSearch(false)}
                  className="p-1 rounded text-[#626262] hover:text-[#222222]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="max-h-96 overflow-y-auto p-3 space-y-4 text-xs">
                {searchQuery.trim() === '' ? (
                  <div className="text-center py-8 text-[#626262]">
                    Type product name, barcode, customer phone, or bill number.
                  </div>
                ) : (
                  <>
                    {/* Products */}
                    {searchResults.products.length > 0 && (
                      <div>
                        <div className="text-[10px] font-bold text-[#A66A35] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                          <Boxes className="w-3.5 h-3.5" /> Products ({searchResults.products.length})
                        </div>
                        <div className="space-y-1">
                          {searchResults.products.map((p) => (
                            <div
                              key={p.id}
                              onClick={() => {
                                setShowQuickSearch(false);
                                router.push('/pos');
                              }}
                              className="p-2 rounded-md hover:bg-[#F2EEE8] flex items-center justify-between cursor-pointer transition-colors"
                            >
                              <div>
                                <div className="font-semibold text-[#222222]">{p.name}</div>
                                <div className="text-[10px] text-[#626262]">
                                  SKU: {p.sku} | Barcode: {p.barcode || 'N/A'}
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="font-bold text-[#222222] tabular-nums">
                                  ₹{(Number(p.sellingPrice || 0)).toFixed(2)}
                                </div>
                                <div className="text-[10px] text-[#626262] tabular-nums">
                                  Stock: {p.currentStock} {p.unit}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Customers */}
                    {searchResults.customers.length > 0 && (
                      <div>
                        <div className="text-[10px] font-bold text-[#A66A35] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5" /> Customers ({searchResults.customers.length})
                        </div>
                        <div className="space-y-1">
                          {searchResults.customers.map((c) => (
                            <div
                              key={c.id}
                              onClick={() => {
                                setShowQuickSearch(false);
                                router.push('/khata');
                              }}
                              className="p-2 rounded-md hover:bg-[#F2EEE8] flex items-center justify-between cursor-pointer transition-colors"
                            >
                              <div>
                                <div className="font-semibold text-[#222222]">{c.name}</div>
                                <div className="text-[10px] text-[#626262]">
                                  {c.phone || 'No phone'} | GSTIN: {c.gstin || 'Unregistered'}
                                </div>
                              </div>
                              <div className="text-right">
                                {(() => {
                                  const bal = Number(c.currentBalance ?? c.balance ?? 0);
                                  return (
                                    <div className={`font-semibold tabular-nums text-xs ${bal > 0 ? 'text-[#B45309]' : bal < 0 ? 'text-[#1D4ED8]' : 'text-[#1E6F50]'}`}>
                                      {bal > 0 ? `Due: ₹${bal.toFixed(2)}` : bal < 0 ? `Advance: ₹${Math.abs(bal).toFixed(2)}` : 'Settled'}
                                    </div>
                                  );
                                })()}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Invoices */}
                    {searchResults.invoices.length > 0 && (
                      <div>
                        <div className="text-[10px] font-bold text-[#A66A35] uppercase tracking-wider mb-2 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5" /> Invoices ({searchResults.invoices.length})
                        </div>
                        <div className="space-y-1">
                          {searchResults.invoices.map((inv) => (
                            <div
                              key={inv.id}
                              onClick={() => {
                                setShowQuickSearch(false);
                                router.push('/invoices');
                              }}
                              className="p-2 rounded-md hover:bg-[#F2EEE8] flex items-center justify-between cursor-pointer transition-colors"
                            >
                              <div>
                                <div className="font-semibold text-[#222222]">
                                  {inv.invoiceNumber} — {inv.customerName}
                                </div>
                                <div className="text-[10px] text-[#626262]">
                                  {new Date(inv.date).toLocaleDateString()} | Mode: {inv.paymentMode}
                                </div>
                              </div>
                              <div className="text-right">
                                <div className="font-bold text-[#222222] tabular-nums">
                                  ₹{(Number(inv.grandTotal || 0)).toFixed(2)}
                                </div>
                                <span
                                  className={`text-[9px] px-1.5 py-0.5 rounded font-semibold ${
                                    inv.status === 'PAID'
                                      ? 'bg-[#F0FDF4] text-[#1E6F50]'
                                      : 'bg-[#FFFBEB] text-[#B45309]'
                                  }`}
                                >
                                  {inv.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {searchResults.products.length === 0 &&
                      searchResults.customers.length === 0 &&
                      searchResults.invoices.length === 0 && (
                        <div className="text-center py-6 text-[#626262]">
                          No matching results found for &quot;{searchQuery}&quot;
                        </div>
                      )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
  );
};
