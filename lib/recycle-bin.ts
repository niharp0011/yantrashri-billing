import { prisma } from '@/lib/prisma';
import { logAudit } from '@/lib/auth/audit';
import { recalculateCustomerBalance } from '@/lib/khata/balance';

export type RecycleEntityType = 'INVOICE' | 'PURCHASE' | 'PRODUCT' | 'CUSTOMER' | 'SUPPLIER' | 'EXPENSE';

export interface RecycleBinItem {
  id: string;
  entityType: RecycleEntityType;
  identifier: string;
  title: string;
  details: string;
  deletedAt: string;
  purgeAt: string;
  daysRemaining: number;
}

/**
 * Automatically purges soft-deleted records that are older than 15 days (purgeAt <= now)
 */
export async function purgeExpiredRecycleBinItems(): Promise<number> {
  const now = new Date();
  let purgedCount = 0;

  try {
    const [inv, pur, prod, cust, supp, exp] = await Promise.all([
      prisma.invoice.deleteMany({ where: { isDeleted: true, purgeAt: { lte: now } } }),
      prisma.purchase.deleteMany({ where: { isDeleted: true, purgeAt: { lte: now } } }),
      prisma.product.deleteMany({ where: { isDeleted: true, purgeAt: { lte: now } } }),
      prisma.customer.deleteMany({ where: { isDeleted: true, purgeAt: { lte: now } } }),
      prisma.supplier.deleteMany({ where: { isDeleted: true, purgeAt: { lte: now } } }),
      prisma.expense.deleteMany({ where: { isDeleted: true, purgeAt: { lte: now } } }),
    ]);

    purgedCount = inv.count + pur.count + prod.count + cust.count + supp.count + exp.count;
    if (purgedCount > 0) {
      console.log(`[RecycleBin] Auto-purged ${purgedCount} expired items (> 15 days retention window)`);
    }
  } catch (err: any) {
    console.error('[RecycleBin] Error during auto-purge:', err.message);
  }

  return purgedCount;
}

/**
 * Moves an entity into the 15-day soft-delete Recycle Bin
 */
export async function softDeleteEntity(
  entityType: RecycleEntityType,
  id: string,
  sessionUser?: { userId?: string; role?: string; name?: string }
) {
  const now = new Date();
  const purgeAt = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000); // 15 days retention

  let recordIdentifier = id;

  switch (entityType) {
    case 'INVOICE': {
      const inv = await prisma.invoice.update({
        where: { id },
        data: { isDeleted: true, deletedAt: now, purgeAt },
      });
      recordIdentifier = inv.invoiceNumber;
      if (inv.customerId) {
        try {
          await recalculateCustomerBalance(inv.customerId);
        } catch (e) {
          console.error('Error recalculating customer balance on invoice soft delete:', e);
        }
      }
      break;
    }
    case 'PURCHASE': {
      const p = await prisma.purchase.update({
        where: { id },
        data: { isDeleted: true, deletedAt: now, purgeAt },
      });
      recordIdentifier = p.purchaseNumber;
      break;
    }
    case 'PRODUCT': {
      const prod = await prisma.product.update({
        where: { id },
        data: { isDeleted: true, isActive: false, deletedAt: now, purgeAt },
      });
      recordIdentifier = `${prod.name} (${prod.sku})`;
      break;
    }
    case 'CUSTOMER': {
      const cust = await prisma.customer.update({
        where: { id },
        data: { isDeleted: true, deletedAt: now, purgeAt },
      });
      recordIdentifier = `${cust.name} (${cust.phone})`;
      break;
    }
    case 'SUPPLIER': {
      const supp = await prisma.supplier.update({
        where: { id },
        data: { isDeleted: true, deletedAt: now, purgeAt },
      });
      recordIdentifier = `${supp.name} (${supp.phone})`;
      break;
    }
    case 'EXPENSE': {
      const exp = await prisma.expense.update({
        where: { id },
        data: { isDeleted: true, deletedAt: now, purgeAt },
      });
      recordIdentifier = `${exp.title} (₹${exp.amount})`;
      break;
    }
  }

  await logAudit({
    action: `SOFT_DELETE_${entityType}`,
    entityType,
    entityId: id,
    performedByUserId: sessionUser?.userId,
    performedByRole: sessionUser?.role || 'ADMIN',
    performedByName: sessionUser?.name || 'Administrator',
    newValue: `Moved ${entityType} ${recordIdentifier} to 15-day Recycle Bin`,
  });

  return { success: true, id, entityType, identifier: recordIdentifier, purgeAt };
}

/**
 * Restores a soft-deleted entity from the Recycle Bin back to active status
 */
