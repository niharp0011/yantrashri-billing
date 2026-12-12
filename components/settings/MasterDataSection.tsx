'use client';

import React, { useState, useEffect } from 'react';
import { ActionConfirmModal } from '@/components/common/ActionConfirmModal';
import { AppLoader } from '@/components/ui/AppLoader';
import {
  Database,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Boxes,
  Building2,
  Truck,
  Tags,
  Receipt,
  Wrench,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { toast } from 'sonner';

type MasterSubTab = 'units' | 'godowns' | 'suppliers' | 'categories' | 'expenseCategories' | 'adjustmentReasons';

export const MasterDataSection: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<MasterSubTab>('units');
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');

  // Data states
  const [units, setUnits] = useState<any[]>([]);
  const [godowns, setGodowns] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<any[]>([]);
  const [adjustmentReasons, setAdjustmentReasons] = useState<any[]>([]);

  // Modal states
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [itemToDelete, setItemToDelete] = useState<{ id: string; name: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Form states
  const [unitForm, setUnitForm] = useState({ code: '', name: '', isDefault: false });
  const [godownForm, setGodownForm] = useState({ name: '', location: '', phone: '', managerName: '', isDefault: false });
  const [supplierForm, setSupplierForm] = useState({ name: '', phone: '', email: '', gstin: '', address: '', city: '' });
  const [catForm, setCatForm] = useState({ name: '', description: '' });
  const [expCatForm, setExpCatForm] = useState({ name: '', code: '' });
  const [reasonForm, setReasonForm] = useState({ name: '', type: 'REDUCE' });

  useEffect(() => {
    fetchData();
  }, [activeSubTab]);

  const fetchData = async () => {
    setLoading(true);
    try {
      if (activeSubTab === 'units') {
        const res = await fetch('/api/masters/units');
        const data = await res.json();
        if (data.units) setUnits(data.units);
      } else if (activeSubTab === 'godowns') {
        const res = await fetch('/api/masters/godowns');
        const data = await res.json();
        if (data.godowns) setGodowns(data.godowns);
      } else if (activeSubTab === 'suppliers') {
        const res = await fetch('/api/suppliers');
        const data = await res.json();
        if (data.suppliers) setSuppliers(data.suppliers);
      } else if (activeSubTab === 'categories') {
        const res = await fetch('/api/masters/categories');
        const data = await res.json();
        if (data.categories) setCategories(data.categories);
      } else if (activeSubTab === 'expenseCategories') {
        const res = await fetch('/api/masters/expense-categories');
        const data = await res.json();
        if (data.categories) setExpenseCategories(data.categories);
      } else if (activeSubTab === 'adjustmentReasons') {
        const res = await fetch('/api/masters/adjustment-reasons');
        const data = await res.json();
        if (data.reasons) setAdjustmentReasons(data.reasons);
      }
    } catch {
      toast.error('Failed to load master records');
    } finally {
      setLoading(false);
    }
  };

  // Open Add Modal
  const handleOpenAdd = () => {
    setEditingItem(null);
    setUnitForm({ code: '', name: '', isDefault: false });
    setGodownForm({ name: '', location: '', phone: '', managerName: '', isDefault: false });
    setSupplierForm({ name: '', phone: '', email: '', gstin: '', address: '', city: '' });
    setCatForm({ name: '', description: '' });
    setExpCatForm({ name: '', code: '' });
    setReasonForm({ name: '', type: 'REDUCE' });
    setShowModal(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (item: any) => {
    setEditingItem(item);
    if (activeSubTab === 'units') {
      setUnitForm({ code: item.code, name: item.name, isDefault: Boolean(item.isDefault) });
    } else if (activeSubTab === 'godowns') {
      setGodownForm({
        name: item.name,
        location: item.location || '',
        phone: item.phone || '',
        managerName: item.managerName || '',
        isDefault: Boolean(item.isDefault),
      });
    } else if (activeSubTab === 'suppliers') {
      setSupplierForm({
        name: item.name,
        phone: item.phone,
        email: item.email || '',
        gstin: item.gstin || '',
        address: item.address || '',
        city: item.city || '',
      });
    } else if (activeSubTab === 'categories') {
      setCatForm({ name: item.name, description: item.description || '' });
    } else if (activeSubTab === 'expenseCategories') {
      setExpCatForm({ name: item.name, code: item.code || '' });
    } else if (activeSubTab === 'adjustmentReasons') {
      setReasonForm({ name: item.name, type: item.type || 'REDUCE' });
    }
    setShowModal(true);
  };

  // Save Item
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const isEdit = Boolean(editingItem);
    let url = '';
    let method = isEdit ? 'PUT' : 'POST';
    let body: any = {};

    if (activeSubTab === 'units') {
      url = isEdit ? `/api/masters/units/${editingItem.id}` : '/api/masters/units';
      body = unitForm;
    } else if (activeSubTab === 'godowns') {
      url = isEdit ? `/api/masters/godowns/${editingItem.id}` : '/api/masters/godowns';
      body = godownForm;
    } else if (activeSubTab === 'suppliers') {
      url = isEdit ? `/api/suppliers/${editingItem.id}` : '/api/suppliers';
      body = supplierForm;
    } else if (activeSubTab === 'categories') {
      url = isEdit ? `/api/masters/categories/${editingItem.id}` : '/api/masters/categories';
      body = catForm;
    } else if (activeSubTab === 'expenseCategories') {
      url = isEdit ? `/api/masters/expense-categories/${editingItem.id}` : '/api/masters/expense-categories';
      body = expCatForm;
    } else if (activeSubTab === 'adjustmentReasons') {
      url = isEdit ? `/api/masters/adjustment-reasons/${editingItem.id}` : '/api/masters/adjustment-reasons';
      body = reasonForm;
    }

    setIsSaving(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save record');

      toast.success(isEdit ? 'Record updated' : 'Record created successfully');
      setShowModal(false);
      fetchData();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // Delete Item
  const handleDelete = (id: string, name: string) => {
    setItemToDelete({ id, name });
  };

  const handleConfirmDelete = async () => {
    if (!itemToDelete) return;
    setIsDeleting(true);

    let url = '';
    if (activeSubTab === 'units') url = `/api/masters/units/${itemToDelete.id}`;
    else if (activeSubTab === 'godowns') url = `/api/masters/godowns/${itemToDelete.id}`;
    else if (activeSubTab === 'suppliers') url = `/api/suppliers/${itemToDelete.id}`;
    else if (activeSubTab === 'categories') url = `/api/masters/categories/${itemToDelete.id}`;
    else if (activeSubTab === 'expenseCategories') url = `/api/masters/expense-categories/${itemToDelete.id}`;
    else if (activeSubTab === 'adjustmentReasons') url = `/api/masters/adjustment-reasons/${itemToDelete.id}`;

    try {
      const res = await fetch(url, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete');

      toast.success(data.message || 'Item removed successfully');
      setItemToDelete(null);
      fetchData();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  const navSubTabs = [
    { key: 'units', label: 'Units Master', icon: Boxes },
    { key: 'godowns', label: 'Godowns / Warehouses', icon: Building2 },
    { key: 'suppliers', label: 'Suppliers & Vendors', icon: Truck },
    { key: 'categories', label: 'Product Categories', icon: Tags },
    { key: 'expenseCategories', label: 'Expense Categories', icon: Receipt },
    { key: 'adjustmentReasons', label: 'Adjustment Reasons', icon: Wrench },
  ];

  return (
    <div className="max-w-5xl space-y-5">
      {/* Top Banner */}
      <div className="bg-[#FFFFFF] p-5 rounded-xl border border-[#E5DFD7] shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-[#222222] flex items-center gap-2">
            <Database className="w-5 h-5 text-[#A66A35]" />
            <span>Tax & Unit Settings</span>
          </h3>
          <p className="text-xs text-[#5C5852] mt-0.5">
            Manage GST tax rates, units of measurement (UQC), product categories, and godown storage locations.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs shadow-2xs transition-all cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Record</span>
        </button>
      </div>

      {/* Sub-Tab Navigation Pills */}
      <div className="bg-[#FFFFFF] p-2 rounded-xl border border-[#E5DFD7] shadow-2xs flex flex-wrap gap-1.5 text-xs">
        {navSubTabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setActiveSubTab(key as MasterSubTab);
              setSearch('');
            }}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg font-semibold transition-all cursor-pointer ${
              activeSubTab === key
                ? 'bg-[#A66A35] text-white shadow-2xs'
                : 'text-[#5C5852] hover:bg-[#FAF8F5] hover:text-[#222222]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Content Table Container */}
      <div className="bg-[#FFFFFF] rounded-2xl border border-[#E5DFD7] shadow-2xs overflow-hidden">
        {/* Table Toolbar */}
        <div className="p-3 border-b border-[#E5DFD7] bg-[#FAF8F5] flex items-center justify-between gap-3 text-xs">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-[#8A8278] absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search records..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#D4CCC0] bg-[#FFFFFF] text-xs text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
            />
          </div>
          <span className="text-[11px] text-[#5C5852] font-semibold">
            {activeSubTab === 'units' && `${units.length} units`}
            {activeSubTab === 'godowns' && `${godowns.length} warehouses`}
            {activeSubTab === 'suppliers' && `${suppliers.length} suppliers`}
            {activeSubTab === 'categories' && `${categories.length} categories`}
            {activeSubTab === 'expenseCategories' && `${expenseCategories.length} expense categories`}
            {activeSubTab === 'adjustmentReasons' && `${adjustmentReasons.length} adjustment reasons`}
          </span>
        </div>

        {/* Table Body */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#F2EEE8] text-[#5C5852] uppercase text-[10px] font-bold border-b border-[#E5DFD7]">
              {activeSubTab === 'units' && (
                <tr>
                  <th className="py-2.5 px-4">Code</th>
                  <th className="py-2.5 px-4">Full Unit Name</th>
                  <th className="py-2.5 px-3 text-center">Default</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              )}
              {activeSubTab === 'godowns' && (
                <tr>
                  <th className="py-2.5 px-4">Warehouse Name</th>
                  <th className="py-2.5 px-3">Code</th>
                  <th className="py-2.5 px-4">Address / Location</th>
                  <th className="py-2.5 px-3">Contact</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              )}
              {activeSubTab === 'suppliers' && (
                <tr>
                  <th className="py-2.5 px-4">Supplier / Vendor</th>
                  <th className="py-2.5 px-3">Phone</th>
                  <th className="py-2.5 px-3">GSTIN</th>
                  <th className="py-2.5 px-4">Address</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              )}
              {activeSubTab === 'categories' && (
                <tr>
                  <th className="py-2.5 px-4">Category Name</th>
                  <th className="py-2.5 px-6">Description / Notes</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              )}
              {activeSubTab === 'expenseCategories' && (
                <tr>
                  <th className="py-2.5 px-4">Category Name</th>
                  <th className="py-2.5 px-4">Internal Code</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              )}
              {activeSubTab === 'adjustmentReasons' && (
                <tr>
                  <th className="py-2.5 px-4">Reason Name</th>
                  <th className="py-2.5 px-3 text-center">Type</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-[#E5DFD7]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-0">
                    <AppLoader size="lg" label="Loading master records..." />
                  </td>
                </tr>
              ) : (
                <>
                  {/* UNITS LIST */}
                  {activeSubTab === 'units' &&
                    units
                      .filter((u) => !search || u.code.toLowerCase().includes(search.toLowerCase()) || u.name.toLowerCase().includes(search.toLowerCase()))
                      .map((u) => (
                        <tr key={u.id} className="hover:bg-[#FAF8F5]">
                          <td className="py-2.5 px-4 font-mono font-bold text-[#A66A35]">{u.code}</td>
                          <td className="py-2.5 px-4 font-semibold text-[#222222]">{u.name}</td>
                          <td className="py-2.5 px-3 text-center">
                            {u.isDefault ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#ECFDF5] text-[#1E6F50] border border-[#A7F3D0]">
                                Standard
                              </span>
                            ) : (
                              <span className="text-[#8A8278]">-</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(u)}
                                className="p-1 text-[#5C5852] hover:text-[#A66A35] hover:bg-[#F5ECE2] rounded"
                                title="Edit Unit"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(u.id, u.code)}
                                className="p-1 text-[#5C5852] hover:text-[#B91C1C] hover:bg-[#FEE2E2] rounded"
                                title="Deactivate Unit"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}

                  {/* GODOWNS LIST */}
                  {activeSubTab === 'godowns' &&
                    godowns
                      .filter((g) => !search || g.name.toLowerCase().includes(search.toLowerCase()))
                      .map((g) => (
                        <tr key={g.id} className="hover:bg-[#FAF8F5]">
                          <td className="py-2.5 px-4 font-semibold text-[#222222]">
                            {g.name}
                            {g.isDefault && (
                              <span className="ml-2 px-1.5 py-0.2 rounded text-[10px] font-bold bg-[#ECFDF5] text-[#1E6F50]">
                                Primary
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[#5C5852]">{g.code}</td>
                          <td className="py-2.5 px-4 text-[#5C5852]">{g.location || 'N/A'}</td>
                          <td className="py-2.5 px-3 text-[#5C5852]">
                            {g.managerName ? `${g.managerName} (${g.phone || ''})` : g.phone || 'N/A'}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(g)}
                                className="p-1 text-[#5C5852] hover:text-[#A66A35] hover:bg-[#F5ECE2] rounded"
                                title="Edit Godown"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(g.id, g.name)}
                                className="p-1 text-[#5C5852] hover:text-[#B91C1C] hover:bg-[#FEE2E2] rounded"
                                title="Delete Godown"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}

                  {/* SUPPLIERS LIST */}
                  {activeSubTab === 'suppliers' &&
                    suppliers
                      .filter((s) => !search || s.name.toLowerCase().includes(search.toLowerCase()) || s.phone.includes(search))
                      .map((s) => (
                        <tr key={s.id} className="hover:bg-[#FAF8F5]">
                          <td className="py-2.5 px-4 font-semibold text-[#222222]">{s.name}</td>
                          <td className="py-2.5 px-3 font-mono text-[#5C5852]">{s.phone}</td>
                          <td className="py-2.5 px-3 font-mono font-bold text-[#A66A35]">{s.gstin || 'Unregistered'}</td>
                          <td className="py-2.5 px-4 text-[#5C5852]">{s.address || s.city || 'N/A'}</td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(s)}
                                className="p-1 text-[#5C5852] hover:text-[#A66A35] hover:bg-[#F5ECE2] rounded"
                                title="Edit Supplier"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(s.id, s.name)}
                                className="p-1 text-[#5C5852] hover:text-[#B91C1C] hover:bg-[#FEE2E2] rounded"
                                title="Move to Recycle Bin"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}

                  {/* CATEGORIES LIST */}
                  {activeSubTab === 'categories' &&
                    categories
                      .filter((c) => !search || c.name.toLowerCase().includes(search.toLowerCase()))
                      .map((c) => (
                        <tr key={c.id} className="hover:bg-[#FAF8F5]">
                          <td className="py-2.5 px-4 font-semibold text-[#222222]">{c.name}</td>
                          <td className="py-2.5 px-6 text-[#5C5852]">{c.description || 'General Category'}</td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(c)}
                                className="p-1 text-[#5C5852] hover:text-[#A66A35] hover:bg-[#F5ECE2] rounded"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(c.id, c.name)}
                                className="p-1 text-[#5C5852] hover:text-[#B91C1C] hover:bg-[#FEE2E2] rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}

                  {/* EXPENSE CATEGORIES LIST */}
                  {activeSubTab === 'expenseCategories' &&
                    expenseCategories
                      .filter((ec) => !search || ec.name.toLowerCase().includes(search.toLowerCase()))
                      .map((ec) => (
                        <tr key={ec.id} className="hover:bg-[#FAF8F5]">
                          <td className="py-2.5 px-4 font-semibold text-[#222222]">{ec.name}</td>
                          <td className="py-2.5 px-4 font-mono text-[#5C5852]">{ec.code || 'OTHER'}</td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(ec)}
                                className="p-1 text-[#5C5852] hover:text-[#A66A35] hover:bg-[#F5ECE2] rounded"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(ec.id, ec.name)}
                                className="p-1 text-[#5C5852] hover:text-[#B91C1C] hover:bg-[#FEE2E2] rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}

                  {/* ADJUSTMENT REASONS LIST */}
                  {activeSubTab === 'adjustmentReasons' &&
                    adjustmentReasons
                      .filter((ar) => !search || ar.name.toLowerCase().includes(search.toLowerCase()))
                      .map((ar) => (
                        <tr key={ar.id} className="hover:bg-[#FAF8F5]">
                          <td className="py-2.5 px-4 font-semibold text-[#222222]">{ar.name}</td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                ar.type === 'ADD'
                                  ? 'bg-[#ECFDF5] text-[#1E6F50] border border-[#A7F3D0]'
                                  : 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]'
                              }`}
                            >
                              {ar.type === 'ADD' ? 'Stock Add (+)' : 'Stock Reduce (-)'}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(ar)}
                                className="p-1 text-[#5C5852] hover:text-[#A66A35] hover:bg-[#F5ECE2] rounded"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(ar.id, ar.name)}
                                className="p-1 text-[#5C5852] hover:text-[#B91C1C] hover:bg-[#FEE2E2] rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dynamic Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5DFD7]">
              <h3 className="font-bold text-sm text-[#222222]">
                {editingItem ? 'Update Record' : 'Add New Record'} (
                {activeSubTab === 'units' && 'Unit'}
                {activeSubTab === 'godowns' && 'Godown'}
                {activeSubTab === 'suppliers' && 'Supplier'}
                {activeSubTab === 'categories' && 'Category'}
                {activeSubTab === 'expenseCategories' && 'Expense Category'}
                {activeSubTab === 'adjustmentReasons' && 'Adjustment Reason'}
                )
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-[#5C5852] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3">
              {/* Unit Form */}
              {activeSubTab === 'units' && (
                <>
                  <div>
                    <label className="block font-semibold text-[#222222] mb-1">Unit Code *</label>
                    <input
                      type="text"
                      required
                      value={unitForm.code}
                      disabled={Boolean(editingItem)}
                      onChange={(e) => setUnitForm({ ...unitForm, code: e.target.value.toUpperCase() })}
                      placeholder="e.g. GM, ML, BOX, PCS"
                      className="w-full border border-[#D4CCC0] rounded-lg p-2 font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#222222] mb-1">Unit Full Name *</label>
                    <input
                      type="text"
                      required
                      value={unitForm.name}
                      onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })}
                      placeholder="e.g. Grams, Millilitres"
                      className="w-full border border-[#D4CCC0] rounded-lg p-2"
                    />
                  </div>
                </>
              )}

              {/* Godown Form */}
              {activeSubTab === 'godowns' && (
                <>
                  <div>
                    <label className="block font-semibold text-[#222222] mb-1">Godown / Warehouse Name *</label>
                    <input
                      type="text"
                      required
                      value={godownForm.name}
                      onChange={(e) => setGodownForm({ ...godownForm, name: e.target.value })}
                      placeholder="e.g. Rajkot Distribution Godown"
                      className="w-full border border-[#D4CCC0] rounded-lg p-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#222222] mb-1">Location Address</label>
                    <input
                      type="text"
                      value={godownForm.location}
                      onChange={(e) => setGodownForm({ ...godownForm, location: e.target.value })}
                      placeholder="e.g. Plot 15, GIDC Phase 3"
                      className="w-full border border-[#D4CCC0] rounded-lg p-2"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">Manager Name</label>
                      <input
                        type="text"
                        value={godownForm.managerName}
                        onChange={(e) => setGodownForm({ ...godownForm, managerName: e.target.value })}
                        placeholder="Manager Name"
                        className="w-full border border-[#D4CCC0] rounded-lg p-2"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">Phone Number</label>
                      <input
                        type="text"
                        value={godownForm.phone}
                        onChange={(e) => setGodownForm({ ...godownForm, phone: e.target.value })}
                        placeholder="10-digit mobile number"
                        className="w-full border border-[#D4CCC0] rounded-lg p-2 font-mono"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Supplier Form */}
              {activeSubTab === 'suppliers' && (
                <>
                  <div>
                    <label className="block font-semibold text-[#222222] mb-1">Company / Supplier Name *</label>
                    <input
                      type="text"
                      required
                      value={supplierForm.name}
                      onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
                      placeholder="e.g. Apex Industrial Supplies"
                      className="w-full border border-[#D4CCC0] rounded-lg p-2"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">Phone Number *</label>
                      <input
                        type="text"
                        required
                        value={supplierForm.phone}
                        onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
                        placeholder="10-digit mobile number"
                        className="w-full border border-[#D4CCC0] rounded-lg p-2 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#222222] mb-1">GSTIN</label>
                      <input
                        type="text"
                        value={supplierForm.gstin}
                        onChange={(e) => setSupplierForm({ ...supplierForm, gstin: e.target.value.toUpperCase() })}
                        placeholder="15-character GSTIN"
                        className="w-full border border-[#D4CCC0] rounded-lg p-2 font-mono uppercase"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#222222] mb-1">Address</label>
                    <input
                      type="text"
                      value={supplierForm.address}
                      onChange={(e) => setSupplierForm({ ...supplierForm, address: e.target.value })}
                      placeholder="Enter supplier address"
                      className="w-full border border-[#D4CCC0] rounded-lg p-2"
                    />
                  </div>
                </>
              )}

              {/* Category Form */}
              {activeSubTab === 'categories' && (
                <>
                  <div>
                    <label className="block font-semibold text-[#222222] mb-1">Category Name *</label>
                    <input
                      type="text"
                      required
                      value={catForm.name}
                      onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                      placeholder="e.g. Sanitaryware, Hardware"
                      className="w-full border border-[#D4CCC0] rounded-lg p-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#222222] mb-1">Description / Notes</label>
                    <input
                      type="text"
                      value={catForm.description}
                      onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                      placeholder="e.g. Bathroom fittings and valves"
                      className="w-full border border-[#D4CCC0] rounded-lg p-2"
                    />
                  </div>
                </>
              )}

              {/* Expense Category Form */}
              {activeSubTab === 'expenseCategories' && (
                <>
                  <div>
                    <label className="block font-semibold text-[#222222] mb-1">Expense Category Name *</label>
                    <input
                      type="text"
                      required
                      value={expCatForm.name}
                      onChange={(e) => setExpCatForm({ ...expCatForm, name: e.target.value })}
                      placeholder="e.g. Shop Rent / Bhada"
                      className="w-full border border-[#D4CCC0] rounded-lg p-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#222222] mb-1">Internal Code (Optional)</label>
                    <input
                      type="text"
                      value={expCatForm.code}
                      onChange={(e) => setExpCatForm({ ...expCatForm, code: e.target.value.toUpperCase() })}
                      placeholder="e.g. RENT, FUEL"
                      className="w-full border border-[#D4CCC0] rounded-lg p-2 font-mono uppercase"
                    />
                  </div>
                </>
              )}

              {/* Adjustment Reason Form */}
              {activeSubTab === 'adjustmentReasons' && (
                <>
                  <div>
                    <label className="block font-semibold text-[#222222] mb-1">Reason Name *</label>
                    <input
                      type="text"
                      required
                      value={reasonForm.name}
                      onChange={(e) => setReasonForm({ ...reasonForm, name: e.target.value })}
                      placeholder="e.g. Broken in transit"
                      className="w-full border border-[#D4CCC0] rounded-lg p-2"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#222222] mb-1">Type *</label>
                    <select
                      value={reasonForm.type}
                      onChange={(e) => setReasonForm({ ...reasonForm, type: e.target.value })}
                      className="w-full border border-[#D4CCC0] rounded-lg p-2"
                    >
                      <option value="REDUCE">Stock Reduction / Wastage / Damage (-)</option>
                      <option value="ADD">Stock Add / Found Surplus (+)</option>
                    </select>
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E5DFD7]">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-[#D4CCC0] rounded-lg text-[#5C5852] hover:bg-[#F2EEE8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-lg shadow-2xs disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isSaving && <AppLoader size="sm" onDark />}
                  <span>{isSaving ? 'Saving...' : 'Save Record'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Item Confirmation Modal */}
      <ActionConfirmModal
        isOpen={!!itemToDelete}
        onClose={() => setItemToDelete(null)}
        onConfirm={handleConfirmDelete}
        isLoading={isDeleting}
        title="Remove Master Record?"
        subtitle="Deletes this master entry from database"
        message={
          <>
            Are you sure you want to remove <strong className="text-[#222222]">{itemToDelete?.name}</strong>?
          </>
        }
        infoCallout={
          <>
            ℹ️ Existing transactions that reference this record will remain intact, but it will no longer appear in new dropdowns or quick selections.
          </>
        }
        confirmLabel={isDeleting ? 'Removing...' : 'Confirm Remove'}
        variant="danger"
        iconType="trash"
      />
    </div>
  );
};
