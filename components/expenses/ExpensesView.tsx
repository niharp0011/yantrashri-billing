'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { SearchableSelect, SelectOption } from '@/components/ui/SearchableSelect';
import { ActionConfirmModal } from '@/components/common/ActionConfirmModal';
import { AppLoader } from '@/components/ui/AppLoader';
import {
  Wallet,
  Plus,
  Search,
  Calendar,
  Share2,
  Copy,
  Check,
  Edit2,
  Trash2,
  X,
  FileText,
  DollarSign,
  TrendingDown,
  ArrowUpRight,
  MessageCircle,
} from 'lucide-react';
import { toast } from 'sonner';

export const ExpensesView: React.FC<{ profile: any }> = ({ profile }) => {
  const { t } = useLanguage();

  const [expenses, setExpenses] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [datePreset, setDatePreset] = useState<'today' | 'this_month' | 'this_year' | 'custom'>('this_month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingExpense, setEditingExpense] = useState<any | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [copied, setCopied] = useState(false);
  const [expenseToDelete, setExpenseToDelete] = useState<any | null>(null);
  const [isDeletingExpense, setIsDeletingExpense] = useState(false);
  const [isSavingExpense, setIsSavingExpense] = useState(false);
  const [isSavingCategory, setIsSavingCategory] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    title: '',
    category: 'Shop Rent / Bhada',
    amount: '',
    paymentMode: 'CASH',
    date: new Date().toISOString().split('T')[0],
    notes: '',
  });

  useEffect(() => {
    fetchExpenses();
    fetchCategories();
  }, [datePreset, selectedCategory]);

  const fetchExpenses = async () => {
    setLoading(true);
    try {
      let url = '/api/expenses?';
      if (selectedCategory && selectedCategory !== 'ALL') {
        url += `category=${encodeURIComponent(selectedCategory)}&`;
      }
      const res = await fetch(url);
      const data = await res.json();
      if (data.expenses) {
        setExpenses(data.expenses);
      }
    } catch {
      toast.error('Failed to load expenses');
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const res = await fetch('/api/masters/expense-categories');
      const data = await res.json();
      if (data.categories && data.categories.length > 0) {
        setCategories(data.categories);
      } else {
        // Fallback default list
        setCategories([
          { name: 'Shop Rent / Bhada' },
          { name: 'Electricity / Light Bill' },
          { name: 'Repairs & Maintenance (Toot-foot)' },
          { name: 'Transport / Fuel / Freight' },
          { name: 'Staff Salary & Daily Wages' },
          { name: 'Tea, Snacks & Refreshments' },
          { name: 'Packaging, Stationery & Printing' },
          { name: 'Other Miscellaneous Expenses' },
        ]);
      }
    } catch {
      // ignore
    }
  };

  // Filtered Expenses according to current filters & date preset
  const filteredExpenses = useMemo(() => {
    const now = new Date();
    return expenses.filter((exp) => {
      // Search
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const matchesTitle = exp.title?.toLowerCase().includes(q);
        const matchesCat = exp.category?.toLowerCase().includes(q);
        const matchesNotes = exp.notes?.toLowerCase().includes(q);
        if (!matchesTitle && !matchesCat && !matchesNotes) return false;
      }

      // Category
      if (selectedCategory !== 'ALL' && exp.category !== selectedCategory) {
        return false;
      }

      // Date Presets
      const expDate = new Date(exp.date);
      if (datePreset === 'today') {
        const isToday =
          expDate.getDate() === now.getDate() &&
          expDate.getMonth() === now.getMonth() &&
          expDate.getFullYear() === now.getFullYear();
        if (!isToday) return false;
      } else if (datePreset === 'this_month') {
        const isThisMonth =
          expDate.getMonth() === now.getMonth() &&
          expDate.getFullYear() === now.getFullYear();
        if (!isThisMonth) return false;
      } else if (datePreset === 'this_year') {
        const isThisYear = expDate.getFullYear() === now.getFullYear();
        if (!isThisYear) return false;
      } else if (datePreset === 'custom') {
        if (startDate && new Date(exp.date) < new Date(`${startDate}T00:00:00`)) return false;
        if (endDate && new Date(exp.date) > new Date(`${endDate}T23:59:59`)) return false;
      }

      return true;
    });
  }, [expenses, search, selectedCategory, datePreset, startDate, endDate]);

  // Aggregate Metrics
  const totalFilteredAmount = useMemo(() => {
    return filteredExpenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
  }, [filteredExpenses]);

  const thisMonthTotal = useMemo(() => {
    const now = new Date();
    return expenses
      .filter((e) => {
        const d = new Date(e.date);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      })
      .reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
  }, [expenses]);

  const thisYearTotal = useMemo(() => {
    const now = new Date();
    return expenses
      .filter((e) => new Date(e.date).getFullYear() === now.getFullYear())
      .reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
  }, [expenses]);

  // Category Breakdown for current selection
  const categoryTotals = useMemo(() => {
    const map: Record<string, number> = {};
    for (const exp of filteredExpenses) {
      const cat = exp.category || 'Other';
      map[cat] = (map[cat] || 0) + (Number(exp.amount) || 0);
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [filteredExpenses]);

  // Save / Update Expense
  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(formData.amount);
    if (!formData.title || isNaN(amt) || amt <= 0) {
      toast.error('Please enter a valid title and amount');
      return;
    }

    setIsSavingExpense(true);
    try {
      const isEditing = Boolean(editingExpense);
      const url = isEditing ? `/api/expenses/${editingExpense.id}` : '/api/expenses';
      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: formData.title,
          category: formData.category,
          amount: amt,
          paymentMode: formData.paymentMode,
          date: formData.date,
          notes: formData.notes,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save expense');

      toast.success(isEditing ? 'Expense updated' : 'Expense recorded successfully');
      setShowAddModal(false);
      setEditingExpense(null);
      setFormData({
        title: '',
        category: categories[0]?.name || 'Shop Rent / Bhada',
        amount: '',
        paymentMode: 'CASH',
        date: new Date().toISOString().split('T')[0],
        notes: '',
      });
      fetchExpenses();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSavingExpense(false);
    }
  };

  // Delete Expense (Soft-delete to 15-day recycle bin)
  const handleConfirmDeleteExpense = async () => {
    if (!expenseToDelete) return;
    setIsDeletingExpense(true);
    try {
      const res = await fetch(`/api/expenses/${expenseToDelete.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete expense');

      toast.success(data.message || 'Expense moved to 15-day Recycle Bin');
      setExpenseToDelete(null);
      fetchExpenses();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsDeletingExpense(false);
    }
  };

  // Quick Add Category
  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;

    setIsSavingCategory(true);
    try {
      const res = await fetch('/api/masters/expense-categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newCategoryName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add category');

      toast.success(`Category "${newCategoryName}" created`);
      setNewCategoryName('');
      setShowAddCategoryModal(false);
      fetchCategories();
      setFormData((prev) => ({ ...prev, category: data.category?.name || newCategoryName }));
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSavingCategory(false);
    }
  };

  // Format Share text for Partner
  const partnerShareText = useMemo(() => {
    const periodLabel =
      datePreset === 'today'
        ? 'Today'
        : datePreset === 'this_month'
        ? `This Month (${new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric' })})`
        : datePreset === 'this_year'
        ? `Year ${new Date().getFullYear()}`
        : `${startDate || 'Start'} to ${endDate || 'Today'}`;

    let lines = [
      `*🏢 ${profile?.name || 'Yantrashri Technologies'} — Expense Summary*`,
      `📅 Period: ${periodLabel}`,
      `----------------------------------------`,
    ];

    if (categoryTotals.length === 0) {
      lines.push(`No expenses recorded for this period.`);
    } else {
      for (const [cat, sum] of categoryTotals) {
        lines.push(`• ${cat}: ₹${sum.toFixed(2)}`);
      }
    }

    lines.push(`----------------------------------------`);
    lines.push(`*Total Expenses: ₹${totalFilteredAmount.toFixed(2)}*`);
    lines.push(`Generated via Yantrashri Billing Pro`);

    return lines.join('\n');
  }, [categoryTotals, totalFilteredAmount, datePreset, startDate, endDate, profile]);

  const handleCopyShareText = () => {
    navigator.clipboard.writeText(partnerShareText);
    setCopied(true);
    toast.success('Expense summary copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleWhatsAppShare = () => {
    const url = `https://wa.me/?text=${encodeURIComponent(partnerShareText)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Category Options for SearchableSelect
  const categoryFilterOptions: SelectOption[] = [
    { value: 'ALL', label: 'All Categories' },
    ...categories.map((c) => ({ value: c.name, label: c.name })),
  ];

  const categoryFormOptions: SelectOption[] = categories.map((c) => ({
    value: c.name,
    label: c.name,
  }));

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#FAF8F5] text-[#222222]">
      {/* Top Header Bar */}
      <div className="p-4 bg-[#FFFFFF] border-b border-[#E5DFD7] flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <div>
          <h2 className="text-base font-bold text-[#222222] flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[#A66A35]" />
            <span>{t('navExpenses')}</span>
          </h2>
          <p className="text-xs text-[#5C5852] mt-0.5">{t('expensesSubtitle')}</p>
        </div>

        <div className="flex items-center gap-2">
          {/* Share Summary with Partner Button */}
          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FAF8F5] hover:bg-[#F2EEE8] text-[#5C5852] hover:text-[#222222] font-semibold text-xs border border-[#E5DFD7] shadow-2xs transition-all cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5 text-[#A66A35]" />
            <span>Share with Partner</span>
          </button>

          {/* Record Expense Button */}
          <button
            type="button"
            onClick={() => {
              setEditingExpense(null);
              setFormData({
                title: '',
                category: categories[0]?.name || 'Shop Rent / Bhada',
                amount: '',
                paymentMode: 'CASH',
                date: new Date().toISOString().split('T')[0],
                notes: '',
              });
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs shadow-2xs active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Record Expense</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5">
        {/* 4 Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Selected Period Total */}
          <div className="bg-[#FFFFFF] p-4 rounded-xl border border-[#E5DFD7] shadow-2xs">
            <div className="flex items-center justify-between text-[#5C5852] text-xs font-semibold">
              <span>Selected Period Cost</span>
              <div className="p-1.5 rounded-md bg-[#F5ECE2] text-[#805025]">
                <Wallet className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#222222] mt-2">
              ₹{totalFilteredAmount.toFixed(2)}
            </div>
            <div className="text-[11px] text-[#5C5852] mt-1">
              {filteredExpenses.length} entries in selection
            </div>
          </div>

          {/* This Month's Total */}
          <div className="bg-[#FFFFFF] p-4 rounded-xl border border-[#E5DFD7] shadow-2xs">
            <div className="flex items-center justify-between text-[#5C5852] text-xs font-semibold">
              <span>This Month Total</span>
              <div className="p-1.5 rounded-md bg-[#FAF8F5] text-[#A66A35] border border-[#E5DFD7]">
                <Calendar className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#A66A35] mt-2">
              ₹{thisMonthTotal.toFixed(2)}
            </div>
            <div className="text-[11px] text-[#5C5852] mt-1">
              Current running month
            </div>
          </div>

          {/* This Year's Total */}
          <div className="bg-[#FFFFFF] p-4 rounded-xl border border-[#E5DFD7] shadow-2xs">
            <div className="flex items-center justify-between text-[#5C5852] text-xs font-semibold">
              <span>Annual Shop Cost (YTD)</span>
              <div className="p-1.5 rounded-md bg-[#FAF8F5] text-[#222222] border border-[#E5DFD7]">
                <TrendingDown className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#222222] mt-2">
              ₹{thisYearTotal.toFixed(2)}
            </div>
            <div className="text-[11px] text-[#5C5852] mt-1">
              Total for calendar year
            </div>
          </div>

          {/* Top Category in Selection */}
          <div className="bg-[#FFFFFF] p-4 rounded-xl border border-[#E5DFD7] shadow-2xs">
            <div className="flex items-center justify-between text-[#5C5852] text-xs font-semibold">
              <span>Top Expense Category</span>
              <div className="p-1.5 rounded-md bg-[#F2EEE8] text-[#5C5852]">
                <DollarSign className="w-4 h-4" />
              </div>
            </div>
            <div className="text-base font-bold text-[#222222] mt-2 truncate">
              {categoryTotals[0] ? categoryTotals[0][0] : 'None'}
            </div>
            <div className="text-[11px] font-mono font-bold text-[#A66A35] mt-1">
              {categoryTotals[0] ? `₹${categoryTotals[0][1].toFixed(2)}` : '₹0.00'}
            </div>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="bg-[#FFFFFF] p-4 rounded-xl border border-[#E5DFD7] shadow-2xs flex flex-wrap items-center justify-between gap-3">
          {/* Preset Toggles */}
          <div className="flex flex-wrap sm:flex-nowrap rounded-lg bg-[#FAF8F5] border border-[#E5DFD7] p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setDatePreset('today')}
              className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                datePreset === 'today'
                  ? 'bg-[#A66A35] text-white font-bold shadow-2xs'
                  : 'text-[#5C5852] hover:text-[#222222]'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setDatePreset('this_month')}
              className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                datePreset === 'this_month'
                  ? 'bg-[#A66A35] text-white font-bold shadow-2xs'
                  : 'text-[#5C5852] hover:text-[#222222]'
              }`}
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => setDatePreset('this_year')}
              className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                datePreset === 'this_year'
                  ? 'bg-[#A66A35] text-white font-bold shadow-2xs'
                  : 'text-[#5C5852] hover:text-[#222222]'
              }`}
            >
              This Year
            </button>
            <button
              type="button"
              onClick={() => setDatePreset('custom')}
              className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                datePreset === 'custom'
                  ? 'bg-[#A66A35] text-white font-bold shadow-2xs'
                  : 'text-[#5C5852] hover:text-[#222222]'
              }`}
            >
              Custom Range
            </button>
          </div>

          {/* Custom Date Pickers (if custom selected) */}
          {datePreset === 'custom' && (
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 text-xs">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-2.5 py-1.5 border border-[#D4CCC0] rounded-lg bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden"
              />
              <span className="text-[#8A8278]">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-2.5 py-1.5 border border-[#D4CCC0] rounded-lg bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden"
              />
            </div>
          )}

          {/* Search Box & Category Dropdown */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:flex-1 sm:max-w-md">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#8A8278] absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search expense description, notes..."
                className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-[#D4CCC0] bg-[#FFFFFF] text-xs text-[#222222] placeholder:text-[#8A8278] focus:border-[#A66A35] focus:outline-hidden"
              />
            </div>
            <div className="w-full sm:w-48">
              <SearchableSelect
                options={categoryFilterOptions}
                value={selectedCategory}
                onChange={setSelectedCategory}
                placeholder="Category Filter"
                searchPlaceholder="Filter category..."
              />
            </div>
          </div>
        </div>

        {/* Expenses Table */}
        <div className="bg-[#FFFFFF] border border-[#E5DFD7] rounded-xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse max-lg:min-w-[640px]">
            <thead className="bg-[#F2EEE8] text-[#5C5852] uppercase text-[10px] font-bold sticky top-0 border-b border-[#E5DFD7] tracking-wider z-10">
              <tr>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-4">Title / Description</th>
                <th className="py-2.5 px-3">Payment Mode</th>
                <th className="py-2.5 px-3 text-right">Amount (₹)</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DFD7]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-0">
                    <AppLoader size="lg" label="Loading expense records..." />
                  </td>
                </tr>
              ) : filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#5C5852]">
                    No expense entries found for the selected period.
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-[#FAF8F5] transition-colors">
                    <td className="py-2.5 px-4 font-mono text-[#5C5852] whitespace-nowrap">
                      {new Date(exp.date).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-sm bg-[#F5ECE2] text-[#805025] text-[10px] font-bold border border-[#E5DFD7]">
                        {exp.category}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-[#222222]">{exp.title}</div>
                      {exp.notes && (
                        <div className="text-[11px] text-[#8A8278] truncate max-w-xs">{exp.notes}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-[#F2EEE8] text-[#5C5852] border border-[#E5DFD7]">
                        {exp.paymentMode}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-sm text-[#222222] tabular-nums">
                      ₹{Number(exp.amount).toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExpense(exp);
                            setFormData({
                              title: exp.title,
                              category: exp.category,
                              amount: String(exp.amount),
                              paymentMode: exp.paymentMode || 'CASH',
                              date: new Date(exp.date).toISOString().split('T')[0],
                              notes: exp.notes || '',
                            });
                            setShowAddModal(true);
                          }}
                          className="p-1.5 rounded-md text-[#5C5852] hover:text-[#A66A35] hover:bg-[#F5ECE2] transition-colors cursor-pointer"
                          title="Edit Expense"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpenseToDelete(exp)}
                          className="p-1.5 rounded-md text-[#5C5852] hover:text-[#B91C1C] hover:bg-[#FEE2E2] transition-colors cursor-pointer"
                          title="Delete Expense (Moves to Recycle Bin)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        </div>
      </div>

      {/* Record / Edit Expense Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5DFD7]">
              <h3 className="font-bold text-sm text-[#222222] flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#A66A35]" />
                <span>{editingExpense ? 'Update Expense' : 'Record New Expense'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-[#5C5852] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} className="space-y-3">
              <div>
                <label className="block font-semibold text-[#222222] mb-1">
                  Expense Title / Description *
                </label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g. Shop Rent for November 2026, Wire repair"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] placeholder:text-[#8A8278] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Category *</label>
                  <SearchableSelect
                    options={categoryFormOptions}
                    value={formData.category}
                    onChange={(cat) => setFormData({ ...formData, category: cat })}
                    onAddNew={() => setShowAddCategoryModal(true)}
                    addNewLabel="Add Category"
                    placeholder="Select category..."
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    placeholder="0.00"
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] font-mono font-bold text-[#A66A35] focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Payment Mode</label>
                  <select
                    value={formData.paymentMode}
                    onChange={(e) => setFormData({ ...formData, paymentMode: e.target.value })}
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                  >
                    <option value="CASH">CASH</option>
                    <option value="UPI">UPI / GPay / PhonePe</option>
                    <option value="BANK">Bank Transfer / NEFT / Cheque</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Expense Date *</label>
                  <input
                    type="date"
                    required
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#222222] mb-1">Notes / Bill Reference</label>
                <input
                  type="text"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="e.g. Paid to building landlord via GPay ref 9042"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] placeholder:text-[#8A8278] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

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
                  disabled={isSavingExpense}
                  className="px-5 py-2 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-lg shadow-2xs transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isSavingExpense && <AppLoader size="sm" onDark />}
                  <span>{isSavingExpense ? 'Saving...' : editingExpense ? 'Update Expense' : 'Save Expense'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Share Summary with Partner Modal */}
      {showShareModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5DFD7]">
              <h3 className="font-bold text-sm text-[#222222] flex items-center gap-2">
                <Share2 className="w-4 h-4 text-[#A66A35]" />
                <span>Share Expense Summary with Partner</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="text-[#5C5852] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[#5C5852]">
              Instant summary formatted for WhatsApp or printing for your business partner:
            </p>

            {/* Formatted Text Box */}
            <div className="p-3 bg-[#FAF8F5] border border-[#E5DFD7] rounded-xl font-mono text-xs whitespace-pre-wrap text-[#222222] leading-relaxed select-all">
              {partnerShareText}
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={handleCopyShareText}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#FAF8F5] hover:bg-[#F2EEE8] text-[#222222] font-semibold border border-[#E5DFD7] shadow-2xs transition-all cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-[#1E6F50]" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Copied!' : 'Copy Summary'}</span>
              </button>

              <button
                type="button"
                onClick={handleWhatsAppShare}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1E6F50] hover:bg-[#14532D] text-white font-bold shadow-2xs transition-all cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Share via WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Expense Category Modal */}
      {showAddCategoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <h3 className="font-bold text-sm text-[#222222]">Add New Expense Category</h3>
            <form onSubmit={handleCreateCategory} className="space-y-3">
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Category Name *</label>
                <input
                  type="text"
                  required
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="e.g. Legal Fees, Generator Diesel"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddCategoryModal(false)}
                  className="px-3 py-1.5 border border-[#D4CCC0] rounded-md text-[#5C5852]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingCategory}
                  className="px-4 py-1.5 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-md shadow-2xs disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isSavingCategory && <AppLoader size="sm" onDark />}
                  <span>{isSavingCategory ? 'Creating...' : 'Create Category'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Expense Confirmation Modal (15-Day Recycle Bin) */}
      <ActionConfirmModal
        isOpen={!!expenseToDelete}
        onClose={() => setExpenseToDelete(null)}
        onConfirm={handleConfirmDeleteExpense}
        isLoading={isDeletingExpense}
        title="Delete Expense?"
        subtitle="Moves expense to 15-day Recycle Bin"
        message={
          <>
            Are you sure you want to delete expense <strong className="text-[#222222]">{expenseToDelete?.title}</strong> (₹{Number(expenseToDelete?.amount || 0).toFixed(2)})?
          </>
        }
        infoCallout={
          <>
            ℹ️ As an Administrator, you can view and <strong>Restore</strong> this expense from the <strong>15-Day Recycle Bin</strong> in Settings within 15 days before automatic permanent removal.
          </>
        }
        confirmLabel={isDeletingExpense ? 'Deleting...' : 'Move to Recycle Bin'}
        variant="danger"
        iconType="trash"
      />
    </div>
  );
};
