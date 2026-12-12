import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { isAdminOrOwnerRole } from '@/lib/auth/roles';
import { encryptData, decryptData } from '@/lib/auth/encryption';
import { logAudit } from '@/lib/auth/audit';

function toOptionalDate(val: unknown): Date | null {
  if (!val) return null;
  const d = new Date(String(val));
  return isNaN(d.getTime()) ? null : d;
}

function toRequiredDate(val: unknown): Date {
  if (!val) return new Date();
  const d = new Date(String(val));
  return isNaN(d.getTime()) ? new Date() : d;
}

// Download AES-256 Encrypted Database Backup
export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    if (!isAdminOrOwnerRole(session.role)) {
      return NextResponse.json({ error: 'Permission denied: Only Owners/Admins can export backups' }, { status: 403 });
    }

    const [
      profile,
      users,
      products,
      godowns,
      units,
      productCategories,
      expenseCategories,
      adjustmentReasons,
      customers,
      suppliers,
      invoices,
      purchases,
      returns,
      expenses,
      ledger,
      stockAdjustments,
      stockTransfers,
    ] = await Promise.all([
      prisma.businessProfile.findFirst(),
      prisma.user.findMany({ select: { id: true, name: true, email: true, role: true, phone: true } }),
      prisma.product.findMany(),
      prisma.godown.findMany(),
      prisma.unit.findMany(),
      prisma.productCategory.findMany(),
      prisma.expenseCategory.findMany(),
      prisma.adjustmentReason.findMany(),
      prisma.customer.findMany(),
      prisma.supplier.findMany(),
      prisma.invoice.findMany({ include: { items: true } }),
      prisma.purchase.findMany({ include: { items: true } }),
      prisma.return.findMany({ include: { items: true } }),
      prisma.expense.findMany(),
      prisma.ledgerEntry.findMany(),
      prisma.stockAdjustment.findMany(),
      prisma.stockTransfer.findMany(),
    ]);

    const backupPayload = {
      version: '2.7',
      timestamp: new Date().toISOString(),
      data: {
        profile,
        users,
        godowns,
        units,
        productCategories,
        expenseCategories,
        adjustmentReasons,
        products,
        customers,
        suppliers,
        invoices,
        purchases,
        returns,
        expenses,
        ledger,
        stockAdjustments,
        stockTransfers,
      },
    };

    const encrypted = encryptData(JSON.stringify(backupPayload));

    await logAudit({
      action: 'BACKUP_EXPORT',
      entityType: 'SETTINGS',
      performedByUserId: session?.userId,
      performedByRole: session?.role,
      performedByName: session?.name,
      newValue: `Exported AES-256 Encrypted Backup (${invoices.length} invoices, ${purchases.length} purchases, ${returns.length} returns, ${expenses.length} expenses, ${ledger.length} ledger entries)`,
    });

    const fileContent = JSON.stringify(encrypted, null, 2);
    const dateStr = new Date().toISOString().split('T')[0];

    return new NextResponse(fileContent, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="Yantrashri_POS_Backup_${dateStr}.enc.json"`,
      },
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

// Restore from AES-256 Encrypted Backup
export async function POST(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    if (!isAdminOrOwnerRole(session.role)) {
      return NextResponse.json(
        { error: 'Permission denied: Only Owners/Admins can restore database backups' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { iv, content, tag } = body;

    if (!iv || !content || !tag) {
      return NextResponse.json({ error: 'Invalid encrypted backup file structure' }, { status: 400 });
    }

    const decryptedStr = decryptData({ iv, content, tag });
    const parsed = JSON.parse(decryptedStr);

    if (!parsed.data || !Array.isArray(parsed.data.products)) {
      return NextResponse.json({ error: 'Backup data format not recognized' }, { status: 400 });
    }

    const {
      profile = null,
      godowns = [],
      units = [],
      productCategories = [],
      expenseCategories = [],
      adjustmentReasons = [],
      products = [],
      customers = [],
      suppliers = [],
      invoices = [],
      purchases = [],
      returns = [],
      expenses = [],
      ledger = [],
      stockAdjustments = [],
      stockTransfers = [],
    } = parsed.data;

    const counts = {
      profile: 0,
      godowns: 0,
      products: 0,
      customers: 0,
      suppliers: 0,
      invoices: 0,
      purchases: 0,
      returns: 0,
      expenses: 0,
      ledger: 0,
    };

    await prisma.$transaction(async (tx) => {
      // 1. Business Profile
      if (profile && typeof profile === 'object') {
        const profileId = profile.id || 'default-profile';
        const profileData = {
          name: profile.name || '',
          tradeName: profile.tradeName ?? null,
          gstin: profile.gstin ?? null,
          pan: profile.pan ?? null,
          stateCode: profile.stateCode || '24',
          stateName: profile.stateName || 'Gujarat',
          drugLicense: profile.drugLicense ?? null,
          fssaiLicense: profile.fssaiLicense ?? null,
          address: profile.address || '',
          city: profile.city || '',
          pincode: profile.pincode || '',
          phone: profile.phone || '',
          email: profile.email || '',
          invoicePrefix: profile.invoicePrefix || 'YNT/26-27/',
          nextInvoiceNumber: Number(profile.nextInvoiceNumber) || 1001,
          financialYear: profile.financialYear || '2026-2027',
          upiId: profile.upiId ?? null,
          upiPayeeName: profile.upiPayeeName ?? null,
          bankName: profile.bankName ?? null,
          bankAccountNo: profile.bankAccountNo ?? null,
          bankIfsc: profile.bankIfsc ?? null,
          bankBranch: profile.bankBranch ?? null,
          termsAndConditions: profile.termsAndConditions ?? null,
          defaultTemplate: profile.defaultTemplate || 'CLASSIC_A4',
          logoUrl: profile.logoUrl ?? null,
          signatureUrl: profile.signatureUrl ?? null,
          autoEmailEnabled: profile.autoEmailEnabled !== undefined ? Boolean(profile.autoEmailEnabled) : true,
          autoWhatsAppMode: profile.autoWhatsAppMode || 'WA_ME',
          invoiceEditWindowMinutes:
            profile.invoiceEditWindowMinutes !== undefined ? Number(profile.invoiceEditWindowMinutes) : 10,
          allowCashierInvoiceEdit:
            profile.allowCashierInvoiceEdit !== undefined ? Boolean(profile.allowCashierInvoiceEdit) : true,
        };
        await tx.businessProfile.upsert({
          where: { id: profileId },
          update: profileData,
          create: { id: profileId, ...profileData },
        });
        counts.profile = 1;
      }

      // 2. Masters: Godowns, Units, Categories, Adjustment Reasons
      const godownIdMap = new Map<string, string>();
      for (const g of godowns) {
        if (!g?.name) continue;
        const code = g.code || `GD-${String(g.id || g.name).slice(-6)}`;
        const existingById = g.id ? await tx.godown.findUnique({ where: { id: g.id } }) : null;
        const existingByCode = await tx.godown.findUnique({ where: { code } });

        let saved;
        if (existingById) {
          saved = await tx.godown.update({
            where: { id: existingById.id },
            data: {
              name: g.name,
              location: g.location ?? null,
              managerName: g.managerName ?? null,
              phone: g.phone ?? null,
              isDefault: Boolean(g.isDefault),
              isActive: g.isActive ?? true,
              isDeleted: g.isDeleted ?? false,
              deletedAt: toOptionalDate(g.deletedAt),
              purgeAt: toOptionalDate(g.purgeAt),
            },
          });
        } else if (existingByCode) {
          saved = await tx.godown.update({
            where: { id: existingByCode.id },
            data: {
              name: g.name,
              location: g.location ?? null,
              managerName: g.managerName ?? null,
              phone: g.phone ?? null,
              isDefault: Boolean(g.isDefault),
              isActive: g.isActive ?? true,
              isDeleted: g.isDeleted ?? false,
              deletedAt: toOptionalDate(g.deletedAt),
              purgeAt: toOptionalDate(g.purgeAt),
            },
          });
        } else {
          saved = await tx.godown.create({
            data: {
              ...(g.id ? { id: g.id } : {}),
              name: g.name,
              code,
              location: g.location ?? null,
              managerName: g.managerName ?? null,
              phone: g.phone ?? null,
              isDefault: Boolean(g.isDefault),
              isActive: g.isActive ?? true,
              isDeleted: g.isDeleted ?? false,
              deletedAt: toOptionalDate(g.deletedAt),
              purgeAt: toOptionalDate(g.purgeAt),
            },
          });
        }
        if (g.id) godownIdMap.set(g.id, saved.id);
        counts.godowns++;
      }

      for (const u of units) {
        if (!u?.code || !u?.name) continue;
        await tx.unit.upsert({
          where: { code: u.code },
          update: { name: u.name, isDefault: Boolean(u.isDefault), isActive: u.isActive ?? true },
          create: {
            ...(u.id ? { id: u.id } : {}),
            name: u.name,
            code: u.code,
            isDefault: Boolean(u.isDefault),
            isActive: u.isActive ?? true,
          },
        });
      }

      for (const c of productCategories) {
        if (!c?.name) continue;
        await tx.productCategory.upsert({
          where: { name: c.name },
          update: { description: c.description ?? null, isActive: c.isActive ?? true },
          create: {
            ...(c.id ? { id: c.id } : {}),
            name: c.name,
            description: c.description ?? null,
            isActive: c.isActive ?? true,
          },
        });
      }

      for (const ec of expenseCategories) {
        if (!ec?.name) continue;
        await tx.expenseCategory.upsert({
          where: { name: ec.name },
          update: { code: ec.code ?? null, isDefault: Boolean(ec.isDefault), isActive: ec.isActive ?? true },
          create: {
            ...(ec.id ? { id: ec.id } : {}),
            name: ec.name,
            code: ec.code ?? null,
            isDefault: Boolean(ec.isDefault),
            isActive: ec.isActive ?? true,
          },
        });
      }

      for (const ar of adjustmentReasons) {
        if (!ar?.name) continue;
        await tx.adjustmentReason.upsert({
          where: { name: ar.name },
          update: { type: ar.type || 'REDUCE', isDefault: Boolean(ar.isDefault), isActive: ar.isActive ?? true },
          create: {
            ...(ar.id ? { id: ar.id } : {}),
            name: ar.name,
            type: ar.type || 'REDUCE',
            isDefault: Boolean(ar.isDefault),
            isActive: ar.isActive ?? true,
          },
        });
      }

      // 3. Products
      const productIdMap = new Map<string, string>();
      for (const p of products) {
        if (!p?.sku || !p?.name) continue;
        const resolvedGodownId = p.godownId ? godownIdMap.get(p.godownId) ?? null : null;
        const productFields = {
          name: p.name,
          nameHi: p.nameHi ?? null,
          nameGu: p.nameGu ?? null,
          barcode: p.barcode ?? p.sku,
          category: p.category || 'General',
          unit: p.unit || 'PCS',
          hsnCode: p.hsnCode || '8471',
          purchaseRate: Number(p.purchaseRate) || 0,
          sellingPrice: Number(p.sellingPrice) || 0,
          mrp: Number(p.mrp) || Number(p.sellingPrice) || 0,
          wholesalePrice: p.wholesalePrice !== undefined && p.wholesalePrice !== null ? Number(p.wholesalePrice) : 0,
          gstRate: Number(p.gstRate) || 18,
          cessRate: Number(p.cessRate) || 0,
          discountPercent: Number(p.discountPercent) || 0,
          isTaxInclusive: Boolean(p.isTaxInclusive),
          batchNo: p.batchNo ?? null,
          expiryDate: toOptionalDate(p.expiryDate),
          currentStock: Number(p.currentStock) || 0,
          minStockAlert: p.minStockAlert !== undefined ? Number(p.minStockAlert) : 10,
          godownId: resolvedGodownId,
          isActive: p.isActive ?? true,
          isDeleted: p.isDeleted ?? false,
          deletedAt: toOptionalDate(p.deletedAt),
          purgeAt: toOptionalDate(p.purgeAt),
        };
        const saved = await tx.product.upsert({
          where: { sku: p.sku },
          update: productFields,
          create: {
            ...(p.id ? { id: p.id } : {}),
            sku: p.sku,
            ...productFields,
          },
        });
        if (p.id) productIdMap.set(p.id, saved.id);
        counts.products++;
      }

      // 4. Customers
      const customerIdSet = new Set<string>();
      for (const c of customers) {
        if (!c?.id || !c?.name) continue;
        const custFields = {
          name: c.name,
          phone: c.phone || '',
          email: c.email ?? null,
          gstin: c.gstin ?? null,
          address: c.address ?? null,
          city: c.city ?? null,
          stateCode: c.stateCode ?? '24',
          creditLimit: c.creditLimit !== undefined ? Number(c.creditLimit) : 50000,
          openingBalance: Number(c.openingBalance) || 0,
          currentBalance: Number(c.currentBalance) || 0,
          notes: c.notes ?? null,
          isDeleted: c.isDeleted ?? false,
          deletedAt: toOptionalDate(c.deletedAt),
          purgeAt: toOptionalDate(c.purgeAt),
        };
        await tx.customer.upsert({
          where: { id: c.id },
          update: custFields,
          create: { id: c.id, ...custFields },
        });
        customerIdSet.add(c.id);
        counts.customers++;
      }

      // 5. Suppliers
      const supplierIdSet = new Set<string>();
      for (const s of suppliers) {
        if (!s?.id || !s?.name) continue;
        const suppFields = {
          name: s.name,
          phone: s.phone || '',
          email: s.email ?? null,
          gstin: s.gstin ?? null,
          address: s.address ?? null,
          city: s.city ?? null,
          stateCode: s.stateCode ?? '24',
          openingBalance: Number(s.openingBalance) || 0,
          currentBalance: Number(s.currentBalance) || 0,
          bankDetails: s.bankDetails ?? null,
          isDeleted: s.isDeleted ?? false,
          deletedAt: toOptionalDate(s.deletedAt),
          purgeAt: toOptionalDate(s.purgeAt),
        };
        await tx.supplier.upsert({
          where: { id: s.id },
          update: suppFields,
          create: { id: s.id, ...suppFields },
        });
        supplierIdSet.add(s.id);
        counts.suppliers++;
      }

      // 6. Invoices & Invoice Items
      for (const inv of invoices) {
        if (!inv?.invoiceNumber) continue;
        const validCustomerId = inv.customerId && customerIdSet.has(inv.customerId) ? inv.customerId : null;
        const invFields = {
          invoiceType: inv.invoiceType || 'B2C',
          date: toRequiredDate(inv.date),
          dueDate: toOptionalDate(inv.dueDate),
          customerId: validCustomerId,
          customerName: inv.customerName || 'Walk-in Customer',
          customerPhone: inv.customerPhone ?? null,
          customerEmail: inv.customerEmail ?? null,
          customerGstin: inv.customerGstin ?? null,
          customerAddress: inv.customerAddress ?? null,
          placeOfSupply: inv.placeOfSupply || '24',
          ewayBillNo: inv.ewayBillNo ?? null,
          subTotal: Number(inv.subTotal) || 0,
          discountTotal: Number(inv.discountTotal) || 0,
          taxTotal: Number(inv.taxTotal) || 0,
          cgstTotal: Number(inv.cgstTotal) || 0,
          sgstTotal: Number(inv.sgstTotal) || 0,
          igstTotal: Number(inv.igstTotal) || 0,
          extraCharges: Number(inv.extraCharges) || 0,
          roundOff: Number(inv.roundOff) || 0,
          grandTotal: Number(inv.grandTotal) || 0,
          paidAmount: Number(inv.paidAmount) || 0,
          balanceAmount: Number(inv.balanceAmount) || 0,
          paymentMode: inv.paymentMode || 'CASH',
          splitDetails: inv.splitDetails ?? null,
          paymentHistory: inv.paymentHistory ?? null,
          status: inv.status || 'PAID',
          convertedFromEstimateId: inv.convertedFromEstimateId ?? null,
          createdById: inv.createdById ?? null,
          notes: inv.notes ?? null,
          terms: inv.terms ?? null,
          isDeleted: inv.isDeleted ?? false,
          deletedAt: toOptionalDate(inv.deletedAt),
          purgeAt: toOptionalDate(inv.purgeAt),
        };

        const savedInv = await tx.invoice.upsert({
          where: { invoiceNumber: inv.invoiceNumber },
          update: invFields,
          create: {
            ...(inv.id ? { id: inv.id } : {}),
            invoiceNumber: inv.invoiceNumber,
            ...invFields,
          },
        });

        if (Array.isArray(inv.items)) {
          await tx.invoiceItem.deleteMany({ where: { invoiceId: savedInv.id } });
          if (inv.items.length > 0) {
            await tx.invoiceItem.createMany({
              data: inv.items.map((it: any) => ({
                invoiceId: savedInv.id,
                productId: it.productId ? productIdMap.get(it.productId) ?? it.productId : null,
                productName: it.productName || 'Item',
                sku: it.sku ?? null,
                hsnCode: it.hsnCode ?? null,
                quantity: Number(it.quantity) || 1,
                unit: it.unit || 'PCS',
                unitPrice: Number(it.unitPrice) || 0,
                discount: Number(it.discount) || 0,
                gstRate: Number(it.gstRate) || 0,
                taxableAmount: Number(it.taxableAmount) || 0,
                cgstAmount: Number(it.cgstAmount) || 0,
                sgstAmount: Number(it.sgstAmount) || 0,
                igstAmount: Number(it.igstAmount) || 0,
                totalAmount: Number(it.totalAmount) || 0,
              })),
            });
          }
        }
        counts.invoices++;
      }

      // 7. Purchases & Purchase Items
      for (const pur of purchases) {
        if (!pur?.purchaseNumber) continue;
        const validSupplierId = pur.supplierId && supplierIdSet.has(pur.supplierId) ? pur.supplierId : null;
        const purFields = {
          supplierBillNo: pur.supplierBillNo || pur.purchaseNumber,
          date: toRequiredDate(pur.date),
          supplierId: validSupplierId,
          supplierName: pur.supplierName || 'Supplier',
          subTotal: Number(pur.subTotal) || 0,
          taxTotal: Number(pur.taxTotal) || 0,
          grandTotal: Number(pur.grandTotal) || 0,
          paidAmount: Number(pur.paidAmount) || 0,
          balanceAmount: Number(pur.balanceAmount) || 0,
          paymentMode: pur.paymentMode || 'BANK',
          status: pur.status || 'PAID',
          notes: pur.notes ?? null,
          isDeleted: pur.isDeleted ?? false,
          deletedAt: toOptionalDate(pur.deletedAt),
          purgeAt: toOptionalDate(pur.purgeAt),
        };

        const savedPur = await tx.purchase.upsert({
          where: { purchaseNumber: pur.purchaseNumber },
          update: purFields,
          create: {
            ...(pur.id ? { id: pur.id } : {}),
            purchaseNumber: pur.purchaseNumber,
            ...purFields,
          },
        });

        if (Array.isArray(pur.items)) {
          await tx.purchaseItem.deleteMany({ where: { purchaseId: savedPur.id } });
          if (pur.items.length > 0) {
            await tx.purchaseItem.createMany({
              data: pur.items.map((it: any) => ({
                purchaseId: savedPur.id,
                productId: it.productId ? productIdMap.get(it.productId) ?? it.productId : null,
                productName: it.productName || 'Item',
                quantity: Number(it.quantity) || 1,
                unit: it.unit || 'PCS',
                unitPrice: Number(it.unitPrice) || 0,
                gstRate: Number(it.gstRate) || 0,
                taxAmount: Number(it.taxAmount) || 0,
                totalAmount: Number(it.totalAmount) || 0,
              })),
            });
          }
        }
        counts.purchases++;
      }

      // 8. Returns & Return Items
      for (const ret of returns) {
        if (!ret?.returnNumber) continue;
        const retFields = {
          returnType: ret.returnType || 'SALES_RETURN',
          originalInvoiceId: ret.originalInvoiceId ?? null,
          originalPurchaseId: ret.originalPurchaseId ?? null,
          partyType: ret.partyType || 'CUSTOMER',
          partyId: ret.partyId ?? null,
          partyName: ret.partyName || 'Party',
          date: toRequiredDate(ret.date),
          totalAmount: Number(ret.totalAmount) || 0,
          reason: ret.reason ?? null,
          status: ret.status || 'APPROVED',
        };

        const savedRet = await tx.return.upsert({
          where: { returnNumber: ret.returnNumber },
          update: retFields,
          create: {
            ...(ret.id ? { id: ret.id } : {}),
            returnNumber: ret.returnNumber,
            ...retFields,
          },
        });

        if (Array.isArray(ret.items)) {
          await tx.returnItem.deleteMany({ where: { returnId: savedRet.id } });
          if (ret.items.length > 0) {
            await tx.returnItem.createMany({
              data: ret.items.map((it: any) => ({
                returnId: savedRet.id,
                productId: it.productId ? productIdMap.get(it.productId) ?? it.productId : null,
                productName: it.productName || 'Item',
                quantity: Number(it.quantity) || 1,
                unitPrice: Number(it.unitPrice) || 0,
                gstRate: Number(it.gstRate) || 0,
                totalAmount: Number(it.totalAmount) || 0,
              })),
            });
          }
        }
        counts.returns++;
      }

      // 9. Expenses
      for (const exp of expenses) {
        if (!exp?.id || !exp?.title) continue;
        const expFields = {
          title: exp.title,
          category: exp.category || 'OTHER',
          amount: Number(exp.amount) || 0,
          paymentMode: exp.paymentMode || 'CASH',
          date: toRequiredDate(exp.date),
          notes: exp.notes ?? null,
          receiptUrl: exp.receiptUrl ?? null,
          createdById: exp.createdById ?? null,
          isDeleted: exp.isDeleted ?? false,
          deletedAt: toOptionalDate(exp.deletedAt),
          purgeAt: toOptionalDate(exp.purgeAt),
        };
        await tx.expense.upsert({
          where: { id: exp.id },
          update: expFields,
          create: { id: exp.id, ...expFields },
        });
        counts.expenses++;
      }

      // 10. Khata Ledger Entries
      for (const entry of ledger) {
        if (!entry?.id || !entry?.partyId) continue;
        const entryFields = {
          partyType: entry.partyType || 'CUSTOMER',
          partyId: entry.partyId,
          partyName: entry.partyName || 'Party',
          transactionType: entry.transactionType || 'INVOICE',
          referenceId: entry.referenceId ?? null,
          referenceNumber: entry.referenceNumber ?? null,
          debit: Number(entry.debit) || 0,
          credit: Number(entry.credit) || 0,
          runningBalance: Number(entry.runningBalance) || 0,
          paymentMode: entry.paymentMode ?? 'CASH',
          notes: entry.notes ?? null,
          date: toRequiredDate(entry.date),
        };
        await tx.ledgerEntry.upsert({
          where: { id: entry.id },
          update: entryFields,
          create: {
            id: entry.id,
            ...entryFields,
            ...(entry.createdAt ? { createdAt: toRequiredDate(entry.createdAt) } : {}),
          },
        });
        counts.ledger++;
      }

      // 11. Stock Adjustments & Transfers
      for (const adj of stockAdjustments) {
        if (!adj?.id || !adj?.productId) continue;
        const mappedProdId = productIdMap.get(adj.productId) ?? adj.productId;
        await tx.stockAdjustment.upsert({
          where: { id: adj.id },
          update: {
            productId: mappedProdId,
            productName: adj.productName || 'Item',
            adjustmentType: adj.adjustmentType || 'REDUCE',
            quantity: Number(adj.quantity) || 0,
            reason: adj.reason || 'Adjustment',
            createdByName: adj.createdByName ?? 'Admin',
          },
          create: {
            id: adj.id,
            productId: mappedProdId,
            productName: adj.productName || 'Item',
            adjustmentType: adj.adjustmentType || 'REDUCE',
            quantity: Number(adj.quantity) || 0,
            reason: adj.reason || 'Adjustment',
            createdByName: adj.createdByName ?? 'Admin',
            ...(adj.createdAt ? { createdAt: toRequiredDate(adj.createdAt) } : {}),
          },
        });
      }

      for (const tr of stockTransfers) {
        if (!tr?.id || !tr?.productId) continue;
        const mappedProdId = productIdMap.get(tr.productId) ?? tr.productId;
        await tx.stockTransfer.upsert({
          where: { id: tr.id },
          update: {
            productId: mappedProdId,
            productName: tr.productName || 'Item',
            fromGodownName: tr.fromGodownName || '',
            toGodownName: tr.toGodownName || '',
            quantity: Number(tr.quantity) || 0,
            notes: tr.notes ?? null,
            createdByName: tr.createdByName ?? 'Admin',
          },
          create: {
            id: tr.id,
            productId: mappedProdId,
            productName: tr.productName || 'Item',
            fromGodownName: tr.fromGodownName || '',
            toGodownName: tr.toGodownName || '',
            quantity: Number(tr.quantity) || 0,
            notes: tr.notes ?? null,
            createdByName: tr.createdByName ?? 'Admin',
            ...(tr.createdAt ? { createdAt: toRequiredDate(tr.createdAt) } : {}),
          },
        });
      }
    });

    await logAudit({
      action: 'BACKUP_RESTORE',
      entityType: 'SETTINGS',
      performedByUserId: session?.userId,
      performedByRole: session?.role,
      performedByName: session?.name,
      newValue: `Restored full backup (${counts.invoices} invoices, ${counts.purchases} purchases, ${counts.returns} returns, ${counts.expenses} expenses, ${counts.ledger} ledger entries, ${counts.products} products) from ${parsed.timestamp}`,
    });

    return NextResponse.json({
      success: true,
      counts,
      message: `Database restored (${counts.invoices} invoices, ${counts.purchases} purchases, ${counts.returns} returns, ${counts.expenses} expenses, ${counts.ledger} ledger entries, ${counts.products} products).`,
    });
  } catch (error: any) {
    console.error('Backup restore error:', error);
    return apiErrorResponse(error, 'Failed to decrypt or restore backup.');
  }
}
