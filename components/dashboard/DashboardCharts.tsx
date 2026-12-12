'use client';

import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { BarChart3, PieChart as PieChartIcon } from 'lucide-react';
import { useLanguage } from '@/lib/i18n/LanguageContext';

interface DashboardChartsProps {
  trendData: Array<{ day: string; sales: number; expense: number; date?: string }>;
  pieData: Array<{ name: string; value: number }>;
  pieColors: string[];
  salesTrendTitle: string;
  salesTrendSubtitle?: string;
  paymentModeShareTitle: string;
  onNavigateToPOS?: () => void;
}

export const DashboardCharts: React.FC<DashboardChartsProps> = ({
  trendData,
  pieData,
  pieColors,
  salesTrendTitle,
  salesTrendSubtitle,
  paymentModeShareTitle,
  onNavigateToPOS,
}) => {
  const { t } = useLanguage();

  const totalTrendSales = trendData.reduce((acc, curr) => acc + (Number(curr.sales) || 0), 0);
  const totalTrendExpense = trendData.reduce((acc, curr) => acc + (Number(curr.expense) || 0), 0);
  const hasTrendData = totalTrendSales > 0 || totalTrendExpense > 0;

  const totalSettlements = pieData.reduce((acc, curr) => acc + (Number(curr.value) || 0), 0);
  const hasSettlements = totalSettlements > 0;
  const activePieData = pieData.filter((item) => (Number(item.value) || 0) > 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 sm:gap-4">
      {/* Sales vs Expense Trend Chart */}
      <div className="lg:col-span-2 min-w-0 bg-[#FFFFFF] p-4 sm:p-5 rounded-2xl border border-[#E5DFD7] shadow-2xs flex flex-col justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div className="min-w-0">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#222222]">
              {salesTrendTitle}
            </h3>
            <p className="text-[11px] text-[#5C5852]">
              {salesTrendSubtitle || 'Daily sales revenue vs shop operating expenses'}
            </p>
          </div>
          {hasTrendData ? (
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono shrink-0">
              <span className="flex items-center gap-1 text-[#A66A35] font-bold">
                <span className="w-2 h-2 rounded-full bg-[#A66A35] inline-block" />
                Sales: ₹{totalTrendSales.toFixed(2)}
              </span>
              <span className="text-[#8A8278]">|</span>
              <span className="flex items-center gap-1 text-[#222222] font-bold">
                <span className="w-2 h-2 rounded-full bg-[#222222] inline-block" />
                Exp: ₹{totalTrendExpense.toFixed(2)}
              </span>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1 self-start sm:self-auto px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#FAF8F5] text-[#8A8278] border border-[#E5DFD7] font-mono shrink-0">
              {t('zeroRecorded')}
            </span>
          )}
        </div>

        {!hasTrendData ? (
          <div className="h-52 sm:h-60 w-full flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E5DFD7] bg-[#FAF8F5]/60 p-4 sm:p-6 text-center">
            <div className="w-12 h-12 rounded-full bg-[#FFFFFF] border border-[#E5DFD7] flex items-center justify-center text-[#A66A35] mb-2.5 shadow-2xs">
              <BarChart3 className="w-6 h-6" />
            </div>
            <h4 className="text-xs font-bold text-[#222222]">
              {t('noTrendDataTitle')}
            </h4>
            <p className="text-[11px] text-[#5C5852] max-w-sm mt-1">
              {t('noTrendDataDesc')}
            </p>
            {onNavigateToPOS && (
              <button
                type="button"
                onClick={onNavigateToPOS}
                className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#A66A35] hover:bg-[#805025] text-white text-xs font-semibold shadow-2xs cursor-pointer transition-all active:scale-98"
              >
                <span>{t('openPosF2')}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="h-52 sm:h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData}>
                <XAxis dataKey="day" stroke="#5C5852" fontSize={11} />
                <YAxis
                  stroke="#5C5852"
                  fontSize={11}
                  tickFormatter={(v) => (v >= 1000 ? `₹${(v / 1000).toFixed(0)}k` : `₹${v}`)}
                />
                <Tooltip
                  formatter={(value: any) => [`₹${Number(value).toFixed(2)}`, '']}
                  contentStyle={{
                    backgroundColor: '#222222',
                    border: '1px solid #333333',
                    borderRadius: '8px',
                    color: '#FAF8F5',
                    fontSize: '11px',
                  }}
                />
                <Bar dataKey="sales" fill="#A66A35" radius={[4, 4, 0, 0]} name="Sales" />
                <Bar dataKey="expense" fill="#222222" radius={[4, 4, 0, 0]} name="Expense" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Payment Mode Share (Pie) */}
      <div className="min-w-0 bg-[#FFFFFF] p-4 sm:p-5 rounded-2xl border border-[#E5DFD7] shadow-2xs flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#222222] truncate">
              {paymentModeShareTitle}
            </h3>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FAF8F5] text-[#8A8278] border border-[#E5DFD7] font-mono shrink-0">
              ₹{totalSettlements.toFixed(2)}
            </span>
          </div>
          <p className="text-[11px] text-[#5C5852] mb-2">Counter settlements by channel</p>
        </div>

        {!hasSettlements ? (
          <div className="h-44 w-full flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E5DFD7] bg-[#FAF8F5]/60 p-4 text-center">
            <div className="w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#E5DFD7] flex items-center justify-center text-[#A66A35] mb-2 shadow-2xs">
              <PieChartIcon className="w-5 h-5" />
            </div>
            <div className="text-xs font-bold text-[#222222]">{t('noSettlementsTitle')}</div>
            <p className="text-[11px] text-[#5C5852] mt-0.5">
              {t('noSettlementsDesc')}
            </p>
          </div>
        ) : (
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={activePieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={38}
                  outerRadius={65}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {activePieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={pieColors[index % pieColors.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(val: any) => [`₹${Number(val).toFixed(2)}`, '']}
                  contentStyle={{
                    backgroundColor: '#222222',
                    border: '1px solid #333333',
                    borderRadius: '8px',
                    color: '#FAF8F5',
                    fontSize: '11px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 mt-2 pt-2 border-t border-[#F2EEE8] text-[10px]">
          {pieData.map((item, idx) => (
            <div key={item.name} className="flex items-center gap-1 font-mono">
              <span
                className="w-2 h-2 rounded-full inline-block"
                style={{ backgroundColor: pieColors[idx % pieColors.length] }}
              />
              <span className="text-[#5C5852]">{item.name}:</span>
              <strong className="text-[#222222]">₹{item.value.toFixed(0)}</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default DashboardCharts;
