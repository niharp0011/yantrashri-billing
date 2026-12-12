'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { calculateInvoiceTotals, GSTCalculationItem, INDIAN_STATES, extractStateCodeFromGstin } from '@/lib/gst/engine';
import { generateUPIQRCodeDataUrl } from '@/lib/upi/qrcode';
import { CartRow, CartItem } from './CartRow';
import { posCache } from '@/lib/cache/posCache';
import { parseSerializedBarcode, findProductForBarcode } from '@/lib/pos/barcode';
import { shareInvoicePdfOnWhatsApp } from '@/lib/whatsapp/shareInvoicePdf';
import { AppLoader } from '@/components/ui/AppLoader';

const ThermalReceiptModal = dynamic(
  () => import('./ThermalReceiptModal').then((m) => m.ThermalReceiptModal),
  { ssr: false }
);
const BarcodeScannerModal = dynamic(
  () => import('./BarcodeScannerModal').then((m) => m.BarcodeScannerModal),
  { ssr: false }
);
import {
  Search,
  Plus,
  Minus,
  Trash2,
  Pause,
  Play,
  CheckCircle,
  Printer,
  FileText,
  MessageSquare,
  Mail,
  QrCode,
  CreditCard,
  Banknote,
  Smartphone,
  BookOpen,
  Split,
  ChevronDown,
  X,
  AlertTriangle,
  UserPlus,
  Wallet,
  ScanBarcode,
} from 'lucide-react';
import { toast } from 'sonner';

export type ScanAddResult =
  | { status: 'added'; productName: string; code: string; unitTag: string | null }
  | { status: 'duplicate'; productName: string; code: string; unitTag: string | null }
  | { status: 'out_of_stock'; productName: string; code: string; unitTag: null };

interface ParkedCart {
  id: string;
  name: string;
  invoiceType: 'B2B' | 'B2C' | 'ESTIMATE';
  customerName: string;
  customerPhone: string;
  customerGstin: string;
  placeOfSupply: string;
  items: CartItem[];
  extraCharges: number;
  discountTotal: number;
  createdAt: Date;
}

