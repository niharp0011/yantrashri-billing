'use client';

import React, { useState, useEffect } from 'react';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { generateWhatsAppWebUrl } from '@/lib/whatsapp/sender';
import { AppLoader } from '@/components/ui/AppLoader';
import {
  Users,
  Truck,
  Plus,
  Search,
  MessageSquare,
  DollarSign,
  AlertTriangle,
  FileText,
  X,
  CreditCard,
  Building,
  History,
  Printer,
  Clock,
  CheckCircle2,
  Receipt,
  Download,
  Calendar,
  Filter,
  ArrowUpRight,
  ArrowDownLeft,
} from 'lucide-react';
import { toast } from 'sonner';

export const KhataView: React.FC<{ profile: any }> = ({ profile }) => {
  const { t, language } = useLanguage();

  const [activeTab, setActiveTab] = useState<'customers' | 'suppliers'>('customers');
  const [customers, setCustomers] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Helper for current datetime-local input string
  const getNowDateTimeLocal = () => {
    const now = new Date();
    const offset = now.getTimezoneOffset();
    const local = new Date(now.getTime() - offset * 60000);
    return local.toISOString().slice(0, 16);
  };

  // Helper for formatting date and time
  const formatDateTime = (dateStr: string) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return '—';
    }
  };

  // Transaction Modal (DR / CR)
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedParty, setSelectedParty] = useState<any | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<number | ''>('');
  const [entryType, setEntryType] = useState<'CR' | 'DR'>('CR');
  const [paymentMode, setPaymentMode] = useState('CASH');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [paymentReferenceNumber, setPaymentReferenceNumber] = useState('');
  const [transactionDateTime, setTransactionDateTime] = useState('');

  // Add Party Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({
    name: '',
    phone: '',
    email: '',
    gstin: '',
    address: '',
    city: '',
    creditLimit: 50000,
    openingBalance: 0,
  });

  // Transaction History Modal & Filter
  const [historyParty, setHistoryParty] = useState<any | null>(null);
  const [historyLedger, setHistoryLedger] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);
  const [isAddingParty, setIsAddingParty] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'DR' | 'CR'>('ALL');

  // Customer Ledger Statement Modal & Filter
  const [statementParty, setStatementParty] = useState<any | null>(null);
  const [statementLedger, setStatementLedger] = useState<any[]>([]);
  const [statementFilter, setStatementFilter] = useState<'ALL' | 'DR' | 'CR'>('ALL');

  useEffect(() => {
    fetchParties();
  }, [activeTab]);

  const fetchParties = async () => {
    setLoading(true);
    try {
      if (activeTab === 'customers') {
        const res = await fetch('/api/customers');
        const data = await res.json();
        if (data.customers) setCustomers(data.customers);
      } else {
        const res = await fetch('/api/suppliers');
        const data = await res.json();
        if (data.suppliers) setSuppliers(data.suppliers);
      }
    } catch {
      toast.error('Failed to load parties');
    } finally {
      setLoading(false);
    }
  };

  const openPartyHistory = async (party: any) => {
    setHistoryParty(party);
    setHistoryFilter('ALL');
    setLoadingHistory(true);
    try {
      const url = activeTab === 'customers' ? `/api/customers/${party.id}` : `/api/suppliers/${party.id}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.ledgerEntries) {
        setHistoryLedger(data.ledgerEntries);
      } else {
        setHistoryLedger([]);
      }
    } catch {
      toast.error('Failed to load transaction history');
      setHistoryLedger([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const openCustomerStatement = async (party: any) => {
    setStatementParty(party);
    setStatementFilter('ALL');
    try {
      const url = activeTab === 'customers' ? `/api/customers/${party.id}` : `/api/suppliers/${party.id}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.ledgerEntries) {
        setStatementLedger(data.ledgerEntries);
      } else {
        setStatementLedger([]);
      }
    } catch {
      toast.error('Failed to load statement ledger');
      setStatementLedger([]);
    }
  };

  const openRecordModal = (party: any, initialType: 'CR' | 'DR') => {
    setSelectedParty(party);
    setEntryType(initialType);
    setPaymentAmount(initialType === 'CR' && party.currentBalance > 0 ? party.currentBalance : '');
    setPaymentMode('CASH');
    setPaymentNotes('');
    setPaymentReferenceNumber('');
    setTransactionDateTime(getNowDateTimeLocal());
    setShowPaymentModal(true);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedParty || !paymentAmount || Number(paymentAmount) <= 0) return;
    setIsRecordingPayment(true);

    try {
      const res = await fetch('/api/khata/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partyType: activeTab === 'customers' ? 'CUSTOMER' : 'SUPPLIER',
          partyId: selectedParty.id,
          amount: Number(paymentAmount),
          entryType,
          paymentMode,
          direction: entryType === 'DR' ? 'OUT' : 'IN',
          referenceNumber: paymentReferenceNumber,
          notes: paymentNotes,
          transactionDateTime: transactionDateTime ? new Date(transactionDateTime).toISOString() : new Date().toISOString(),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Payment failed');

      toast.success(data.message || 'Transaction recorded successfully');
      setShowPaymentModal(false);
      setPaymentAmount('');
      setPaymentNotes('');
      setPaymentReferenceNumber('');
      fetchParties();

      // Refresh history if active
      if (historyParty && historyParty.id === selectedParty.id) {
        openPartyHistory(selectedParty);
      }
      if (statementParty && statementParty.id === selectedParty.id) {
        openCustomerStatement(selectedParty);
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsRecordingPayment(false);
    }
  };

  const handleAddParty = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAddingParty(true);
    try {
      const url = activeTab === 'customers' ? '/api/customers' : '/api/suppliers';
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(addForm),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add party');

      toast.success('Party added successfully');
      setShowAddModal(false);
      setAddForm({
        name: '',
        phone: '',
        email: '',
        gstin: '',
        address: '',
        city: '',
        creditLimit: 50000,
        openingBalance: 0,
      });
      fetchParties();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsAddingParty(false);
    }
  };

  // WhatsApp Reminder Generator
  const sendWhatsAppReminder = (party: any) => {
    if (!party.phone) {
      toast.error('No phone number recorded for this party');
      return;
    }

    const isDue = party.currentBalance > 0;
    const isAdvance = party.currentBalance < 0;
    const absBal = Math.abs(party.currentBalance).toFixed(2);

    const upiLink = isDue && profile?.upiId
      ? `upi://pay?pa=${profile.upiId}&pn=${encodeURIComponent(profile.upiPayeeName || profile.name)}&am=${party.currentBalance.toFixed(2)}&cu=INR`
      : '';

    let text = '';
    if (isDue) {
      if (language === 'hi') {
        text = `नमस्ते ${party.name} जी,\n\n${profile?.name || 'यंत्रश्री'} से आपका विनम्र भुगतान अनुस्मारक (Payment Reminder):\n\n💰 *कुल बकाया राशि:* ₹${absBal}\n\n${upiLink ? `📲 *UPI से तुरंत भुगतान करें:* ${upiLink}\n\n` : ''}कृपया जल्द से जल्द बकाया राशि का भुगतान करने की कृपा करें।\nधन्यवाद!`;
      } else if (language === 'gu') {
        text = `નમસ્તે ${party.name} ભાઈ,\n\n${profile?.name || 'યંત્રશ્રી'} તરફથી તમારી બાકી રકમનું સ્મરણપત્ર:\n\n💰 *કુલ બાકી રકમ:* ₹${absBal}\n\n${upiLink ? `📲 *UPI દ્વારા ચુકવણી કરો:* ${upiLink}\n\n` : ''}મહેરબાની કરી વહેલી તકે હિસાબ પૂર્ણ કરવા વિનંતી.\nઆભાર!`;
      } else {
        text = `Dear ${party.name},\n\nPayment reminder from ${profile?.name || 'Yantrashri'}:\n\n💰 *Amount Due:* ₹${absBal}\n\n${upiLink ? `📲 *Pay via UPI:* ${upiLink}\n\n` : ''}Please clear the outstanding balance at your earliest convenience.\nThank you!`;
      }
    } else if (isAdvance) {
      text = `Dear ${party.name},\n\nGreetings from ${profile?.name || 'Yantrashri'}.\n\n💎 *Available Advance Credit:* ₹${absBal}\n\nYou have an active advance credit balance with us that will be automatically applied to your upcoming orders.\nThank you for your business!`;
    } else {
      text = `Dear ${party.name},\n\nGreetings from ${profile?.name || 'Yantrashri'}.\n\n✅ Your account balance is completely settled (₹0.00).\nThank you for doing business with us!`;
    }

    const waUrl = generateWhatsAppWebUrl(party.phone, text);
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  // WhatsApp Statement Generator
  const sendWhatsAppStatement = (party: any, entries: any[]) => {
    if (!party.phone) {
      toast.error('No phone number recorded for this party');
      return;
    }

    const isDue = party.currentBalance > 0;
    const isAdvance = party.currentBalance < 0;
    const absBal = Math.abs(party.currentBalance).toFixed(2);
    const upiLink = isDue && profile?.upiId
      ? `upi://pay?pa=${profile.upiId}&pn=${encodeURIComponent(profile.upiPayeeName || profile.name)}&am=${party.currentBalance.toFixed(2)}&cu=INR`
      : '';

    let text = `*OFFICIAL ACCOUNT LEDGER STATEMENT*\n${profile?.name || 'Yantrashri Billing Pro'}\n----------------------------------\n` +
      `Customer: *${party.name}*\n` +
      `Phone: ${party.phone}\n` +
      `Date: ${new Date().toLocaleDateString('en-IN')}\n\n`;

    if (isDue) {
      text += `🚨 *STATUS: OUTSTANDING BALANCE DUE*\n` +
        `💰 *Net Amount Due:* ₹${absBal}\n\n`;
      if (upiLink) {
        text += `📲 *Instant UPI Payment Link:* ${upiLink}\n\n`;
      }
    } else if (isAdvance) {
      text += `💎 *STATUS: ADVANCE CREDIT AVAILABLE*\n` +
        `💰 *Available Advance Balance:* ₹${absBal}\n\n`;
    } else {
      text += `✅ *STATUS: FULLY SETTLED*\n` +
        `💰 *Balance:* ₹0.00\n\n`;
    }

    if (entries.length > 0) {
      text += `*Recent Transactions:*\n`;
      entries.slice(0, 5).forEach((e) => {
        const d = formatDateTime(e.date);
        const desc = e.notes || (e.transactionType === 'INVOICE'
          ? 'Sales Invoice'
          : e.transactionType === 'JAMA_DEDUCTION'
          ? 'Adjusted from Advance'
          : e.transactionType === 'PAYMENT_OUT'
          ? 'Refund Issued'
          : e.debit > 0
          ? 'Debit Entry'
          : 'Payment Received');
        const amt = e.debit > 0 ? `+₹${Number(e.debit).toFixed(2)} (DR)` : `-₹${Number(e.credit).toFixed(2)} (CR)`;
        text += `• ${d}: ${desc} (${amt})\n`;
      });
    }

    text += `\nThank you for choosing ${profile?.name || 'our business'}!`;

    const waUrl = generateWhatsAppWebUrl(party.phone, text);
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const list = activeTab === 'customers' ? customers : suppliers;
  const filteredList = list.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    (p.phone && p.phone.includes(search)) ||
    (p.gstin && p.gstin.toLowerCase().includes(search.toLowerCase()))
  );

  const totalDue = list.reduce((sum, p) => sum + (p.currentBalance > 0 ? p.currentBalance : 0), 0);
  const totalAdvance = list.reduce((sum, p) => sum + (p.currentBalance < 0 ? Math.abs(p.currentBalance) : 0), 0);

  // Filtered History Entries
  const filteredHistoryEntries = historyLedger.filter((entry) => {
    if (historyFilter === 'DR') return Number(entry.debit) > 0;
    if (historyFilter === 'CR') return Number(entry.credit) > 0;
    return true;
  });

  // Filtered Statement Entries
  const filteredStatementEntries = statementLedger.filter((entry) => {
    if (statementFilter === 'DR') return Number(entry.debit) > 0;
    if (statementFilter === 'CR') return Number(entry.credit) > 0;
    return true;
  });

  // Statement Totals
  const statementTotalDebit = filteredStatementEntries.reduce((sum, e) => sum + Number(e.debit || 0), 0);
  const statementTotalCredit = filteredStatementEntries.reduce((sum, e) => sum + Number(e.credit || 0), 0);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#FAF8F5] text-[#222222]">
      {/* Top Header */}
      <div className="p-4 bg-[#FFFFFF] border-b border-[#E5DFD7] flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <div>
          <h2 className="text-base font-bold text-[#222222] flex items-center gap-2">
            <Users className="w-5 h-5 text-[#A66A35]" />
            <span>{t('navCustomers')}</span>
          </h2>
          <p className="text-xs text-[#5C5852] mt-0.5">{t('khataSubtitle')}</p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs shadow-2xs active:scale-95 transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{activeTab === 'customers' ? 'Add Customer' : 'Add Supplier'}</span>
        </button>
      </div>

      {/* Tabs & Metrics Strip */}
      <div className="px-4 py-2 bg-[#FAF8F5] border-b border-[#E5DFD7] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex rounded-lg bg-[#FFFFFF] border border-[#E5DFD7] p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('customers')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all cursor-pointer ${
              activeTab === 'customers'
                ? 'bg-[#A66A35] text-white font-semibold shadow-2xs'
                : 'text-[#5C5852] hover:text-[#222222]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Customers ({customers.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('suppliers')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all cursor-pointer ${
              activeTab === 'suppliers'
                ? 'bg-[#A66A35] text-white font-semibold shadow-2xs'
                : 'text-[#5C5852] hover:text-[#222222]'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>Suppliers ({suppliers.length})</span>
          </button>
        </div>

        {/* Clean Ledger Summary Pills */}
        <div className="flex items-center gap-2 text-xs">
          <div className="px-2.5 py-1 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] flex items-center gap-1.5 font-medium">
            <span>{t('receivableDue')}:</span>
            <strong className="font-mono font-bold">₹{totalDue.toFixed(2)}</strong>
          </div>

          {activeTab === 'customers' && (
            <div className="px-2.5 py-1 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] flex items-center gap-1.5 font-medium">
              <span>{t('advanceCredit')}:</span>
              <strong className="font-mono font-bold">₹{totalAdvance.toFixed(2)}</strong>
            </div>
          )}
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
            placeholder="Search party by name, mobile number or GSTIN..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#D4CCC0] bg-[#FFFFFF] text-xs font-medium text-[#222222] placeholder:text-[#8A8278] focus:border-[#A66A35] focus:outline-hidden"
          />
        </div>
      </div>

      {/* Parties Grid List */}
      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <div className="h-64 flex items-center justify-center">
            <AppLoader size="lg" label="Loading parties..." />
          </div>
        ) : filteredList.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-center text-[#5C5852]">
            <Users className="w-10 h-10 mb-2 text-[#8A8278]" />
            <div className="text-sm font-semibold">No parties found</div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredList.map((party) => {
              const bal = Number(party.currentBalance ?? 0);
              const isDue = bal > 0;
              const isAdvance = bal < 0;
              const isSettled = bal === 0;
              const isOverLimit = party.creditLimit && bal > party.creditLimit;

              return (
                <div
                  key={party.id}
                  className="bg-[#FFFFFF] rounded-2xl border border-[#E5DFD7] p-4 shadow-2xs hover:border-[#A66A35]/60 hover:shadow-sm transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div
                        onClick={() => openPartyHistory(party)}
                        className="cursor-pointer group flex-1"
                      >
                        <h4 className="font-bold text-sm text-[#222222] group-hover:text-[#A66A35] transition-colors leading-tight flex items-center gap-1.5">
                          <span>{party.name}</span>
                        </h4>
                        <div className="text-xs text-[#5C5852] font-mono mt-0.5">{party.phone}</div>
                      </div>
                      {party.gstin && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-sm bg-[#F2EEE8] text-[#5C5852] border border-[#E5DFD7]">
                          {party.gstin}
                        </span>
                      )}
                    </div>

                    {party.address && (
                      <div className="text-[11px] text-[#5C5852] mt-2 truncate">
                        {party.address}, {party.city}
                      </div>
                    )}

                    {/* Clean Balance Box */}
                    <div
                      onClick={() => openPartyHistory(party)}
                      className={`mt-4 p-3 rounded-xl border cursor-pointer transition-colors ${
                        isDue
                          ? 'bg-[#FEF2F2] border-[#FECACA]'
                          : isAdvance
                          ? 'bg-[#EFF6FF] border-[#BFDBFE]'
                          : 'bg-[#FAF8F5] border-[#E5DFD7]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                            {isDue && (
                              <span className="text-[#B91C1C]">
                                {t('receivableDue')}
                              </span>
                            )}
                            {isAdvance && (
                              <span className="text-[#1D4ED8]">
                                {t('advanceCredit')}
                              </span>
                            )}
                            {isSettled && (
                              <span className="text-[#5C5852]">
                                {t('accountSettled')}
                              </span>
                            )}
                          </div>
                          <div
                            className={`text-lg font-extrabold font-mono tabular-nums ${
                              isDue
                                ? 'text-[#B91C1C]'
                                : isAdvance
                                ? 'text-[#1D4ED8]'
                                : 'text-[#1E6F50]'
                            }`}
                          >
                            ₹{Math.abs(bal).toFixed(2)}
                          </div>
                        </div>

                        {activeTab === 'customers' && party.creditLimit > 0 && (
                          <div className="text-right">
                            <div className="text-[10px] text-[#5C5852]">Limit: ₹{party.creditLimit}</div>
                            {isOverLimit && (
                              <span className="text-[10px] font-bold text-[#B91C1C] flex items-center gap-0.5">
                                <AlertTriangle className="w-3 h-3" /> Over Limit
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Clean 4-Way Action Buttons (CR, DR, Statement, Reminder) */}
                  <div className="grid grid-cols-2 gap-1.5 mt-4 pt-3 border-t border-[#E5DFD7] text-xs">
                    {/* CR Button: Payment Received / Advance */}
                    <button
                      type="button"
                      onClick={() => openRecordModal(party, 'CR')}
                      className="py-1.5 px-2 rounded-lg bg-[#ECFDF5] text-[#1E6F50] hover:bg-[#D1FAE5] font-semibold transition-all flex items-center justify-center gap-1 border border-[#A7F3D0] cursor-pointer"
                      title="Record Payment Received or Advance Deposit (CR)"
                    >
                      <ArrowDownLeft className="w-3.5 h-3.5 text-[#1E6F50]" />
                      <span>+ {isDue ? 'Payment (CR)' : 'Advance (CR)'}</span>
                    </button>

                    {/* DR Button: Udhaar / Debit Entry */}
                    <button
                      type="button"
                      onClick={() => openRecordModal(party, 'DR')}
                      className="py-1.5 px-2 rounded-lg bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] font-semibold transition-all flex items-center justify-center gap-1 border border-[#FECACA] cursor-pointer"
                      title="Add to Customer Due / Debit Entry (DR)"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#B91C1C]" />
                      <span>- Debit (DR)</span>
                    </button>

                    {/* Statement Bill */}
                    <button
                      type="button"
                      onClick={() => openCustomerStatement(party)}
                      className="py-1.5 px-2 rounded-lg bg-[#FAF8F5] text-[#222222] font-semibold hover:bg-[#F2EEE8] transition-all flex items-center justify-center gap-1 border border-[#E5DFD7] cursor-pointer"
                      title="View & Print Detailed Ledger Statement"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#A66A35]" />
                      <span>Statement</span>
                    </button>

                    {/* WhatsApp Reminder */}
                    <button
                      type="button"
                      onClick={() => sendWhatsAppReminder(party)}
                      className="py-1.5 px-2 rounded-lg bg-[#F5ECE2] text-[#805025] font-semibold hover:bg-[#EBDCCF] transition-all flex items-center justify-center gap-1 border border-[#E5DFD7] cursor-pointer"
                      title="Send WhatsApp Reminder"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#A66A35]" />
                      <span>Reminder</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* TRANSACTION HISTORY MODAL (With DR/CR Filter, Badges, Payment Mode & Running Balance) */}
      {historyParty && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[#E5DFD7]">
              <div>
                <h3 className="font-bold text-sm text-[#222222] flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[#A66A35]" />
                  <span>Customer Ledger & Payment History</span>
                </h3>
                <p className="text-[11px] text-[#5C5852] font-mono mt-0.5">
                  {historyParty.name} • {historyParty.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryParty(null)}
                className="text-[#5C5852] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Current Balance Banner & Actions */}
            <div
              className={`p-3.5 rounded-xl border flex items-center justify-between ${
                historyParty.currentBalance > 0
                  ? 'bg-[#FEF2F2] border-[#FECACA]'
                  : historyParty.currentBalance < 0
                  ? 'bg-[#EFF6FF] border-[#BFDBFE]'
                  : 'bg-[#FAF8F5] border-[#E5DFD7]'
              }`}
            >
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider block">
                  {historyParty.currentBalance > 0
                    ? t('receivableDue')
                    : historyParty.currentBalance < 0
                    ? t('advanceCredit')
                    : t('accountSettled')}
                </span>
                <span
                  className={`text-xl font-extrabold font-mono tabular-nums ${
                    historyParty.currentBalance > 0
                      ? 'text-[#B91C1C]'
                      : historyParty.currentBalance < 0
                      ? 'text-[#1D4ED8]'
                      : 'text-[#1E6F50]'
                  }`}
                >
                  ₹{Math.abs(historyParty.currentBalance).toFixed(2)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openRecordModal(historyParty, 'CR')}
                  className="px-2.5 py-1.5 bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#1E6F50] border border-[#A7F3D0] font-bold rounded-lg shadow-2xs cursor-pointer flex items-center gap-1"
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  <span>+ CR (Credit)</span>
                </button>
                <button
                  type="button"
                  onClick={() => openRecordModal(historyParty, 'DR')}
                  className="px-2.5 py-1.5 bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] font-bold rounded-lg shadow-2xs cursor-pointer flex items-center gap-1"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>- DR (Debit)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryParty(null);
                    openCustomerStatement(historyParty);
                  }}
                  className="px-2.5 py-1.5 border border-[#D4CCC0] bg-[#FFFFFF] hover:bg-[#F2EEE8] text-[#222222] font-semibold rounded-lg cursor-pointer flex items-center gap-1"
                >
                  <FileText className="w-3.5 h-3.5 text-[#A66A35]" />
                  <span>Statement</span>
                </button>
              </div>
            </div>

            {/* Filter Tabs: All, DR, CR */}
            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setHistoryFilter('ALL')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  historyFilter === 'ALL'
                    ? 'bg-[#A66A35] text-white shadow-2xs'
                    : 'bg-[#FAF8F5] text-[#5C5852] hover:bg-[#F2EEE8] border border-[#E5DFD7]'
                }`}
              >
                <span>{t('filterAll')}</span>
                <span className="ml-1.5 text-[10px] opacity-80 font-mono">({historyLedger.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setHistoryFilter('DR')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  historyFilter === 'DR'
                    ? 'bg-[#B91C1C] text-white shadow-2xs'
                    : 'bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] border border-[#FECACA]'
                }`}
              >
                <span>{t('filterDebit')}</span>
                <span className="ml-1.5 text-[10px] opacity-80 font-mono">
                  ({historyLedger.filter((e) => Number(e.debit) > 0).length})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setHistoryFilter('CR')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  historyFilter === 'CR'
                    ? 'bg-[#1E6F50] text-white shadow-2xs'
                    : 'bg-[#ECFDF5] text-[#1E6F50] hover:bg-[#D1FAE5] border border-[#A7F3D0]'
                }`}
              >
                <span>{t('filterCredit')}</span>
                <span className="ml-1.5 text-[10px] opacity-80 font-mono">
                  ({historyLedger.filter((e) => Number(e.credit) > 0).length})
                </span>
              </button>
            </div>

            {/* Transactions Timeline */}
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {loadingHistory ? (
                <AppLoader size="lg" label="Loading transaction history..." />
              ) : filteredHistoryEntries.length === 0 ? (
                <div className="py-10 text-center text-[#5C5852]">No transactions match this filter.</div>
              ) : (
                filteredHistoryEntries.map((entry, idx) => {
                  const isDebit = Number(entry.debit) > 0;
                  const isCredit = Number(entry.credit) > 0;
                  const runBal = Number(entry.runningBalance ?? 0);

                  return (
                    <div
                      key={entry.id || idx}
                      className="p-3 rounded-xl border border-[#E5DFD7] bg-[#FFFFFF] hover:border-[#D4CCC0] transition-colors relative pl-4 border-l-4"
                      style={{
                        borderLeftColor: isDebit ? '#B91C1C' : '#1E6F50',
                      }}
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          {/* Badges: DR/CR + Mode */}
                          <div className="flex items-center gap-1.5 mb-1">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                isDebit
                                  ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                                  : 'bg-[#ECFDF5] text-[#1E6F50] border-[#A7F3D0]'
                              }`}
                            >
                              {isDebit ? 'DR' : 'CR'}
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-[#F2EEE8] text-[#5C5852] border border-[#E5DFD7]">
                              {entry.paymentMode || 'CASH'}
                            </span>
                            <span className="font-semibold text-xs text-[#222222]">
                              {entry.notes || (isDebit ? 'Debit Entry' : 'Payment Received')}
                            </span>
                          </div>

                          {/* Date & Time + Reference */}
                          <div className="text-[10px] text-[#5C5852] flex items-center gap-2">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3 text-[#8A8278]" />
                              {formatDateTime(entry.date)}
                            </span>
                            {entry.referenceNumber && (
                              <span className="font-mono">Ref: {entry.referenceNumber}</span>
                            )}
                          </div>
                        </div>

                        {/* Amount & Running Balance */}
                        <div className="text-right shrink-0">
                          <span
                            className={`font-bold font-mono text-sm tabular-nums block ${
                              isDebit ? 'text-[#B91C1C]' : 'text-[#1E6F50]'
                            }`}
                          >
                            {isDebit ? `+₹${Number(entry.debit).toFixed(2)}` : `-₹${Number(entry.credit).toFixed(2)}`}
                          </span>
                          <span className="text-[10px] font-mono text-[#5C5852]">
                            Bal: <strong className={runBal > 0 ? 'text-[#B91C1C]' : runBal < 0 ? 'text-[#1D4ED8]' : 'text-[#1E6F50]'}>
                              ₹{Math.abs(runBal).toFixed(2)} {runBal > 0 ? 'Dr' : runBal < 0 ? 'Cr' : ''}
                            </strong>
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex justify-between items-center pt-3 border-t border-[#E5DFD7]">
              <button
                type="button"
                onClick={() => sendWhatsAppStatement(historyParty, historyLedger)}
                className="px-3 py-1.5 rounded-lg bg-[#ECFDF5] text-[#1E6F50] border border-[#A7F3D0] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Send WhatsApp Statement</span>
              </button>
              <button
                type="button"
                onClick={() => setHistoryParty(null)}
                className="px-4 py-1.5 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-lg shadow-2xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DEDICATED CUSTOMER LEDGER STATEMENT BILL MODAL (Printable, 8-Column Detailed Table) */}
      {statementParty && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-2xl border border-[#E5DFD7] p-4 sm:p-6 space-y-5 text-xs text-[#222222] my-8">
            {/* Action Bar (Top) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5DFD7] print:hidden">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-[#A66A35]" />
                <span className="font-bold text-sm text-[#222222]">Customer Ledger Statement</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#F2EEE8] text-[#222222] font-semibold border border-[#D4CCC0] flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#A66A35]" />
                  <span>Print Statement</span>
                </button>
                <button
                  type="button"
                  onClick={() => sendWhatsAppStatement(statementParty, statementLedger)}
                  className="px-3 py-1.5 rounded-lg bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#1E6F50] font-semibold border border-[#A7F3D0] flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Share via WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatementParty(null)}
                  className="p-1.5 text-[#5C5852] hover:text-[#222222] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable Statement Body */}
            <div id="customer-ledger-statement" className="space-y-4">
              {/* Shop & Document Header */}
              <div className="flex justify-between items-start pb-4 border-b border-[#E5DFD7]">
                <div>
                  <h1 className="text-lg font-extrabold text-[#222222] uppercase tracking-wide">
                    {profile?.name || 'Yantrashri Technologies'}
                  </h1>
                  {profile?.tagline && <p className="text-[11px] text-[#805025]">{profile.tagline}</p>}
                  {profile?.address && <p className="text-[11px] text-[#5C5852] mt-1">{profile.address}</p>}
                  {(profile?.phone || profile?.email) && (
                    <p className="text-[11px] text-[#5C5852]">
                      {profile.phone ? `Phone: ${profile.phone}` : ''}
                      {profile.phone && profile.email ? ' • ' : ''}
                      {profile.email ? `Email: ${profile.email}` : ''}
                    </p>
                  )}
                  {profile?.gstin && (
                    <p className="text-[11px] font-mono font-semibold text-[#222222] mt-0.5">
                      GSTIN: {profile.gstin}
                    </p>
                  )}
                </div>

                <div className="text-right">
                  <span className="inline-block px-3 py-1 rounded-md bg-[#F5ECE2] text-[#805025] font-bold text-xs uppercase tracking-wider border border-[#E5DFD7]">
                    Official Ledger Statement
                  </span>
                  <div className="mt-2 text-[11px] text-[#5C5852] font-mono">
                    <div>Date: <strong>{new Date().toLocaleDateString('en-IN')}</strong></div>
                    <div>Statement No: <strong>STM-{statementParty.id.slice(-6).toUpperCase()}</strong></div>
                  </div>
                </div>
              </div>

              {/* Customer Info Card & Balance */}
              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E5DFD7] flex justify-between items-center">
                <div>
                  <span className="text-[10px] font-semibold text-[#8A8278] uppercase tracking-wider block">Customer Details</span>
                  <div className="font-bold text-sm text-[#222222]">{statementParty.name}</div>
                  <div className="text-[11px] text-[#5C5852] font-mono">{statementParty.phone}</div>
                  {statementParty.address && <div className="text-[11px] text-[#5C5852]">{statementParty.address}, {statementParty.city}</div>}
                  {statementParty.gstin && <div className="text-[11px] font-mono text-[#222222]">GSTIN: {statementParty.gstin}</div>}
                </div>

                {/* Net Balance Status */}
                <div
                  className={`p-3 rounded-xl border text-right ${
                    statementParty.currentBalance > 0
                      ? 'bg-[#FEF2F2] border-[#FECACA]'
                      : statementParty.currentBalance < 0
                      ? 'bg-[#EFF6FF] border-[#BFDBFE]'
                      : 'bg-[#F2EEE8] border-[#E5DFD7]'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider block">
                    {statementParty.currentBalance > 0
                      ? t('receivableDue')
                      : statementParty.currentBalance < 0
                      ? t('advanceCredit')
                      : t('accountSettled')}
                  </span>
                  <span
                    className={`text-xl font-extrabold font-mono tabular-nums ${
                      statementParty.currentBalance > 0
                        ? 'text-[#B91C1C]'
                        : statementParty.currentBalance < 0
                        ? 'text-[#1D4ED8]'
                        : 'text-[#1E6F50]'
                    }`}
                  >
                    ₹{Math.abs(statementParty.currentBalance).toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Filter Tabs in Statement View */}
              <div className="flex items-center gap-1.5 print:hidden">
                <button
                  type="button"
                  onClick={() => setStatementFilter('ALL')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                    statementFilter === 'ALL'
                      ? 'bg-[#A66A35] text-white shadow-2xs'
                      : 'bg-[#FAF8F5] text-[#5C5852] hover:bg-[#F2EEE8] border border-[#E5DFD7]'
                  }`}
                >
                  <span>{t('filterAll')}</span>
                  <span className="ml-1.5 text-[10px] opacity-80 font-mono">({statementLedger.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatementFilter('DR')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                    statementFilter === 'DR'
                      ? 'bg-[#B91C1C] text-white shadow-2xs'
                      : 'bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] border border-[#FECACA]'
                  }`}
                >
                  <span>{t('filterDebit')}</span>
                  <span className="ml-1.5 text-[10px] opacity-80 font-mono">
                    ({statementLedger.filter((e) => Number(e.debit) > 0).length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatementFilter('CR')}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                    statementFilter === 'CR'
                      ? 'bg-[#1E6F50] text-white shadow-2xs'
                      : 'bg-[#ECFDF5] text-[#1E6F50] hover:bg-[#D1FAE5] border border-[#A7F3D0]'
                  }`}
                >
                  <span>{t('filterCredit')}</span>
                  <span className="ml-1.5 text-[10px] opacity-80 font-mono">
                    ({statementLedger.filter((e) => Number(e.credit) > 0).length})
                  </span>
                </button>
              </div>

              {/* 8-Column Detailed Ledger Entries Table */}
              <div>
                <h4 className="font-bold text-xs text-[#222222] mb-2 uppercase tracking-wider">
                  Chronological Ledger Entries
                </h4>
                <div className="border border-[#E5DFD7] rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse max-lg:min-w-[680px]">
                    <thead className="bg-[#F2EEE8] text-[#5C5852] uppercase text-[10px] font-bold border-b border-[#E5DFD7]">
                      <tr>
                        <th className="py-2.5 px-3">{t('dateTime')}</th>
                        <th className="py-2.5 px-2 text-center">Type</th>
                        <th className="py-2.5 px-3">Particulars / Notes</th>
                        <th className="py-2.5 px-2 text-center">{t('paymentMode')}</th>
                        <th className="py-2.5 px-2">Ref No.</th>
                        <th className="py-2.5 px-3 text-right">Debit / DR (₹)</th>
                        <th className="py-2.5 px-3 text-right">Credit / CR (₹)</th>
                        <th className="py-2.5 px-3 text-right">{t('runningBalance')} (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5DFD7]">
                      {filteredStatementEntries.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-6 text-center text-[#5C5852]">
                            No previous ledger records found.
                          </td>
                        </tr>
                      ) : (
                        filteredStatementEntries.map((entry, idx) => {
                          const isDebit = Number(entry.debit) > 0;
                          const runBal = Number(entry.runningBalance ?? 0);

                          return (
                            <tr key={entry.id || idx} className="hover:bg-[#FAF8F5]">
                              {/* Date & Time */}
                              <td className="py-2 px-3 font-mono text-[11px] text-[#5C5852] whitespace-nowrap">
                                {formatDateTime(entry.date)}
                              </td>

                              {/* DR / CR Badge */}
                              <td className="py-2 px-2 text-center whitespace-nowrap">
                                <span
                                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                    isDebit
                                      ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                                      : 'bg-[#ECFDF5] text-[#1E6F50] border-[#A7F3D0]'
                                  }`}
                                >
                                  {isDebit ? 'DR' : 'CR'}
                                </span>
                              </td>

                              {/* Particulars */}
                              <td className="py-2 px-3 font-medium text-[#222222]">
                                <div>
                                  {entry.notes || (entry.transactionType === 'INVOICE'
                                    ? 'Sales Invoice'
                                    : entry.transactionType === 'JAMA_DEDUCTION'
                                    ? 'Adjusted from Advance Balance'
                                    : entry.transactionType === 'PAYMENT_OUT'
                                    ? 'Refund Issued'
                                    : isDebit
                                    ? 'Debit Entry'
                                    : 'Payment Received')}
                                </div>
                              </td>

                              {/* Payment Mode */}
                              <td className="py-2 px-2 text-center whitespace-nowrap">
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#FAF8F5] text-[#5C5852] border border-[#E5DFD7]">
                                  {entry.paymentMode || 'CASH'}
                                </span>
                              </td>

                              {/* Ref No. */}
                              <td className="py-2 px-2 font-mono text-[11px] text-[#5C5852]">
                                {entry.referenceNumber || '—'}
                              </td>

                              {/* Debit (₹) */}
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-[#B91C1C] font-semibold">
                                {entry.debit > 0 ? `₹${Number(entry.debit).toFixed(2)}` : '—'}
                              </td>

                              {/* Credit (₹) */}
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-[#1E6F50] font-semibold">
                                {entry.credit > 0 ? `₹${Number(entry.credit).toFixed(2)}` : '—'}
                              </td>

                              {/* Running Balance (₹) */}
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-bold">
                                <span className={runBal > 0 ? 'text-[#B91C1C]' : runBal < 0 ? 'text-[#1D4ED8]' : 'text-[#1E6F50]'}>
                                  ₹{Math.abs(runBal).toFixed(2)} {runBal > 0 ? 'Dr' : runBal < 0 ? 'Cr' : ''}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    <tfoot className="bg-[#FAF8F5] border-t-2 border-[#E5DFD7] font-bold">
                      <tr>
                        <td colSpan={5} className="py-2.5 px-3 text-right uppercase text-[10px] text-[#5C5852]">
                          Totals:
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[#B91C1C]">
                          ₹{statementTotalDebit.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-[#1E6F50]">
                          ₹{statementTotalCredit.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          <span
                            className={
                              statementParty.currentBalance > 0
                                ? 'text-[#B91C1C]'
                                : statementParty.currentBalance < 0
                                ? 'text-[#1D4ED8]'
                                : 'text-[#1E6F50]'
                            }
                          >
                            ₹{Math.abs(statementParty.currentBalance).toFixed(2)}{' '}
                            {statementParty.currentBalance > 0 ? 'Dr' : statementParty.currentBalance < 0 ? 'Cr' : ''}
                          </span>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                  </div>
                </div>
              </div>

              {/* Payment Demand Notice & UPI QR (If Due) */}
              {statementParty.currentBalance > 0 && (
                <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E5DFD7] flex items-center justify-between text-xs">
                  <div>
                    <h5 className="font-bold text-[#222222] mb-0.5">Payment Instructions</h5>
                    <p className="text-[11px] text-[#5C5852]">
                      Please settle the outstanding balance of <strong className="text-[#B91C1C]">₹{statementParty.currentBalance.toFixed(2)}</strong> via UPI or Bank Transfer.
                    </p>
                    {profile?.upiId && (
                      <p className="text-[11px] font-mono text-[#805025] font-semibold mt-1">
                        UPI VPA: {profile.upiId} ({profile.upiPayeeName || profile.name})
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-[#8A8278] block">Authorized Signatory</span>
                    <div className="font-semibold text-xs text-[#222222] mt-3">{profile?.name || 'Yantrashri'}</div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* RECORD TRANSACTION MODAL (DR / CR Support, Date & Time, Payment Mode, Ref No & Live Balance Preview) */}
      {showPaymentModal && selectedParty && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            {/* Header */}
            <div className="flex items-center justify-between pb-2 border-b border-[#E5DFD7]">
              <div>
                <h3 className="font-bold text-sm text-[#222222]">
                  {entryType === 'CR' ? 'Record Payment In / Advance (CR)' : 'Record Debit / Udhaar Entry (DR)'}
                </h3>
                <p className="text-[11px] text-[#5C5852] mt-0.5">
                  {selectedParty.name} • {selectedParty.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="text-[#5C5852] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Top Segmented DR / CR Toggle */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#F2EEE8] rounded-xl border border-[#E5DFD7]">
              <button
                type="button"
                onClick={() => setEntryType('CR')}
                className={`py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  entryType === 'CR'
                    ? 'bg-[#1E6F50] text-white shadow-2xs'
                    : 'text-[#5C5852] hover:text-[#222222]'
                }`}
              >
                <ArrowDownLeft className="w-4 h-4" />
                <span>Credit (CR) • Payment In</span>
              </button>
              <button
                type="button"
                onClick={() => setEntryType('DR')}
                className={`py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  entryType === 'DR'
                    ? 'bg-[#B91C1C] text-white shadow-2xs'
                    : 'text-[#5C5852] hover:text-[#222222]'
                }`}
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Debit (DR) • Udhaar / Due</span>
              </button>
            </div>

            {/* Current Party Balance info */}
            <div
              className={`p-3 rounded-lg border ${
                selectedParty.currentBalance > 0
                  ? 'bg-[#FEF2F2] border-[#FECACA]'
                  : selectedParty.currentBalance < 0
                  ? 'bg-[#EFF6FF] border-[#BFDBFE]'
                  : 'bg-[#FAF8F5] border-[#E5DFD7]'
              }`}
            >
              <div className="flex justify-between items-center text-xs">
                <span className="text-[#5C5852]">Current Account Status:</span>
                <strong className="font-mono">
                  {selectedParty.currentBalance > 0
                    ? `Amount Due: ₹${selectedParty.currentBalance.toFixed(2)}`
                    : selectedParty.currentBalance < 0
                    ? `Advance Credit: ₹${Math.abs(selectedParty.currentBalance).toFixed(2)}`
                    : 'Fully Settled: ₹0.00'}
                </strong>
              </div>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-3">
              {/* Amount Input */}
              <div>
                <label className="block font-semibold text-[#222222] mb-1">
                  {entryType === 'CR' ? 'Amount Received / Deposited (₹) *' : 'Debit Amount to Add to Due (₹) *'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  autoFocus
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="0.00"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2.5 font-mono text-base font-bold text-[#A66A35] bg-[#FFFFFF] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              {/* Dynamic Live Balance Preview */}
              {paymentAmount !== '' && Number(paymentAmount) > 0 && (
                <div className="p-2.5 bg-[#FAF8F5] border border-[#E5DFD7] rounded-lg space-y-1 text-xs">
                  <div className="flex justify-between text-[#5C5852]">
                    <span>Transaction Type:</span>
                    <span className="font-semibold text-[#222222]">
                      {entryType === 'CR' ? (
                        <span className="text-[#1E6F50]">Credit (CR) — Reduces Due / Adds Advance</span>
                      ) : (
                        <span className="text-[#B91C1C]">Debit (DR) — Increases Receivable Due</span>
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#5C5852]">
                    <span>Resulting Balance:</span>
                    {(() => {
                      const amt = Number(paymentAmount);
                      const nextBal =
                        entryType === 'CR'
                          ? selectedParty.currentBalance - amt
                          : selectedParty.currentBalance + amt;
                      return (
                        <span
                          className={`font-mono font-bold ${
                            nextBal > 0
                              ? 'text-[#B91C1C]'
                              : nextBal < 0
                              ? 'text-[#1D4ED8]'
                              : 'text-[#1E6F50]'
                          }`}
                        >
                          {nextBal > 0
                            ? `Amount Due: ₹${nextBal.toFixed(2)}`
                            : nextBal < 0
                            ? `Advance Balance: ₹${Math.abs(nextBal).toFixed(2)}`
                            : 'Settled: ₹0.00'}
                        </span>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* Date & Time Picker */}
              <div>
                <label className="block font-semibold text-[#222222] mb-1 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#A66A35]" />
                  <span>{t('dateTime')} *</span>
                </label>
                <input
                  type="datetime-local"
                  required
                  value={transactionDateTime}
                  onChange={(e) => setTransactionDateTime(e.target.value)}
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] text-xs font-mono focus:border-[#A66A35] focus:outline-hidden cursor-pointer"
                />
              </div>

              {/* Payment Mode Selector */}
              <div>
                <label className="block font-semibold text-[#222222] mb-1">{t('paymentMode')} *</label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden cursor-pointer"
                >
                  <option value="CASH">{t('modeCash')}</option>
                  <option value="UPI">{t('modeUpi')}</option>
                  <option value="CARD">{t('modeCard')}</option>
                  <option value="BANK">{t('modeBank')}</option>
                  <option value="CHEQUE">{t('modeCheque')}</option>
                  <option value="OTHER">{t('modeOther')}</option>
                </select>
              </div>

              {/* Reference Number & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Ref / UTR / Cheque No.</label>
                  <input
                    type="text"
                    value={paymentReferenceNumber}
                    onChange={(e) => setPaymentReferenceNumber(e.target.value)}
                    placeholder="e.g. UTR-9821389"
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] font-mono placeholder:text-[#8A8278] focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Particulars / Notes</label>
                  <input
                    type="text"
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    placeholder={entryType === 'CR' ? 'e.g. Cash received at counter' : 'e.g. Unbilled items / charges'}
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] placeholder:text-[#8A8278] focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-2 pt-3 border-t border-[#E5DFD7]">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="px-4 py-2 border border-[#D4CCC0] rounded-lg text-[#5C5852] hover:bg-[#F2EEE8] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRecordingPayment}
                  className={`px-5 py-2 font-bold rounded-lg shadow-2xs transition-colors cursor-pointer text-white disabled:opacity-50 inline-flex items-center gap-1.5 ${
                    entryType === 'CR'
                      ? 'bg-[#1E6F50] hover:bg-[#16563E]'
                      : 'bg-[#B91C1C] hover:bg-[#991B1B]'
                  }`}
                >
                  {isRecordingPayment && <AppLoader size="sm" onDark />}
                  <span>
                    {isRecordingPayment
                      ? 'Saving...'
                      : entryType === 'CR'
                      ? 'Record Credit (CR)'
                      : 'Record Debit (DR)'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Party Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5DFD7]">
              <h3 className="font-bold text-sm text-[#222222]">
                {activeTab === 'customers' ? t('addCustomer') : t('addSupplier')}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-[#5C5852] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddParty} className="space-y-3">
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Party / Business Name *</label>
                <input
                  type="text"
                  required
                  value={addForm.name}
                  onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                  placeholder="e.g. Gujarat Infotech Solutions"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] placeholder:text-[#8A8278] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Mobile Phone *</label>
                  <input
                    type="text"
                    required
                    value={addForm.phone}
                    onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })}
                    placeholder="10-digit mobile number"
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">GSTIN (Optional)</label>
                  <input
                    type="text"
                    maxLength={15}
                    value={addForm.gstin}
                    onChange={(e) => setAddForm({ ...addForm, gstin: e.target.value.toUpperCase() })}
                    placeholder="15-character GSTIN"
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#222222] mb-1">Email Address</label>
                <input
                  type="email"
                  value={addForm.email}
                  onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                  placeholder="party@company.com"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] placeholder:text-[#8A8278] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#222222] mb-1">Address & City</label>
                <input
                  type="text"
                  value={addForm.address}
                  onChange={(e) => setAddForm({ ...addForm, address: e.target.value })}
                  placeholder="Shop / Office address"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] placeholder:text-[#8A8278] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              {activeTab === 'customers' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-[#222222] mb-1">Credit Limit (₹)</label>
                    <input
                      type="number"
                      value={addForm.creditLimit}
                      onChange={(e) => setAddForm({ ...addForm, creditLimit: Number(e.target.value) || 0 })}
                      className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#222222] mb-1">Opening Balance (₹)</label>
                    <input
                      type="number"
                      value={addForm.openingBalance}
                      onChange={(e) => setAddForm({ ...addForm, openingBalance: Number(e.target.value) || 0 })}
                      placeholder="Positive = Amount Due, Negative = Advance Balance"
                      className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E5DFD7]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-[#D4CCC0] rounded-lg text-[#5C5852] hover:bg-[#F2EEE8] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAddingParty}
                  className="px-5 py-2 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-lg shadow-2xs transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isAddingParty && <AppLoader size="sm" onDark />}
                  <span>{isAddingParty ? 'Saving...' : 'Save Party'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
