import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { logAudit } from '@/lib/auth/audit';
import { softDeleteEntity } from '@/lib/recycle-bin';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    const { id } = await params;
    const purchase = await prisma.purchase.findUnique({
      where: { id },
      include: { items: true, supplier: true },
    });

    if (!purchase) {
      return NextResponse.json({ error: 'Purchase record not found' }, { status: 404 });
    }

    return NextResponse.json({ purchase });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const { supplierId, supplierName, supplierBillNo, paymentMode, paidAmount, notes, items } = body;

    const existing = await prisma.purchase.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Purchase record not found' }, { status: 404 });
    }

    // Re-calculate if items are provided
    let calculatedItems = existing.items;
    let subTotal = existing.subTotal;
    let taxTotal = existing.taxTotal;
    let grandTotal = existing.grandTotal;

    if (Array.isArray(items) && items.length > 0) {
      subTotal = 0;
      taxTotal = 0;
      const nextItems: any[] = [];
      for (const it of items) {
        const qty = Number(it.quantity);
        const rate = Number(it.unitPrice);
        const gst = it.gstRate !== undefined ? Number(it.gstRate) : 18;
        if (!it.productName || isNaN(qty) || qty <= 0 || isNaN(rate) || rate < 0 || isNaN(gst) || gst < 0 || gst > 100) {
          return NextResponse.json(
            { error: 'Each purchase item requires positive quantity and non-negative unitPrice/gstRate' },
            { status: 400 }
          );
        }
        const taxable = qty * rate;
        const tax = (taxable * gst) / 100;
        const total = taxable + tax;

        subTotal += taxable;
        taxTotal += tax;

        nextItems.push({
          productId: it.productId || null,
          productName: it.productName.toString().trim(),
          quantity: qty,
          unit: it.unit || 'PCS',
          unitPrice: rate,
          gstRate: gst,
          taxAmount: tax,
          totalAmount: total,
        } as any);
      }
      calculatedItems = nextItems;
      grandTotal = Math.round(subTotal + taxTotal);
    }

    const paid = paidAmount !== undefined ? Number(paidAmount) : existing.paidAmount;
    if (isNaN(paid) || paid < 0) {
      return NextResponse.json({ error: 'Paid amount cannot be negative' }, { status: 400 });
    }
    const balance = Math.max(0, grandTotal - paid);
    const status = balance === 0 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID';

    const updated = await prisma.$transaction(async (tx) => {
      // Revert stock from old items if items were replaced
      if (Array.isArray(items) && items.length > 0) {
        for (const oldIt of existing.items) {
          if (oldIt.productId) {
            await tx.product.update({
              where: { id: oldIt.productId },
              data: { currentStock: { decrement: oldIt.quantity } },
            });
          }
        }

        // Delete old items and insert new items
        await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });

        // Add new items stock
        for (const newIt of calculatedItems) {
          if (newIt.productId) {
            await tx.product.update({
              where: { id: newIt.productId },
              data: {
                currentStock: { increment: newIt.quantity },
                purchaseRate: newIt.unitPrice,
              },
            });
          }
        }
      }

      return await tx.purchase.update({
        where: { id },
        data: {
          supplierId: supplierId !== undefined ? supplierId : existing.supplierId,
          supplierName: supplierName !== undefined ? supplierName : existing.supplierName,
          supplierBillNo: supplierBillNo !== undefined ? supplierBillNo : existing.supplierBillNo,
          paymentMode: paymentMode !== undefined ? paymentMode : existing.paymentMode,
          notes: notes !== undefined ? notes : existing.notes,
          subTotal,
          taxTotal,
          grandTotal,
          paidAmount: paid,
          balanceAmount: balance,
          status,
          ...(Array.isArray(items) && items.length > 0
            ? {
                items: {
                  create: calculatedItems.map((ci: any) => ({
                    productId: ci.productId,
                    productName: ci.productName,
                    quantity: ci.quantity,
                    unit: ci.unit || 'PCS',
                    unitPrice: ci.unitPrice,
                    gstRate: ci.gstRate,
                    taxAmount: ci.taxAmount,
                    totalAmount: ci.totalAmount,
                  })),
                },
              }
            : {}),
        },
        include: { items: true, supplier: true },
      });
    });

    await logAudit({
      action: 'EDIT_PURCHASE',
      entityType: 'PURCHASE',
      entityId: id,
      performedByUserId: session?.userId,
      performedByRole: session?.role,
      performedByName: session?.name,
      newValue: `Updated purchase ${existing.purchaseNumber} (${updated.supplierBillNo})`,
    });

    return NextResponse.json({ success: true, purchase: updated, message: 'Purchase updated successfully' });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const { id } = await params;
    const purchase = await prisma.purchase.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!purchase) {
      return NextResponse.json({ error: 'Purchase record not found' }, { status: 404 });
    }

    // Rollback inventory stock added by this purchase
    await prisma.$transaction(async (tx) => {
      for (const item of purchase.items) {
        if (item.productId) {
          await tx.product.update({
            where: { id: item.productId },
            data: { currentStock: { decrement: item.quantity } },
          });
        }
      }
    });

    // Soft delete to 15-day recycle bin
    await softDeleteEntity('PURCHASE', id, session);

    return NextResponse.json({
      success: true,
      message: `Purchase ${purchase.purchaseNumber} moved to 15-day Recycle Bin. Stock adjusted.`,
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