export async function restoreEntity(
  entityType: RecycleEntityType,
  id: string,
  sessionUser?: { userId?: string; role?: string; name?: string }
) {
  let recordIdentifier = id;

  switch (entityType) {
    case 'INVOICE': {
      const inv = await prisma.invoice.update({
        where: { id },
        data: { isDeleted: false, deletedAt: null, purgeAt: null },
      });
      recordIdentifier = inv.invoiceNumber;
      if (inv.customerId) {
        try {
          await recalculateCustomerBalance(inv.customerId);
        } catch (e) {
          console.error('Error recalculating customer balance on invoice restore:', e);
        }
      }
      break;
    }
    case 'PURCHASE': {
      const p = await prisma.purchase.update({
        where: { id },
        data: { isDeleted: false, deletedAt: null, purgeAt: null },
      });
      recordIdentifier = p.purchaseNumber;
      break;
    }
    case 'PRODUCT': {
      const prod = await prisma.product.update({
        where: { id },
        data: { isDeleted: false, isActive: true, deletedAt: null, purgeAt: null },
      });
      recordIdentifier = `${prod.name} (${prod.sku})`;
      break;
    }
    case 'CUSTOMER': {
      const cust = await prisma.customer.update({
        where: { id },
        data: { isDeleted: false, deletedAt: null, purgeAt: null },
      });
      recordIdentifier = `${cust.name} (${cust.phone})`;
      break;
    }
    case 'SUPPLIER': {
      const supp = await prisma.supplier.update({
        where: { id },
        data: { isDeleted: false, deletedAt: null, purgeAt: null },
      });
      recordIdentifier = `${supp.name} (${supp.phone})`;
      break;
    }
    case 'EXPENSE': {
      const exp = await prisma.expense.update({
        where: { id },
        data: { isDeleted: false, deletedAt: null, purgeAt: null },
      });
      recordIdentifier = `${exp.title} (₹${exp.amount})`;
      break;
    }
  }

  await logAudit({
    action: `RESTORE_${entityType}`,
    entityType,
    entityId: id,
    performedByUserId: sessionUser?.userId,
    performedByRole: sessionUser?.role || 'ADMIN',
    performedByName: sessionUser?.name || 'Administrator',
    newValue: `Restored ${entityType} ${recordIdentifier} from Recycle Bin`,
  });

  return { success: true, id, entityType, identifier: recordIdentifier };
}

/**
 * Permanently deletes an item from the database
 */
export async function permanentDeleteEntity(
  entityType: RecycleEntityType,
  id: string,
  sessionUser?: { userId?: string; role?: string; name?: string }
) {
  switch (entityType) {
    case 'INVOICE':
      await prisma.invoice.delete({ where: { id } });
      break;
    case 'PURCHASE':
      await prisma.purchase.delete({ where: { id } });
      break;
    case 'PRODUCT':
      await prisma.product.delete({ where: { id } });
      break;
    case 'CUSTOMER':
      await prisma.customer.delete({ where: { id } });
      break;
    case 'SUPPLIER':
      await prisma.supplier.delete({ where: { id } });
      break;
    case 'EXPENSE':
      await prisma.expense.delete({ where: { id } });
      break;
  }

  await logAudit({
    action: `PERMANENT_DELETE_${entityType}`,
    entityType,
    entityId: id,
    performedByUserId: sessionUser?.userId,
    performedByRole: sessionUser?.role || 'ADMIN',
    performedByName: sessionUser?.name || 'Administrator',
    newValue: `Permanently removed ${entityType} ID ${id}`,
  });

  return { success: true, id, entityType };
}

/**
 * Returns all soft-deleted records currently residing in the 15-day Recycle Bin
 */
