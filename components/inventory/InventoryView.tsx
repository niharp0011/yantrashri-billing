'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { BarcodeStickerModal } from './BarcodeStickerModal';
import { SearchableSelect, SelectOption } from '@/components/ui/SearchableSelect';
import { ActionConfirmModal } from '@/components/common/ActionConfirmModal';
import { AppLoader } from '@/components/ui/AppLoader';
import {
  Boxes,
  Plus,
  Search,
  Download,
  Barcode as BarcodeIcon,
  ArrowRightLeft,
  Wrench,
  AlertTriangle,
  Edit2,
  Trash2,
  X,
  Clock,
  Calendar,
} from 'lucide-react';
import { toast } from 'sonner';

export const InventoryView: React.FC<{ profile: any }> = ({ profile }) => {
  const { t, language } = useLanguage();

  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [adjustmentReasons, setAdjustmentReasons] = useState<any[]>([]);
  const [godowns, setGodowns] = useState<any[]>([]);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [filterType, setFilterType] = useState<'ALL' | 'lowStock' | 'expiring'>('ALL');
  const [loading, setLoading] = useState(true);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [showBarcodeModal, setShowBarcodeModal] = useState(false);
  const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [isSkuManual, setIsSkuManual] = useState(false);
  const [productToDelete, setProductToDelete] = useState<any | null>(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [isAdjustingStock, setIsAdjustingStock] = useState(false);
  const [isTransferringStock, setIsTransferringStock] = useState(false);
  const [isSavingQuickMaster, setIsSavingQuickMaster] = useState(false);

  // Quick-Add Master Modals
  const [showQuickUnitModal, setShowQuickUnitModal] = useState(false);
  const [showQuickCategoryModal, setShowQuickCategoryModal] = useState(false);
  const [showQuickGodownModal, setShowQuickGodownModal] = useState(false);
  const [showQuickReasonModal, setShowQuickReasonModal] = useState(false);

  const [quickUnitData, setQuickUnitData] = useState({ code: '', name: '' });
  const [quickCatData, setQuickCatData] = useState({ name: '', description: '' });
  const [quickGodownData, setQuickGodownData] = useState({ name: '', location: '', phone: '' });
  const [quickReasonData, setQuickReasonData] = useState({ name: '', type: 'REDUCE' });

  // Expiry state for Add/Edit
  const [isNoExpiry, setIsNoExpiry] = useState(true);

  // Auto-generate clean SKU from Product Name
  const generateSkuFromName = (name: string): string => {
    if (!name.trim()) return '';
    const clean = name.replace(/[^a-zA-Z0-9\s]/g, '').trim();
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length === 0) return '';
    if (words.length === 1) {
      return `${words[0].slice(0, 6).toUpperCase()}-01`;
    }
    const parts = words.slice(0, 4).map((w, i) => {
      if (/^\d+[a-zA-Z]*$/.test(w)) return w.toUpperCase();
      return w.slice(0, i === 0 ? 4 : 3).toUpperCase();
    });
    return `${parts.join('-')}-01`;
  };

  // Helper to strip leading zeros while typing numeric strings
  const cleanNumericInput = (raw: string): string => {
    if (raw === '') return '';
    // Keep "0." for decimals, otherwise strip leading zeros like "0526" -> "526"
    return raw.replace(/^0+(?=\d)/, '');
  };

  // Form states for Add / Edit (strings for numeric fields so 0 never prefixes typing)
  const [formData, setFormData] = useState({
    name: '',
    nameHi: '',
    nameGu: '',
    sku: '',
    barcode: '',
    category: 'General',
    unit: 'PCS',
    hsnCode: '8471',
    purchaseRate: '',
    sellingPrice: '',
    mrp: '',
    gstRate: 18,
    discountPercent: '',
    currentStock: '',
    minStockAlert: '10',
    batchNo: '',
    expiryDate: null as string | null,
    godownId: null as string | null,
  });

  // Stock Adjustment state
  const [adjProductId, setAdjProductId] = useState('');
  const [adjType, setAdjType] = useState('REDUCE'); // 'ADD' or 'REDUCE'
  const [adjQty, setAdjQty] = useState<string>('1');
  const [adjReason, setAdjReason] = useState('Damaged in Shop / Handling');

  // Godown Transfer state
  const [transProductId, setTransProductId] = useState('');
  const [transFromId, setTransFromId] = useState('');
  const [transToId, setTransToId] = useState('');
  const [transQty, setTransQty] = useState<string>('1');

  useEffect(() => {
    fetchProducts();
    fetchMasters();
  }, [search, selectedCategory, filterType]);

  const fetchMasters = async () => {
    try {
      const [uRes, cRes, gRes, rRes] = await Promise.all([
        fetch('/api/masters/units'),
        fetch('/api/masters/categories'),
        fetch('/api/masters/godowns'),
        fetch('/api/masters/adjustment-reasons'),
      ]);
      const [uData, cData, gData, rData] = await Promise.all([
        uRes.json(),
        cRes.json(),
        gRes.json(),
        rRes.json(),
      ]);

      if (uData.units) setUnits(uData.units);
      if (cData.categories) setCategories(cData.categories);
      if (gData.godowns) {
        setGodowns(gData.godowns);
        if (gData.godowns.length >= 2 && !transFromId) {
          setTransFromId(gData.godowns[0].id);
          setTransToId(gData.godowns[1].id);
        }
      }
      if (rData.reasons) setAdjustmentReasons(rData.reasons);
    } catch {
      // ignore
    }
  };

  const fetchProducts = async () => {
    setLoading(true);
    try {
      let url = `/api/products?search=${encodeURIComponent(search)}`;
      if (selectedCategory !== 'ALL') url += `&category=${encodeURIComponent(selectedCategory)}`;
      if (filterType !== 'ALL') url += `&filter=${filterType}`;

      const res = await fetch(url);
      const data = await res.json();
      if (data.products) {
        setProducts(data.products);
        if (data.products.length > 0 && !adjProductId) {
          setAdjProductId(data.products[0].id);
          setTransProductId(data.products[0].id);
        }
      }
    } catch {
      toast.error('Failed to load inventory');
    } finally {
      setLoading(false);
    }
  };

  const getCleanErrorMessage = (err: unknown, fallback: string): string => {
    const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
    if (!raw || raw.includes('Invalid `') || raw.includes('prisma.') || raw.includes('\n')) {
      return fallback;
    }
    return raw;
  };

  const openEditProductModal = (p: any) => {
    setEditingProduct(p);
    setIsNoExpiry(!p.expiryDate);
    setFormData({
      name: p.name,
      nameHi: p.nameHi || '',
      nameGu: p.nameGu || '',
      sku: p.sku,
      barcode: p.barcode || '',
      category: p.category,
      unit: p.unit,
      hsnCode: p.hsnCode,
      purchaseRate: p.purchaseRate ? String(p.purchaseRate) : '',
      sellingPrice: p.sellingPrice ? String(p.sellingPrice) : '',
      mrp: p.mrp ? String(p.mrp) : '',
      gstRate: p.gstRate,
      discountPercent: p.discountPercent ? String(p.discountPercent) : '',
      currentStock: p.currentStock ? String(p.currentStock) : '',
      minStockAlert: p.minStockAlert ? String(p.minStockAlert) : '',
      batchNo: p.batchNo || '',
      expiryDate: p.expiryDate ? p.expiryDate.split('T')[0] : null,
      godownId: p.godownId || null,
    });
    setShowAddModal(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();

    const purchaseRateNum = Number(formData.purchaseRate) || 0;
    const sellingPriceNum = Number(formData.sellingPrice) || 0;
    const currentStockNum = Number(formData.currentStock) || 0;
    const minStockAlertNum = Number(formData.minStockAlert) || 0;
    const mrpNum = Number(formData.mrp) || 0;
    const discountNum = Number(formData.discountPercent) || 0;

    // Prevent saving product if key values are 0 or empty
    if (purchaseRateNum <= 0) {
      toast.error('Purchase Rate must be greater than 0');
      return;
    }
    if (sellingPriceNum <= 0) {
      toast.error('Selling Rate must be greater than 0');
      return;
    }
    if (currentStockNum <= 0) {
      toast.error('Initial Stock must be greater than 0');
      return;
    }

    setIsSavingProduct(true);
    try {
      const isEditing = Boolean(editingProduct);
      const url = isEditing ? `/api/products/${editingProduct.id}` : '/api/products';
      const method = isEditing ? 'PUT' : 'POST';

      const normalizedGodownId =
        formData.godownId && formData.godownId.trim() !== '' && formData.godownId !== 'none'
          ? formData.godownId.trim()
          : null;

      const payload = {
        ...formData,
        purchaseRate: purchaseRateNum,
        sellingPrice: sellingPriceNum,
        mrp: mrpNum,
        discountPercent: discountNum,
        currentStock: currentStockNum,
        minStockAlert: minStockAlertNum,
        expiryDate: isNoExpiry ? null : formData.expiryDate,
        godownId: normalizedGodownId,
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(getCleanErrorMessage(data.error, 'Failed to save product'));

      toast.success(isEditing ? 'Product updated successfully' : 'Product created successfully');
      setShowAddModal(false);
      setEditingProduct(null);
      fetchProducts();
    } catch (err: any) {
      toast.error(getCleanErrorMessage(err, 'Failed to save product. Please check the fields and try again.'));
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!productToDelete) return;
    setIsDeletingProduct(true);
    try {
      const res = await fetch(`/api/products/${productToDelete.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete');
      toast.success(data.message || 'Product moved to 15-day Recycle Bin');
      setProductToDelete(null);
      fetchProducts();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsDeletingProduct(false);
    }
  };

  // Stock Adjustment Calculation logic
  const selectedAdjProduct = useMemo(() => {
    return products.find((p) => p.id === adjProductId) || null;
  }, [products, adjProductId]);

  const numericAdjQty = Number(adjQty) || 0;

  const projectedAdjStock = useMemo(() => {
    if (!selectedAdjProduct) return 0;
    const cur = selectedAdjProduct.currentStock || 0;
    return adjType === 'ADD' ? cur + numericAdjQty : cur - numericAdjQty;
  }, [selectedAdjProduct, adjType, numericAdjQty]);

  const handleStockAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjProductId) {
      toast.error('Please select a product');
      return;
    }
    if (numericAdjQty <= 0) {
      toast.error('Quantity must be greater than 0');
      return;
    }
    if (adjType === 'REDUCE' && projectedAdjStock < 0) {
      toast.error(`Cannot deduct ${numericAdjQty} items: current stock is only ${selectedAdjProduct?.currentStock || 0}`);
      return;
    }

    setIsAdjustingStock(true);
    try {
      const res = await fetch('/api/inventory/adjustment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: adjProductId,
          adjustmentType: adjType,
          quantity: numericAdjQty,
          reason: adjReason,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Adjustment failed');

      toast.success(`Stock adjusted. New balance: ${data.newStock}`);
      setShowAdjustmentModal(false);
      fetchProducts();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsAdjustingStock(false);
    }
  };

  // Godown Transfer Calculation logic
  const selectedTransProduct = useMemo(() => {
    return products.find((p) => p.id === transProductId) || null;
  }, [products, transProductId]);

  const numericTransQty = Number(transQty) || 0;

  const handleGodownTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (transFromId === transToId) {
      toast.error('Source and destination godowns cannot be identical');
      return;
    }
    if (numericTransQty <= 0) {
      toast.error('Transfer quantity must be greater than 0');
      return;
    }
    if (selectedTransProduct && numericTransQty > selectedTransProduct.currentStock) {
      toast.error(`Transfer quantity (${numericTransQty}) exceeds available stock (${selectedTransProduct.currentStock})`);
      return;
    }

    setIsTransferringStock(true);
    try {
      const res = await fetch('/api/inventory/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: transProductId,
          fromGodownId: transFromId,
          toGodownId: transToId,
          quantity: numericTransQty,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Transfer failed');

      toast.success('Stock transferred between godowns successfully');
      setShowTransferModal(false);
      fetchProducts();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsTransferringStock(false);
    }
  };

  // Quick Master Creations
  const handleQuickAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickUnitData.code || !quickUnitData.name) return;
    setIsSavingQuickMaster(true);
    try {
      const res = await fetch('/api/masters/units', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(quickUnitData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add unit');

      toast.success(`Unit ${data.unit.code} created`);
      setQuickUnitData({ code: '', name: '' });
      setShowQuickUnitModal(false);
      await fetchMasters();
      setFormData((prev) => ({ ...prev, unit: data.unit.code }));
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSavingQuickMaster(false);
    }
  };

  const handleQuickAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCatData.name) return;
    setIsSavingQuickMaster(true);
    try {
      const res = await fetch('/api/masters/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(quickCatData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add category');

      toast.success(`Category "${data.category.name}" created`);
      setQuickCatData({ name: '', description: '' });
      setShowQuickCategoryModal(false);
      await fetchMasters();
      setFormData((prev) => ({ ...prev, category: data.category.name }));
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSavingQuickMaster(false);
    }
  };

  const handleQuickAddGodown = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickGodownData.name) return;
    setIsSavingQuickMaster(true);
    try {
      const res = await fetch('/api/masters/godowns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(quickGodownData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add godown');

      toast.success(`Godown "${data.godown.name}" created`);
      setQuickGodownData({ name: '', location: '', phone: '' });
      setShowQuickGodownModal(false);
      await fetchMasters();
      if (showAddModal && data.godown?.id) {
        setFormData((prev) => ({ ...prev, godownId: data.godown.id }));
      }
    } catch (err: any) {
      toast.error(getCleanErrorMessage(err, 'Failed to add godown'));
    } finally {
      setIsSavingQuickMaster(false);
    }
  };

  const handleQuickAddReason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickReasonData.name) return;
    setIsSavingQuickMaster(true);
    try {
      const res = await fetch('/api/masters/adjustment-reasons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(quickReasonData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add reason');

      toast.success(`Adjustment reason created`);
      setQuickReasonData({ name: '', type: 'REDUCE' });
      setShowQuickReasonModal(false);
      await fetchMasters();
      setAdjReason(data.reason.name);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSavingQuickMaster(false);
    }
  };

  // Options for Dropdowns
  const unitOptions: SelectOption[] = units.map((u) => ({
    value: u.code,
    label: `${u.code} (${u.name})`,
    badge: u.code,
  }));

  const categoryOptions: SelectOption[] = categories.map((c) => ({
    value: c.name,
    label: c.name,
  }));

  const categoryFilterOptions: SelectOption[] = [
    { value: 'ALL', label: 'All Categories' },
    ...categories.map((c) => ({ value: c.name, label: c.name })),
  ];

  const gstSlabOptions: SelectOption[] = [
    { value: '0', label: '0% (Exempt)' },
    { value: '5', label: '5% GST Slab' },
    { value: '12', label: '12% GST Slab' },
    { value: '18', label: '18% GST Slab (Standard)' },
    { value: '28', label: '28% GST Slab (Luxury)' },
  ];

  const productOptions: SelectOption[] = products.map((p) => ({
    value: p.id,
    label: p.name,
    subLabel: `Stock: ${p.currentStock} ${p.unit} • ₹${p.sellingPrice}`,
    badge: p.sku,
  }));

  const godownOptions: SelectOption[] = godowns.map((g) => ({
    value: g.id,
    label: g.name,
    subLabel: g.location || undefined,
    badge: g.code,
  }));

  const reasonOptions: SelectOption[] = adjustmentReasons.map((r) => ({
    value: r.name,
    label: r.name,
    badge: r.type,
  }));

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#FAF8F5] text-[#222222]">
      {/* Top Header & Primary Action */}
      <div className="p-4 bg-[#FFFFFF] border-b border-[#E5DFD7] flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <div>
          <h2 className="text-base font-bold text-[#222222] flex items-center gap-2">
            <Boxes className="w-5 h-5 text-[#A66A35]" />
            <span>{t('navInventory')}</span>
          </h2>
          <p className="text-xs text-[#5C5852] mt-0.5">{t('itemsSubtitle')}</p>
        </div>

        <div className="flex items-center gap-2">
          {/* + Add Item */}
          <button
            type="button"
            onClick={() => {
              setEditingProduct(null);
              setIsNoExpiry(true);
              setFormData({
                name: '',
                nameHi: '',
                nameGu: '',
                sku: `SKU-${Date.now().toString().slice(-6)}`,
                barcode: '',
                category: categories[0]?.name || 'General',
                unit: units[0]?.code || 'PCS',
                hsnCode: '8471',
                purchaseRate: '',
                sellingPrice: '',
                mrp: '',
                gstRate: 18,
                discountPercent: '',
                currentStock: '',
                minStockAlert: '10',
                batchNo: '',
                expiryDate: null,
                godownId: godowns[0]?.id || null,
              });
              setIsSkuManual(false);
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs shadow-2xs active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Item</span>
          </button>
        </div>
      </div>

      {/* Clean Workflow Action Tabs */}
      <div className="px-4 py-2 bg-[#FAF8F5] border-b border-[#E5DFD7] flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="px-3 py-1.5 rounded-lg font-bold text-xs bg-[#A66A35] text-white shadow-2xs max-sm:min-h-[38px] inline-flex items-center">
            Item List ({products.length})
          </span>

          {/* Barcode Generator Action Tab */}
          <button
            type="button"
            onClick={() => setShowBarcodeModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4CCC0] bg-[#FFFFFF] text-[#222222] hover:bg-[#F2EEE8] font-medium transition-colors cursor-pointer max-sm:min-h-[38px]"
          >
            <BarcodeIcon className="w-3.5 h-3.5 text-[#5C5852]" />
            <span>Barcode Generator</span>
          </button>

          {/* Stock Adjustment Action Tab */}
          <button
            type="button"
            onClick={() => {
              if (products.length > 0 && !adjProductId) {
                setAdjProductId(products[0].id);
              }
              setAdjQty('1');
              setShowAdjustmentModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4CCC0] bg-[#FFFFFF] text-[#222222] hover:bg-[#F2EEE8] font-medium transition-colors cursor-pointer max-sm:min-h-[38px]"
          >
            <Wrench className="w-3.5 h-3.5 text-[#B45309]" />
            <span>Stock Adjustments</span>
          </button>

          {/* Godown Transfer Action Tab */}
          <button
            type="button"
            onClick={() => {
              if (products.length > 0 && !transProductId) {
                setTransProductId(products[0].id);
              }
              setTransQty('1');
              setShowTransferModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4CCC0] bg-[#FFFFFF] text-[#222222] hover:bg-[#F2EEE8] font-medium transition-colors cursor-pointer max-sm:min-h-[38px]"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 text-[#A66A35]" />
            <span>Godown Transfers</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {/* Excel Export */}
          <a
            href="/api/products/bulk"
            download
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4CCC0] bg-[#FFFFFF] text-[#1E6F50] hover:bg-[#ECFDF5] font-semibold transition-colors cursor-pointer max-sm:min-h-[38px]"
          >
            <Download className="w-3.5 h-3.5 text-[#1E6F50]" />
            <span>{t('exportExcel')}</span>
          </a>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="p-3 bg-[#F2EEE8]/60 border-b border-[#E5DFD7] flex flex-wrap items-center gap-3 text-xs">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-[#8A8278] absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, SKU, barcode, HSN..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#D4CCC0] bg-[#FFFFFF] text-xs font-medium text-[#222222] placeholder:text-[#8A8278] focus:outline-hidden focus:border-[#A66A35]"
          />
        </div>

        {/* Category Searchable Filter */}
        <div className="w-full sm:w-52">
          <SearchableSelect
            options={categoryFilterOptions}
            value={selectedCategory}
            onChange={setSelectedCategory}
            placeholder="All Categories"
            searchPlaceholder="Filter category..."
          />
        </div>

        {/* Quick Filter Buttons (All, Low Stock, Expiring) */}
        <div className="flex flex-wrap sm:flex-nowrap rounded-lg bg-[#FFFFFF] border border-[#D4CCC0] p-0.5">
          <button
            type="button"
            onClick={() => setFilterType('ALL')}
            className={`px-3 py-1 rounded-md transition-all font-semibold cursor-pointer ${filterType === 'ALL'
              ? 'bg-[#A66A35] text-white'
              : 'text-[#5C5852] hover:text-[#222222]'
              }`}
          >
            All Items
          </button>
          <button
            type="button"
            onClick={() => setFilterType('lowStock')}
            className={`px-3 py-1 rounded-md transition-all font-semibold cursor-pointer ${filterType === 'lowStock'
              ? 'bg-[#B45309] text-white'
              : 'text-[#5C5852] hover:text-[#222222]'
              }`}
          >
            Low Stock
          </button>
          <button
            type="button"
            onClick={() => setFilterType('expiring')}
            className={`px-3 py-1 rounded-md transition-all font-semibold cursor-pointer ${filterType === 'expiring'
              ? 'bg-[#B91C1C] text-white'
              : 'text-[#5C5852] hover:text-[#222222]'
              }`}
          >
            Expiring Soon
          </button>
        </div>
      </div>

      {/* Product List / Table Container */}
      <div className="flex-1 overflow-y-auto p-3 md:p-4">
        {/* Desktop & Tablet Horizontally-Scrollable Table (md: and above) */}
        <div className="hidden md:block bg-[#FFFFFF] border border-[#E5DFD7] rounded-xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse max-lg:min-w-[780px]">
              <thead className="bg-[#F2EEE8] text-[#5C5852] uppercase text-[10px] font-bold sticky top-0 z-10 border-b border-[#E5DFD7] tracking-wider">
              <tr>
                <th className="py-2.5 px-4">Item Name</th>
                <th className="py-2.5 px-3">SKU / Barcode</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-2 text-center">HSN</th>
                <th className="py-2.5 px-3 text-right">Cost (₹)</th>
                <th className="py-2.5 px-3 text-right">Selling (₹)</th>
                <th className="py-2.5 px-2 text-center">GST %</th>
                <th className="py-2.5 px-3 text-center">Stock</th>
                <th className="py-2.5 px-3 text-center">Expiry</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DFD7]">
              {loading ? (
                <tr>
                  <td colSpan={10} className="p-0">
                    <AppLoader size="lg" label="Loading products..." />
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-[#5C5852]">
                    No products matched your search or filters.
                  </td>
                </tr>
              ) : (
                products.map((p) => {
                  const isLow = p.currentStock <= p.minStockAlert;
                  const isExpiringSoon =
                    p.expiryDate &&
                    new Date(p.expiryDate) <= new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

                  return (
                    <tr key={p.id} className="hover:bg-[#FAF8F5] transition-colors">
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-[#222222] leading-tight">{p.name}</div>
                        {language === 'hi' && p.nameHi && (
                          <div className="text-[10px] text-[#5C5852] font-hindi">{p.nameHi}</div>
                        )}
                        {language === 'gu' && p.nameGu && (
                          <div className="text-[10px] text-[#5C5852] font-gujarati">{p.nameGu}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#5C5852]">
                        <div className="font-medium text-[#222222]">{p.sku}</div>
                        {p.barcode && <div className="text-[9px] text-[#8A8278]">{p.barcode}</div>}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-sm bg-[#F2EEE8] text-[#5C5852] text-[10px] font-medium border border-[#E5DFD7]">
                          {p.category}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono text-[11px] text-[#5C5852]">
                        {p.hsnCode}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#5C5852]">
                        ₹{p.purchaseRate.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold font-mono tabular-nums text-[#222222]">
                        ₹{p.sellingPrice.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono text-[#5C5852]">
                        {p.gstRate}%
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold font-mono tabular-nums text-[11px] border ${isLow
                            ? 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]'
                            : 'bg-[#ECFDF5] text-[#1E6F50] border-[#A7F3D0]'
                            }`}
                        >
                          {p.currentStock} {p.unit}
                        </span>
                      </td>

                      {/* Expiry Date Column with Null Badge */}
                      <td className="py-2.5 px-3 text-center">
                        {p.expiryDate ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-bold border ${isExpiringSoon
                              ? 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]'
                              : 'bg-[#FAF8F5] text-[#5C5852] border-[#E5DFD7]'
                              }`}
                          >
                            <Calendar className="w-3 h-3" />
                            <span>
                              {new Date(p.expiryDate).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-[#F2EEE8] text-[#8A8278] border border-[#E5DFD7]">
                            No Expiry (Null)
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditProductModal(p)}
                            className="p-1.5 rounded-md text-[#5C5852] hover:text-[#A66A35] hover:bg-[#F5ECE2] transition-colors cursor-pointer"
                            title="Edit Product"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setProductToDelete(p)}
                            className="p-1.5 rounded-md text-[#5C5852] hover:text-[#B91C1C] hover:bg-[#FEE2E2] transition-colors cursor-pointer"
                            title="Delete Product (Recycle Bin)"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

        {/* Mobile Product Cards (< md) */}
        <div className="md:hidden space-y-3">
          {loading ? (
            <AppLoader size="lg" label="Loading products..." />
          ) : products.length === 0 ? (
            <div className="py-12 text-center text-[#5C5852] text-xs">No products matched your search or filters.</div>
          ) : (
            products.map((p) => {
              const isLow = p.currentStock <= p.minStockAlert;
              return (
                <div key={p.id} className="bg-[#FFFFFF] border border-[#E5DFD7] rounded-xl p-3.5 shadow-2xs space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-xs text-[#222222] truncate">{p.name}</div>
                      <div className="text-[10px] text-[#5C5852] font-mono mt-0.5">
                        SKU: {p.sku} {p.barcode ? `• Barcode: ${p.barcode}` : ''}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-sm bg-[#F2EEE8] text-[#5C5852] text-[10px] font-medium border border-[#E5DFD7] shrink-0">
                      {p.category}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1.5 border-t border-[#E5DFD7]/60">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-[#5C5852]">Stock:</span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full font-bold font-mono text-[10px] border ${
                          isLow
                            ? 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]'
                            : 'bg-[#ECFDF5] text-[#1E6F50] border-[#A7F3D0]'
                        }`}
                      >
                        {p.currentStock} {p.unit}
                      </span>
                    </div>

                    <div className="text-right">
                      <div className="font-bold font-mono text-sm text-[#222222]">
                        ₹{p.sellingPrice.toFixed(2)}
                      </div>
                      <div className="text-[10px] text-[#8A8278]">GST: {p.gstRate}%</div>
                    </div>
                  </div>

                  {/* Actions Strip */}
                  <div className="flex items-center justify-between pt-1.5 border-t border-[#E5DFD7]/60 text-xs">
                    <span className="text-[10px] text-[#8A8278] font-mono">HSN: {p.hsnCode}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditProductModal(p)}
                        className="p-1.5 rounded-md text-[#5C5852] hover:text-[#A66A35] hover:bg-[#F5ECE2] transition-colors"
                        title="Edit Item"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setProductToDelete(p)}
                        className="p-1.5 rounded-md text-[#5C5852] hover:text-[#B91C1C] hover:bg-[#FEE2E2] transition-colors"
                        title="Delete Item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] my-auto">
            <div className="flex items-center justify-between px-5 py-4 bg-[#F2EEE8] text-[#222222] border-b border-[#E5DFD7]">
              <h3 className="font-bold text-sm">
                {editingProduct ? t('editProduct') : t('addProduct')}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-[#5C5852] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="md:col-span-2">
                  <label className="block font-semibold text-[#222222] mb-1">Product Name (English) *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => {
                      const newName = e.target.value;
                      if (!isSkuManual && !editingProduct) {
                        setFormData((prev) => ({
                          ...prev,
                          name: newName,
                          sku: generateSkuFromName(newName),
                        }));
                      } else {
                        setFormData((prev) => ({ ...prev, name: newName }));
                      }
                    }}
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] placeholder:text-[#8A8278] focus:border-[#A66A35] focus:outline-hidden"
                    placeholder="e.g. Havells 9W LED Cool Bulb"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Hindi Name (वैकल्पिक)</label>
                  <input
                    type="text"
                    value={formData.nameHi}
                    onChange={(e) => setFormData({ ...formData, nameHi: e.target.value })}
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] placeholder:text-[#8A8278] font-hindi focus:border-[#A66A35] focus:outline-hidden"
                    placeholder="हैवेल्स 9 वाट एलईडी बल्ब"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Gujarati Name (મરજિયાત)</label>
                  <input
                    type="text"
                    value={formData.nameGu}
                    onChange={(e) => setFormData({ ...formData, nameGu: e.target.value })}
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] placeholder:text-[#8A8278] font-gujarati focus:border-[#A66A35] focus:outline-hidden"
                    placeholder="હેવેલ્સ 9W એલઇડી બલ્બ"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold text-[#222222]">SKU / Item Code *</label>
                    <span className="text-[10px] text-[#A66A35] font-semibold">Auto-derived</span>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={formData.sku}
                      onChange={(e) => {
                        setIsSkuManual(true);
                        setFormData({ ...formData, sku: e.target.value.toUpperCase() });
                      }}
                      className="w-full border border-[#D4CCC0] rounded-lg p-2 pr-16 bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const generated = generateSkuFromName(formData.name);
                        if (generated) {
                          setIsSkuManual(false);
                          setFormData((prev) => ({ ...prev, sku: generated }));
                          toast.info(`SKU generated: ${generated}`);
                        } else {
                          toast.warning('Enter a product name first to auto-generate SKU');
                        }
                      }}
                      className="absolute right-1.5 top-1.5 px-2 py-0.5 rounded bg-[#F5ECE2] text-[#805025] hover:bg-[#EBDDCF] border border-[#E5DFD7] text-[10px] font-bold transition-colors cursor-pointer"
                      title="Auto-generate SKU from product name"
                    >
                      ↻ Auto
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Barcode</label>
                  <input
                    type="text"
                    value={formData.barcode}
                    onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>

                {/* Category with SearchableSelect & Quick Add */}
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Category *</label>
                  <SearchableSelect
                    options={categoryOptions}
                    value={formData.category}
                    onChange={(cat) => setFormData({ ...formData, category: cat })}
                    onAddNew={() => setShowQuickCategoryModal(true)}
                    addNewLabel="Add Category"
                    placeholder="Select category..."
                  />
                </div>

                {/* Unit with SearchableSelect & Quick Add */}
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Unit of Measure *</label>
                  <SearchableSelect
                    options={unitOptions}
                    value={formData.unit}
                    onChange={(u) => setFormData({ ...formData, unit: u })}
                    onAddNew={() => setShowQuickUnitModal(true)}
                    addNewLabel="Add Unit"
                    placeholder="Select unit (PCS, KG, ML...)"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">HSN / SAC Code</label>
                  <input
                    type="text"
                    value={formData.hsnCode}
                    onChange={(e) => setFormData({ ...formData, hsnCode: e.target.value })}
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>

                {/* GST Slab with SearchableSelect */}
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">GST Slab Rate *</label>
                  <SearchableSelect
                    options={gstSlabOptions}
                    value={String(formData.gstRate)}
                    onChange={(r) => setFormData({ ...formData, gstRate: Number(r) })}
                    placeholder="Select GST %"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Purchase Rate (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="0"
                    value={formData.purchaseRate}
                    onChange={(e) =>
                      setFormData({ ...formData, purchaseRate: cleanNumericInput(e.target.value) })
                    }
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] placeholder:text-[#8A8278] font-mono focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Selling Rate (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="0"
                    value={formData.sellingPrice}
                    onChange={(e) =>
                      setFormData({ ...formData, sellingPrice: cleanNumericInput(e.target.value) })
                    }
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] font-mono font-bold text-[#A66A35] placeholder:text-[#8A8278] placeholder:font-normal focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Initial Stock *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    placeholder="0"
                    value={formData.currentStock}
                    onChange={(e) =>
                      setFormData({ ...formData, currentStock: cleanNumericInput(e.target.value) })
                    }
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] placeholder:text-[#8A8278] font-mono focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Low-Stock Alert Qty</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={formData.minStockAlert}
                    onChange={(e) =>
                      setFormData({ ...formData, minStockAlert: cleanNumericInput(e.target.value) })
                    }
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] placeholder:text-[#8A8278] font-mono focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>

                {/* Godown / Warehouse Selector */}
                <div className="md:col-span-2">
                  <label className="block font-semibold text-[#222222] mb-1">Godown / Store Location</label>
                  <SearchableSelect
                    options={[
                      { value: 'none', label: 'No Godown (Unassigned)' },
                      ...godownOptions,
                    ]}
                    value={formData.godownId || 'none'}
                    onChange={(g) => setFormData({ ...formData, godownId: g === 'none' || !g ? null : g })}
                    onAddNew={() => setShowQuickGodownModal(true)}
                    addNewLabel="Add Godown"
                    placeholder="Select godown (optional)..."
                  />
                </div>

                {/* Expiry Date with "No Expiry (Null)" Toggle */}
                <div className="md:col-span-2 bg-[#FAF8F5] p-3 rounded-xl border border-[#E5DFD7]">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block font-semibold text-[#222222] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#A66A35]" />
                      <span>Product Expiry Date</span>
                    </label>

                    <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-[#5C5852] hover:text-[#222222]">
                      <input
                        type="checkbox"
                        checked={isNoExpiry}
                        onChange={(e) => {
                          const val = e.target.checked;
                          setIsNoExpiry(val);
                          if (val) {
                            setFormData((prev) => ({ ...prev, expiryDate: null }));
                          }
                        }}
                        className="rounded border-[#D4CCC0] text-[#A66A35] focus:ring-[#A66A35] cursor-pointer"
                      />
                      <span>No Expiry (Null / Non-perishable)</span>
                    </label>
                  </div>

                  {isNoExpiry ? (
                    <div className="border border-dashed border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#8A8278] text-xs flex items-center justify-between">
                      <span>Non-perishable item (cables, hardware, tools). Stored as Null in database.</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F2EEE8] text-[#5C5852]">
                        NULL
                      </span>
                    </div>
                  ) : (
                    <input
                      type="date"
                      value={formData.expiryDate ? formData.expiryDate.split('T')[0] : ''}
                      onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value || null })}
                      className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] font-mono focus:border-[#A66A35] focus:outline-hidden"
                    />
                  )}
                </div>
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
                  disabled={isSavingProduct}
                  className="px-5 py-2 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-lg shadow-2xs transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isSavingProduct && <AppLoader size="sm" onDark />}
                  <span>{isSavingProduct ? 'Saving...' : t('save')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {showAdjustmentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4">
          <div className="w-[95vw] sm:w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5DFD7]">
              <h3 className="font-bold text-sm text-[#222222] flex items-center gap-2">
                <Wrench className="w-4 h-4 text-[#B45309]" />
                <span>Record Stock Adjustment / Wastage</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAdjustmentModal(false)}
                className="text-[#5C5852] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleStockAdjustment} className="space-y-3">
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Select Product *</label>
                <SearchableSelect
                  options={productOptions}
                  value={adjProductId}
                  onChange={setAdjProductId}
                  placeholder="Select product to adjust..."
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Adjustment Action *</label>
                  <select
                    value={adjType}
                    onChange={(e) => setAdjType(e.target.value)}
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                  >
                    <option value="REDUCE">Subtract / Damage / Loss (-)</option>
                    <option value="ADD">Add / Found in Audit (+)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#222222] mb-1">Quantity Delta *</label>
                  <input
                    type="number"
                    min={1}
                    placeholder="0"
                    value={adjQty}
                    onChange={(e) => setAdjQty(cleanNumericInput(e.target.value))}
                    className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] placeholder:text-[#8A8278] font-mono focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#222222] mb-1">Reason / Category *</label>
                <SearchableSelect
                  options={reasonOptions}
                  value={adjReason}
                  onChange={setAdjReason}
                  onAddNew={() => setShowQuickReasonModal(true)}
                  addNewLabel="Add New Reason"
                  placeholder="Select or add reason..."
                />
              </div>

              {/* Live Stock Calculation Feedback */}
              {selectedAdjProduct && (
                <div className="bg-[#FAF8F5] p-3 rounded-xl border border-[#E5DFD7] space-y-1 text-xs">
                  <div className="flex justify-between text-[#5C5852]">
                    <span>Current Stock:</span>
                    <span className="font-mono font-bold text-[#222222]">
                      {selectedAdjProduct.currentStock} {selectedAdjProduct.unit}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#5C5852]">
                    <span>Adjustment Delta:</span>
                    <span
                      className={`font-mono font-bold ${adjType === 'ADD' ? 'text-[#1E6F50]' : 'text-[#B91C1C]'
                        }`}
                    >
                      {adjType === 'ADD' ? `+ ${numericAdjQty}` : `- ${numericAdjQty}`} {selectedAdjProduct.unit}
                    </span>
                  </div>
                  <div className="border-t border-[#E5DFD7] pt-1 flex justify-between font-bold">
                    <span>Projected New Stock:</span>
                    <span
                      className={`font-mono ${projectedAdjStock < 0 ? 'text-[#B91C1C]' : 'text-[#222222]'
                        }`}
                    >
                      {projectedAdjStock} {selectedAdjProduct.unit}
                    </span>
                  </div>
                  {projectedAdjStock < 0 && (
                    <div className="text-[11px] font-semibold text-[#B91C1C] flex items-center gap-1 pt-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Stock cannot go negative. Deducting exceeds available stock ({selectedAdjProduct.currentStock}).</span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAdjustmentModal(false)}
                  className="px-4 py-2 border border-[#D4CCC0] rounded-lg text-[#5C5852] hover:bg-[#F2EEE8] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAdjustingStock || numericAdjQty <= 0 || (adjType === 'REDUCE' && projectedAdjStock < 0)}
                  className="px-5 py-2 bg-[#B45309] hover:bg-[#92400E] disabled:bg-[#D4CCC0] text-white font-bold rounded-lg shadow-2xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isAdjustingStock && <AppLoader size="sm" onDark />}
                  <span>{isAdjustingStock ? 'Adjusting...' : 'Confirm Adjustment'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Godown Transfer Modal */}
      {showTransferModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4">
          <div className="w-[95vw] sm:w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5DFD7]">
              <h3 className="font-bold text-sm text-[#222222] flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-[#A66A35]" />
                <span>Multi-Godown Stock Transfer</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                className="text-[#5C5852] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleGodownTransfer} className="space-y-3">
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Select Product *</label>
                <SearchableSelect
                  options={productOptions}
                  value={transProductId}
                  onChange={setTransProductId}
                  placeholder="Select product..."
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">From Godown *</label>
                  <SearchableSelect
                    options={godownOptions}
                    value={transFromId}
                    onChange={setTransFromId}
                    onAddNew={() => setShowQuickGodownModal(true)}
                    addNewLabel="Add Godown"
                    placeholder="Source Godown"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#222222] mb-1">To Godown *</label>
                  <SearchableSelect
                    options={godownOptions}
                    value={transToId}
                    onChange={setTransToId}
                    onAddNew={() => setShowQuickGodownModal(true)}
                    addNewLabel="Add Godown"
                    placeholder="Dest Godown"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#222222] mb-1">Quantity to Move *</label>
                <input
                  type="number"
                  min={1}
                  placeholder="0"
                  value={transQty}
                  onChange={(e) => setTransQty(cleanNumericInput(e.target.value))}
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 bg-[#FFFFFF] text-[#222222] placeholder:text-[#8A8278] font-mono focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              {/* Validation alerts */}
              {selectedTransProduct && (
                <div className="bg-[#FAF8F5] p-3 rounded-xl border border-[#E5DFD7] space-y-1 text-xs">
                  <div className="flex justify-between text-[#5C5852]">
                    <span>Total Available Stock:</span>
                    <span className="font-mono font-bold text-[#222222]">
                      {selectedTransProduct.currentStock} {selectedTransProduct.unit}
                    </span>
                  </div>
                  {transFromId === transToId && (
                    <div className="text-[11px] font-semibold text-[#B91C1C] flex items-center gap-1 pt-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Source and destination godowns cannot be identical.</span>
                    </div>
                  )}
                  {numericTransQty > selectedTransProduct.currentStock && (
                    <div className="text-[11px] font-semibold text-[#B91C1C] flex items-center gap-1 pt-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Transfer quantity exceeds total available stock.</span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowTransferModal(false)}
                  className="px-4 py-2 border border-[#D4CCC0] rounded-lg text-[#5C5852] hover:bg-[#F2EEE8] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isTransferringStock ||
                    numericTransQty <= 0 ||
                    transFromId === transToId ||
                    (selectedTransProduct && numericTransQty > selectedTransProduct.currentStock)
                  }
                  className="px-5 py-2 bg-[#A66A35] hover:bg-[#805025] disabled:bg-[#D4CCC0] text-white font-bold rounded-lg shadow-2xs transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isTransferringStock && <AppLoader size="sm" onDark />}
                  <span>{isTransferringStock ? 'Transferring...' : 'Transfer Stock'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUICK MASTER MODALS */}
      {/* 1. Quick Unit Modal */}
      {showQuickUnitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4">
          <div className="w-[95vw] sm:w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <h3 className="font-bold text-sm text-[#222222]">Add New Unit of Measure</h3>
            <form onSubmit={handleQuickAddUnit} className="space-y-3">
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Unit Code * (e.g. GM, ML)</label>
                <input
                  type="text"
                  required
                  value={quickUnitData.code}
                  onChange={(e) => setQuickUnitData({ ...quickUnitData, code: e.target.value.toUpperCase() })}
                  placeholder="e.g. ML, GM, BTL"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 font-mono uppercase"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Unit Full Name *</label>
                <input
                  type="text"
                  required
                  value={quickUnitData.name}
                  onChange={(e) => setQuickUnitData({ ...quickUnitData, name: e.target.value })}
                  placeholder="e.g. Millilitres, Grams"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowQuickUnitModal(false)} className="px-3 py-1.5 border border-[#D4CCC0] rounded-md">
                  Cancel
                </button>
                <button type="submit" disabled={isSavingQuickMaster} className="px-4 py-1.5 bg-[#A66A35] text-white font-bold rounded-md disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer">
                  {isSavingQuickMaster && <AppLoader size="sm" onDark />}
                  <span>Add Unit</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Quick Category Modal */}
      {showQuickCategoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4">
          <div className="w-[95vw] sm:w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <h3 className="font-bold text-sm text-[#222222]">Add Product Category</h3>
            <form onSubmit={handleQuickAddCategory} className="space-y-3">
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Category Name *</label>
                <input
                  type="text"
                  required
                  value={quickCatData.name}
                  onChange={(e) => setQuickCatData({ ...quickCatData, name: e.target.value })}
                  placeholder="e.g. Electronics, Hardware"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Description (Optional)</label>
                <input
                  type="text"
                  value={quickCatData.description}
                  onChange={(e) => setQuickCatData({ ...quickCatData, description: e.target.value })}
                  placeholder="e.g. Wires and fittings"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowQuickCategoryModal(false)} className="px-3 py-1.5 border border-[#D4CCC0] rounded-md">
                  Cancel
                </button>
                <button type="submit" disabled={isSavingQuickMaster} className="px-4 py-1.5 bg-[#A66A35] text-white font-bold rounded-md disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer">
                  {isSavingQuickMaster && <AppLoader size="sm" onDark />}
                  <span>Add Category</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. Quick Godown Modal */}
      {showQuickGodownModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4">
          <div className="w-[95vw] sm:w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <h3 className="font-bold text-sm text-[#222222]">Add Warehouse / Godown</h3>
            <form onSubmit={handleQuickAddGodown} className="space-y-3">
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Godown Name *</label>
                <input
                  type="text"
                  required
                  value={quickGodownData.name}
                  onChange={(e) => setQuickGodownData({ ...quickGodownData, name: e.target.value })}
                  placeholder="e.g. Surat Branch Godown"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Location Address</label>
                <input
                  type="text"
                  value={quickGodownData.location}
                  onChange={(e) => setQuickGodownData({ ...quickGodownData, location: e.target.value })}
                  placeholder="e.g. Ring Road, Surat"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowQuickGodownModal(false)} className="px-3 py-1.5 border border-[#D4CCC0] rounded-md">
                  Cancel
                </button>
                <button type="submit" disabled={isSavingQuickMaster} className="px-4 py-1.5 bg-[#A66A35] text-white font-bold rounded-md disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer">
                  {isSavingQuickMaster && <AppLoader size="sm" onDark />}
                  <span>Add Godown</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Quick Reason Modal */}
      {showQuickReasonModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4">
          <div className="w-[95vw] sm:w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <h3 className="font-bold text-sm text-[#222222]">Add Stock Adjustment Reason</h3>
            <form onSubmit={handleQuickAddReason} className="space-y-3">
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Reason Name *</label>
                <input
                  type="text"
                  required
                  value={quickReasonData.name}
                  onChange={(e) => setQuickReasonData({ ...quickReasonData, name: e.target.value })}
                  placeholder="e.g. Rat / Pest Damage"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Type</label>
                <select
                  value={quickReasonData.type}
                  onChange={(e) => setQuickReasonData({ ...quickReasonData, type: e.target.value })}
                  className="w-full border border-[#D4CCC0] rounded-lg p-2"
                >
                  <option value="REDUCE">Reduce / Loss (-)</option>
                  <option value="ADD">Add / Found (+)</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowQuickReasonModal(false)} className="px-3 py-1.5 border border-[#D4CCC0] rounded-md">
                  Cancel
                </button>
                <button type="submit" disabled={isSavingQuickMaster} className="px-4 py-1.5 bg-[#A66A35] text-white font-bold rounded-md disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer">
                  {isSavingQuickMaster && <AppLoader size="sm" onDark />}
                  <span>Add Reason</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Barcode Stickers Modal */}
      {showBarcodeModal && (
        <BarcodeStickerModal
          products={products}
          profile={profile}
          onClose={() => setShowBarcodeModal(false)}
        />
      )}

      {/* Delete Product Confirmation Modal (15-Day Recycle Bin) */}
      <ActionConfirmModal
        isOpen={!!productToDelete}
        onClose={() => setProductToDelete(null)}
        onConfirm={handleConfirmDeleteProduct}
        isLoading={isDeletingProduct}
        title="Delete Product?"
        subtitle="Moves product to 15-day Recycle Bin"
        message={
          <>
            Are you sure you want to deactivate and delete product <strong className="text-[#222222]">{productToDelete?.name}</strong> (SKU: {productToDelete?.sku})?
          </>
        }
        infoCallout={
          <>
            ℹ️ As an Administrator, you can view and <strong>Restore</strong> this product from the <strong>15-Day Recycle Bin</strong> in Settings within 15 days before automatic permanent removal.
          </>
        }
        confirmLabel={isDeletingProduct ? 'Deleting...' : 'Move to Recycle Bin'}
        variant="danger"
        iconType="trash"
      />
    </div>
  );
};