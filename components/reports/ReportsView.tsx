'use client';

import React, { useState, useEffect } from 'react';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import {
  FileSpreadsheet,
  TrendingUp,
  Receipt,
  Scale,
  ShieldAlert,
  ArrowRight,
  CheckCircle,
  AlertCircle,
  Download,
  Info,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppLoader } from '@/components/ui/AppLoader';

export const ReportsView: React.FC = () => {
  const { t } = useLanguage();

  const [reportTab, setReportTab] = useState<'gstEstimator' | 'pnl' | 'daybook'>('gstEstimator');
  const [gstData, setGstData] = useState<any | null>(null);
  const [pnlData, setPnlData] = useState<any | null>(null);
  const [daybookData, setDaybookData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchReport();
  }, [reportTab]);

  const fetchReport = async () => {
    setLoading(true);
    try {
      if (reportTab === 'gstEstimator') {
        const res = await fetch('/api/reports/gstr1');
        const data = await res.json();
        setGstData(data);
      } else if (reportTab === 'pnl') {
        const res = await fetch('/api/reports/pnl');
        const data = await res.json();
        setPnlData(data);
      } else {
        const res = await fetch('/api/reports/daybook');
        const data = await res.json();
        setDaybookData(data);
      }
    } catch {
      toast.error('Failed to load report data');
    } finally {
      setLoading(false);
    }
  };

  const slabs = [0, 5, 12, 18, 28];

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#FAF8F5] text-[#222222]">
      {/* Top Header */}
      <div className="p-4 bg-[#FFFFFF] border-b border-[#E5DFD7] flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <div>
          <h2 className="text-base font-bold text-[#222222] flex items-center gap-2">
            <Scale className="w-5 h-5 text-[#A66A35]" />
            <span>{t('navReports')}</span>
          </h2>
          <p className="text-xs text-[#5C5852] mt-0.5">{t('reportsSubtitle')}</p>
        </div>

        {/* 1-Click CA Excel Export Button */}
        {reportTab === 'gstEstimator' && (
          <a
            href="/api/reports/gstr1?format=xlsx"
            download
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1E6F50] hover:bg-[#14532D] text-white font-bold text-xs shadow-2xs transition-all active:scale-98 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export GSTR-1 Excel (.xlsx)</span>
          </a>
        )}
      </div>

      {/* Clean Report Tabs */}
      <div className="px-4 py-2 bg-[#FAF8F5] border-b border-[#E5DFD7] flex flex-wrap items-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => setReportTab('gstEstimator')}
          className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
            reportTab === 'gstEstimator'
              ? 'bg-[#A66A35] text-white font-bold shadow-2xs'
              : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222]'
          }`}
        >
          GSTR-1 Tax Summary
        </button>
        <button
          type="button"
          onClick={() => setReportTab('pnl')}
          className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
            reportTab === 'pnl'
              ? 'bg-[#A66A35] text-white font-bold shadow-2xs'
              : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222]'
          }`}
        >
          {t('profitLossTitle')}
        </button>
        <button
          type="button"
          onClick={() => setReportTab('daybook')}
          className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
            reportTab === 'daybook'
              ? 'bg-[#A66A35] text-white font-bold shadow-2xs'
              : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222]'
          }`}
        >
          {t('dayBookTitle')}
        </button>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5">
        {loading && (
          <AppLoader size="lg" label="Loading report analytics..." />
        )}
        {!loading && reportTab === 'gstEstimator' && gstData && (
          <div className="space-y-6 max-w-6xl mx-auto">
            {/* Header Title */}
            <div>
              <h2 className="text-base md:text-lg font-bold text-[#222222] tracking-tight flex items-center gap-2">
                <Scale className="w-5 h-5 text-[#A66A35]" />
                <span>GST Return & Input Tax Credit (ITC) Estimator</span>
              </h2>
              <p className="text-xs text-[#5C5852] mt-0.5">
                Simple, 3-step operational calculation of sales GST output, inward purchase ITC, and net tax payable or carry-forward credit.
              </p>
            </div>

            {/* STEP-BY-STEP CALCULATION FLOW (3 CARDS) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* STEP 1: OUTWARD GST COLLECTED */}
              <div className="bg-[#FFFFFF] p-5 rounded-2xl border border-[#E5DFD7] shadow-2xs space-y-3 relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-[#F5ECE2] text-[#805025] uppercase tracking-wider">
                    Step 1 • Sales Output
                  </span>
                  <Receipt className="w-4 h-4 text-[#A66A35]" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#5C5852]">Outward GST Collected (Sales)</div>
                  <div className="text-2xl font-bold font-mono text-[#222222] mt-1 tabular-nums">
                    ₹{(gstData.step1Outward?.totalOutputGst || 0).toFixed(2)}
                  </div>
                  <div className="text-[11px] text-[#5C5852] mt-1">
                    On ₹{(gstData.step1Outward?.totalTaxable || 0).toFixed(2)} Taxable Sales ({gstData.step1Outward?.invoiceCount || 0} Bills)
                  </div>
                </div>
                <div className="border-t border-[#E5DFD7] pt-2.5 space-y-1 text-xs">
                  <div className="flex justify-between text-[#5C5852]">
                    <span>CGST Collected:</span>
                    <span className="font-mono font-bold text-[#222222]">₹{(gstData.step1Outward?.cgst || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-[#5C5852]">
                    <span>SGST Collected:</span>
                    <span className="font-mono font-bold text-[#222222]">₹{(gstData.step1Outward?.sgst || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-[#5C5852]">
                    <span>IGST Collected:</span>
                    <span className="font-mono font-bold text-[#222222]">₹{(gstData.step1Outward?.igst || 0).toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* STEP 2: INWARD GST / ITC PAID */}
              <div className="bg-[#FFFFFF] p-5 rounded-2xl border border-[#E5DFD7] shadow-2xs space-y-3 relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 text-[10px] font-bold rounded-full bg-[#ECFDF5] text-[#1E6F50] uppercase tracking-wider">
                    Step 2 • Purchase ITC
                  </span>
                  <TrendingUp className="w-4 h-4 text-[#1E6F50]" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#5C5852]">Inward Tax Credit (ITC on Purchases)</div>
                  <div className="text-2xl font-bold font-mono text-[#1E6F50] mt-1 tabular-nums">
                    ₹{(gstData.step2Inward?.totalInwardItc || 0).toFixed(2)}
                  </div>
                  <div className="text-[11px] text-[#5C5852] mt-1">
                    On ₹{(gstData.step2Inward?.totalTaxable || 0).toFixed(2)} Taxable Purchases ({gstData.step2Inward?.purchaseCount || 0} Bills)
                  </div>
                </div>
                <div className="border-t border-[#E5DFD7] pt-2.5 space-y-1 text-xs">
                  <div className="flex justify-between text-[#5C5852]">
                    <span>Inward CGST ITC:</span>
                    <span className="font-mono font-bold text-[#1E6F50]">₹{(gstData.step2Inward?.cgst || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-[#5C5852]">
                    <span>Inward SGST ITC:</span>
                    <span className="font-mono font-bold text-[#1E6F50]">₹{(gstData.step2Inward?.sgst || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-[#5C5852]">
                    <span>Inward IGST ITC:</span>
                    <span className="font-mono font-bold text-[#1E6F50]">₹{(gstData.step2Inward?.igst || 0).toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* STEP 3: NET GST PAYABLE / CREDIT CARRY FORWARD */}
              <div
                className={`p-5 rounded-2xl border shadow-2xs space-y-3 relative overflow-hidden ${
                  gstData.step3Net?.isNetPayable
                    ? 'bg-[#FFFBEB] border-[#FDE68A]'
                    : 'bg-[#F0FDF4] border-[#BBF7D0]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`px-2.5 py-0.5 text-[10px] font-bold rounded-full uppercase tracking-wider ${
                      gstData.step3Net?.isNetPayable
                        ? 'bg-[#FEF3C7] text-[#92400E]'
                        : 'bg-[#DCFCE7] text-[#166534]'
                    }`}
                  >
                    Step 3 • Net Position
                  </span>
                  {gstData.step3Net?.isNetPayable ? (
                    <AlertCircle className="w-5 h-5 text-[#B45309]" />
                  ) : (
                    <CheckCircle className="w-5 h-5 text-[#1E6F50]" />
                  )}
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#5C5852]">
                    {gstData.step3Net?.isNetPayable
                      ? 'Net GST Payable to Govt (After ITC)'
                      : 'Net ITC Credit Carry-Forward (Refundable)'}
                  </div>
                  <div
                    className={`text-2xl font-bold font-mono mt-1 tabular-nums ${
                      gstData.step3Net?.isNetPayable ? 'text-[#B45309]' : 'text-[#1E6F50]'
                    }`}
                  >
                    ₹{Math.abs(gstData.step3Net?.netGstPayable || 0).toFixed(2)}
                  </div>
                  <div className="text-[11px] font-semibold mt-1">
                    {gstData.step3Net?.isNetPayable ? (
                      <span className="text-[#92400E]">
                        Output GST exceeds available Input Tax Credit.
                      </span>
                    ) : (
                      <span className="text-[#166534]">
                        Purchase ITC exceeds Output GST. Credit available to adjust next month.
                      </span>
                    )}
                  </div>
                </div>

                <div className="border-t border-[#D4CCC0]/50 pt-2.5 space-y-1 text-xs">
                  <div className="flex justify-between text-[#5C5852]">
                    <span>Net CGST Balance:</span>
                    <span className="font-mono font-bold">
                      ₹{Math.abs(gstData.step3Net?.netCgst || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#5C5852]">
                    <span>Net SGST Balance:</span>
                    <span className="font-mono font-bold">
                      ₹{Math.abs(gstData.step3Net?.netSgst || 0).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* GST RATE SLAB COMPARISON TABLE */}
            <div className="bg-[#FFFFFF] p-5 rounded-2xl border border-[#E5DFD7] shadow-2xs space-y-3">
              <h3 className="font-bold text-sm text-[#222222] flex items-center gap-2">
                <span>GST Slab Breakdown (Sales Output vs. Purchase ITC)</span>
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#F2EEE8] text-[#5C5852] uppercase text-[10px] font-bold border-b border-[#E5DFD7]">
                    <tr>
                      <th className="py-2.5 px-3">GST Slab Rate</th>
                      <th className="py-2.5 px-3 text-right">Sales Taxable (₹)</th>
                      <th className="py-2.5 px-3 text-right">Sales Output GST (₹)</th>
                      <th className="py-2.5 px-3 text-right">Purchase Taxable (₹)</th>
                      <th className="py-2.5 px-3 text-right">Purchase ITC GST (₹)</th>
                      <th className="py-2.5 px-3 text-right font-bold">Net Difference (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5DFD7]">
                    {slabs.map((rate) => {
                      const salesItem = gstData.step1Outward?.slabs?.[rate] || { taxable: 0, tax: 0 };
                      const purItem = gstData.step2Inward?.slabs?.[rate] || { taxable: 0, tax: 0 };
                      const diff = salesItem.tax - purItem.tax;
                      return (
                        <tr key={rate} className="hover:bg-[#FAF8F5] transition-colors">
                          <td className="py-2.5 px-3 font-mono font-bold text-[#A66A35]">{rate}% Slab</td>
                          <td className="py-2.5 px-3 text-right font-mono">₹{salesItem.taxable.toFixed(2)}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-[#222222]">
                            ₹{salesItem.tax.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">₹{purItem.taxable.toFixed(2)}</td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-[#1E6F50]">
                            ₹{purItem.tax.toFixed(2)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono font-bold ${
                              diff > 0 ? 'text-[#B45309]' : diff < 0 ? 'text-[#1E6F50]' : 'text-[#5C5852]'
                            }`}
                          >
                            {diff >= 0 ? `+ ₹${diff.toFixed(2)}` : `- ₹${Math.abs(diff).toFixed(2)}`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* CA REVIEW DISCLAIMER NOTICE BOX */}
            <div className="bg-[#FAF8F5] border border-[#E5DFD7] rounded-xl p-4 flex items-start gap-3 text-xs text-[#5C5852]">
              <Info className="w-5 h-5 text-[#A66A35] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-[#222222]">Operational Tax Estimator Disclaimer: </span>
                This calculation is generated automatically from your sales invoices and supplier purchase entries in Yantrashri Billing Pro for day-to-day SME decision making. Actual statutory liability should be verified and reconciled with your Chartered Accountant (CA) or tax consultant prior to filing monthly GSTR-3B and GSTR-1 returns on the GST Portal.
              </div>
            </div>

            {/* B2B INVOICES SECTION */}
            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E5DFD7] p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-[#222222]">
                  Table 4A - B2B Invoices (Registered Taxpayers)
                </h3>
                <span className="text-xs text-[#5C5852] font-semibold">
                  {gstData.b2bRows?.length || 0} Registered Invoices
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#F2EEE8] text-[#222222] uppercase text-[10px] font-bold border-b border-[#E5DFD7]">
                    <tr>
                      <th className="py-2.5 px-3">GSTIN/UIN</th>
                      <th className="py-2.5 px-3">Receiver Name</th>
                      <th className="py-2.5 px-3">Invoice No</th>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3 text-right">Value (₹)</th>
                      <th className="py-2.5 px-3 text-right">Taxable (₹)</th>
                      <th className="py-2.5 px-2 text-center">POS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5DFD7]">
                    {gstData.b2bRows?.map((row: any, i: number) => (
                      <tr key={i} className="hover:bg-[#FAF8F5] transition-colors">
                        <td className="py-2.5 px-3 font-mono font-bold text-[#A66A35]">
                          {row['GSTIN/UIN of Recipient']}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#222222]">{row['Receiver Name']}</td>
                        <td className="py-2.5 px-3 font-mono text-[#5C5852]">{row['Invoice Number']}</td>
                        <td className="py-2.5 px-3 text-[#5C5852]">{row['Invoice Date']}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-[#222222]">
                          ₹{row['Invoice Value (₹)'].toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[#5C5852]">
                          ₹{row['Taxable Value (₹)'].toFixed(2)}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono font-bold text-[#222222]">
                          {row['Place Of Supply']}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* HSN SUMMARY SECTION */}
            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E5DFD7] p-5 shadow-2xs space-y-3">
              <h3 className="font-bold text-sm text-[#222222]">
                Table 12 - HSN-Wise Summary of Outward Supplies
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#F2EEE8] text-[#222222] uppercase text-[10px] font-bold border-b border-[#E5DFD7]">
                    <tr>
                      <th className="py-2.5 px-3">HSN Code</th>
                      <th className="py-2.5 px-4">Description</th>
                      <th className="py-2.5 px-2 text-center">UQC</th>
                      <th className="py-2.5 px-3 text-center">Total Qty</th>
                      <th className="py-2.5 px-3 text-right">Taxable Value (₹)</th>
                      <th className="py-2.5 px-3 text-right">Total Tax (₹)</th>
                      <th className="py-2.5 px-3 text-right">Total Value (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5DFD7]">
                    {gstData.hsnRows?.map((row: any, i: number) => (
                      <tr key={i} className="hover:bg-[#FAF8F5] transition-colors">
                        <td className="py-2.5 px-3 font-mono font-bold text-[#222222]">{row['HSN']}</td>
                        <td className="py-2.5 px-4 font-medium text-[#222222]">{row['Description']}</td>
                        <td className="py-2.5 px-2 text-center font-mono text-[#5C5852]">{row['UQC']}</td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-[#222222]">
                          {row['Total Quantity']}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[#5C5852]">
                          ₹{row['Total Taxable Value (₹)'].toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[#A66A35] font-bold">
                          ₹{(row['Integrated Tax (₹)'] + row['Central Tax (₹)'] + row['State/UT Tax (₹)']).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-[#222222]">
                          ₹{row['Total Value (₹)'].toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {!loading && reportTab === 'pnl' && pnlData && (
          <div className="space-y-6 max-w-2xl mx-auto">
            <div className="bg-[#FFFFFF] rounded-2xl border border-[#E5DFD7] p-6 shadow-2xs space-y-4">
              <h3 className="text-base font-bold text-[#222222] border-b border-[#E5DFD7] pb-3">
                Profit & Loss Statement (P&L)
              </h3>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between py-2 border-b border-dashed border-[#E5DFD7]">
                  <span className="font-semibold text-[#5C5852]">Gross Sales Revenue:</span>
                  <span className="font-mono font-bold text-[#222222] text-sm tabular-nums">
                    ₹{pnlData.totalRevenue?.toFixed(2) || '0.00'}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-dashed border-[#E5DFD7] text-[#5C5852]">
                  <span>Less: Cost of Goods Sold (Purchase Value):</span>
                  <span className="font-mono font-bold text-[#B91C1C] tabular-nums">
                    -₹{pnlData.totalCogs?.toFixed(2) || '0.00'}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-[#E5DFD7] font-bold text-[#A66A35]">
                  <span>Gross Profit:</span>
                  <span className="font-mono text-sm tabular-nums">
                    ₹{pnlData.grossProfit?.toFixed(2) || '0.00'}
                  </span>
                </div>

                <div className="flex justify-between py-2 border-b border-dashed border-[#E5DFD7] text-[#5C5852]">
                  <span>Less: Daily Operating Expenses (Rent, Salary, Bills):</span>
                  <span className="font-mono font-bold text-[#B91C1C] tabular-nums">
                    -₹{pnlData.totalOperatingExpenses?.toFixed(2) || '0.00'}
                  </span>
                </div>

                <div className="flex justify-between py-3.5 rounded-xl bg-[#F5ECE2] border border-[#D4CCC0] px-4 font-bold text-sm mt-4 text-[#805025]">
                  <span>NET BUSINESS PROFIT:</span>
                  <span
                    className={`font-mono tabular-nums text-base ${
                      pnlData.netProfit >= 0 ? 'text-[#1E6F50]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {pnlData.netProfit >= 0 ? `+ ₹${pnlData.netProfit?.toFixed(2)}` : `- ₹${Math.abs(pnlData.netProfit || 0).toFixed(2)}`}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {!loading && reportTab === 'daybook' && daybookData && (
          <div className="bg-[#FFFFFF] rounded-2xl border border-[#E5DFD7] p-6 shadow-2xs space-y-4 max-w-4xl mx-auto">
            <h3 className="text-base font-bold text-[#222222] border-b border-[#E5DFD7] pb-3">
              Daily Cash & UPI Settlement Day Book ({daybookData.date})
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E5DFD7]">
                <div className="text-[#5C5852]">Total Cash Inward</div>
                <div className="text-xl font-bold font-mono text-[#222222] mt-1">
                  ₹{daybookData.cashTotal?.toFixed(2) || '0.00'}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E5DFD7]">
                <div className="text-[#5C5852]">Total UPI Inward</div>
                <div className="text-xl font-bold font-mono text-[#A66A35] mt-1">
                  ₹{daybookData.upiTotal?.toFixed(2) || '0.00'}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E5DFD7]">
                <div className="text-[#5C5852]">Total Bank/Card Inward</div>
                <div className="text-xl font-bold font-mono text-[#222222] mt-1">
                  ₹{daybookData.bankTotal?.toFixed(2) || '0.00'}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0]">
                <div className="text-[#1E6F50] font-semibold">Total Day Collections</div>
                <div className="text-xl font-bold font-mono text-[#1E6F50] mt-1">
                  ₹{daybookData.grandTotal?.toFixed(2) || '0.00'}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