export async function getRecycleBinRecords(): Promise<RecycleBinItem[]> {
  await purgeExpiredRecycleBinItems();

  const now = new Date();
  const [invoices, purchases, products, customers, suppliers, expenses] = await Promise.all([
    prisma.invoice.findMany({
      where: { isDeleted: true },
      orderBy: { deletedAt: 'desc' },
      take: 100,
    }),
    prisma.purchase.findMany({
      where: { isDeleted: true },
      orderBy: { deletedAt: 'desc' },
      take: 100,
    }),
    prisma.product.findMany({
      where: { isDeleted: true },
      orderBy: { deletedAt: 'desc' },
      take: 100,
    }),
    prisma.customer.findMany({
      where: { isDeleted: true },
      orderBy: { deletedAt: 'desc' },
      take: 100,
    }),
    prisma.supplier.findMany({
      where: { isDeleted: true },
      orderBy: { deletedAt: 'desc' },
      take: 100,
    }),
    prisma.expense.findMany({
      where: { isDeleted: true },
      orderBy: { deletedAt: 'desc' },
      take: 100,
    }),
  ]);

  const items: RecycleBinItem[] = [];

  const safeDateStr = (d: any) => {
    if (!d) return 'N/A';
    try {
      const dt = d instanceof Date ? d : new Date(d);
      return isNaN(dt.getTime()) ? 'N/A' : dt.toLocaleDateString('en-IN');
    } catch {
      return 'N/A';
    }
  };

  const safeIsoStr = (d: any, fallbackDate: Date) => {
    if (!d) return fallbackDate.toISOString();
    try {
      const dt = d instanceof Date ? d : new Date(d);
      return isNaN(dt.getTime()) ? fallbackDate.toISOString() : dt.toISOString();
    } catch {
      return fallbackDate.toISOString();
    }
  };

  const calcDaysRemaining = (purgeAt: any) => {
    if (!purgeAt) return 15;
    try {
      const dt = purgeAt instanceof Date ? purgeAt : new Date(purgeAt);
      if (isNaN(dt.getTime())) return 15;
      const diffMs = dt.getTime() - now.getTime();
      return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    } catch {
      return 15;
    }
  };

  invoices.forEach((inv) => {
    items.push({
      id: inv.id,
      entityType: 'INVOICE',
      identifier: inv.invoiceNumber,
      title: `${inv.invoiceNumber} — ${inv.customerName || 'Walk-in Customer'}`,
      details: `Grand Total: ₹${Number(inv.grandTotal || 0).toFixed(2)} | Date: ${safeDateStr(inv.date)}`,
      deletedAt: safeIsoStr(inv.deletedAt, now),
      purgeAt: safeIsoStr(inv.purgeAt, now),
      daysRemaining: calcDaysRemaining(inv.purgeAt),
    });
  });

  purchases.forEach((p) => {
    items.push({
      id: p.id,
      entityType: 'PURCHASE',
      identifier: p.purchaseNumber,
      title: `${p.purchaseNumber} — ${p.supplierName || 'Unknown Supplier'} (Bill: ${p.supplierBillNo || 'N/A'})`,
      details: `Total: ₹${Number(p.grandTotal || 0).toFixed(2)} | Date: ${safeDateStr(p.date)}`,
      deletedAt: safeIsoStr(p.deletedAt, now),
      purgeAt: safeIsoStr(p.purgeAt, now),
      daysRemaining: calcDaysRemaining(p.purgeAt),
    });
  });

  products.forEach((prod) => {
    items.push({
      id: prod.id,
      entityType: 'PRODUCT',
      identifier: prod.sku,
      title: prod.name,
      details: `SKU: ${prod.sku} | Price: ₹${Number(prod.sellingPrice || 0).toFixed(2)} | Stock: ${prod.currentStock ?? 0} ${prod.unit || 'PCS'}`,
      deletedAt: safeIsoStr(prod.deletedAt, now),
      purgeAt: safeIsoStr(prod.purgeAt, now),
      daysRemaining: calcDaysRemaining(prod.purgeAt),
    });
  });

  customers.forEach((c) => {
    items.push({
      id: c.id,
      entityType: 'CUSTOMER',
      identifier: c.phone || 'No Phone',
      title: c.name,
      details: `Phone: ${c.phone || 'N/A'} | City: ${c.city || 'N/A'} | Balance: ₹${Number(c.currentBalance || 0).toFixed(2)}`,
      deletedAt: safeIsoStr(c.deletedAt, now),
      purgeAt: safeIsoStr(c.purgeAt, now),
      daysRemaining: calcDaysRemaining(c.purgeAt),
    });
  });

  suppliers.forEach((s) => {
    items.push({
      id: s.id,
      entityType: 'SUPPLIER',
      identifier: s.phone || 'No Phone',
      title: s.name,
      details: `Phone: ${s.phone || 'N/A'} | GSTIN: ${s.gstin || 'N/A'} | Balance: ₹${Number(s.currentBalance || 0).toFixed(2)}`,
      deletedAt: safeIsoStr(s.deletedAt, now),
      purgeAt: safeIsoStr(s.purgeAt, now),
      daysRemaining: calcDaysRemaining(s.purgeAt),
    });
  });

  expenses.forEach((e) => {
    items.push({
      id: e.id,
      entityType: 'EXPENSE',
      identifier: e.id,
      title: e.title,
      details: `Category: ${e.category || 'General'} | Amount: ₹${Number(e.amount || 0).toFixed(2)} | Date: ${safeDateStr(e.date)}`,
      deletedAt: safeIsoStr(e.deletedAt, now),
      purgeAt: safeIsoStr(e.purgeAt, now),
      daysRemaining: calcDaysRemaining(e.purgeAt),
    });
  });

  // Sort newest deleted first
  items.sort((a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime());

  return items;
}
