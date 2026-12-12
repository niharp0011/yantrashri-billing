import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { logAudit } from '@/lib/auth/audit';
import { recalculateCustomerBalance } from '@/lib/khata/balance';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    const returns = await prisma.return.findMany({
      orderBy: { date: 'desc' },
      include: { items: true },
      take: 50,
    });
    return NextResponse.json({ returns });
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
    const { returnType, partyType, partyId, partyName, items, reason, originalInvoiceId, originalPurchaseId } = body;

    if (!partyName || !partyName.toString().trim() || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Party name and items are required' }, { status: 400 });
    }

    if (returnType && returnType !== 'SALES_RETURN' && returnType !== 'PURCHASE_RETURN') {
      return NextResponse.json({ error: 'Invalid returnType' }, { status: 400 });
    }

    const isSalesReturn = (returnType || 'SALES_RETURN') === 'SALES_RETURN';
    const prefix = isSalesReturn ? 'CR-NOTE-' : 'DR-NOTE-';
    const returnNumber = `${prefix}${Date.now().toString().slice(-6)}`;

    let totalAmount = 0;
    const returnItems: Array<{
      productId: string | null;
      productName: string;
      quantity: number;
      unitPrice: number;
      gstRate: number;
      totalAmount: number;
    }> = [];
    for (const it of items) {
      const qty = Number(it.quantity);
      const price = Number(it.unitPrice);
      const gst = it.gstRate !== undefined ? Number(it.gstRate) : 18;
      if (!it.productName || isNaN(qty) || qty <= 0 || isNaN(price) || price < 0 || isNaN(gst) || gst < 0 || gst > 100) {
        return NextResponse.json(
          { error: 'Each return item must have valid productName, positive quantity, and non-negative unitPrice/gstRate' },
          { status: 400 }
        );
      }
      const total = qty * price;
      totalAmount += total;
      returnItems.push({
        productId: it.productId || null,
        productName: it.productName.toString().trim(),
        quantity: qty,
        unitPrice: price,
        gstRate: gst,
        totalAmount: total,
      });
    }

    const returnRecord = await prisma.$transaction(async (tx) => {
      const ret = await tx.return.create({
        data: {
          returnNumber,
          returnType: returnType || 'SALES_RETURN',
          originalInvoiceId: originalInvoiceId || null,
          originalPurchaseId: originalPurchaseId || null,
          partyType: partyType || 'CUSTOMER',
          partyId: partyId || null,
          partyName,
          totalAmount,
          reason: reason || 'Customer return',
          items: {
            create: returnItems,
          },
        },
        include: { items: true },
      });

      // If Sales Return: Stock comes BACK into inventory!
      if (isSalesReturn) {
        for (const it of returnItems) {
          if (it.productId) {
            await tx.product.update({
              where: { id: it.productId },
              data: { currentStock: { increment: it.quantity } },
            });
          }
        }

        // Reduce customer balance
        if (partyId) {
          await tx.customer.update({
            where: { id: partyId },
            data: { currentBalance: { decrement: totalAmount } },
          });

          await tx.ledgerEntry.create({
            data: {
              partyType: 'CUSTOMER',
              partyId,
              partyName,
              transactionType: 'CREDIT_NOTE',
              referenceId: ret.id,
              referenceNumber: ret.returnNumber,
              debit: 0,
              credit: totalAmount,
              runningBalance: 0,
              notes: `Credit Note / Sales Return: ${ret.returnNumber}`,
            },
          });

          await recalculateCustomerBalance(partyId, tx);
        }
      } else {
        // Purchase return: Stock goes out
        for (const it of returnItems) {
          if (it.productId) {
            await tx.product.update({
              where: { id: it.productId },
              data: { currentStock: { decrement: it.quantity } },
            });
          }
        }
      }

      return ret;
    });

    await logAudit({
      action: isSalesReturn ? 'SALES_RETURN' : 'PURCHASE_RETURN',
      entityType: 'RETURN',
      entityId: returnRecord.id,
      performedByUserId: session?.userId,
      performedByRole: session?.role,
      performedByName: session?.name,
      newValue: `Generated ${returnRecord.returnType} ${returnRecord.returnNumber} for ₹${totalAmount}`,
    });

    return NextResponse.json({ success: true, returnRecord });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
