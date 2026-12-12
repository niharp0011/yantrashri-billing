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
    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: {
        items: true,
      },
    });

    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    return NextResponse.json({ invoice });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

// Convert Estimate to Tax Invoice OR Cancel Invoice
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
    const { action } = body;

    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    // Direct Settlement of Invoice Udhaar / Balance
    if (action === 'SETTLE_BALANCE') {
      const settleAmount = Number(body.amount);
      if (isNaN(settleAmount) || settleAmount <= 0) {
        return NextResponse.json({ error: 'Valid settlement amount is required' }, { status: 400 });
      }
      if (settleAmount > invoice.balanceAmount) {
        return NextResponse.json(
          { error: `Settlement amount (₹${settleAmount.toFixed(2)}) cannot exceed outstanding bill balance (₹${invoice.balanceAmount.toFixed(2)})` },
          { status: 400 }
        );
      }

      const updatedPaid = invoice.paidAmount + settleAmount;
      const updatedBal = Math.max(0, invoice.balanceAmount - settleAmount);
      const updatedStatus = updatedBal === 0 ? 'PAID' : 'PARTIAL';

      let history: any[] = [];
      try {
        if ((invoice as any).paymentHistory) history = JSON.parse((invoice as any).paymentHistory);
      } catch {}

      history.push({
        id: `PAY-${Date.now()}-${invoice.id.slice(-4)}`,
        amount: settleAmount,
        paymentMode: body.paymentMode || 'CASH',
        date: new Date().toISOString(),
        referenceNumber: body.referenceNumber || `REC-${Date.now().toString().slice(-6)}`,
        remainingBalance: updatedBal,
        notes: body.notes || 'Invoice Udhaar Settlement',
      });

      await prisma.$transaction(async (tx) => {
        await (tx.invoice as any).update({
          where: { id },
          data: {
            paidAmount: updatedPaid,
            balanceAmount: updatedBal,
            status: updatedStatus,
            paymentHistory: JSON.stringify(history),
          },
        });

        // Decrement customer Khata balance if customerId exists
        if (invoice.customerId) {
          const cust = await tx.customer.findUnique({ where: { id: invoice.customerId } });
          const newCustBal = cust ? Math.max(0, cust.currentBalance - settleAmount) : 0;
          if (cust) {
            await tx.customer.update({
              where: { id: invoice.customerId },
              data: { currentBalance: newCustBal },
            });

            await tx.ledgerEntry.create({
              data: {
                partyType: 'CUSTOMER',
                partyId: invoice.customerId,
                partyName: invoice.customerName,
                transactionType: 'PAYMENT_IN',
                referenceId: invoice.id,
                referenceNumber: invoice.invoiceNumber,
                debit: 0,
                credit: settleAmount,
                runningBalance: newCustBal,
                paymentMode: body.paymentMode || 'CASH',
                notes: `Bill ${invoice.invoiceNumber} Settlement. ${body.notes || ''}`.trim(),
              },
            });
          }
        }
      });

      await logAudit({
        action: 'PAYMENT_IN',
        entityType: 'INVOICE',
        entityId: id,
        performedByUserId: session?.userId,
        performedByRole: session?.role,
        performedByName: session?.name,
        newValue: `Settled ₹${settleAmount} on Bill ${invoice.invoiceNumber}. Remaining balance: ₹${updatedBal}`,
      });

      return NextResponse.json({
        success: true,
        invoiceNumber: invoice.invoiceNumber,
        settledAmount: settleAmount,
        remainingBalance: updatedBal,
        status: updatedStatus,
        message: 'Payment settled and invoice updated successfully',
      });
    }

    // Role-Based Invoice Edit with Admin-Configurable Time Limit & Toggle
    if (action === 'EDIT_INVOICE') {
      if (session?.role !== 'OWNER' && session?.role !== 'ADMIN') {
        const profile = await prisma.businessProfile.findFirst();
        if (profile && (profile as any).allowCashierInvoiceEdit === false) {
          return NextResponse.json(
            { error: 'Permission denied: Cashier invoice editing has been disabled by Administrator in Settings.' },
            { status: 403 }
          );
        }
        const maxWindow = (profile as any)?.invoiceEditWindowMinutes ?? 10;
        const elapsedMinutes = (Date.now() - new Date(invoice.createdAt).getTime()) / (1000 * 60);
        if (elapsedMinutes > maxWindow) {
          return NextResponse.json(
            { error: `Invoice edit window of ${maxWindow} minute(s) has expired. Only Owner/Admin can edit this invoice now.` },
            { status: 403 }
          );
        }
      }

      const updated = await (prisma.invoice as any).update({
        where: { id },
        data: {
          customerName: body.customerName !== undefined ? body.customerName : invoice.customerName,
          customerPhone: body.customerPhone !== undefined ? body.customerPhone : invoice.customerPhone,
          customerEmail: body.customerEmail !== undefined ? body.customerEmail : invoice.customerEmail,
          customerGstin: body.customerGstin !== undefined ? body.customerGstin : invoice.customerGstin,
          customerAddress: body.customerAddress !== undefined ? body.customerAddress : invoice.customerAddress,
          paymentMode: body.paymentMode !== undefined ? body.paymentMode : invoice.paymentMode,
          notes: body.notes !== undefined ? body.notes : invoice.notes,
        },
      });

      await logAudit({
        action: 'EDIT_INVOICE',
        entityType: 'INVOICE',
        entityId: id,
        performedByUserId: session?.userId,
        performedByRole: session?.role || 'CASHIER',
        performedByName: session?.name || 'Staff',
        newValue: `Edited invoice ${invoice.invoiceNumber}`,
      });

      return NextResponse.json({
        success: true,
        invoice: updated,
        message: 'Invoice updated successfully',
      });
    }

    // Cashiers cannot cancel invoices (RBAC requirement)
    if (action === 'CANCEL') {
      if (session?.role !== 'OWNER' && session?.role !== 'ADMIN') {
        return NextResponse.json({ error: 'Permission denied: Only Owners/Admins can cancel invoices' }, { status: 403 });
      }

      // Restock items
      await prisma.$transaction(async (tx) => {
        for (const item of invoice.items) {
          if (item.productId) {
            await tx.product.update({
              where: { id: item.productId },
              data: { currentStock: { increment: item.quantity } },
            });
          }
        }

        await tx.invoice.update({
          where: { id },
          data: { status: 'CANCELLED' },
        });

        // Revert khata balance if customer
        if (invoice.customerId && invoice.balanceAmount > 0) {
          await tx.customer.update({
            where: { id: invoice.customerId },
            data: { currentBalance: { decrement: invoice.balanceAmount } },
          });
        }
      });

      await logAudit({
        action: 'CANCEL_INVOICE',
        entityType: 'INVOICE',
        entityId: id,
        performedByUserId: session?.userId,
        performedByRole: session?.role,
        performedByName: session?.name,
        oldValue: invoice.status,
        newValue: 'CANCELLED',
      });

      return NextResponse.json({ success: true, message: 'Invoice cancelled and stock restored' });
    }

    // 1-Click Convert Estimate to Tax Invoice
    if (action === 'CONVERT_ESTIMATE') {
      const profile = await prisma.businessProfile.findFirst();
      const nextNum = profile ? profile.nextInvoiceNumber : 1001;
      const prefix = profile?.invoicePrefix || 'YNT/26-27/';
      const newInvNumber = `${prefix}${nextNum}`;

      const updated = await prisma.$transaction(async (tx) => {
        if (profile) {
          await tx.businessProfile.update({
            where: { id: profile.id },
            data: { nextInvoiceNumber: { increment: 1 } },
          });
        }

        // Decrement stock since it wasn't decremented on estimate
        for (const item of invoice.items) {
          if (item.productId) {
            await tx.product.update({
              where: { id: item.productId },
              data: { currentStock: { decrement: item.quantity } },
            });
          }
        }

        return await tx.invoice.update({
          where: { id },
          data: {
            invoiceType: 'B2B',
            invoiceNumber: newInvNumber,
            convertedFromEstimateId: invoice.invoiceNumber,
          },
        });
      });

      await logAudit({
        action: 'CONVERT_ESTIMATE',
        entityType: 'INVOICE',
        entityId: id,
        performedByUserId: session?.userId,
        performedByRole: session?.role,
        performedByName: session?.name,
        oldValue: invoice.invoiceNumber,
        newValue: newInvNumber,
      });

      return NextResponse.json({ success: true, invoice: updated, newInvoiceNumber: newInvNumber });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

// Admin-Only Invoice Soft-Delete (15-Day Recycle Bin)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    // Strictly enforce Admin/Owner role for invoice deletion
    if (session.role !== 'OWNER' && session.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Permission denied: Only Administrators can delete invoices.' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    // Restock items if active (not already cancelled)
    if (invoice.status !== 'CANCELLED') {
      await prisma.$transaction(async (tx) => {
        for (const item of invoice.items) {
          if (item.productId) {
            await tx.product.update({
              where: { id: item.productId },
              data: { currentStock: { increment: item.quantity } },
            });
          }
        }

        // Revert customer Khata balance if outstanding balance exists
        if (invoice.customerId && invoice.balanceAmount > 0) {
          await tx.customer.update({
            where: { id: invoice.customerId },
            data: { currentBalance: { decrement: invoice.balanceAmount } },
          });
        }
      });
    }

    // Soft-delete to 15-day recycle bin
    await softDeleteEntity('INVOICE', id, session);

    return NextResponse.json({
      success: true,
      message: `Invoice ${invoice.invoiceNumber} moved to 15-day Recycle Bin. Stock restored.`,
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
