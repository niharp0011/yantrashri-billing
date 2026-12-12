'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { generateWhatsAppWebUrl, formatWhatsAppInvoiceMessage } from '@/lib/whatsapp/sender';
import { shareInvoicePdfOnWhatsApp } from '@/lib/whatsapp/shareInvoicePdf';
import { ThermalReceiptModal } from '../pos/ThermalReceiptModal';
import { ActionConfirmModal } from '@/components/common/ActionConfirmModal';
import { AppLoader } from '@/components/ui/AppLoader';
import { isAdminOrOwnerRole } from '@/lib/auth/roles';
import {
  FileText,
  Search,
  Printer,
  Download,
  MessageSquare,
  Mail,
  CheckCircle,
  XCircle,
  Clock,
  ArrowRight,
  Filter,
  DollarSign,
  History,
  X,
  ShieldCheck,
  Pencil,
  Trash2,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import { toast } from 'sonner';

export const InvoicesView: React.FC<{ profile: any; user: any }> = ({ profile, user }) => {
  const { t } = useLanguage();

  const [invoices, setInvoices] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [loading, setLoading] = useState(true);

  // Thermal modal
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [showThermalModal, setShowThermalModal] = useState(false);

  // Settle Balance Modal (Bug D)
  const [settleInvoice, setSettleInvoice] = useState<any | null>(null);
  const [settleAmount, setSettleAmount] = useState<number | ''>('');
  const [settleMode, setSettleMode] = useState('CASH');
  const [settleNotes, setSettleNotes] = useState('');
  const [isSettling, setIsSettling] = useState(false);

  // Payment History Modal (Bug D)
  const [historyInvoice, setHistoryInvoice] = useState<any | null>(null);

  // Role-Based Invoice Edit Modal (Step 1)
  const [editInvoice, setEditInvoice] = useState<any | null>(null);
  const [editForm, setEditForm] = useState({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    customerGstin: '',
    customerAddress: '',
    paymentMode: 'CASH',
    notes: '',
  });
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Admin-Only Invoice Delete (15-Day Recycle Bin)
  const [invoiceToDelete, setInvoiceToDelete] = useState<any | null>(null);
  const [isDeletingInvoice, setIsDeletingInvoice] = useState(false);
  const [invoiceToCancel, setInvoiceToCancel] = useState<any | null>(null);
  const [isCancellingInvoice, setIsCancellingInvoice] = useState(false);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);
  const [sharingWhatsAppId, setSharingWhatsAppId] = useState<string | null>(null);

  useEffect(() => {
    fetchInvoices();
  }, [search, filterType, filterStatus]);

  const fetchInvoices = async () => {
    setLoading(true);
    try {
      let url = `/api/invoices?limit=100`;
      if (search) url += `&search=${encodeURIComponent(search)}`;
      if (filterType !== 'ALL') url += `&type=${filterType}`;
      if (filterStatus !== 'ALL') url += `&status=${filterStatus}`;

      const res = await fetch(url);
      const data = await res.json();
      if (data.invoices) setInvoices(data.invoices);
    } catch {
      toast.error('Failed to load invoices');
    } finally {
      setLoading(false);
    }
  };

  // Convert Estimate to Tax Invoice
  const handleConvertEstimate = async (id: string) => {
    setConvertingId(id);
    try {
      const res = await fetch(`/api/invoices/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CONVERT_ESTIMATE' }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Conversion failed');

      toast.success(`Converted to Tax Invoice: ${data.newInvoiceNumber}`);
      fetchInvoices();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setConvertingId(null);
    }
  };

  // Cancel Invoice (Owner/Admin)
  const handleConfirmCancelInvoice = async () => {
    if (!invoiceToCancel) return;
    setIsCancellingInvoice(true);
    try {
      const res = await fetch(`/api/invoices/${invoiceToCancel.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CANCEL' }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cancel failed');

      toast.success(data.message || 'Invoice cancelled and stock restored');
      setInvoiceToCancel(null);
      fetchInvoices();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsCancellingInvoice(false);
    }
  };

  // Delete Invoice (Admin/Owner Only - Soft-Delete to 15-Day Recycle Bin)
  const handleConfirmDeleteInvoice = async () => {
    if (!invoiceToDelete) return;
    setIsDeletingInvoice(true);
    try {
      const res = await fetch(`/api/invoices/${invoiceToDelete.id}`, {
        method: 'DELETE',
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete invoice');

      toast.success(data.message || 'Invoice moved to 15-day Recycle Bin');
      setInvoiceToDelete(null);
      fetchInvoices();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsDeletingInvoice(false);
    }
  };

  // Settle Balance for Invoice (Bug D)
  const handleSettleBalanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleInvoice || !settleAmount || Number(settleAmount) <= 0) return;

    if (Number(settleAmount) > settleInvoice.balanceAmount) {
      toast.warning(`Settlement amount cannot exceed remaining balance (₹${settleInvoice.balanceAmount.toFixed(2)})`);
      return;
    }

    setIsSettling(true);
    try {
      const res = await fetch(`/api/invoices/${settleInvoice.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SETTLE_BALANCE',
          amount: Number(settleAmount),
          paymentMode: settleMode,
          notes: settleNotes || 'Invoice Balance Settlement',
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to settle balance');

      toast.success(data.message || 'Payment recorded and balance updated');
      setSettleInvoice(null);
      setSettleAmount('');
      setSettleNotes('');
      fetchInvoices();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSettling(false);
    }
  };

  // Submit Invoice Edit (Step 1)
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editInvoice) return;
    setIsSavingEdit(true);
    try {
      const res = await fetch(`/api/invoices/${editInvoice.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'EDIT_INVOICE',
          ...editForm,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update invoice');

      toast.success(data.message || 'Invoice updated successfully');
      setEditInvoice(null);
      fetchInvoices();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSavingEdit(false);
    }
  };

  // 1-Click Send Email
  const handleSendEmail = async (inv: any) => {
    if (!inv.customerEmail) {
      const email = prompt('Enter recipient customer email address:');
      if (!email) return;
      inv.customerEmail = email;
    }

    setSendingEmailId(inv.id);
    try {
      toast.loading(`Sending A4 PDF invoice to ${inv.customerEmail}...`);
      const res = await fetch(`/api/invoices/${inv.id}/email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientEmail: inv.customerEmail }),
      });

      const data = await res.json();
      toast.dismiss();
      if (!res.ok) throw new Error(data.error || 'Failed to send email');

      toast.success(`PDF Invoice successfully delivered to ${inv.customerEmail}`);
    } catch (err: any) {
      toast.dismiss();
      toast.error(err.message);
    } finally {
      setSendingEmailId(null);
    }
  };

  // 1-Click WhatsApp + Real PDF Delivery
  const handleSendWhatsApp = async (inv: any) => {
    if (!inv.customerPhone) {
      toast.error('Customer phone number not available for WhatsApp');
      return;
    }

    setSharingWhatsAppId(inv.id);
    try {
      const businessAddress = [
        profile?.address,
        [profile?.city, profile?.pincode].filter(Boolean).join(' - '),
      ]
        .filter(Boolean)
        .join(', ');

      const text = formatWhatsAppInvoiceMessage({
        customerName: inv.customerName,
        customerPhone: inv.customerPhone,
        invoiceNumber: inv.invoiceNumber,
        invoiceType: inv.invoiceType,
        date: new Date(inv.date).toLocaleDateString('en-IN'),
        subTotal: inv.subTotal,
        taxTotal: inv.taxTotal,
        extraCharges: inv.extraCharges,
        discountTotal: inv.discountTotal,
        grandTotal: inv.grandTotal,
        paidAmount: inv.paidAmount,
        balanceAmount: inv.balanceAmount,
        businessName: profile?.name || profile?.businessName || '',
        businessAddress,
        businessPhone: profile?.phone || '',
        businessEmail: profile?.email || '',
        businessGstin: profile?.gstin || '',
        items: (inv.items || []).map((i: any) => ({
          name: i.productName || 'Item',
          qty: i.quantity || 1,
          total: i.totalAmount || 0,
        })),
      });

      const url = generateWhatsAppWebUrl(inv.customerPhone, text);
      await shareInvoicePdfOnWhatsApp({
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        whatsAppText: text,
        whatsAppUrl: url,
      });
    } finally {
      setSharingWhatsAppId(null);
    }
  };

  // Parse payment history entries cleanly
  const getInvoicePaymentHistory = (inv: any): any[] => {
    if (!inv) return [];
    try {
      if (inv.paymentHistory) {
        const parsed = JSON.parse(inv.paymentHistory);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}

    // Fallback initial entry if no explicit history exists
    if (inv.paidAmount > 0) {
      return [
        {
          id: 'initial',
          amount: inv.paidAmount,
          paymentMode: inv.paymentMode || 'CASH',
          date: inv.date,
          referenceNumber: `INV-${inv.invoiceNumber}`,
          remainingBalance: inv.balanceAmount,
          notes: 'Initial Checkout',
        },
      ];
    }
    return [];
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#FAF8F5] text-[#222222]">
      {/* Header Bar */}
      <div className="p-4 bg-[#FFFFFF] border-b border-[#E5DFD7] flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <div>
          <h2 className="text-base font-bold text-[#222222] flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#A66A35]" />
            <span>{t('navInvoices')}</span>
          </h2>
          <p className="text-xs text-[#5C5852] mt-0.5">{t('salesSubtitle')}</p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/pos"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs shadow-2xs active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Sale (F2)</span>
          </Link>
        </div>
      </div>

      {/* Tabs & Filters Navigation Bar */}
      <div className="px-4 py-2 bg-[#FAF8F5] border-b border-[#E5DFD7] flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterType('ALL')}
            className={`px-3 py-1.5 rounded-lg font-semibold text-xs transition-all cursor-pointer ${
              filterType === 'ALL'
                ? 'bg-[#A66A35] text-white shadow-2xs'
                : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222]'
            }`}
          >
            All Sales & Bills
          </button>
          <button
            type="button"
            onClick={() => setFilterType('B2C')}
            className={`px-3 py-1.5 rounded-lg font-semibold text-xs transition-all cursor-pointer ${
              filterType === 'B2C'
                ? 'bg-[#A66A35] text-white shadow-2xs'
                : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222]'
            }`}
          >
            B2C Retail
          </button>
          <button
            type="button"
            onClick={() => setFilterType('B2B')}
            className={`px-3 py-1.5 rounded-lg font-semibold text-xs transition-all cursor-pointer ${
              filterType === 'B2B'
                ? 'bg-[#A66A35] text-white shadow-2xs'
                : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222]'
            }`}
          >
            B2B GST Invoices
          </button>
          <button
            type="button"
            onClick={() => setFilterType('ESTIMATE')}
            className={`px-3 py-1.5 rounded-lg font-semibold text-xs transition-all cursor-pointer ${
              filterType === 'ESTIMATE'
                ? 'bg-[#A66A35] text-white shadow-2xs'
                : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222]'
            }`}
          >
            Estimates & Quotations
          </button>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="bg-[#FFFFFF] border border-[#D4CCC0] rounded-lg px-2.5 py-1 text-[#222222] font-medium text-xs focus:outline-hidden focus:border-[#A66A35] cursor-pointer"
          >
            <option value="ALL">All Payment Status</option>
            <option value="PAID">Paid</option>
            <option value="PARTIAL">Partial</option>
            <option value="UNPAID">Unpaid</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Search Input Bar */}
      <div className="p-3 bg-[#F2EEE8]/60 border-b border-[#E5DFD7] flex items-center gap-3 text-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-[#8A8278] absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by invoice number, customer name, GSTIN..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#D4CCC0] bg-[#FFFFFF] text-xs font-medium text-[#222222] placeholder:text-[#8A8278] focus:outline-hidden focus:border-[#A66A35]"
          />
        </div>
      </div>

      {/* Invoices List / Table Container */}
      <div className="flex-1 overflow-y-auto p-3 md:p-4">
        {/* Desktop & Tablet Horizontally-Scrollable Table (md: and above) */}
        <div className="hidden md:block bg-[#FFFFFF] border border-[#E5DFD7] rounded-xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse max-lg:min-w-[780px]">
              <thead className="bg-[#F2EEE8] text-[#5C5852] uppercase text-[10px] font-bold sticky top-0 z-10 border-b border-[#E5DFD7] tracking-wider">
              <tr>
                <th className="py-2.5 px-4">Invoice No</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-2 text-center">Type</th>
                <th className="py-2.5 px-3 text-right">Taxable (₹)</th>
                <th className="py-2.5 px-3 text-right">GST (₹)</th>
                <th className="py-2.5 px-3 text-right">Total (₹)</th>
                <th className="py-2.5 px-2 text-center">Mode</th>
                <th className="py-2.5 px-2 text-center">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DFD7]">
              {loading ? (
                <tr>
                  <td colSpan={10} className="p-0">
                    <AppLoader size="lg" label="Loading invoices..." />
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-[#5C5852]">
                    No invoice records found.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => {
                  const isEstimate = inv.invoiceType === 'ESTIMATE';
                  const isCancelled = inv.status === 'CANCELLED';
                  const hasBalance = inv.balanceAmount > 0;

                  // Step 1: Role-based edit limit calculation & Cashier edit toggle
                  const maxEditMinutes = profile?.invoiceEditWindowMinutes ?? 10;
                  const elapsedMinutes = (Date.now() - new Date(inv.createdAt).getTime()) / (1000 * 60);
                  const isOwnerOrAdmin = isAdminOrOwnerRole(user?.role);
                  const cashierAllowed = profile?.allowCashierInvoiceEdit !== false;
                  const canEdit = !isCancelled && (isOwnerOrAdmin || (cashierAllowed && elapsedMinutes <= maxEditMinutes));
                  const remainingMinutes = Math.max(0, Math.ceil(maxEditMinutes - elapsedMinutes));

                  return (
                    <tr key={inv.id} className="hover:bg-[#FAF8F5] transition-colors">
                      <td className="py-2.5 px-4 font-mono font-bold text-[#A66A35]">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-2.5 px-3 text-[#5C5852]">
                        {new Date(inv.date).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-[#222222] leading-tight">{inv.customerName}</div>
                        {inv.customerPhone && <div className="text-[10px] text-[#5C5852] font-mono">{inv.customerPhone}</div>}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <span className={`px-2 py-0.5 rounded-sm text-[10px] font-bold border ${
                          isEstimate
                            ? 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                            : inv.invoiceType === 'B2B'
                            ? 'bg-[#F5ECE2] text-[#805025] border-[#E5DFD7]'
                            : 'bg-[#F2EEE8] text-[#5C5852] border-[#E5DFD7]'
                        }`}>
                          {inv.invoiceType}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5C5852]">
                        ₹{(inv.subTotal - inv.discountTotal).toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5C5852]">
                        ₹{inv.taxTotal.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        <div className="font-bold text-[#222222]">
                          ₹{inv.grandTotal.toFixed(2)}
                        </div>
                        {/* Bug D: Outstanding balance display */}
                        {hasBalance && (
                          <div className="text-[10px] font-bold text-[#B45309]">
                            Bal: ₹{inv.balanceAmount.toFixed(2)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-center text-[10px] font-mono text-[#5C5852]">
                        {inv.paymentMode}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          isCancelled
                            ? 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]'
                            : inv.status === 'PAID'
                            ? 'bg-[#ECFDF5] text-[#1E6F50] border-[#A7F3D0]'
                            : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                        }`}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {/* Bug D: Settle Udhaar Button */}
                          {hasBalance && !isCancelled && !isEstimate && (
                            <button
                              type="button"
                              onClick={() => {
                                setSettleInvoice(inv);
                                setSettleAmount(inv.balanceAmount);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] font-bold text-[10px] transition-colors cursor-pointer"
                              title="Settle Pending Balance"
                            >
                              <DollarSign className="w-3 h-3" />
                              <span>Settle</span>
                            </button>
                          )}

                          {/* Bug D: Payment History Timeline Button */}
                          <button
                            type="button"
                            onClick={() => setHistoryInvoice(inv)}
                            className="p-1.5 rounded-md text-[#5C5852] hover:text-[#A66A35] hover:bg-[#F5ECE2] transition-colors cursor-pointer"
                            title="View Payment History Timeline"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>

                          {/* 1-Click Convert Estimate Button */}
                          {isEstimate && (
                            <button
                              type="button"
                              disabled={convertingId === inv.id}
                              onClick={() => handleConvertEstimate(inv.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-[10px] shadow-2xs transition-colors disabled:opacity-50 cursor-pointer"
                              title="1-Click Convert to Final Tax Invoice"
                            >
                              {convertingId === inv.id ? <AppLoader size="sm" onDark /> : <ArrowRight className="w-3 h-3" />}
                              <span>{convertingId === inv.id ? 'Converting...' : 'Convert'}</span>
                            </button>
                          )}

                          {/* Thermal Print */}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedInvoice(inv);
                              setShowThermalModal(true);
                            }}
                            className="p-1.5 rounded-md text-[#5C5852] hover:text-[#222222] hover:bg-[#F2EEE8] transition-colors cursor-pointer"
                            title="Thermal Print"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>

                          {/* A4 PDF Download */}
                          <a
                            href={`/api/invoices/${inv.id}/pdf`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-md text-[#5C5852] hover:text-[#A66A35] hover:bg-[#F5ECE2] transition-colors"
                            title="Download A4 PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>

                          {/* WhatsApp Resend */}
                          <button
                            type="button"
                            disabled={sharingWhatsAppId === inv.id}
                            onClick={() => handleSendWhatsApp(inv)}
                            className="p-1.5 rounded-md text-[#5C5852] hover:text-[#1E6F50] hover:bg-[#ECFDF5] transition-colors disabled:opacity-50 inline-flex items-center justify-center cursor-pointer"
                            title="Send WhatsApp"
                          >
                            {sharingWhatsAppId === inv.id ? <AppLoader size="sm" /> : <MessageSquare className="w-3.5 h-3.5" />}
                          </button>

                          {/* Edit Invoice Button with Role-Based Window Limit & Permission Toggle */}
                          {!isCancelled && (
                            canEdit ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditInvoice(inv);
                                  setEditForm({
                                    customerName: inv.customerName || '',
                                    customerPhone: inv.customerPhone || '',
                                    customerEmail: inv.customerEmail || '',
                                    customerGstin: inv.customerGstin || '',
                                    customerAddress: inv.customerAddress || '',
                                    paymentMode: inv.paymentMode || 'CASH',
                                    notes: inv.notes || '',
                                  });
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[#5C5852] hover:text-[#A66A35] hover:bg-[#F5ECE2] border border-[#E5DFD7] text-[10px] font-semibold transition-colors cursor-pointer"
                                title={isOwnerOrAdmin ? 'Edit Invoice (Admin Unrestricted)' : `Edit Invoice (${remainingMinutes}m remaining)`}
                              >
                                <Pencil className="w-3 h-3 text-[#A66A35]" />
                                <span>{isOwnerOrAdmin ? 'Edit' : `Edit (${remainingMinutes}m)`}</span>
                              </button>
                            ) : (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[#8A8278] bg-[#F2EEE8] border border-[#E5DFD7] text-[10px] font-medium opacity-60 cursor-not-allowed"
                                title={!cashierAllowed ? 'Invoice editing disabled for cashiers by Administrator' : `Edit window expired (Max ${maxEditMinutes}m)`}
                              >
                                <Pencil className="w-3 h-3 text-[#8A8278]" />
                                <span>{!cashierAllowed ? 'Disabled' : 'Locked'}</span>
                              </span>
                            )
                          )}

                          {/* Email Resend */}
                          <button
                            type="button"
                            disabled={sendingEmailId === inv.id}
                            onClick={() => handleSendEmail(inv)}
                            className="p-1.5 rounded-md text-[#5C5852] hover:text-[#A66A35] hover:bg-[#F5ECE2] transition-colors disabled:opacity-50 inline-flex items-center justify-center cursor-pointer"
                            title="Send Email PDF"
                          >
                            {sendingEmailId === inv.id ? <AppLoader size="sm" /> : <Mail className="w-3.5 h-3.5" />}
                          </button>

                          {/* Cancel Invoice (Owner/Admin) */}
                          {!isCancelled && isOwnerOrAdmin && (
                            <button
                              type="button"
                              onClick={() => setInvoiceToCancel(inv)}
                              className="p-1.5 rounded-md text-[#5C5852] hover:text-[#B91C1C] hover:bg-[#FEE2E2] transition-colors cursor-pointer"
                              title="Cancel Invoice"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Delete Invoice (Admin/Owner Only - 15-Day Recycle Bin) */}
                          {isOwnerOrAdmin && (
                            <button
                              type="button"
                              onClick={() => setInvoiceToDelete(inv)}
                              className="p-1.5 rounded-md text-[#5C5852] hover:text-[#B91C1C] hover:bg-[#FEE2E2] transition-colors cursor-pointer"
                              title="Delete Invoice (Move to 15-Day Recycle Bin)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          </div>
        </div>

        {/* Mobile Summary Cards (< md) */}
        <div className="md:hidden space-y-3">
          {loading ? (
            <AppLoader size="lg" label="Loading invoices..." />
          ) : invoices.length === 0 ? (
            <div className="py-12 text-center text-[#5C5852] text-xs">No invoice records found.</div>
          ) : (
            invoices.map((inv) => {
              const isEstimate = inv.invoiceType === 'ESTIMATE';
              const isCancelled = inv.status === 'CANCELLED';
              const hasBalance = inv.balanceAmount > 0;

              return (
                <div key={inv.id} className="bg-[#FFFFFF] border border-[#E5DFD7] rounded-xl p-3.5 shadow-2xs space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-xs text-[#A66A35]">{inv.invoiceNumber}</span>
                      <div className="text-[11px] text-[#5C5852]">{new Date(inv.date).toLocaleDateString('en-IN')}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-sm text-[10px] font-bold border ${
                        isEstimate
                          ? 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                          : inv.invoiceType === 'B2B'
                          ? 'bg-[#F5ECE2] text-[#805025] border-[#E5DFD7]'
                          : 'bg-[#F2EEE8] text-[#5C5852] border-[#E5DFD7]'
                      }`}>
                        {inv.invoiceType}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        isCancelled
                          ? 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]'
                          : inv.status === 'PAID'
                          ? 'bg-[#ECFDF5] text-[#1E6F50] border-[#A7F3D0]'
                          : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                      }`}>
                        {inv.status}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-2 border-t border-[#E5DFD7]/60">
                    <div>
                      <div className="font-semibold text-[#222222]">{inv.customerName}</div>
                      {inv.customerPhone && <div className="text-[10px] text-[#5C5852] font-mono">{inv.customerPhone}</div>}
                    </div>
                    <div className="text-right">
                      <div className="font-bold font-mono text-sm text-[#222222]">₹{inv.grandTotal.toFixed(2)}</div>
                      {hasBalance && (
                        <div className="text-[10px] font-bold text-[#B45309]">
                          Bal: ₹{inv.balanceAmount.toFixed(2)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Mobile Actions Bar */}
                  <div className="flex items-center justify-between pt-2 border-t border-[#E5DFD7]/60 text-xs">
                    <span className="text-[10px] font-mono text-[#5C5852] uppercase bg-[#FAF8F5] px-2 py-0.5 rounded border border-[#E5DFD7]">
                      {inv.paymentMode}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {hasBalance && !isCancelled && !isEstimate && (
                        <button
                          type="button"
                          onClick={() => {
                            setSettleInvoice(inv);
                            setSettleAmount(inv.balanceAmount);
                          }}
                          className="px-2 py-1 rounded bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] font-bold text-[10px]"
                        >
                          Settle
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedInvoice(inv);
                          setShowThermalModal(true);
                        }}
                        className="p-1.5 rounded-md text-[#5C5852] hover:bg-[#F2EEE8]"
                        title="Thermal Print"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      <a
                        href={`/api/invoices/${inv.id}/pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-md text-[#5C5852] hover:bg-[#F5ECE2]"
                        title="Download A4 PDF"
                      >
                        <Download className="w-4 h-4 text-[#805025]" />
                      </a>
                      <button
                        type="button"
                        disabled={sharingWhatsAppId === inv.id}
                        onClick={() => handleSendWhatsApp(inv)}
                        className="p-1.5 rounded-md text-[#5C5852] hover:bg-[#ECFDF5] disabled:opacity-50 inline-flex items-center justify-center"
                        title="Send WhatsApp"
                      >
                        {sharingWhatsAppId === inv.id ? <AppLoader size="sm" /> : <MessageSquare className="w-4 h-4 text-[#1E6F50]" />}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* SETTLE INVOICE BALANCE MODAL (Bug D) */}
      {settleInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5DFD7]">
              <h3 className="font-bold text-sm text-[#222222] flex items-center gap-1.5">
                <DollarSign className="w-4 h-4 text-[#A66A35]" />
                <span>Settle Invoice Balance</span>
              </h3>
              <button
                type="button"
                onClick={() => setSettleInvoice(null)}
                className="text-[#5C5852] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-[#FAF8F5] border border-[#E5DFD7] rounded-lg space-y-1">
              <div className="font-bold text-[#222222]">{settleInvoice.invoiceNumber} — {settleInvoice.customerName}</div>
              <div className="flex justify-between text-[11px] text-[#5C5852]">
                <span>Outstanding Balance:</span>
                <span className="font-mono font-bold text-[#B45309]">₹{settleInvoice.balanceAmount.toFixed(2)}</span>
              </div>
            </div>

            <form onSubmit={handleSettleBalanceSubmit} className="space-y-3">
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Settlement Amount (₹) *</label>
                <input
                  type="number"
                  required
                  autoFocus
                  max={settleInvoice.balanceAmount}
                  value={settleAmount}
                  onChange={(e) => {
                    const val = e.target.value === '' ? '' : Number(e.target.value);
                    if (val !== '' && val > settleInvoice.balanceAmount) {
                      setSettleAmount(settleInvoice.balanceAmount);
                      toast.warning(`Cannot exceed outstanding balance (₹${settleInvoice.balanceAmount.toFixed(2)})`);
                    } else {
                      setSettleAmount(val);
                    }
                  }}
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 font-mono text-base font-bold text-[#A66A35] bg-[#FFFFFF] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              {settleAmount !== '' && Number(settleAmount) > 0 && (
                <div className="p-2.5 bg-[#FAF8F5] border border-[#E5DFD7] rounded-lg space-y-1 text-[11px]">
                  <div className="flex justify-between text-[#5C5852]">
                    <span>Payment Covered:</span>
                    <span className="font-mono font-bold text-[#1E6F50]">₹{Number(settleAmount).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-[#5C5852]">
                    <span>Remaining Balance:</span>
                    <span className="font-mono font-bold text-[#B45309]">
                      ₹{Math.max(0, settleInvoice.balanceAmount - Number(settleAmount)).toFixed(2)}
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-[#222222] mb-1">Payment Mode</label>
                <select
                  value={settleMode}
                  onChange={(e) => setSettleMode(e.target.value)}
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI / GPay / PhonePe</option>
                  <option value="BANK">Bank Transfer (NEFT/RTGS/IMPS)</option>
                  <option value="CHEQUE">Cheque</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#222222] mb-1">Notes / Ref No.</label>
                <input
                  type="text"
                  value={settleNotes}
                  onChange={(e) => setSettleNotes(e.target.value)}
                  placeholder="e.g. Received via Cash / UTR"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5DFD7]">
                <button
                  type="button"
                  onClick={() => setSettleInvoice(null)}
                  className="px-3 py-1.5 border border-[#D4CCC0] rounded-md text-[#5C5852] hover:bg-[#F2EEE8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSettling}
                  className="px-4 py-1.5 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-md shadow-2xs disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isSettling && <AppLoader size="sm" onDark />}
                  <span>{isSettling ? 'Settling...' : 'Confirm Payment'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PAYMENT HISTORY TIMELINE MODAL (Bug D) */}
      {historyInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5DFD7]">
              <div>
                <h3 className="font-bold text-sm text-[#222222] flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[#A66A35]" />
                  <span>Payment History & Audit</span>
                </h3>
                <p className="text-[11px] text-[#5C5852] font-mono mt-0.5">
                  Invoice {historyInvoice.invoiceNumber} • {historyInvoice.customerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryInvoice(null)}
                className="text-[#5C5852] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-[#FAF8F5] border border-[#E5DFD7] rounded-lg flex justify-between items-center text-xs">
              <div>
                <span className="text-[#5C5852]">Total Bill:</span>{' '}
                <strong className="font-mono text-[#222222]">₹{historyInvoice.grandTotal.toFixed(2)}</strong>
              </div>
              <div>
                <span className="text-[#5C5852]">Paid:</span>{' '}
                <strong className="font-mono text-[#1E6F50]">₹{historyInvoice.paidAmount.toFixed(2)}</strong>
              </div>
              <div>
                <span className="text-[#5C5852]">Balance:</span>{' '}
                <strong className="font-mono text-[#B45309]">₹{historyInvoice.balanceAmount.toFixed(2)}</strong>
              </div>
            </div>

            {/* Timeline of chronological payment events */}
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {getInvoicePaymentHistory(historyInvoice).length === 0 ? (
                <div className="py-8 text-center text-[#5C5852]">
                  No payment records registered for this invoice yet.
                </div>
              ) : (
                getInvoicePaymentHistory(historyInvoice).map((entry, idx) => (
                  <div
                    key={entry.id || idx}
                    className="p-3 rounded-lg border border-[#E5DFD7] bg-[#FFFFFF] hover:border-[#D4CCC0] transition-colors relative pl-4 border-l-4 border-l-[#A66A35]"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="font-bold text-[#222222] text-xs">
                          Payment Entry #{idx + 1}
                        </span>
                        <div className="text-[10px] text-[#5C5852] flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3 text-[#8A8278]" />
                          <span>{new Date(entry.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="font-bold font-mono text-sm text-[#1E6F50]">
                          +₹{Number(entry.amount).toFixed(2)}
                        </span>
                        <div className="text-[10px] font-mono text-[#5C5852]">
                          via {entry.paymentMode}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 pt-2 border-t border-[#F2EEE8] flex justify-between text-[11px] text-[#5C5852]">
                      <span className="truncate max-w-[200px]">
                        Ref: {entry.referenceNumber || 'N/A'} {entry.notes ? `• ${entry.notes}` : ''}
                      </span>
                      <span className="font-mono text-[10px] font-semibold text-[#805025]">
                        Remaining: ₹{Number(entry.remainingBalance ?? 0).toFixed(2)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-[#E5DFD7]">
              <button
                type="button"
                onClick={() => setHistoryInvoice(null)}
                className="px-4 py-1.5 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-md shadow-2xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT INVOICE MODAL (Step 1) */}
      {editInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5DFD7]">
              <div>
                <h3 className="font-bold text-sm text-[#222222] flex items-center gap-1.5">
                  <Pencil className="w-4 h-4 text-[#A66A35]" />
                  <span>Edit Invoice {editInvoice.invoiceNumber}</span>
                </h3>
                <p className="text-[11px] text-[#5C5852] mt-0.5">
                  Update customer information, payment mode, or internal notes
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditInvoice(null)}
                className="text-[#5C5852] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Customer Name *</label>
                  <input
                    type="text"
                    required
                    value={editForm.customerName}
                    onChange={(e) => setEditForm({ ...editForm, customerName: e.target.value })}
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Mobile Phone</label>
                  <input
                    type="text"
                    value={editForm.customerPhone}
                    onChange={(e) => setEditForm({ ...editForm, customerPhone: e.target.value })}
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Email Address</label>
                  <input
                    type="email"
                    value={editForm.customerEmail}
                    onChange={(e) => setEditForm({ ...editForm, customerEmail: e.target.value })}
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">GSTIN (Optional)</label>
                  <input
                    type="text"
                    maxLength={15}
                    value={editForm.customerGstin}
                    onChange={(e) => setEditForm({ ...editForm, customerGstin: e.target.value.toUpperCase() })}
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#222222] mb-1">Billing Address</label>
                <input
                  type="text"
                  value={editForm.customerAddress}
                  onChange={(e) => setEditForm({ ...editForm, customerAddress: e.target.value })}
                  placeholder="Street, City, State"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#222222] mb-1">Payment Mode</label>
                <select
                  value={editForm.paymentMode}
                  onChange={(e) => setEditForm({ ...editForm, paymentMode: e.target.value })}
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden cursor-pointer"
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">Credit/Debit Card</option>
                  <option value="CREDIT">Customer Credit</option>
                  <option value="BANK">Bank Transfer</option>
                  <option value="SPLIT">Split Payment</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#222222] mb-1">Notes / Remarks</label>
                <textarea
                  rows={2}
                  value={editForm.notes}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  placeholder="Add any internal reference or notes..."
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              <div className="flex justify-between items-center pt-3 border-t border-[#E5DFD7]">
                <div className="text-[10px] text-[#5C5852]">
                  Bill Total: <strong className="font-mono text-[#222222]">₹{editInvoice.grandTotal.toFixed(2)}</strong>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditInvoice(null)}
                    className="px-3.5 py-1.5 border border-[#D4CCC0] rounded-lg text-[#5C5852] hover:bg-[#F2EEE8] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingEdit}
                    className="px-4 py-1.5 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-lg shadow-2xs transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {isSavingEdit && <AppLoader size="sm" onDark />}
                    <span>{isSavingEdit ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Thermal Receipt Print Modal */}
      {showThermalModal && selectedInvoice && (
        <ThermalReceiptModal
          invoice={selectedInvoice}
          profile={profile}
          onClose={() => setShowThermalModal(false)}
        />
      )}

      {/* Delete Invoice Confirmation Modal (Admin Only - 15-Day Recycle Bin) */}
      <ActionConfirmModal
        isOpen={!!invoiceToDelete}
        onClose={() => setInvoiceToDelete(null)}
        onConfirm={handleConfirmDeleteInvoice}
        isLoading={isDeletingInvoice}
        title="Delete Invoice?"
        subtitle="Moves bill to 15-day Recycle Bin"
        message={
          <>
            Are you sure you want to delete invoice <strong className="text-[#222222]">{invoiceToDelete?.invoiceNumber}</strong> ({invoiceToDelete?.customerName})? Any non-cancelled stock will be restored and customer Khata balance reverted.
          </>
        }
        infoCallout={
          <>
            ℹ️ As an Administrator, you can view and <strong>Restore</strong> this invoice from the <strong>15-Day Recycle Bin</strong> in Settings within 15 days before automatic permanent removal.
          </>
        }
        confirmLabel={isDeletingInvoice ? 'Deleting...' : 'Move to Recycle Bin'}
        variant="danger"
        iconType="trash"
      />

      {/* Cancel Invoice Confirmation Modal (Admin/Owner) */}
      <ActionConfirmModal
        isOpen={!!invoiceToCancel}
        onClose={() => setInvoiceToCancel(null)}
        onConfirm={handleConfirmCancelInvoice}
        isLoading={isCancellingInvoice}
        title="Cancel Invoice?"
        subtitle="Restores product inventory and reverts customer balance"
        message={
          <>
            Are you sure you want to cancel invoice <strong className="text-[#222222]">{invoiceToCancel?.invoiceNumber}</strong> ({invoiceToCancel?.customerName})?
          </>
        }
        infoCallout={
          <>
            ℹ️ Inventory for all invoiced items will be restored immediately, and any pending credit/balance due on the customer ledger will be adjusted.
          </>
        }
        confirmLabel={isCancellingInvoice ? 'Cancelling...' : 'Confirm Cancellation'}
        variant="warning"
        iconType="alert"
      />
    </div>
  );
};