export const POSView: React.FC<{ profile: any; user: any }> = ({ profile, user }) => {
  const { t, language } = useLanguage();

  // Mode: B2B vs B2C vs ESTIMATE
  const [invoiceType, setInvoiceType] = useState<'B2B' | 'B2C' | 'ESTIMATE'>('B2C');

  // Customer Information & Two-Way Khata State
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [placeOfSupply, setPlaceOfSupply] = useState(profile?.stateCode || '24');
  const [ewayBillNo, setEwayBillNo] = useState('');

  // Jama (Advance Deposit) Auto-Deduction State
  const [autoUseJama, setAutoUseJama] = useState(true);

  // Cart Items, Session Scanned Barcode Lock & Mobile Checkout Sheet
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const cartItemsRef = useRef<CartItem[]>([]);
  cartItemsRef.current = cartItems;
  const [scannedCodesInSession, setScannedCodesInSession] = useState<Set<string>>(() => new Set());
  const scannedCodesRef = useRef<Set<string>>(new Set());
  const [extraCharges, setExtraCharges] = useState(0);
  const [showMobileCheckoutSheet, setShowMobileCheckoutSheet] = useState(false);

  // Parked Carts / Multi-tab counters
  const [parkedCarts, setParkedCarts] = useState<ParkedCart[]>([]);
  const [activeCartIndex, setActiveCartIndex] = useState(0);

  // Product Search & Autocomplete
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const productSearchRef = useRef<HTMLDivElement>(null);

  // Customer Autocomplete & Quick Add
  const [existingCustomers, setExistingCustomers] = useState<any[]>([]);
  const [customerDropdown, setCustomerDropdown] = useState(false);
  const customerDropdownRef = useRef<HTMLDivElement>(null);
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustGstin, setNewCustGstin] = useState('');

  // Payment Options
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'CARD' | 'CREDIT' | 'SPLIT' | 'JAMA'>('CASH');
  const [cashTendered, setCashTendered] = useState<number | ''>('');
  const [splitCash, setSplitCash] = useState(0);
  const [splitUpi, setSplitUpi] = useState(0);
  const [splitCredit, setSplitCredit] = useState(0);

  // Post-Confirmation Result State
  const [confirmedInvoice, setConfirmedInvoice] = useState<any | null>(null);
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string>('');
  const [showThermalModal, setShowThermalModal] = useState(false);
  const [showBarcodeModal, setShowBarcodeModal] = useState(false);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [isAddingCustomer, setIsAddingCustomer] = useState(false);
  const [isSharingWhatsApp, setIsSharingWhatsApp] = useState(false);

  // Fetch customer list and pre-warm product cache for instant POS interactions
  useEffect(() => {
    fetchCustomers();
    if (!posCache.getProducts()) {
      fetch('/api/products?limit=250')
        .then((res) => res.json())
        .then((data) => {
          if (data.products) posCache.setProducts(data.products);
        })
        .catch(() => {});
    }
  }, []);

  const fetchCustomers = async () => {
    try {
      const res = await fetch('/api/customers');
      const data = await res.json();
      if (data.customers) setExistingCustomers(data.customers);
    } catch {
      // ignore
    }
  };

  // Click outside and Escape key handler for mutual exclusion & closing dropdowns
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (customerDropdownRef.current && !customerDropdownRef.current.contains(e.target as Node)) {
        setCustomerDropdown(false);
      }
      if (productSearchRef.current && !productSearchRef.current.contains(e.target as Node)) {
        setSearchResults([]);
      }
    };

    const handleKeyDownGlobal = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCustomerDropdown(false);
        setSearchResults([]);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDownGlobal);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDownGlobal);
    };
  }, []);

  // Keyboard Shortcuts Listener (F2, F4, F8, F9, F12 Barcode Scanner, Ctrl+Enter Finalize)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F12' || e.code === 'F12') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
        setCustomerDropdown(false);
        setSearchResults([]);
        setShowBarcodeModal((prev) => !prev);
      } else if (e.key === 'F2') {
        e.preventDefault();
        setCustomerDropdown(false);
        searchInputRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        setSearchResults([]);
        setCustomerDropdown((prev) => !prev);
      } else if (e.key === 'F8') {
        e.preventDefault();
        const disc = prompt('Enter additional delivery/packing charge (₹):', extraCharges.toString());
        if (disc !== null) setExtraCharges(Number(disc) || 0);
      } else if (e.key === 'F9') {
        e.preventDefault();
        handleParkCurrentCart();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleFinalizeInvoice();
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [cartItems, extraCharges, customerName, invoiceType]);

  // Search Products (Instant in-memory lookup < 5ms + 250ms debounced network fallback)
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      return;
    }

    const parsedSearch = parseSerializedBarcode(trimmed);
    const lookupQuery = parsedSearch.baseCode || trimmed;

    // Synchronous instant local lookup
    const localMatches = posCache.searchLocally(lookupQuery);
    if (localMatches.length > 0) {
      setSearchResults(localMatches);
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(`/api/products?search=${encodeURIComponent(lookupQuery)}`);
        const data = await res.json();
        if (data.products) {
          setSearchResults(data.products);
          if (!posCache.getProducts()) posCache.setProducts(data.products);
        }
      } catch {
        // ignore
      } finally {
        setIsSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Auto-detect Place of Supply when Customer GSTIN changes
  useEffect(() => {
    if (customerGstin && customerGstin.length >= 2) {
      const detected = extractStateCodeFromGstin(customerGstin);
      if (detected) setPlaceOfSupply(detected);
    }
  }, [customerGstin]);

  // Compute live totals (Memoized for sub-10ms UI updates)
  const totals = useMemo(() => {
    return calculateInvoiceTotals(
      cartItems,
      profile?.stateCode || '24',
      placeOfSupply,
      extraCharges
    );
  }, [cartItems, profile?.stateCode, placeOfSupply, extraCharges]);

  // Two-Way Khata & Jama Calculations
  const customerJama = selectedCustomer && selectedCustomer.currentBalance < 0 ? Math.abs(selectedCustomer.currentBalance) : 0;
  const customerUdhaar = selectedCustomer && selectedCustomer.currentBalance > 0 ? selectedCustomer.currentBalance : 0;
  const appliedJama = autoUseJama && customerJama > 0 ? Math.min(customerJama, totals.grandTotal) : 0;
  const netPayable = Math.max(0, totals.grandTotal - appliedJama);

  // Auto-switch payment mode if fully covered by Jama
  useEffect(() => {
    if (appliedJama >= totals.grandTotal && totals.grandTotal > 0) {
      setPaymentMode('JAMA');
    } else if (paymentMode === 'JAMA') {
      setPaymentMode('CASH');
    }
  }, [appliedJama, totals.grandTotal]);

  // Strict Payment Cap Handlers
  const handleCashTenderedChange = (val: string) => {
    if (val === '') {
      setCashTendered('');
      return;
    }
    const num = Number(val);
    if (isNaN(num)) return;
    if (num > netPayable) {
      setCashTendered(netPayable);
      toast.warning(`Amount received cannot exceed Net Payable (₹${netPayable.toFixed(2)})`);
    } else {
      setCashTendered(Math.max(0, num));
    }
  };

  const splitAllocated = splitCash + splitUpi + splitCredit;
  const splitRemaining = Math.max(0, netPayable - splitAllocated);

  const handleSplitChange = (type: 'cash' | 'upi' | 'credit', val: number) => {
    const currentOtherTotal =
      type === 'cash' ? splitUpi + splitCredit :
      type === 'upi' ? splitCash + splitCredit :
      splitCash + splitUpi;
    const maxAllowed = Math.max(0, netPayable - currentOtherTotal);
    const clamped = Math.min(Math.max(0, val), maxAllowed);
    if (val > maxAllowed) {
      toast.warning(`Split payment total cannot exceed Net Payable (₹${netPayable.toFixed(2)})`);
    }
    if (type === 'cash') setSplitCash(clamped);
    else if (type === 'upi') setSplitUpi(clamped);
    else setSplitCredit(clamped);
  };

  // Generate Dynamic UPI QR Code for counter display
  useEffect(() => {
    const upiTargetAmount = netPayable;
    if (upiTargetAmount > 0 && profile?.upiId) {
      generateUPIQRCodeDataUrl({
        upiId: profile.upiId,
        payeeName: profile.upiPayeeName || profile.name,
        amount: upiTargetAmount,
        invoiceNumber: `${profile.invoicePrefix || 'YNT/'}NEXT`,
      }).then((url) => setUpiQrDataUrl(url));
    }
  }, [netPayable, profile?.upiId]);

  // Remove item and release its scanned session barcodes so they can be re-scanned if needed
  const removeItem = useCallback((itemId: string) => {
    const target = cartItemsRef.current.find((i) => i.id === itemId);
    if (target?.scannedKeys?.length) {
      let changed = false;
      target.scannedKeys.forEach((k) => {
        if (scannedCodesRef.current.delete(k)) changed = true;
      });
      if (changed) {
        setScannedCodesInSession(new Set(scannedCodesRef.current));
      }
    }
    const nextCart = cartItemsRef.current.filter((i) => i.id !== itemId);
    cartItemsRef.current = nextCart;
    setCartItems(nextCart);
  }, []);

  // Shared core adder: enforces qty=1 on new item, +1 per distinct scan, and session duplicate lock
  const applyProductToCart = useCallback(
    (prod: any, focusSearch = true, rawBarcode?: string): ScanAddResult => {
      const parsed = rawBarcode ? parseSerializedBarcode(rawBarcode) : null;
      if (parsed && scannedCodesRef.current.has(parsed.normalizedFull)) {
        return {
          status: 'duplicate',
          productName: prod.name,
          code: parsed.fullCode,
          unitTag: parsed.unitTag,
        };
      }

      const currentCart = cartItemsRef.current;
      const existing = currentCart.find((i) => i.productId === prod.id);
      const availableStock = typeof prod.currentStock === 'number' ? prod.currentStock : 999999;
      const itemMax = existing?.availableStock ?? availableStock;

      if (availableStock <= 0 || (existing && existing.quantity >= itemMax)) {
        toast.warning(t('maxStockReached', { stock: Math.max(0, itemMax) }));
        return {
          status: 'out_of_stock',
          productName: prod.name,
          code: parsed?.fullCode || prod.sku,
          unitTag: null,
        };
      }

      if (parsed) {
        scannedCodesRef.current.add(parsed.normalizedFull);
        setScannedCodesInSession(new Set(scannedCodesRef.current));
      }

      let nextCart: CartItem[];
      if (existing) {
        const nextQty = Math.min(existing.quantity + 1, itemMax);
        const disc = existing.discountPercent
          ? Number(((existing.unitPrice * nextQty * existing.discountPercent) / 100).toFixed(2))
          : existing.discount;
        const nextUnits = parsed?.unitTag
          ? [...(existing.scannedUnits || []), parsed.unitTag]
          : existing.scannedUnits;
        const nextKeys = parsed
          ? [...(existing.scannedKeys || []), parsed.normalizedFull]
          : existing.scannedKeys;

        nextCart = currentCart.map((i) =>
          i.productId === prod.id
            ? {
                ...i,
                quantity: nextQty,
                discount: disc,
                availableStock: itemMax,
                scannedUnits: nextUnits,
                scannedKeys: nextKeys,
              }
            : i
        );
      } else {
        const defaultDiscPct = prod.discountPercent || 0;
        const defaultDiscRupees = (prod.sellingPrice * 1 * defaultDiscPct) / 100;
        nextCart = [
          ...currentCart,
          {
            id: `item-${Date.now()}-${Math.random()}`,
            productId: prod.id,
            productName: prod.name,
            sku: prod.sku,
            hsnCode: prod.hsnCode,
            quantity: 1,
            unit: prod.unit,
            unitPrice: prod.sellingPrice,
            discountPercent: defaultDiscPct,
            discount: Number(defaultDiscRupees.toFixed(2)),
            gstRate: prod.gstRate,
            isTaxInclusive: prod.isTaxInclusive || false,
            availableStock,
            scannedUnits: parsed?.unitTag ? [parsed.unitTag] : [],
            scannedKeys: parsed ? [parsed.normalizedFull] : [],
          },
        ];
      }

      cartItemsRef.current = nextCart;
      setCartItems(nextCart);
      setSearchQuery('');
      setSearchResults([]);
      if (focusSearch) {
        searchInputRef.current?.focus();
      }

      return {
        status: 'added',
        productName: prod.name,
        code: parsed?.fullCode || prod.sku,
        unitTag: parsed?.unitTag || null,
      };
    },
    [t]
  );

  // Add Item via manual UI search click (increments freely without barcode session lock)
  const addItemToCart = useCallback(
    (prod: any, focusSearch = true) => {
      applyProductToCart(prod, focusSearch);
    },
    [applyProductToCart]
  );

  // Add Item via Barcode Scanner (enforces scannedCodesInSession duplicate lock + serialized units)
  const handleScannedProduct = useCallback(
    (prod: any, rawBarcode: string): ScanAddResult => {
      return applyProductToCart(prod, false, rawBarcode);
    },
    [applyProductToCart]
  );

  // Update item quantity with strict stock limit & clamping notification
  const updateQuantity = useCallback((itemId: string, newQty: number) => {
    if (newQty <= 0) {
      removeItem(itemId);
      return;
    }

    const current = cartItemsRef.current;
    const targetItem = current.find((i) => i.id === itemId);
    const maxStock = targetItem && typeof targetItem.availableStock === 'number'
      ? targetItem.availableStock
      : 999999;

    let targetQty = newQty;
    if (newQty > maxStock) {
      targetQty = maxStock;
      toast.warning(t('maxStockReached', { stock: maxStock }));
    }

    const next = current.map((i) => {
      if (i.id !== itemId) return i;
      const disc = i.discountPercent
        ? Number(((i.unitPrice * targetQty * i.discountPercent) / 100).toFixed(2))
        : i.discount;
      return { ...i, quantity: targetQty, discount: disc };
    });
    cartItemsRef.current = next;
    setCartItems(next);
  }, [removeItem, t]);

  // Update item price
  const updatePrice = useCallback((itemId: string, newPrice: number) => {
    const p = Math.max(0, newPrice);
    const next = cartItemsRef.current.map((i) => {
      if (i.id !== itemId) return i;
      const disc = i.discountPercent
        ? Number(((p * i.quantity * i.discountPercent) / 100).toFixed(2))
        : i.discount;
      return { ...i, unitPrice: p, discount: disc };
    });
    cartItemsRef.current = next;
    setCartItems(next);
  }, []);

  // Step 2: Update item discount via Percentage (%)
  const updateDiscountPercent = useCallback((itemId: string, pct: number) => {
    const clampedPct = Math.min(100, Math.max(0, pct));
    const next = cartItemsRef.current.map((i) => {
      if (i.id !== itemId) return i;
      const discAmount = (i.unitPrice * i.quantity * clampedPct) / 100;
      return {
        ...i,
        discountPercent: clampedPct,
        discount: Number(discAmount.toFixed(2)),
      };
    });
    cartItemsRef.current = next;
    setCartItems(next);
  }, []);

  // Step 2: Update item discount via Flat Rupees (₹)
  const updateDiscountRupees = useCallback((itemId: string, rupees: number) => {
    const clampedRupees = Math.max(0, rupees);
    const next = cartItemsRef.current.map((i) => {
      if (i.id !== itemId) return i;
      const totalGross = i.unitPrice * i.quantity;
      const pct = totalGross > 0 ? (clampedRupees / totalGross) * 100 : 0;
      return {
        ...i,
        discount: clampedRupees,
        discountPercent: Number(Math.min(100, pct).toFixed(1)),
      };
    });
    cartItemsRef.current = next;
    setCartItems(next);
  }, []);

  // Park current cart
  const handleParkCurrentCart = () => {
    if (cartItems.length === 0) {
      toast.warning('Cart is empty. Nothing to park.');
      return;
    }

    const newPark: ParkedCart = {
      id: `park-${Date.now()}`,
      name: `Bill #${parkedCarts.length + 1} (${customerName.slice(0, 10)})`,
      invoiceType,
      customerName,
      customerPhone,
      customerGstin,
      placeOfSupply,
      items: [...cartItems],
      extraCharges,
      discountTotal: totals.discountTotal,
      createdAt: new Date(),
    };

    setParkedCarts((prev) => [...prev, newPark]);
    toast.success(`Cart parked: ${newPark.name}`);

    // Reset current active cart & scanned lock
    cartItemsRef.current = [];
    setCartItems([]);
    scannedCodesRef.current.clear();
    setScannedCodesInSession(new Set());
    setSelectedCustomer(null);
    setCustomerName('Walk-in Customer');
    setCustomerPhone('');
    setCustomerGstin('');
    setCustomerId(null);
    setExtraCharges(0);
  };

  // Recall parked cart
  const recallParkedCart = (index: number) => {
    const target = parkedCarts[index];
    if (!target) return;

    cartItemsRef.current = target.items;
    setCartItems(target.items);
    const restoredKeys = new Set<string>(target.items.flatMap((i) => i.scannedKeys || []));
    scannedCodesRef.current = restoredKeys;
    setScannedCodesInSession(restoredKeys);
    setInvoiceType(target.invoiceType);
    setCustomerName(target.customerName);
    setCustomerPhone(target.customerPhone);
    setCustomerGstin(target.customerGstin);
    setPlaceOfSupply(target.placeOfSupply);
    setExtraCharges(target.extraCharges);

    setParkedCarts((prev) => prev.filter((_, i) => i !== index));
    toast.info(`Recalled parked cart: ${target.name}`);
  };

  // Quick Add Customer Handler
  const handleQuickAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim()) {
      toast.error('Customer name is required');
      return;
    }
    setIsAddingCustomer(true);
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newCustName.trim(),
          phone: newCustPhone.trim(),
          gstin: newCustGstin.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create customer');

      toast.success(`Customer "${newCustName}" created & selected`);
      setSelectedCustomer(data.customer);
      setCustomerId(data.customer.id);
      setCustomerName(data.customer.name);
      setCustomerPhone(data.customer.phone || '');
      setCustomerGstin(data.customer.gstin || '');
      if (data.customer.stateCode) setPlaceOfSupply(data.customer.stateCode);

      setShowAddCustomerModal(false);
      setCustomerDropdown(false);
      setNewCustName('');
      setNewCustPhone('');
      setNewCustGstin('');
      fetchCustomers();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsAddingCustomer(false);
    }
  };

  // Finalize Invoice Checkout
  const handleFinalizeInvoice = async () => {
    if (cartItems.length === 0) {
      toast.warning('Cart is empty. Add products before finalizing.');
      return;
    }

    if (invoiceType === 'B2B' && !customerGstin) {
      toast.error('Customer GSTIN is mandatory for B2B invoices.');
      return;
    }

    setIsFinalizing(true);

    try {
      // Calculate paid amount with Jama auto-deduction
      let counterPaid = netPayable;
      if (paymentMode === 'JAMA') {
        counterPaid = 0;
      } else if (paymentMode === 'CREDIT') {
        counterPaid = 0;
      } else if (paymentMode === 'SPLIT') {
        counterPaid = Math.min(netPayable, splitCash + splitUpi);
      } else if (paymentMode === 'CASH') {
        counterPaid = cashTendered === '' ? netPayable : Math.min(netPayable, Number(cashTendered));
      }

      const totalEffectivePaid = appliedJama + counterPaid;

      const payload = {
        invoiceType,
        customerId,
        customerName,
        customerPhone,
        customerEmail,
        customerGstin,
        customerAddress,
        placeOfSupply,
        ewayBillNo,
        extraCharges,
        paymentMode: appliedJama >= totals.grandTotal ? 'JAMA' : paymentMode,
        appliedJama,
        paidAmount: totalEffectivePaid,
        splitDetails:
          paymentMode === 'SPLIT'
            ? JSON.stringify({ cash: splitCash, upi: splitUpi, credit: splitCredit, jama: appliedJama })
            : null,
        items: cartItems.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          hsnCode: item.hsnCode,
          quantity: item.quantity,
          unit: item.unit,
          unitPrice: item.unitPrice,
          discount: item.discount,
          gstRate: item.gstRate,
          isTaxInclusive: item.isTaxInclusive,
        })),
      };

      const res = await fetch('/api/pos/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate invoice');

      setConfirmedInvoice(data);
      toast.success(t('billFinalized'));

      if (data.emailStatus?.sent) {
        toast.success(`PDF bill emailed to ${customerEmail}`);
      }

      // Sync customer khata balances
      fetchCustomers();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsFinalizing(false);
    }
  };

  // Reset counter after confirmation
  const resetCounterForNextBill = () => {
    setConfirmedInvoice(null);
    cartItemsRef.current = [];
    setCartItems([]);
    scannedCodesRef.current.clear();
    setScannedCodesInSession(new Set());
    setSelectedCustomer(null);
    setCustomerName('Walk-in Customer');
    setCustomerPhone('');
    setCustomerEmail('');
    setCustomerGstin('');
    setCustomerId(null);
    setExtraCharges(0);
    setPaymentMode('CASH');
    setCashTendered('');
    setSplitCash(0);
    setSplitUpi(0);
    setSplitCredit(0);
    setAutoUseJama(true);
    setShowMobileCheckoutSheet(false);
    searchInputRef.current?.focus();
  };

  return (
    <div className="flex-1 flex flex-col lg:flex-row h-full overflow-hidden bg-[#FAF8F5] text-[#222222]">
      {/* LEFT 65%: Billing Items Table & Product Search */}
      <div className="flex-1 flex flex-col border-r border-[#E5DFD7] overflow-hidden bg-[#FFFFFF]">
        {/* Top Control Bar: Type Selector & Shortcuts */}
        <div className="p-3 bg-[#FFFFFF] border-b border-[#E5DFD7] flex flex-wrap items-center justify-between gap-3">
          {/* Invoice Type Pills */}
          <div className="flex items-center rounded-md bg-[#FAF8F5] border border-[#E5DFD7] p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setInvoiceType('B2C')}
              className={`px-3 py-1.5 rounded transition-all cursor-pointer ${
                invoiceType === 'B2C'
                  ? 'bg-[#A66A35] text-white font-semibold shadow-2xs'
                  : 'text-[#626262] hover:text-[#222222]'
              }`}
            >
              {t('b2cInvoice')}
            </button>
            <button
              type="button"
              onClick={() => setInvoiceType('B2B')}
              className={`px-3 py-1.5 rounded transition-all cursor-pointer ${
                invoiceType === 'B2B'
                  ? 'bg-[#A66A35] text-white font-semibold shadow-2xs'
                  : 'text-[#626262] hover:text-[#222222]'
              }`}
            >
              {t('b2bInvoice')}
            </button>
            <button
              type="button"
              onClick={() => setInvoiceType('ESTIMATE')}
              className={`px-3 py-1.5 rounded transition-all cursor-pointer ${
                invoiceType === 'ESTIMATE'
                  ? 'bg-[#B45309] text-white font-semibold shadow-2xs'
                  : 'text-[#626262] hover:text-[#222222]'
              }`}
            >
              {t('quotationEstimate')}
            </button>
          </div>

          {/* Parked Carts indicator */}
          <div className="flex items-center gap-2">
            {parkedCarts.length > 0 && (
              <div className="flex items-center gap-1.5">
                {parkedCarts.map((pc, idx) => (
                  <button
                    key={pc.id}
                    type="button"
                    onClick={() => recallParkedCart(idx)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] text-xs font-semibold hover:bg-[#FEF3C7] transition-all cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    <span>{pc.name} ({pc.items.length})</span>
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={handleParkCurrentCart}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E5DFD7] bg-[#FAF8F5] text-[#222222] hover:bg-[#F2EEE8] text-xs font-medium cursor-pointer"
              title="Shortcut: F9"
            >
              <Pause className="w-3.5 h-3.5 text-[#B45309]" />
              <span>{t('parkBill')} (F9)</span>
            </button>
          </div>
        </div>

        {/* Customer Bar */}
        <div className="p-3 bg-[#FAF8F5] border-b border-[#E5DFD7] space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Customer Selection Dropdown */}
            <div ref={customerDropdownRef} className="relative flex-1 min-w-[200px]">
              <button
                type="button"
                onClick={() => {
                  setSearchResults([]);
                  setCustomerDropdown((prev) => !prev);
                }}
                className="w-full bg-[#FFFFFF] px-3 py-1.5 rounded-md border border-[#D4CCC0] text-xs font-semibold text-[#222222] flex items-center justify-between hover:border-[#A66A35] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="truncate">{customerName || 'Walk-in Customer'}</span>
                  {customerJama > 0 && (
                    <span className="text-[10px] font-bold text-[#805025] bg-[#F5ECE2] px-1.5 py-0.5 rounded border border-[#E5DFD7]">
                      Advance: ₹{customerJama.toFixed(2)}
                    </span>
                  )}
                  {customerUdhaar > 0 && (
                    <span className="text-[10px] font-bold text-[#B91C1C] bg-[#FEE2E2] px-1.5 py-0.2 rounded border border-[#FECACA]">
                      Due: ₹{customerUdhaar.toFixed(2)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 text-[#8A8278]">
                  <span className="text-[10px] font-mono">F4</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </div>
              </button>

              {customerDropdown && (
                <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-[#FFFFFF] border border-[#E5DFD7] rounded-md shadow-xl max-h-60 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCustomer(null);
                      setCustomerId(null);
                      setCustomerName('Walk-in Customer');
                      setCustomerPhone('');
                      setCustomerEmail('');
                      setCustomerGstin('');
                      setCustomerAddress('');
                      setCustomerDropdown(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-[#F2EEE8] border-b border-[#E5DFD7] font-semibold text-[#222222] cursor-pointer"
                  >
                    Walk-in Customer (General)
                  </button>

                  {/* Step 3: Clean Single Plus Button */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddCustomerModal(true);
                      setCustomerDropdown(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs bg-[#F5ECE2] hover:bg-[#EBDDCF] border-b border-[#E5DFD7] font-bold text-[#805025] flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add New Customer</span>
                  </button>

                  {existingCustomers.map((cust) => {
                    const isJama = cust.currentBalance < 0;
                    const isUdhaar = cust.currentBalance > 0;
                    return (
                      <button
                        key={cust.id}
                        type="button"
                        onClick={() => {
                          setSelectedCustomer(cust);
                          setCustomerId(cust.id);
                          setCustomerName(cust.name);
                          setCustomerPhone(cust.phone || '');
                          setCustomerEmail(cust.email || '');
                          setCustomerGstin(cust.gstin || '');
                          setCustomerAddress(cust.address || '');
                          if (cust.stateCode) setPlaceOfSupply(cust.stateCode);
                          setCustomerDropdown(false);
                        }}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-[#FAF8F5] border-b border-[#E5DFD7] flex justify-between items-center cursor-pointer"
                      >
                        <div>
                          <div className="font-semibold text-[#222222]">{cust.name}</div>
                          <div className="text-[10px] text-[#5C5852]">{cust.phone} {cust.gstin && `| GST: ${cust.gstin}`}</div>
                        </div>
                        {isJama && (
                          <span className="text-[10px] font-bold text-[#805025] bg-[#F5ECE2] border border-[#E5DFD7] px-1.5 py-0.5 rounded-sm">
                            Advance: ₹{Math.abs(cust.currentBalance).toFixed(2)}
                          </span>
                        )}
                        {isUdhaar && (
                          <span className="text-[10px] font-bold text-[#B91C1C] bg-[#FEE2E2] border border-[#FECACA] px-1.5 py-0.5 rounded-sm">
                            Due: ₹{cust.currentBalance.toFixed(2)}
                          </span>
                        )}
                        {!isJama && !isUdhaar && (
                          <span className="text-[10px] font-semibold text-[#5C5852] bg-[#F2EEE8] px-1.5 py-0.5 rounded-sm">
                            ₹0.00
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Customer Phone */}
            <div className="w-36">
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Mobile (WhatsApp)"
                className="w-full bg-[#FFFFFF] px-3 py-1.5 rounded-md border border-[#D4CCC0] text-xs font-mono text-[#222222] placeholder-[#8A8278]"
              />
            </div>

            {/* Customer Email */}
            <div className="w-44 hidden md:block">
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="Email for PDF"
                className="w-full bg-[#FFFFFF] px-3 py-1.5 rounded-md border border-[#D4CCC0] text-xs text-[#222222] placeholder-[#8A8278]"
              />
            </div>

            {/* If B2B: Show GSTIN & Place of Supply */}
            {invoiceType === 'B2B' && (
              <>
                <div className="w-44">
                  <input
                    type="text"
                    value={customerGstin}
                    onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
                    placeholder="Customer GSTIN *"
                    maxLength={15}
                    className="w-full bg-[#FFFFFF] px-3 py-1.5 rounded-md border border-[#A66A35] text-xs font-mono font-semibold text-[#222222]"
                  />
                </div>

                <div className="w-40">
                  <select
                    value={placeOfSupply}
                    onChange={(e) => setPlaceOfSupply(e.target.value)}
                    className="w-full bg-[#FFFFFF] px-2 py-1.5 rounded-md border border-[#D4CCC0] text-xs text-[#222222]"
                  >
                    {Object.entries(INDIAN_STATES).map(([code, name]) => (
                      <option key={code} value={code}>
                        {code} - {name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Product Search & Barcode Input Bar */}
        <div ref={productSearchRef} className="p-3 bg-[#FFFFFF] border-b border-[#E5DFD7] relative">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#8A8278] absolute left-3 top-3" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setCustomerDropdown(false)}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={async (e) => {
                  if (e.key === 'Enter' && searchQuery.trim()) {
                    e.preventDefault();
                    const parsed = parseSerializedBarcode(searchQuery.trim());
                    let productsPool = searchResults;

                    if (productsPool.length === 0) {
                      try {
                        const res = await fetch(`/api/products?search=${encodeURIComponent(parsed.baseCode || parsed.fullCode)}`);
                        const data = await res.json();
                        if (Array.isArray(data.products)) productsPool = data.products;
                      } catch {}
                    }

                    const barcodeMatched = findProductForBarcode(productsPool, parsed);
                    if (barcodeMatched) {
                      const scanRes = handleScannedProduct(barcodeMatched, parsed.fullCode);
                      if (scanRes.status === 'duplicate') {
                        toast.info(`Already scanned in this bill (${parsed.fullCode})`);
                        setSearchQuery('');
                        setSearchResults([]);
                      }
                      searchInputRef.current?.focus();
                    } else if (!parsed.isSerialized && productsPool[0]) {
                      addItemToCart(productsPool[0], true);
                    } else {
                      toast.error(`Barcode / SKU "${parsed.fullCode}" not found in inventory.`);
                    }
                  }
                }}
                placeholder={t('searchItemBarcode')}
                className="w-full pl-9 pr-14 py-2 rounded-md border border-[#E5DFD7] bg-[#FAF8F5] text-sm focus:outline-hidden focus:border-[#A66A35] font-medium text-[#222222]"
              />
              <div className="absolute right-2 top-2 flex items-center gap-1.5 text-xs text-[#626262]">
                <kbd className="px-1.5 py-0.5 rounded bg-[#F2EEE8] font-mono text-[10px] text-[#222222] border border-[#E5DFD7]">F2</kbd>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setCustomerDropdown(false);
                setSearchResults([]);
                setShowBarcodeModal(true);
              }}
              title="Open Barcode & Webcam Scanner (F12)"
              className="px-3 py-2 rounded-md border border-[#D4CCC0] bg-[#FAF8F5] hover:bg-[#F5ECE2] hover:border-[#A66A35] text-[#222222] font-bold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer transition-all active:scale-[0.98]"
            >
              <ScanBarcode className="w-4 h-4 text-[#A66A35]" />
              <span className="hidden sm:inline">Scan Barcode</span>
              <kbd className="px-1.5 py-0.5 rounded bg-[#FFFFFF] font-mono text-[10px] text-[#5C5852] border border-[#E5DFD7]">
                F12
              </kbd>
            </button>
          </div>

          {/* Autocomplete Results Box with Crisp Tax Label Contrast & Out-of-Stock Indicator */}
          {searchResults.length > 0 && (
            <div className="absolute left-3 right-3 top-full mt-1 z-40 bg-[#FFFFFF] border border-[#E5DFD7] rounded-md shadow-2xl overflow-hidden max-h-72 overflow-y-auto divide-y divide-[#E5DFD7]">
              {searchResults.map((prod) => {
                const isOutOfStock = (prod.currentStock ?? 0) <= 0;
                return (
                  <button
                    key={prod.id}
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => addItemToCart(prod)}
                    className={`w-full text-left p-2.5 flex items-center justify-between transition-colors ${
                      isOutOfStock
                        ? 'opacity-60 bg-[#F9F7F5] cursor-not-allowed'
                        : 'hover:bg-[#FAF8F5] cursor-pointer'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-sm text-[#222222] flex items-center gap-2">
                        <span>{prod.name}</span>
                        {language === 'gu' && prod.nameGu && <span className="text-[#626262] font-normal">({prod.nameGu})</span>}
                        {isOutOfStock && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA]">
                            {t('outOfStockBadge')}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#626262] flex items-center gap-2 font-mono">
                        <span>SKU: {prod.sku}</span>
                        <span>•</span>
                        <span>HSN: {prod.hsnCode}</span>
                        <span>•</span>
                        <span className={isOutOfStock ? 'text-[#B91C1C] font-bold' : ''}>
                          Stock: {prod.currentStock} {prod.unit}
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-sm text-[#222222] tabular-nums">
                        ₹{prod.sellingPrice.toFixed(2)}
                      </div>
                      <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-[#F5ECE2] text-[#805025] font-bold border border-[#E5DFD7] text-[10px]">
                        GST: {prod.gstRate}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Cart Items Table */}
        <div className="flex-1 overflow-y-auto bg-[#FFFFFF]">
          {cartItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center text-[#5C5852]">
              <div className="w-16 h-16 rounded-xl bg-[#F2EEE8] flex items-center justify-center text-[#A66A35] mb-3 border border-[#E5DFD7]">
                <Search className="w-7 h-7" />
              </div>
              <h4 className="text-sm font-bold text-[#222222]">No items added to bill yet</h4>
              <p className="text-xs text-[#5C5852] max-w-sm mt-1">
                Scan barcode or press <kbd className="px-1.5 py-0.5 rounded bg-[#F2EEE8] border border-[#E5DFD7] font-mono text-[10px] text-[#222222]">F2</kbd> to search products and add items to this invoice.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse max-lg:min-w-[540px]">
                <thead className="bg-[#FAF8F5] text-[#5C5852] sticky top-0 border-b border-[#E5DFD7] z-10 text-[11px] font-bold uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3">Item</th>
                    <th className="py-2.5 px-2 text-center w-28">Qty</th>
                    <th className="py-2.5 px-2 text-right w-24">Rate (₹)</th>
                    {/* Step 2: Percentage & Rupee Discount Header */}
                    <th className="py-2.5 px-2 text-right w-36">Disc (% / ₹)</th>
                    <th className="py-2.5 px-2 text-center w-20">GST %</th>
                    <th className="py-2.5 px-3 text-right w-28">Total (₹)</th>
                    <th className="py-2.5 px-2 text-center w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFD7]">
                  {cartItems.map((item) => (
                    <CartRow
                      key={item.id}
                      item={item}
                      onUpdateQuantity={updateQuantity}
                      onUpdatePrice={updatePrice}
                      onUpdateDiscountPercent={updateDiscountPercent}
                      onUpdateDiscountRupees={updateDiscountRupees}
                      onRemoveItem={removeItem}
                      maxStockMessage={typeof item.availableStock === 'number' ? t('maxStockReached', { stock: item.availableStock }) : undefined}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Sticky Mobile & Tablet Bottom Checkout Bar (< lg) */}
        <div className="lg:hidden shrink-0 p-3 bg-[#FFFFFF] border-t border-[#E5DFD7] shadow-[0_-2px_10px_rgba(0,0,0,0.06)] flex items-center justify-between gap-3 z-20">
          <div>
            <div className="text-[11px] text-[#5C5852] font-semibold">
              {cartItems.length} {cartItems.length === 1 ? 'item' : 'items'} in bill
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-[#222222]">
              ₹{totals.grandTotal.toFixed(2)}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowMobileCheckoutSheet(true)}
            disabled={cartItems.length === 0}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            <span>Proceed to Checkout</span>
            <span className="text-xs">→</span>
          </button>
        </div>
      </div>

      {/* RIGHT 35%: Bill Summary, Payment Mode & Finalize Action */}
      {/* Desktop (lg:): always side-by-side w-96. Mobile (< lg): smooth modal bottom sheet when showMobileCheckoutSheet is true */}
      <div
        className={`w-full lg:w-96 flex flex-col justify-between bg-[#FFFFFF] border-l border-[#E5DFD7] overflow-y-auto ${
          showMobileCheckoutSheet
            ? 'fixed inset-0 z-50 flex flex-col bg-[#FFFFFF] animate-in slide-in-from-bottom duration-200 lg:static lg:z-auto'
            : 'hidden lg:flex'
        }`}
      >
        {/* Mobile Header Bar (< lg) */}
        <div className="p-3 bg-[#FAF8F5] border-b border-[#E5DFD7] flex items-center justify-between lg:hidden shrink-0">
          <button
            type="button"
            onClick={() => setShowMobileCheckoutSheet(false)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#A66A35] hover:text-[#805025] cursor-pointer"
          >
            <span>← Back to Items</span>
          </button>
          <span className="font-bold text-xs text-[#222222]">Payment & Summary</span>
          <button
            type="button"
            onClick={() => setShowMobileCheckoutSheet(false)}
            className="p-1 rounded-md text-[#5C5852] hover:text-[#222222] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 space-y-4">
          <h3 className="font-bold text-sm text-[#222222] border-b border-[#E5DFD7] pb-2">
            {t('billingSummary')}
          </h3>

          {/* Breakdown Items */}
          <div className="space-y-2 text-xs">
            <div className="flex justify-between text-[#5C5852]">
              <span>{t('taxableAmount')}</span>
              <span className="font-mono tabular-nums font-semibold text-[#222222]">
                ₹{totals.taxableTotal.toFixed(2)}
              </span>
            </div>

            {totals.cgstTotal > 0 && (
              <div className="flex justify-between text-[#5C5852]">
                <span>{t('cgst')} (Central)</span>
                <span className="font-mono tabular-nums font-semibold text-[#222222]">
                  ₹{totals.cgstTotal.toFixed(2)}
                </span>
              </div>
            )}

            {totals.sgstTotal > 0 && (
              <div className="flex justify-between text-[#5C5852]">
                <span>{t('sgst')} (State)</span>
                <span className="font-mono tabular-nums font-semibold text-[#222222]">
                  ₹{totals.sgstTotal.toFixed(2)}
                </span>
              </div>
            )}

            {totals.igstTotal > 0 && (
              <div className="flex justify-between text-[#5C5852]">
                <span>{t('igst')} (Interstate)</span>
                <span className="font-mono tabular-nums font-semibold text-[#222222]">
                  ₹{totals.igstTotal.toFixed(2)}
                </span>
              </div>
            )}

            {totals.discountTotal > 0 && (
              <div className="flex justify-between text-[#1E6F50] font-semibold">
                <span>{t('discount')}</span>
                <span className="font-mono tabular-nums">-₹{totals.discountTotal.toFixed(2)}</span>
              </div>
            )}

            <div className="flex justify-between text-[#5C5852]">
              <span>{t('extraCharges')} (Delivery/Pack)</span>
              <span className="font-mono tabular-nums font-semibold text-[#222222]">
                ₹{extraCharges.toFixed(2)}
              </span>
            </div>

            {totals.roundOff !== 0 && (
              <div className="flex justify-between text-[#5C5852]">
                <span>{t('roundOff')}</span>
                <span className="font-mono tabular-nums">
                  {totals.roundOff > 0 ? `+₹${totals.roundOff.toFixed(2)}` : `-₹${Math.abs(totals.roundOff).toFixed(2)}`}
                </span>
              </div>
            )}
          </div>

          {/* Grand Total Highlight Box */}
          <div className="rounded-xl bg-[#222222] p-4 text-center shadow-md">
            <div className="text-xs uppercase font-bold tracking-widest text-[#A66A35]">
              {t('grandTotal')}
            </div>
            <div className="text-3xl font-extrabold font-mono tabular-nums tracking-tight text-[#FAF8F5] mt-1">
              ₹{totals.grandTotal.toFixed(2)}
            </div>
            <div className="text-[10px] text-[#E5DFD7]/70 mt-1">
              Inclusive of GST & Round-Off
            </div>
          </div>

          {/* Customer Advance Credit Card & Auto-Apply Toggle */}
          {customerJama > 0 && (
            <div className="rounded-xl bg-[#FAF8F5] border border-[#E5DFD7] p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#805025] uppercase tracking-wider flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-[#A66A35]" />
                  <span>Available Advance Credit</span>
                </span>
                <span className="font-mono font-bold text-sm text-[#805025] tabular-nums">
                  ₹{customerJama.toFixed(2)}
                </span>
              </div>

              <label className="flex items-start gap-2 pt-2 border-t border-[#E5DFD7] cursor-pointer group">
                <input
                  type="checkbox"
                  checked={autoUseJama}
                  onChange={(e) => setAutoUseJama(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-[#D4CCC0] text-[#A66A35] accent-[#A66A35] focus:ring-[#A66A35] cursor-pointer"
                />
                <div className="flex-1 text-[11px] leading-tight">
                  <span className="font-bold text-[#222222] group-hover:text-[#A66A35] transition-colors">
                    Auto-apply advance credit
                  </span>
                  <p className="text-[#5C5852] text-[10px] mt-0.5">
                    {autoUseJama
                      ? `Applies ₹${appliedJama.toFixed(2)} towards this bill`
                      : 'Do not use advance; pay standard balance'}
                  </p>
                </div>
              </label>
            </div>
          )}

          {/* Customer Previous Due Reminder */}
          {customerUdhaar > 0 && (
            <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-2.5 flex items-center justify-between text-xs text-[#B45309]">
              <span className="font-bold text-[11px]">Previous Due:</span>
              <span className="font-mono font-bold text-xs tabular-nums">
                ₹{customerUdhaar.toFixed(2)}
              </span>
            </div>
          )}

          {/* Advance Applied & Net Payable Breakdown */}
          {appliedJama > 0 && (
            <div className="rounded-xl bg-[#F5ECE2]/70 border border-[#E5DFD7] p-3 space-y-1.5 text-xs">
              <div className="flex justify-between text-[#5C5852]">
                <span>Bill Total:</span>
                <span className="font-mono font-semibold text-[#222222]">₹{totals.grandTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[#805025] font-semibold">
                <span>Advance Applied:</span>
                <span className="font-mono font-bold">-₹{appliedJama.toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center pt-1.5 border-t border-[#E5DFD7]">
                <span className="font-bold text-[#222222]">Net Payable:</span>
                <span className="font-mono font-extrabold text-base text-[#805025] tabular-nums">
                  ₹{netPayable.toFixed(2)}
                </span>
              </div>
              {netPayable === 0 && (
                <div className="text-[11px] font-semibold text-[#1E6F50] flex items-center gap-1 pt-1">
                  <CheckCircle className="w-3.5 h-3.5 text-[#1E6F50]" />
                  <span>Fully Paid via Advance Balance</span>
                </div>
              )}
            </div>
          )}

          {/* Payment Mode Selector */}
          <div className="space-y-2 pt-2">
            <label className="block text-xs font-semibold text-[#222222]">
              {t('paymentMode')}
            </label>
            <div className="grid grid-cols-3 gap-1.5 text-xs">
              {appliedJama >= totals.grandTotal && totals.grandTotal > 0 ? (
                <button
                  type="button"
                  className="col-span-3 py-2.5 px-3 rounded-lg border border-[#A66A35] bg-[#F5ECE2] text-[#805025] text-center font-bold flex items-center justify-center gap-2 shadow-2xs"
                >
                  <Wallet className="w-4 h-4 text-[#A66A35]" />
                  <span>Paid 100% via Customer Advance Balance</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setPaymentMode('CASH')}
                    className={`py-2 px-1 rounded-md border text-center font-medium flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      paymentMode === 'CASH'
                        ? 'border-[#A66A35] bg-[#F5EDE4] text-[#805025] font-bold shadow-2xs'
                        : 'border-[#E5DFD7] hover:bg-[#F2EEE8] text-[#222222]'
                    }`}
                  >
                    <Banknote className="w-4 h-4" />
                    <span>{t('cash')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMode('UPI')}
                    className={`py-2 px-1 rounded-md border text-center font-medium flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      paymentMode === 'UPI'
                        ? 'border-[#A66A35] bg-[#F5EDE4] text-[#805025] font-bold shadow-2xs'
                        : 'border-[#E5DFD7] hover:bg-[#F2EEE8] text-[#222222]'
                    }`}
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>{t('upi')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMode('CARD')}
                    className={`py-2 px-1 rounded-md border text-center font-medium flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      paymentMode === 'CARD'
                        ? 'border-[#A66A35] bg-[#F5EDE4] text-[#805025] font-bold shadow-2xs'
                        : 'border-[#E5DFD7] hover:bg-[#F2EEE8] text-[#222222]'
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>{t('card')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMode('CREDIT')}
                    className={`py-2 px-1 rounded-md border text-center font-medium flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      paymentMode === 'CREDIT'
                        ? 'border-[#B45309] bg-[#FFFBEB] text-[#B45309] font-bold shadow-2xs'
                        : 'border-[#E5DFD7] hover:bg-[#F2EEE8] text-[#222222]'
                    }`}
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>{t('credit')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentMode('SPLIT');
                      setSplitCash(0);
                      setSplitUpi(0);
                      setSplitCredit(0);
                    }}
                    className={`col-span-2 py-2 px-1 rounded-md border text-center font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      paymentMode === 'SPLIT'
                        ? 'border-[#A66A35] bg-[#F5EDE4] text-[#805025] font-bold shadow-2xs'
                        : 'border-[#E5DFD7] hover:bg-[#F2EEE8] text-[#222222]'
                    }`}
                  >
                    <Split className="w-4 h-4" />
                    <span>{t('split')}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Strict Payment Cap for Single Cash */}
          {paymentMode === 'CASH' && netPayable > 0 && (
            <div className="rounded-lg bg-[#FAF8F5] p-2.5 border border-[#E5DFD7] space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#5C5852]">{t('amountReceived')}</span>
                <div className="relative">
                  <input
                    type="number"
                    value={cashTendered}
                    onChange={(e) => handleCashTenderedChange(e.target.value)}
                    max={netPayable}
                    placeholder={netPayable.toFixed(2)}
                    className="w-28 text-right font-mono bg-[#FFFFFF] border border-[#D4CCC0] text-[#222222] rounded-md px-2 py-1 font-bold focus:border-[#A66A35] focus:outline-hidden"
                  />
                </div>
              </div>

              {cashTendered !== '' && Number(cashTendered) < netPayable && (
                <div className="flex items-center justify-between text-[#B45309] font-semibold text-[11px] bg-[#FFFBEB] p-1.5 rounded border border-[#FDE68A]">
                  <span>Remaining Balance Due:</span>
                  <span className="font-mono tabular-nums font-bold">
                    ₹{(netPayable - Number(cashTendered)).toFixed(2)}
                  </span>
                </div>
              )}

              {(cashTendered === '' || Number(cashTendered) === netPayable) && (
                <div className="text-[11px] text-[#1E6F50] font-semibold flex items-center gap-1 pt-0.5">
                  <CheckCircle className="w-3.5 h-3.5" /> {t('fullPaymentReceived')}
                </div>
              )}
            </div>
          )}

          {/* Strict Payment Cap for Split Payment */}
          {paymentMode === 'SPLIT' && netPayable > 0 && (
            <div className="rounded-lg bg-[#FAF8F5] p-2.5 border border-[#E5DFD7] space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#5C5852] font-medium">Cash:</span>
                <input
                  type="number"
                  min="0"
                  max={netPayable}
                  value={splitCash || ''}
                  onChange={(e) => handleSplitChange('cash', Number(e.target.value) || 0)}
                  placeholder="0.00"
                  className="w-24 text-right font-mono bg-[#FFFFFF] border border-[#D4CCC0] text-[#222222] rounded-md px-1.5 py-1 focus:border-[#A66A35] focus:outline-hidden font-bold"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#5C5852] font-medium">UPI:</span>
                <input
                  type="number"
                  min="0"
                  max={netPayable}
                  value={splitUpi || ''}
                  onChange={(e) => handleSplitChange('upi', Number(e.target.value) || 0)}
                  placeholder="0.00"
                  className="w-24 text-right font-mono bg-[#FFFFFF] border border-[#D4CCC0] text-[#222222] rounded-md px-1.5 py-1 focus:border-[#A66A35] focus:outline-hidden font-bold"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#5C5852] font-medium">Customer Credit:</span>
                <input
                  type="number"
                  min="0"
                  max={netPayable}
                  value={splitCredit || ''}
                  onChange={(e) => handleSplitChange('credit', Number(e.target.value) || 0)}
                  placeholder="0.00"
                  className="w-24 text-right font-mono bg-[#FFFFFF] border border-[#D4CCC0] text-[#B45309] rounded-md px-1.5 py-1 font-bold focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              {/* Live Allocation Counter */}
              <div className="pt-2 border-t border-[#E5DFD7] flex items-center justify-between text-[11px]">
                <div className="text-[#5C5852]">
                  Allocated: <strong className="font-mono text-[#222222]">₹{splitAllocated.toFixed(2)}</strong> / ₹{netPayable.toFixed(2)}
                </div>
                <div className={`font-bold font-mono ${splitRemaining > 0 ? 'text-[#B45309]' : 'text-[#1E6F50]'}`}>
                  {splitRemaining > 0 ? `Remaining: ₹${splitRemaining.toFixed(2)}` : 'Fully Allocated ✓'}
                </div>
              </div>
            </div>
          )}

          {/* Dynamic UPI QR Preview Box */}
          {paymentMode === 'UPI' && upiQrDataUrl && netPayable > 0 && (
            <div className="rounded-xl border border-[#E5DFD7] p-3 bg-[#FFFFFF] text-center shadow-2xs">
              <div className="text-[11px] font-bold text-[#222222] mb-1.5">
                {t('scanUpiToPay')}
              </div>
              <div className="flex justify-center my-1">
                <img src={upiQrDataUrl} alt="UPI QR" className="w-28 h-28 object-contain rounded-md border border-[#E5DFD7]" />
              </div>
              <div className="text-[10px] text-[#5C5852] font-mono">{profile?.upiId}</div>
            </div>
          )}
        </div>

        {/* Finalize Button Footer with Safe Bottom Padding */}
        <div className="p-4 pb-20 sm:pb-4 bg-[#FFFFFF] border-t border-[#E5DFD7]">
          <button
            type="button"
            onClick={handleFinalizeInvoice}
            disabled={cartItems.length === 0 || isFinalizing}
            className="w-full py-3 px-4 rounded-md bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs active:scale-[0.99] transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {isFinalizing ? (
              <>
                <AppLoader size="sm" onDark />
                <span>{t('loading')}</span>
              </>
            ) : (
              <>
                <CheckCircle className="w-4 h-4" />
                <span>{t('confirmBill')} (Ctrl+Enter)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* QUICK ADD CUSTOMER MODAL */}
      {showAddCustomerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-xl shadow-xl border border-[#E5DFD7] p-5 space-y-4 text-xs my-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[#E5DFD7]">
              <h3 className="font-bold text-sm text-[#222222] flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-[#A66A35]" />
                <span>Quick Add Customer</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddCustomerModal(false)}
                className="text-[#5C5852] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleQuickAddCustomer} className="space-y-3">
              <div>
                <label className="block font-semibold text-[#222222] mb-1">Customer Name *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  placeholder="e.g. Ramesh Patel"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 text-xs font-semibold text-[#222222] bg-[#FFFFFF] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#222222] mb-1">Mobile (WhatsApp)</label>
                <input
                  type="text"
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 text-xs font-mono text-[#222222] bg-[#FFFFFF] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#222222] mb-1">GSTIN (Optional)</label>
                <input
                  type="text"
                  maxLength={15}
                  value={newCustGstin}
                  onChange={(e) => setNewCustGstin(e.target.value.toUpperCase())}
                  placeholder="15-character GSTIN"
                  className="w-full border border-[#D4CCC0] rounded-lg p-2 text-xs font-mono text-[#222222] bg-[#FFFFFF] focus:border-[#A66A35] focus:outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5DFD7]">
                <button
                  type="button"
                  onClick={() => setShowAddCustomerModal(false)}
                  className="px-3 py-1.5 border border-[#D4CCC0] rounded-md text-[#5C5852] hover:bg-[#F2EEE8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAddingCustomer}
                  className="px-4 py-1.5 bg-[#A66A35] hover:bg-[#805025] text-white font-bold rounded-md shadow-2xs disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isAddingCustomer && <AppLoader size="sm" onDark />}
                  <span>{isAddingCustomer ? 'Saving...' : 'Save & Select'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SUCCESS CONFIRMATION MODAL WITH AUTOMATION DISPATCH */}
      {confirmedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/80 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-[95vw] sm:w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-lg shadow-2xl border border-[#E5DFD7] my-auto">
            <div className="p-6 text-center border-b border-[#E5DFD7]">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#F0FDF4] text-[#1E6F50] mb-3 border border-[#BBF7D0]">
                <CheckCircle className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-[#222222]">
                {t('billFinalized')}
              </h3>
              <p className="text-sm font-mono text-[#A66A35] font-semibold mt-1">
                {confirmedInvoice.invoice.invoiceNumber}
              </p>
              <p className="text-xs text-[#5C5852] mt-1">
                Issued to: <strong className="text-[#222222]">{confirmedInvoice.invoice.customerName}</strong>
              </p>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#222222] mt-3">
                ₹{confirmedInvoice.invoice.grandTotal.toFixed(2)}
              </div>
              {appliedJama > 0 && (
                <div className="text-xs font-semibold text-[#805025] bg-[#F5ECE2] px-3 py-1 rounded-md border border-[#E5DFD7] inline-block mt-2 font-mono">
                  Applied from Advance Balance: ₹{appliedJama.toFixed(2)}
                </div>
              )}
              {confirmedInvoice.invoice.balanceAmount > 0 && (
                <div className="text-xs font-semibold text-[#B45309] bg-[#FFFBEB] px-3 py-1 rounded-md border border-[#FDE68A] inline-block mt-2 font-mono">
                  Remaining Balance Due: ₹{confirmedInvoice.invoice.balanceAmount.toFixed(2)}
                </div>
              )}
            </div>

            {/* Quick Automation Actions */}
            <div className="p-6 bg-[#FAF8F5] space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => setShowThermalModal(true)}
                  className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-md bg-[#FFFFFF] border border-[#E5DFD7] hover:border-[#A66A35] hover:bg-[#FAF8F5] text-[#222222] text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                >
                  <Printer className="w-5 h-5 text-[#A66A35]" />
                  <span>{t('thermalPrint')}</span>
                </button>

                <a
                  href={`/api/invoices/${confirmedInvoice.invoice.id}/pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-md bg-[#FFFFFF] border border-[#E5DFD7] hover:border-[#A66A35] hover:bg-[#FAF8F5] text-[#222222] text-xs font-semibold shadow-2xs transition-all"
                >
                  <FileText className="w-5 h-5 text-[#805025]" />
                  <span>{t('a4Pdf')}</span>
                </a>

                {confirmedInvoice.whatsappUrl ? (
                  <button
                    type="button"
                    disabled={isSharingWhatsApp}
                    onClick={async () => {
                      setIsSharingWhatsApp(true);
                      try {
                        await shareInvoicePdfOnWhatsApp({
                          invoiceId: confirmedInvoice.invoice.id,
                          invoiceNumber: confirmedInvoice.invoice.invoiceNumber,
                          whatsAppText: confirmedInvoice.whatsAppText || '',
                          whatsAppUrl: confirmedInvoice.whatsappUrl,
                        });
                      } finally {
                        setIsSharingWhatsApp(false);
                      }
                    }}
                    className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] hover:bg-[#DCFCE7] text-[#1E6F50] text-xs font-semibold shadow-2xs transition-all disabled:opacity-60 cursor-pointer"
                    title="Share WhatsApp Receipt + Invoice PDF"
                  >
                    {isSharingWhatsApp ? (
                      <AppLoader size="sm" />
                    ) : (
                      <MessageSquare className="w-5 h-5 text-[#1E6F50]" />
                    )}
                    <span>{isSharingWhatsApp ? 'Sharing...' : 'WhatsApp + PDF'}</span>
                  </button>
                ) : (
                  <button
                    disabled
                    className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-md bg-[#F2EEE8] border border-[#E5DFD7] text-[#8A8278] text-xs font-semibold opacity-50 cursor-not-allowed"
                  >
                    <MessageSquare className="w-5 h-5" />
                    <span>No Mobile</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (confirmedInvoice.emailStatus?.sent) {
                      toast.info('Email already dispatched automatically');
                    } else {
                      toast.info(`Email delivery initiated for ${customerEmail || 'customer'}`);
                    }
                  }}
                  className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-md bg-[#FFFFFF] border border-[#E5DFD7] hover:border-[#A66A35] text-[#222222] text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                >
                  <Mail className="w-5 h-5 text-[#B45309]" />
                  <span>Email PDF</span>
                </button>
              </div>

              {/* Next Bill Action */}
              <button
                type="button"
                onClick={resetCounterForNextBill}
                className="w-full py-3 rounded-md bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs shadow-xs active:scale-[0.99] transition-all cursor-pointer"
              >
                {t('nextBill')} (Space / Enter)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Thermal Receipt Print Modal */}
      {showThermalModal && confirmedInvoice && (
        <ThermalReceiptModal
          invoice={confirmedInvoice.invoice}
          profile={profile}
          onClose={() => setShowThermalModal(false)}
        />
      )}

      {/* Dual-Mode Barcode Scanner Modal (F12) */}
      <BarcodeScannerModal
        isOpen={showBarcodeModal}
        onClose={() => setShowBarcodeModal(false)}
        onProductScanned={handleScannedProduct}
        scannedCountInSession={scannedCodesInSession.size}
      />
    </div>
  );
};
