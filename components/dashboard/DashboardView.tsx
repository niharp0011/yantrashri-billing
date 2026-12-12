'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { AppLoader } from '@/components/ui/AppLoader';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  AlertTriangle,
  Clock,
  ArrowUpRight,
  BookOpen,
  Boxes,
  Archive,
  Calendar,
  SlidersHorizontal,
  Check,
  X,
  Package,
} from 'lucide-react';

const DashboardCharts = dynamic(() => import('./DashboardCharts'), {
  ssr: false,
  loading: () => (
    <div className="h-64 w-full flex items-center justify-center bg-[#FFFFFF] rounded-2xl border border-[#E5DFD7]">
      <AppLoader size="lg" label="Loading visual analytics..." />
    </div>
  ),
});

export const DashboardView: React.FC<{ onNavigateToPOS: () => void }> = ({ onNavigateToPOS }) => {
  const { t, language } = useLanguage();

  const [pnlData, setPnlData] = useState<any | null>(null);
  const [lowStockItems, setLowStockItems] = useState<any[]>([]);
  const [expiringItems, setExpiringItems] = useState<any[]>([]);
  const [deadStockItems, setDeadStockItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Date Range Filter
  const [datePreset, setDatePreset] = useState<'today' | 'this_month' | 'custom'>('this_month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Customizable Card Visibility
  const [visibleWidgets, setVisibleWidgets] = useState<Record<string, boolean>>({
    profitHighlight: true,
    todaySales: true,
    monthlySales: true,
    stockValuation: true,
    lowStock: true,
    pendingCredit: true,
  });
  const [showCustomizeModal, setShowCustomizeModal] = useState(false);

  // Load preferences from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('yantrashri_dashboard_widgets');
      if (saved) {
        setVisibleWidgets(JSON.parse(saved));
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleWidget = (key: string) => {
    const updated = { ...visibleWidgets, [key]: !visibleWidgets[key] };
    setVisibleWidgets(updated);
    try {
      localStorage.setItem('yantrashri_dashboard_widgets', JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [datePreset, startDate, endDate]);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      let pnlUrl = `/api/reports/pnl?preset=${datePreset}`;
      if (datePreset === 'custom') {
        if (startDate) pnlUrl += `&startDate=${startDate}`;
        if (endDate) pnlUrl += `&endDate=${endDate}`;
      }

      const pnlRes = await fetch(pnlUrl);
      const pnl = await pnlRes.json();

      setPnlData(pnl);
      if (pnl.lowStockItems) {
        setLowStockItems(pnl.lowStockItems);
      }
      if (pnl.expiringItems) {
        setExpiringItems(pnl.expiringItems);
      }
      if (pnl.deadStockItems) {
        setDeadStockItems(pnl.deadStockItems);
      }
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  // Strictly live database trend data without hardcoded mocks
  const trendData = pnlData?.trendData || [];
  const trendTitle = pnlData?.trendTitle || t('salesTrend');
  const trendSubtitle = pnlData?.trendSubtitle || 'Daily sales revenue vs shop operating expenses';

  const pieColors = ['#222222', '#A66A35', '#1E6F50', '#B45309', '#626262'];
  const pieData = pnlData?.paymentModeBreakdown
    ? Object.entries(pnlData.paymentModeBreakdown).map(([mode, val]) => ({
      name: mode,
      value: Number(val) || 0,
    }))
    : [];

  const isNetProfit = (pnlData?.netProfit ?? 0) >= 0;

  if (loading && !pnlData) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#FAF8F5]">
        <AppLoader size="lg" label="Loading dashboard metrics..." />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4 md:p-6 space-y-4 sm:space-y-5 bg-[#FAF8F5] text-[#222222]">
      {/* Top Banner, Dashboard Title, Date Range Filter & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 lg:gap-4 bg-[#FFFFFF] p-3.5 sm:p-4 md:p-5 rounded-2xl border border-[#E5DFD7] shadow-2xs">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl md:text-2xl font-bold tracking-tight text-[#222222] border-l-4 border-[#A66A35] pl-3 leading-tight truncate">
            {t('navDashboard')}
          </h1>
          <p className="text-[11px] sm:text-xs text-[#5C5852] pl-4 mt-0.5 truncate">
            {t('appTitle')}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 w-full lg:w-auto">
          {/* Date-Range Preset Filter */}
          <div className="grid grid-cols-3 sm:inline-flex rounded-lg bg-[#FAF8F5] border border-[#E5DFD7] p-0.5 text-xs font-medium w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setDatePreset('today')}
              className={`px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-md transition-all cursor-pointer text-center ${datePreset === 'today'
                ? 'bg-[#A66A35] text-white font-bold shadow-2xs'
                : 'text-[#5C5852] hover:text-[#222222]'
                }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setDatePreset('this_month')}
              className={`px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-md transition-all cursor-pointer text-center ${datePreset === 'this_month'
                ? 'bg-[#A66A35] text-white font-bold shadow-2xs'
                : 'text-[#5C5852] hover:text-[#222222]'
                }`}
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => setDatePreset('custom')}
              className={`px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-md transition-all cursor-pointer text-center ${datePreset === 'custom'
                ? 'bg-[#A66A35] text-white font-bold shadow-2xs'
                : 'text-[#5C5852] hover:text-[#222222]'
                }`}
            >
              Custom
            </button>
          </div>

          {/* Custom Date Pickers */}
          {datePreset === 'custom' && (
            <div className="grid grid-cols-[1fr_auto_1fr] sm:flex items-center gap-1.5 text-xs w-full sm:w-auto">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full sm:w-auto min-w-0 px-2 py-1.5 sm:py-1 border border-[#D4CCC0] rounded-md bg-[#FFFFFF] text-[#222222] font-mono text-xs focus:border-[#A66A35] focus:outline-hidden"
              />
              <span className="text-[#8A8278]">-</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full sm:w-auto min-w-0 px-2 py-1.5 sm:py-1 border border-[#D4CCC0] rounded-md bg-[#FFFFFF] text-[#222222] font-mono text-xs focus:border-[#A66A35] focus:outline-hidden"
              />
            </div>
          )}

          {/* Action Buttons */}
          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
            {/* Customize Widgets Button */}
            <button
              type="button"
              onClick={() => setShowCustomizeModal(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg border border-[#E5DFD7] bg-[#FAF8F5] hover:bg-[#F2EEE8] text-xs font-semibold text-[#5C5852] hover:text-[#222222] transition-colors cursor-pointer"
              title="Customize Visible Cards"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#A66A35] shrink-0" />
              <span>Customize</span>
            </button>

            {/* Quick POS Launch Button */}
            <button
              type="button"
              onClick={onNavigateToPOS}
              className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg bg-[#A66A35] hover:bg-[#805025] text-white font-semibold text-xs shadow-xs active:scale-98 transition-all cursor-pointer"
            >
              <span className="sm:hidden">New Bill</span>
              <span className="hidden sm:inline">{t('newBill')} (F2)</span>
            </button>
          </div>
        </div>
      </div>

      {/* PROMINENT NET PROFIT / LOSS HIGHLIGHT CARD */}
      {visibleWidgets.profitHighlight && (
        <div
          className={`p-4 sm:p-5 rounded-2xl border shadow-2xs transition-all ${isNetProfit
            ? 'bg-[#F0FDF4] border-[#BBF7D0]'
            : 'bg-[#FEF2F2] border-[#FECACA]'
            }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 ${isNetProfit ? 'bg-[#DCFCE7] text-[#1E6F50]' : 'bg-[#FEE2E2] text-[#B91C1C]'
                  }`}
              >
                {isNetProfit ? (
                  <TrendingUp className="w-5 h-5 sm:w-6 sm:h-6" />
                ) : (
                  <TrendingDown className="w-5 h-5 sm:w-6 sm:h-6" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#5C5852]">
                    Period Net Financial Result
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${isNetProfit
                      ? 'bg-[#DCFCE7] text-[#166534]'
                      : 'bg-[#FEE2E2] text-[#991B1B]'
                      }`}
                  >
                    {isNetProfit ? 'PROFIT' : 'LOSS'}
                  </span>
                </div>
                <div
                  className={`text-2xl sm:text-3xl font-bold font-mono tabular-nums mt-0.5 truncate ${isNetProfit ? 'text-[#1E6F50]' : 'text-[#B91C1C]'
                    }`}
                >
                  {isNetProfit ? `+ ₹${(pnlData?.netProfit || 0).toFixed(2)}` : `- ₹${Math.abs(pnlData?.netProfit || 0).toFixed(2)}`}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:flex sm:items-center gap-2 sm:gap-4 text-xs font-mono border-t sm:border-t-0 sm:border-l border-[#D4CCC0]/40 pt-3 sm:pt-0 sm:pl-6 text-[#5C5852]">
              <div className="min-w-0">
                <div className="text-[10px] uppercase font-sans text-[#8A8278] truncate">Revenue</div>
                <div className="font-bold text-[#222222] text-[11px] sm:text-xs truncate">₹{(pnlData?.totalRevenue || 0).toFixed(2)}</div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] uppercase font-sans text-[#8A8278] truncate">COGS (Stock)</div>
                <div className="font-bold text-[#B91C1C] text-[11px] sm:text-xs truncate">-₹{(pnlData?.totalCogs || 0).toFixed(2)}</div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] uppercase font-sans text-[#8A8278] truncate">Expenses</div>
                <div className="font-bold text-[#B91C1C] text-[11px] sm:text-xs truncate">-₹{(pnlData?.totalOperatingExpenses || 0).toFixed(2)}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CORE FINANCIAL KPI CARDS GRID */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        {/* Today's Sales */}
        {visibleWidgets.todaySales && (
          <div className="bg-[#FFFFFF] p-3 sm:p-4 rounded-xl border border-[#E5DFD7] shadow-2xs min-w-0">
            <div className="flex items-center justify-between gap-1.5 text-[#5C5852] text-[11px] sm:text-xs font-semibold">
              <span className="truncate">{t('todaySales')}</span>
              <div className="p-1.5 rounded-lg bg-[#F5EDE4] text-[#A66A35] shrink-0">
                <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
            </div>
            <div className="text-base sm:text-2xl font-bold font-mono tabular-nums text-[#222222] mt-1.5 sm:mt-2 truncate">
              ₹{pnlData?.todaySales ? pnlData.todaySales.toFixed(2) : '0.00'}
            </div>
            <div className="text-[10px] sm:text-[11px] text-[#1E6F50] font-medium flex items-center gap-1 mt-1 truncate">
              <ArrowUpRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span className="truncate">Counter billing active</span>
            </div>
          </div>
        )}

        {/* Monthly Sales */}
        {visibleWidgets.monthlySales && (
          <div className="bg-[#FFFFFF] p-3 sm:p-4 rounded-xl border border-[#E5DFD7] shadow-2xs min-w-0">
            <div className="flex items-center justify-between gap-1.5 text-[#5C5852] text-[11px] sm:text-xs font-semibold">
              <span className="truncate">Monthly Sales</span>
              <div className="p-1.5 rounded-lg bg-[#FAF8F5] text-[#A66A35] border border-[#E5DFD7] shrink-0">
                <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
            </div>
            <div className="text-base sm:text-2xl font-bold font-mono tabular-nums text-[#A66A35] mt-1.5 sm:mt-2 truncate">
              ₹{pnlData?.monthlySales ? pnlData.monthlySales.toFixed(2) : '0.00'}
            </div>
            <div className="text-[10px] sm:text-[11px] text-[#5C5852] mt-1 truncate">
              Running month revenue
            </div>
          </div>
        )}

        {/* Total Stock Valuation */}
        {visibleWidgets.stockValuation && (
          <div className="bg-[#FFFFFF] p-3 sm:p-4 rounded-xl border border-[#E5DFD7] shadow-2xs min-w-0">
            <div className="flex items-center justify-between gap-1.5 text-[#5C5852] text-[11px] sm:text-xs font-semibold">
              <span className="truncate">{t('totalStockValue')}</span>
              <div className="p-1.5 rounded-lg bg-[#F2EEE8] text-[#222222] border border-[#E5DFD7] shrink-0">
                <Boxes className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
            </div>
            <div className="text-base sm:text-2xl font-bold font-mono tabular-nums text-[#222222] mt-1.5 sm:mt-2 truncate">
              ₹{pnlData?.stockValuation ? pnlData.stockValuation.toFixed(2) : '0.00'}
            </div>
            <div className="text-[10px] sm:text-[11px] text-[#5C5852] mt-1 truncate">
              Purchase value of inventory
            </div>
          </div>
        )}

        {/* Low Stock / Out of Stock Alert Card */}
        {visibleWidgets.lowStock && (
          <div className="bg-[#FFFFFF] p-3 sm:p-4 rounded-xl border border-[#E5DFD7] shadow-2xs min-w-0">
            <div className="flex items-center justify-between gap-1.5 text-[#5C5852] text-[11px] sm:text-xs font-semibold">
              <span className="truncate">Low / Out of Stock</span>
              <div className="p-1.5 rounded-lg bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] shrink-0">
                <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
            </div>
            <div className="text-base sm:text-2xl font-bold font-mono tabular-nums text-[#B45309] mt-1.5 sm:mt-2 truncate">
              {pnlData?.lowStockCount || lowStockItems.length} Items
            </div>
            <div className="text-[10px] sm:text-[11px] text-[#B91C1C] font-semibold mt-1 truncate">
              {pnlData?.outOfStockCount || 0} critically out of stock
            </div>
          </div>
        )}

        {/* Customer Credit (Udhaar) */}
        {visibleWidgets.pendingCredit && (
          <div className="col-span-2 sm:col-span-1 bg-[#FFFFFF] p-3 sm:p-4 rounded-xl border border-[#E5DFD7] shadow-2xs min-w-0">
            <div className="flex items-center justify-between gap-1.5 text-[#5C5852] text-[11px] sm:text-xs font-semibold">
              <span className="truncate">{t('pendingCredit')}</span>
              <div className="p-1.5 rounded-lg bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] shrink-0">
                <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
            </div>
            <div className="text-base sm:text-2xl font-bold font-mono tabular-nums text-[#B45309] mt-1.5 sm:mt-2 truncate">
              ₹{pnlData?.totalCustomerCredit ? pnlData.totalCustomerCredit.toFixed(2) : '0.00'}
            </div>
            <div className="text-[10px] sm:text-[11px] text-[#5C5852] mt-1 truncate">
              Outstanding customer receivables
            </div>
          </div>
        )}
      </div>

      {/* Visual Analytics Grid (Lazy Loaded) */}
      <DashboardCharts
        trendData={trendData}
        pieData={pieData}
        pieColors={pieColors}
        salesTrendTitle={trendTitle}
        salesTrendSubtitle={trendSubtitle}
        paymentModeShareTitle={t('paymentModeShare')}
        onNavigateToPOS={onNavigateToPOS}
      />

      {/* Actionable Inventory Control Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 sm:gap-4">
        {/* Low Stock Warning */}
        <div className="bg-[#FFFFFF] p-4 sm:p-5 rounded-2xl border border-[#E5DFD7] shadow-2xs min-w-0">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#222222] flex items-center gap-1.5 min-w-0">
              <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
              <span className="truncate">{t('lowStockAlerts')}</span>
            </h3>
            <span className="text-[11px] font-mono font-bold text-[#B45309] bg-[#FFFBEB] px-1.5 py-0.5 rounded border border-[#FDE68A] shrink-0">
              {lowStockItems.length} {t('itemsCount')}
            </span>
          </div>
          <div className="divide-y divide-[#E5DFD7] text-xs">
            {lowStockItems.slice(0, 5).map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-[#222222] truncate">{item.name}</div>
                  <div className="text-[10px] text-[#5C5852] font-mono truncate">{item.sku}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-bold font-mono text-[#B91C1C]">
                    {item.currentStock} {item.unit}
                  </div>
                  <div className="text-[10px] text-[#5C5852]">Min: {item.minStockAlert}</div>
                </div>
              </div>
            ))}
            {lowStockItems.length === 0 && (
              <div className="py-6 text-center text-[#5C5852] text-xs">All inventory stock healthy</div>
            )}
          </div>
        </div>

        {/* Batch Expiry Alerts (<30 Days) */}
        <div className="bg-[#FFFFFF] p-4 sm:p-5 rounded-2xl border border-[#E5DFD7] shadow-2xs min-w-0">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#222222] flex items-center gap-1.5 min-w-0">
              <Clock className="w-3.5 h-3.5 text-[#B91C1C] shrink-0" />
              <span className="truncate">{t('expiryAlerts')}</span>
            </h3>
            <span className="text-[11px] font-mono font-bold text-[#B91C1C] bg-[#FEE2E2] px-1.5 py-0.5 rounded border border-[#FECACA] shrink-0">
              {expiringItems.length} {t('itemsCount')}
            </span>
          </div>
          <div className="divide-y divide-[#E5DFD7] text-xs">
            {expiringItems.slice(0, 5).map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-[#222222] truncate">{item.name}</div>
                  <div className="text-[10px] text-[#5C5852] truncate">Batch: {item.batchNo || 'N/A'}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-bold font-mono text-[#B91C1C]">
                    {item.expiryDate ? new Date(item.expiryDate).toLocaleDateString('en-IN') : 'N/A'}
                  </div>
                  <div className="text-[10px] text-[#5C5852]">{item.currentStock} {item.unit} in stock</div>
                </div>
              </div>
            ))}
            {expiringItems.length === 0 && (
              <div className="py-6 text-center text-[#5C5852] text-xs">No batches expiring within 30 days</div>
            )}
          </div>
        </div>

        {/* Dead Stock Recommendations (>60 Days) */}
        <div className="bg-[#FFFFFF] p-4 sm:p-5 rounded-2xl border border-[#E5DFD7] shadow-2xs min-w-0">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#222222] flex items-center gap-1.5 min-w-0">
              <Archive className="w-3.5 h-3.5 text-[#5C5852] shrink-0" />
              <span className="truncate">{t('deadStockAlerts')}</span>
            </h3>
            <span className="text-[11px] font-mono font-bold text-[#5C5852] bg-[#F2EEE8] px-1.5 py-0.5 rounded border border-[#E5DFD7] shrink-0">
              {deadStockItems.length} items
            </span>
          </div>
          <div className="divide-y divide-[#E5DFD7] text-xs">
            {deadStockItems.slice(0, 5).map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-[#222222] truncate">{item.name}</div>
                  <div className="text-[10px] text-[#5C5852] truncate">Val: ₹{(item.currentStock * item.purchaseRate).toFixed(0)}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-bold font-mono text-[#222222]">
                    {item.currentStock} {item.unit}
                  </div>
                  <div className="text-[10px] text-[#A66A35] font-semibold">Offer Discount</div>
                </div>
              </div>
            ))}
            {deadStockItems.length === 0 && (
              <div className="py-6 text-center text-[#5C5852] text-xs">No dead inventory detected</div>
            )}
          </div>
        </div>
      </div>

      {/* Customize Widgets Modal */}
      {showCustomizeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5DFD7]">
              <h3 className="font-bold text-sm text-[#222222] flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#A66A35]" />
                <span>Customize Dashboard Cards</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowCustomizeModal(false)}
                className="text-[#5C5852] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[#5C5852]">Toggle which metric cards you want visible on your dashboard:</p>

            <div className="space-y-2.5">
              {[
                { key: 'profitHighlight', label: 'Net Profit / Loss Banner Highlight' },
                { key: 'todaySales', label: "Today's Sales Revenue" },
                { key: 'monthlySales', label: 'Monthly Sales Revenue' },
                { key: 'stockValuation', label: 'Total Inventory Stock Valuation' },
                { key: 'lowStock', label: 'Low Stock & Out of Stock Warnings' },
                { key: 'pendingCredit', label: 'Customer Udhaar / Pending Credit' },
              ].map(({ key, label }) => (
                <label
                  key={key}
                  className="flex items-center justify-between p-2.5 rounded-lg border border-[#E5DFD7] hover:bg-[#FAF8F5] cursor-pointer transition-colors"
                >
                  <span className="font-semibold text-[#222222]">{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(visibleWidgets[key])}
                    onChange={() => toggleWidget(key)}
                    className="rounded border-[#D4CCC0] text-[#A66A35] focus:ring-[#A66A35]"
                  />
                </label>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-[#E5DFD7]">
              <button
                type="button"
                onClick={() => setShowCustomizeModal(false)}
                className="px-4 py-2 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-lg shadow-2xs"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
