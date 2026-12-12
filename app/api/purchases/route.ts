import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { logAudit } from '@/lib/auth/audit';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '50', 10), 1), 200);
    const page = Math.max(parseInt(searchParams.get('page') || '1', 10), 1);
    const skip = (page - 1) * limit;

    const [purchases, total] = await Promise.all([
      prisma.purchase.findMany({
        where: { isDeleted: false },
        orderBy: { date: 'desc' },
        include: { items: true, supplier: true },
        skip,
        take: limit,
      }),
      prisma.purchase.count({ where: { isDeleted: false } }),
    ]);

    return NextResponse.json({
      purchases,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    const body = await request.json();
    const { supplierId, supplierName, supplierBillNo, items, paymentMode, paidAmount, notes } = body;

    if (!supplierName || !supplierBillNo || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Supplier details, invoice number, and items are required' }, { status: 400 });
    }

    const purchaseNum = `PUR-${Date.now().toString().slice(-6)}`;
    let subTotal = 0;
    let taxTotal = 0;

    const calculatedItems: Array<{
      productId: string | null;
      productName: string;
      quantity: number;
      unit: string;
      unitPrice: number;
      gstRate: number;
      taxAmount: number;
      totalAmount: number;
    }> = [];
    for (const it of items) {
      const qty = Number(it.quantity);
      const rate = Number(it.unitPrice);
      const gst = it.gstRate !== undefined ? Number(it.gstRate) : 18;
      if (!it.productName || isNaN(qty) || qty <= 0 || isNaN(rate) || rate < 0 || isNaN(gst) || gst < 0 || gst > 100) {
        return NextResponse.json(
          { error: 'Each purchase item requires valid productName, positive quantity, and non-negative unitPrice/gstRate' },
          { status: 400 }
        );
      }
      const taxable = qty * rate;
      const tax = (taxable * gst) / 100;
      const total = taxable + tax;

      subTotal += taxable;
      taxTotal += tax;

      calculatedItems.push({
        productId: it.productId || null,
        productName: it.productName.toString().trim(),
        quantity: qty,
        unit: it.unit || 'PCS',
        unitPrice: rate,
        gstRate: gst,
        taxAmount: tax,
        totalAmount: total,
      });
    }

    const grandTotal = Math.round(subTotal + taxTotal);
    const paid = paidAmount !== undefined ? Number(paidAmount) : 0;
    if (isNaN(paid) || paid < 0) {
      return NextResponse.json({ error: 'Paid amount cannot be negative' }, { status: 400 });
    }
    const clampedPaid = Math.min(grandTotal, paid);
    const balance = Math.max(0, grandTotal - clampedPaid);

    const purchase = await prisma.$transaction(async (tx) => {
      const p = await tx.purchase.create({
        data: {
          purchaseNumber: purchaseNum,
          supplierBillNo,
          supplierId: supplierId || null,
          supplierName,
          subTotal,
          taxTotal,
          grandTotal,
          paidAmount: clampedPaid,
          balanceAmount: balance,
          paymentMode: paymentMode || 'BANK',
          status: balance === 0 ? 'PAID' : clampedPaid > 0 ? 'PARTIAL' : 'UNPAID',
          notes: notes || null,
          items: {
            create: calculatedItems,
          },
        },
        include: { items: true },
      });

      // Increase stock for each product
      for (const it of calculatedItems) {
        if (it.productId) {
          await tx.product.update({
            where: { id: it.productId },
            data: {
              currentStock: { increment: it.quantity },
              purchaseRate: it.unitPrice, // update last purchase cost!
            },
          });
        }
      }

      // Update supplier khata balance & ledger
      if (supplierId && balance > 0) {
        await tx.supplier.update({
          where: { id: supplierId },
          data: { currentBalance: { increment: balance } },
        });

        await tx.ledgerEntry.create({
          data: {
            partyType: 'SUPPLIER',
            partyId: supplierId,
            partyName: supplierName,
            transactionType: 'PURCHASE',
            referenceId: p.id,
            referenceNumber: supplierBillNo,
            debit: 0,
            credit: grandTotal,
            runningBalance: balance,
            paymentMode: paymentMode || 'BANK',
            notes: `Purchase Bill ${supplierBillNo}`,
          },
        });
      }

      return p;
    });

    await logAudit({
      action: 'ADD_PURCHASE',
      entityType: 'PURCHASE',
      entityId: purchase.id,
      performedByUserId: session?.userId,
      performedByRole: session?.role,
      performedByName: session?.name,
      newValue: `Recorded purchase ${purchase.purchaseNumber} from ${supplierName} for ₹${grandTotal}`,
    });

    return NextResponse.json({ success: true, purchase });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
