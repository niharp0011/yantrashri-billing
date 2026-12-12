'use client';

import React, { useState, useEffect } from 'react';
import { ActionConfirmModal } from '@/components/common/ActionConfirmModal';
import {
  Trash2,
  RotateCcw,
  RefreshCw,
  Clock,
  Search,
  AlertTriangle,
  CheckCircle2,
  FileText,
  ShoppingBag,
  Package,
  Users,
  Truck,
  Receipt,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

export interface RecycleBinItem {
  id: string;
  entityType: 'INVOICE' | 'PURCHASE' | 'PRODUCT' | 'CUSTOMER' | 'SUPPLIER' | 'EXPENSE';
  identifier: string;
  title: string;
  details: string;
  deletedAt: string;
  purgeAt: string;
  daysRemaining: number;
}

interface RecycleBinSectionProps {
  onItemRestored?: () => void;
}

export const RecycleBinSection: React.FC<RecycleBinSectionProps> = ({ onItemRestored }) => {
  const [items, setItems] = useState<RecycleBinItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('ALL');
  const [actionInProgressId, setActionInProgressId] = useState<string | null>(null);
  const [itemToPurge, setItemToPurge] = useState<RecycleBinItem | null>(null);
  const [isPurgeAllOpen, setIsPurgeAllOpen] = useState(false);
  const [isPurgingAll, setIsPurgingAll] = useState(false);

  const fetchItems = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/recycle-bin');
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setItems(data.items);
      } else {
        toast.error(data.error || 'Failed to fetch recycle bin records');
      }
    } catch (err: any) {
      console.error('Failed to load recycle bin:', err);
      toast.error('Network error loading recycle bin');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const handleRestore = async (item: RecycleBinItem) => {
    setActionInProgressId(item.id);
    try {
      const res = await fetch('/api/recycle-bin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'RESTORE', entityType: item.entityType, id: item.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to restore record');

      toast.success(data.message || `Successfully restored ${item.title}`);
      fetchItems();
      if (onItemRestored) onItemRestored();
    } catch (err: any) {
      toast.error(err.message || 'Error restoring record');
    } finally {
      setActionInProgressId(null);
    }
  };

  const handlePermanentDelete = async () => {
    if (!itemToPurge) return;
    setActionInProgressId(itemToPurge.id);
    try {
      const res = await fetch('/api/recycle-bin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'PERMANENT_DELETE',
          entityType: itemToPurge.entityType,
          id: itemToPurge.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to permanently delete record');

      toast.success('Record permanently removed from database.');
      setItemToPurge(null);
      fetchItems();
    } catch (err: any) {
      toast.error(err.message || 'Error permanently deleting record');
    } finally {
      setActionInProgressId(null);
    }
  };

  const handlePurgeAll = async () => {
    setIsPurgingAll(true);
    try {
      const res = await fetch('/api/recycle-bin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'PURGE_EXPIRED' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to purge items');

      toast.success(data.message || 'Expired items purged successfully.');
      setIsPurgeAllOpen(false);
      fetchItems();
    } catch (err: any) {
      toast.error(err.message || 'Error purging items');
    } finally {
      setIsPurgingAll(false);
    }
  };

  const formatDateSafe = (isoStr: string) => {
    if (!isoStr) return '—';
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '—';
    }
  };

  const getEntityBadge = (entityType: string) => {
    switch (entityType) {
      case 'INVOICE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F5ECE2] text-[#805025] border border-[#E5DFD7]">
            <FileText className="w-3 h-3" />
            <span>INVOICE</span>
          </span>
        );
      case 'PURCHASE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
            <ShoppingBag className="w-3 h-3" />
            <span>PURCHASE</span>
          </span>
        );
      case 'PRODUCT':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F3E8FF] text-[#7E22CE] border border-[#E9D5FF]">
            <Package className="w-3 h-3" />
            <span>PRODUCT</span>
          </span>
        );
      case 'CUSTOMER':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ECFDF5] text-[#1E6F50] border border-[#A7F3D0]">
            <Users className="w-3 h-3" />
            <span>CUSTOMER</span>
          </span>
        );
      case 'SUPPLIER':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
            <Truck className="w-3 h-3" />
            <span>SUPPLIER</span>
          </span>
        );
      case 'EXPENSE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FCE7F3] text-[#9D174D] border border-[#FBCFE8]">
            <Receipt className="w-3 h-3" />
            <span>EXPENSE</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F2EEE8] text-[#5C5852] border border-[#E5DFD7]">
            {entityType}
          </span>
        );
    }
  };

  const filteredItems = items.filter((item) => {
    if (!item) return false;
    const matchesFilter = activeFilter === 'ALL' || item.entityType === activeFilter;
    if (!matchesFilter) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const titleMatch = (item.title || '').toLowerCase().includes(q);
    const idMatch = (item.identifier || '').toLowerCase().includes(q);
    const detailsMatch = (item.details || '').toLowerCase().includes(q);
    return titleMatch || idMatch || detailsMatch;
  });

  const filterOptions = [
    { key: 'ALL', label: 'All Records', count: items.length },
    { key: 'INVOICE', label: 'Invoices', count: items.filter((it) => it.entityType === 'INVOICE').length },
    { key: 'PURCHASE', label: 'Purchases', count: items.filter((it) => it.entityType === 'PURCHASE').length },
    { key: 'PRODUCT', label: 'Products', count: items.filter((it) => it.entityType === 'PRODUCT').length },
    { key: 'CUSTOMER', label: 'Customers', count: items.filter((it) => it.entityType === 'CUSTOMER').length },
    { key: 'SUPPLIER', label: 'Suppliers', count: items.filter((it) => it.entityType === 'SUPPLIER').length },
    { key: 'EXPENSE', label: 'Expenses', count: items.filter((it) => it.entityType === 'EXPENSE').length },
  ];

  return (
    <div className="max-w-5xl space-y-5 animate-in fade-in duration-200">
      {/* Top Banner & Actions */}
      <div className="bg-[#FFFFFF] p-5 rounded-xl border border-[#E5DFD7] shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-[#222222] flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-[#A66A35]" />
            <span>Recycle Bin</span>
          </h3>
          <p className="text-xs text-[#5C5852] mt-0.5">
            Deleted items are retained for 15 days before permanent removal. Restore invoices, products, or records anytime.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={fetchItems}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FAF8F5] hover:bg-[#F2EEE8] text-[#5C5852] hover:text-[#222222] border border-[#E5DFD7] font-semibold text-xs rounded-lg transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="bg-[#FFFFFF] p-3 rounded-lg border border-[#E5DFD7] shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-[#8A8278] absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, invoice #, phone..."
              className="w-full pl-9 pr-3 py-1.5 rounded-md border border-[#D4CCC0] bg-[#FAF8F5] text-[#222222] text-xs focus:outline-hidden focus:border-[#A66A35]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2 text-[#8A8278] hover:text-[#222222]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="text-xs text-[#5C5852] font-medium self-end sm:self-auto">
            Showing <span className="font-bold text-[#222222] font-mono">{filteredItems.length}</span> of{' '}
            <span className="font-bold text-[#222222] font-mono">{items.length}</span> records
          </div>
        </div>

        {/* Entity Type Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs pt-1 border-t border-[#F2EEE8]">
          {filterOptions.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setActiveFilter(f.key)}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeFilter === f.key
                  ? 'bg-[#A66A35] text-white shadow-2xs'
                  : 'bg-[#FAF8F5] text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222] border border-[#E5DFD7]'
              }`}
            >
              <span>{f.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                  activeFilter === f.key ? 'bg-white/25 text-white' : 'bg-[#E5DFD7] text-[#5C5852]'
                }`}
              >
                {f.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Recycle Bin Items Table */}
      <div className="bg-[#FFFFFF] rounded-xl border border-[#E5DFD7] shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-[#222222]">
            <thead className="bg-[#FAF8F5] border-b border-[#E5DFD7] text-[#5C5852] uppercase font-bold text-[10px] tracking-wider">
              <tr>
                <th className="py-3 px-4">Record Identifier</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3">Details / Value</th>
                <th className="py-3 px-3">Deleted At</th>
                <th className="py-3 px-3 text-center">Auto-Purge Window</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DFD7]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#5C5852]">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-6 h-6 text-[#A66A35] animate-spin" />
                      <span>Loading recycle bin records...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#5C5852]">
                    <div className="max-w-xs mx-auto space-y-2">
                      <div className="w-12 h-12 rounded-full bg-[#FAF8F5] border border-[#E5DFD7] flex items-center justify-center mx-auto text-[#A66A35]">
                        <Trash2 className="w-6 h-6" />
                      </div>
                      <div className="font-bold text-[#222222] text-sm">Recycle Bin is Empty</div>
                      <p className="text-xs text-[#5C5852]">
                        {searchQuery
                          ? 'No deleted records matched your search query.'
                          : 'No soft-deleted records currently pending recovery or automatic purge.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const days = item.daysRemaining ?? 15;
                  const isExpiringSoon = days <= 3;

                  return (
                    <tr key={`${item.entityType}-${item.id}`} className="hover:bg-[#FAF8F5] transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-[#A66A35]">{item.title || item.identifier}</div>
                        <div className="text-[10px] text-[#5C5852]">{item.identifier}</div>
                      </td>
                      <td className="py-3 px-3">{getEntityBadge(item.entityType)}</td>
                      <td className="py-3 px-3 text-[#5C5852] text-[11px] max-w-xs truncate" title={item.details}>
                        {item.details || '—'}
                      </td>
                      <td className="py-3 px-3 text-[#5C5852] font-mono text-[11px]">
                        {formatDateSafe(item.deletedAt)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            isExpiringSoon
                              ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                              : days <= 7
                              ? 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                              : 'bg-[#F5ECE2] text-[#805025] border-[#E5DFD7]'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          <span>{days} {days === 1 ? 'day' : 'days'} left</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          {/* Recover / Restore Button */}
                          <button
                            type="button"
                            disabled={actionInProgressId === item.id}
                            onClick={() => handleRestore(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#1E6F50] border border-[#A7F3D0] text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                            title="Restore back to active records"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restore</span>
                          </button>

                          {/* Permanent Delete Button */}
                          <button
                            type="button"
                            disabled={actionInProgressId === item.id}
                            onClick={() => setItemToPurge(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                            title="Permanently remove now"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Purge</span>
                          </button>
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

      {/* Confirmation Modal: Permanent Delete */}
      <ActionConfirmModal
        isOpen={!!itemToPurge}
        onClose={() => setItemToPurge(null)}
        onConfirm={handlePermanentDelete}
        isLoading={actionInProgressId === itemToPurge?.id}
        title="Permanent Deletion Warning"
        subtitle="This action cannot be undone."
        message={
          <>
            Are you sure you want to permanently delete record{' '}
            <strong className="text-[#222222] font-mono">{itemToPurge?.title || itemToPurge?.identifier}</strong>?
          </>
        }
        infoCallout={
          itemToPurge ? (
            <div className="space-y-0.5">
              <span className="font-semibold text-[#805025]">{itemToPurge.details}</span>
              <p className="text-[#B91C1C] mt-1 font-semibold">
                ⚠️ This item will be permanently wiped from the database and cannot be recovered from the Recycle Bin.
              </p>
            </div>
          ) : undefined
        }
        confirmLabel={actionInProgressId === itemToPurge?.id ? 'Deleting...' : 'Permanently Delete'}
        variant="danger"
        iconType="trash"
      />
    </div>
  );
};
