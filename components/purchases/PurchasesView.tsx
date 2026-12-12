'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { SearchableSelect, SelectOption } from '@/components/ui/SearchableSelect';
import { ActionConfirmModal } from '@/components/common/ActionConfirmModal';
import { AppLoader } from '@/components/ui/AppLoader';
import { PackagePlus, Plus, Search, FileText, Truck, X, Pencil, Trash2, AlertTriangle, Building2 } from 'lucide-react';
import { toast } from 'sonner';

export const PurchasesView: React.FC = () => {
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<'bills' | 'suppliers'>('bills');
  const [purchases, setPurchases] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [loading, setLoading] = useState(true);

  // Quick Add Supplier Modal
  const [showAddSupplierModal, setShowAddSupplierModal] = useState(false);
  const [newSupplierData, setNewSupplierData] = useState({
    name: '',
    phone: '',
    email: '',
    gstin: '',
    address: '',
    city: '',
  });

  // Add Form
  const [supplierId, setSupplierId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [supplierBillNo, setSupplierBillNo] = useState('');
  const [paymentMode, setPaymentMode] = useState('BANK');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<any[]>([
    { productId: '', productName: '', quantity: 1, unitPrice: 0, gstRate: 18 },
  ]);

  // Edit State & Form
  const [editPurchase, setEditPurchase] = useState<any | null>(null);
  const [editSupplierId, setEditSupplierId] = useState('');
  const [editSupplierName, setEditSupplierName] = useState('');
  const [editSupplierBillNo, setEditSupplierBillNo] = useState('');
  const [editPaymentMode, setEditPaymentMode] = useState('BANK');
  const [editNotes, setEditNotes] = useState('');
  const [editItems, setEditItems] = useState<any[]>([]);
  const [isUpdating, setIsUpdating] = useState(false);

  // Delete State
  const [purchaseToDelete, setPurchaseToDelete] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isSavingSupplier, setIsSavingSupplier] = useState(false);

  useEffect(() => {
    fetchPurchases();
    fetchSuppliersAndProducts();
  }, []);

  const fetchPurchases = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/purchases');
      const data = await res.json();
      if (data.purchases) setPurchases(data.purchases);
    } catch {
      toast.error('Failed to load purchases');
    } finally {
      setLoading(false);
    }
  };

  const fetchSuppliersAndProducts = async () => {
    try {
      const [sRes, pRes] = await Promise.all([fetch('/api/suppliers'), fetch('/api/products')]);
      const sData = await sRes.json();
      const pData = await pRes.json();
      if (sData.suppliers) setSuppliers(sData.suppliers);
      if (pData.products) setProducts(pData.products);
    } catch {
      // ignore
    }
  };

  const handleAddItemRow = (isEdit: boolean = false) => {
    if (isEdit) {
      setEditItems([...editItems, { productId: '', productName: '', quantity: 1, unitPrice: 0, gstRate: 18 }]);
    } else {
      setItems([...items, { productId: '', productName: '', quantity: 1, unitPrice: 0, gstRate: 18 }]);
    }
  };

  const handleRemoveItemRow = (index: number, isEdit: boolean = false) => {
    if (isEdit) {
      if (editItems.length <= 1) return;
      setEditItems(editItems.filter((_, i) => i !== index));
    } else {
      if (items.length <= 1) return;
      setItems(items.filter((_, i) => i !== index));
    }
  };

  const handleUpdateItem = (index: number, field: string, val: any, isEdit: boolean = false) => {
    const list = isEdit ? [...editItems] : [...items];
    list[index][field] = val;
    if (field === 'productId') {
      const found = products.find((p) => p.id === val);
      if (found) {
        list[index].productName = found.name;
        list[index].unitPrice = found.purchaseRate;
        list[index].gstRate = found.gstRate;
      }
    }
    if (isEdit) {
      setEditItems(list);
    } else {
      setItems(list);
    }
  };

  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId && !supplierName) {
      toast.error('Please select a supplier');
      return;
    }

    setIsCreating(true);
    try {
      const res = await fetch('/api/purchases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId: supplierId || null,
          supplierName: supplierName || 'National Agency',
          supplierBillNo,
          paymentMode,
          notes,
          items,
          paidAmount: 0,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to record purchase');

      toast.success('Purchase recorded and inventory stock updated!');
      setShowAddModal(false);
      setSupplierBillNo('');
      setNotes('');
      setItems([{ productId: '', productName: '', quantity: 1, unitPrice: 0, gstRate: 18 }]);
      fetchPurchases();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsCreating(false);
    }
  };

  const handleOpenEdit = (p: any) => {
    setEditPurchase(p);
    setEditSupplierId(p.supplierId || '');
    setEditSupplierName(p.supplierName || '');
    setEditSupplierBillNo(p.supplierBillNo || '');
    setEditPaymentMode(p.paymentMode || 'BANK');
    setEditNotes(p.notes || '');
    setEditItems(
      p.items && p.items.length > 0
        ? p.items.map((it: any) => ({
            productId: it.productId || '',
            productName: it.productName,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            gstRate: it.gstRate,
          }))
        : [{ productId: '', productName: '', quantity: 1, unitPrice: 0, gstRate: 18 }]
    );
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editPurchase) return;
    setIsUpdating(true);

    try {
      const res = await fetch(`/api/purchases/${editPurchase.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId: editSupplierId || null,
          supplierName: editSupplierName,
          supplierBillNo: editSupplierBillNo,
          paymentMode: editPaymentMode,
          notes: editNotes,
          items: editItems,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update purchase');

      toast.success('Purchase updated & inventory reconciled!');
      setEditPurchase(null);
      fetchPurchases();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!purchaseToDelete) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/purchases/${purchaseToDelete.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete purchase');

      toast.success(data.message || 'Purchase moved to 15-day Recycle Bin');
      setPurchaseToDelete(null);
      fetchPurchases();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  // Quick Add Supplier
  const handleQuickAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupplierData.name || !newSupplierData.phone) {
      toast.error('Supplier name and phone are required');
      return;
    }

    setIsSavingSupplier(true);
    try {
      const res = await fetch('/api/suppliers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSupplierData),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add supplier');

      toast.success(`Supplier "${data.supplier.name}" created`);
      setShowAddSupplierModal(false);
      setNewSupplierData({ name: '', phone: '', email: '', gstin: '', address: '', city: '' });
      await fetchSuppliersAndProducts();

      // Auto-select newly created supplier
      setSupplierId(data.supplier.id);
      setSupplierName(data.supplier.name);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSavingSupplier(false);
    }
  };

  // Searchable Select Options
  const supplierOptions: SelectOption[] = useMemo(() => {
    return suppliers.map((s) => ({
      value: s.id,
      label: s.name,
      subLabel: s.phone ? `Phone: ${s.phone}` : undefined,
      badge: s.gstin ? s.gstin.slice(0, 8) + '...' : undefined,
    }));
  }, [suppliers]);

  const productOptions: SelectOption[] = useMemo(() => {
    return products.map((p) => ({
      value: p.id,
      label: p.name,
      subLabel: `Cost: ₹${p.purchaseRate} • Stock: ${p.currentStock} ${p.unit}`,
      badge: p.sku,
    }));
  }, [products]);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#FAF8F5] text-[#222222]">
      {/* Top Header */}
      <div className="p-4 bg-[#FFFFFF] border-b border-[#E5DFD7] flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <div>
          <h2 className="text-base font-bold text-[#222222] flex items-center gap-2">
            <PackagePlus className="w-5 h-5 text-[#A66A35]" />
            <span>{t('navPurchases')}</span>
          </h2>
          <p className="text-xs text-[#5C5852] mt-0.5">{t('purchasesSubtitle')}</p>
        </div>

        {activeTab === 'bills' ? (
          <button
            type="button"
            onClick={() => {
              if (suppliers.length > 0 && !supplierId) {
                setSupplierId(suppliers[0].id);
                setSupplierName(suppliers[0].name);
              }
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs shadow-2xs active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Record Purchase</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowAddSupplierModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs shadow-2xs active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Supplier</span>
          </button>
        )}
      </div>

      {/* Clean Tabs Navigation Bar */}
      <div className="px-4 py-2 bg-[#FAF8F5] border-b border-[#E5DFD7] flex flex-wrap items-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => setActiveTab('bills')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-xs transition-all cursor-pointer ${
            activeTab === 'bills'
              ? 'bg-[#A66A35] text-white shadow-2xs'
              : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222]'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Purchase Bills ({purchases.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('suppliers')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-xs transition-all cursor-pointer ${
            activeTab === 'suppliers'
              ? 'bg-[#A66A35] text-white shadow-2xs'
              : 'text-[#5C5852] hover:bg-[#F2EEE8] hover:text-[#222222]'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Suppliers Directory ({suppliers.length})</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === 'bills' ? (
          <div className="bg-[#FFFFFF] border border-[#E5DFD7] rounded-xl overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse max-lg:min-w-[720px]">
              <thead className="bg-[#F2EEE8] text-[#5C5852] uppercase text-[10px] font-bold sticky top-0 border-b border-[#E5DFD7] tracking-wider z-10">
                <tr>
                  <th className="py-2.5 px-4">Purchase No</th>
                  <th className="py-2.5 px-3">Supplier Invoice</th>
                  <th className="py-2.5 px-3">Supplier Name</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3 text-right">Taxable</th>
                  <th className="py-2.5 px-3 text-right">Tax (GST)</th>
                  <th className="py-2.5 px-3 text-right">Grand Total</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD7]">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="p-0">
                      <AppLoader size="lg" label="Loading purchases..." />
                    </td>
                  </tr>
                ) : purchases.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-[#5C5852]">
                      No purchase bills recorded yet. Click &quot;Record Purchase&quot; above.
                    </td>
                  </tr>
                ) : (
                  purchases.map((p) => (
                    <tr key={p.id} className="hover:bg-[#FAF8F5] transition-colors">
                      <td className="py-2.5 px-4 font-mono font-bold text-[#A66A35]">{p.purchaseNumber}</td>
                      <td className="py-2.5 px-3 font-mono text-[#222222]">{p.supplierBillNo}</td>
                      <td className="py-2.5 px-3 font-semibold text-[#222222]">{p.supplierName}</td>
                      <td className="py-2.5 px-3 text-[#5C5852]">
                        {new Date(p.date).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#5C5852]">₹{p.subTotal.toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#A66A35]">₹{p.taxTotal.toFixed(2)}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-[#222222]">
                        ₹{p.grandTotal.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ECFDF5] text-[#1E6F50] border border-[#A7F3D0]">
                          {p.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(p)}
                            className="p-1 rounded-md text-[#5C5852] hover:text-[#A66A35] hover:bg-[#F5ECE2] transition-colors cursor-pointer"
                            title="Edit Purchase"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPurchaseToDelete(p)}
                            className="p-1 rounded-md text-[#5C5852] hover:text-[#B91C1C] hover:bg-[#FEE2E2] transition-colors cursor-pointer"
                            title="Delete Purchase (Moves to 15-day Recycle Bin)"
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
        ) : (
          <div className="bg-[#FFFFFF] border border-[#E5DFD7] rounded-xl overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse max-lg:min-w-[640px]">
              <thead className="bg-[#F2EEE8] text-[#5C5852] uppercase text-[10px] font-bold sticky top-0 border-b border-[#E5DFD7] tracking-wider z-10">
                <tr>
                  <th className="py-2.5 px-4">Supplier Name</th>
                  <th className="py-2.5 px-3">Phone</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">GSTIN</th>
                  <th className="py-2.5 px-3">City / Address</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD7]">
                {suppliers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[#5C5852]">
                      No suppliers registered yet. Click &quot;Add Supplier&quot; above.
                    </td>
                  </tr>
                ) : (
                  suppliers.map((s) => (
                    <tr key={s.id} className="hover:bg-[#FAF8F5] transition-colors">
                      <td className="py-2.5 px-4 font-semibold text-[#222222]">{s.name}</td>
                      <td className="py-2.5 px-3 font-mono text-[#5C5852]">{s.phone || '—'}</td>
                      <td className="py-2.5 px-3 text-[#5C5852]">{s.email || '—'}</td>
                      <td className="py-2.5 px-3 font-mono text-[#A66A35] font-bold">{s.gstin || 'Unregistered'}</td>
                      <td className="py-2.5 px-3 text-[#5C5852]">{s.city ? `${s.city}${s.address ? `, ${s.address}` : ''}` : s.address || '—'}</td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSupplierId(s.id);
                            setSupplierName(s.name);
                            setActiveTab('bills');
                            setShowAddModal(true);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#A66A35] hover:text-[#805025] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Record Bill</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </div>
          </div>
        )}
      </div>

      {/* Add Purchase Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5DFD7]">
              <h3 className="font-bold text-sm text-[#222222] flex items-center gap-2">
                <PackagePlus className="w-4 h-4 text-[#A66A35]" />
                <span>Record New Purchase Bill</span>
              </h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="text-[#5C5852] hover:text-[#222222] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePurchase} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                {/* Searchable Supplier Dropdown with + Add Supplier trigger */}
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Select Supplier *</label>
                  <SearchableSelect
                    options={supplierOptions}
                    value={supplierId}
                    onChange={(val) => {
                      setSupplierId(val);
                      const f = suppliers.find((s) => s.id === val);
                      if (f) setSupplierName(f.name);
                    }}
                    onAddNew={() => setShowAddSupplierModal(true)}
                    addNewLabel="Add Supplier"
                    placeholder="Search or select supplier..."
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Supplier Bill / Invoice No. *</label>
                  <input
                    type="text"
                    required
                    value={supplierBillNo}
                    onChange={(e) => setSupplierBillNo(e.target.value)}
                    placeholder="e.g. INV-9042"
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Items Rows */}
              <div className="space-y-2 pt-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-[#222222]">Purchased Items (Will auto-increment stock):</span>
                  <button
                    type="button"
                    onClick={() => handleAddItemRow(false)}
                    className="text-[#A66A35] font-bold hover:underline cursor-pointer"
                  >
                    Add Item
                  </button>
                </div>

                {items.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-5 gap-2 items-center bg-[#FAF8F5] border border-[#E5DFD7] p-2.5 rounded-lg">
                    <div className="col-span-2">
                      <SearchableSelect
                        options={productOptions}
                        value={it.productId}
                        onChange={(val) => handleUpdateItem(idx, 'productId', val, false)}
                        placeholder="Select item..."
                      />
                    </div>
                    <div>
                      <input
                        type="number"
                        min={1}
                        value={it.quantity}
                        onChange={(e) => handleUpdateItem(idx, 'quantity', Number(e.target.value) || 1, false)}
                        placeholder="Qty"
                        className="w-full border border-[#D4CCC0] rounded-md p-1.5 font-mono text-center bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <input
                        type="number"
                        step="0.01"
                        value={it.unitPrice}
                        onChange={(e) => handleUpdateItem(idx, 'unitPrice', Number(e.target.value) || 0, false)}
                        placeholder="Rate ₹"
                        className="w-full border border-[#D4CCC0] rounded-md p-1.5 font-mono text-right bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                      />
                    </div>
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveItemRow(idx, false)}
                        className="text-[#8A8278] hover:text-[#B91C1C] p-1 cursor-pointer"
                        title="Remove Item"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-[#E5DFD7]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-[#D4CCC0] rounded-lg text-[#5C5852] hover:bg-[#F2EEE8] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="px-5 py-2 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-lg shadow-2xs transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isCreating && <AppLoader size="sm" onDark />}
                  <span>{isCreating ? 'Saving...' : 'Confirm Purchase & Update Stock'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Purchase Modal */}
      {editPurchase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5DFD7]">
              <div>
                <h3 className="font-bold text-sm text-[#222222] flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-[#A66A35]" />
                  <span>Update Purchase Record ({editPurchase.purchaseNumber})</span>
                </h3>
                <p className="text-[11px] text-[#5C5852]">Editing items will automatically reconcile inventory stock differences.</p>
              </div>
              <button type="button" onClick={() => setEditPurchase(null)} className="text-[#5C5852] hover:text-[#222222] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Supplier *</label>
                  <SearchableSelect
                    options={supplierOptions}
                    value={editSupplierId}
                    onChange={(val) => {
                      setEditSupplierId(val);
                      const f = suppliers.find((s) => s.id === val);
                      if (f) setEditSupplierName(f.name);
                    }}
                    onAddNew={() => setShowAddSupplierModal(true)}
                    addNewLabel="Add Supplier"
                    placeholder="Select supplier..."
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Supplier Bill / Invoice No. *</label>
                  <input
                    type="text"
                    required
                    value={editSupplierBillNo}
                    onChange={(e) => setEditSupplierBillNo(e.target.value)}
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Items Rows */}
              <div className="space-y-2 pt-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-[#222222]">Purchased Items:</span>
                  <button
                    type="button"
                    onClick={() => handleAddItemRow(true)}
                    className="text-[#A66A35] font-bold hover:underline cursor-pointer"
                  >
                    Add Item
                  </button>
                </div>

                {editItems.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-5 gap-2 items-center bg-[#FAF8F5] border border-[#E5DFD7] p-2.5 rounded-lg">
                    <div className="col-span-2">
                      <SearchableSelect
                        options={productOptions}
                        value={it.productId}
                        onChange={(val) => handleUpdateItem(idx, 'productId', val, true)}
                        placeholder="Select item..."
                      />
                    </div>
                    <div>
                      <input
                        type="number"
                        min={1}
                        value={it.quantity}
                        onChange={(e) => handleUpdateItem(idx, 'quantity', Number(e.target.value) || 1, true)}
                        placeholder="Qty"
                        className="w-full border border-[#D4CCC0] rounded-md p-1.5 font-mono text-center bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <input
                        type="number"
                        step="0.01"
                        value={it.unitPrice}
                        onChange={(e) => handleUpdateItem(idx, 'unitPrice', Number(e.target.value) || 0, true)}
                        placeholder="Rate ₹"
                        className="w-full border border-[#D4CCC0] rounded-md p-1.5 font-mono text-right bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                      />
                    </div>
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveItemRow(idx, true)}
                        className="text-[#8A8278] hover:text-[#B91C1C] p-1 cursor-pointer"
                        title="Remove Item"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="block font-semibold text-[#222222] mb-1">Notes / Remarks</label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Optional purchase notes"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-[#E5DFD7]">
                <button
                  type="button"
                  onClick={() => setEditPurchase(null)}
                  className="px-4 py-2 border border-[#D4CCC0] rounded-lg text-[#5C5852] hover:bg-[#F2EEE8] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="px-5 py-2 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-lg shadow-2xs transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {isUpdating && <AppLoader size="sm" onDark />}
                  <span>{isUpdating ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (15-Day Recycle Bin) */}
      <ActionConfirmModal
        isOpen={!!purchaseToDelete}
        onClose={() => setPurchaseToDelete(null)}
        onConfirm={handleConfirmDelete}
        isLoading={isDeleting}
        title="Delete Purchase Entry?"
        subtitle="Moves record to 15-day Recycle Bin"
        message={
          <>
            Are you sure you want to delete purchase <strong className="text-[#222222]">{purchaseToDelete?.purchaseNumber}</strong> (Supplier Bill: {purchaseToDelete?.supplierBillNo})? Inventory stock added by this purchase will be rolled back.
          </>
        }
        infoCallout={
          <>
            ℹ️ This item can be recovered from the <strong>15-Day Recycle Bin</strong> in Settings within 15 days before automatic permanent removal.
          </>
        }
        confirmLabel={isDeleting ? 'Deleting...' : 'Move to Recycle Bin'}
        variant="danger"
        iconType="trash"
      />

      {/* Quick Add Supplier Modal */}
      {showAddSupplierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5DFD7]">
              <h3 className="font-bold text-sm text-[#222222] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#A66A35]" />
                <span>Add Supplier / Vendor</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddSupplierModal(false)}
                className="text-[#5C5852] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleQuickAddSupplier} className="space-y-3">
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Company / Supplier Name *</label>
                <input
                  type="text"
                  required
                  value={newSupplierData.name}
                  onChange={(e) => setNewSupplierData({ ...newSupplierData, name: e.target.value })}
                  placeholder="e.g. Mahavir Hardware Distributors"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#222222] mb-1">Phone Number *</label>
                <input
                  type="tel"
                  required
                  value={newSupplierData.phone}
                  onChange={(e) => setNewSupplierData({ ...newSupplierData, phone: e.target.value })}
                  placeholder="10-digit mobile number"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#222222] mb-1">GSTIN (Optional)</label>
                <input
                  type="text"
                  value={newSupplierData.gstin}
                  onChange={(e) => setNewSupplierData({ ...newSupplierData, gstin: e.target.value.toUpperCase() })}
                  placeholder="15-character GSTIN"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] font-mono uppercase focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#222222] mb-1">Address / City</label>
                <input
                  type="text"
                  value={newSupplierData.address}
                  onChange={(e) => setNewSupplierData({ ...newSupplierData, address: e.target.value })}
                  placeholder="Shop address & city"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5DFD7]">
                <button
                  type="button"
                  onClick={() => setShowAddSupplierModal(false)}
                  className="px-3 py-1.5 border border-[#D4CCC0] rounded-md text-[#5C5852]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingSupplier}
                  className="px-4 py-1.5 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-md shadow-2xs disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isSavingSupplier && <AppLoader size="sm" onDark />}
                  <span>{isSavingSupplier ? 'Saving...' : 'Save Supplier'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
