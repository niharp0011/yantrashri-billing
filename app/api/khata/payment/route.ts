import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { logAudit } from '@/lib/auth/audit';

export async function POST(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    const body = await request.json();
    const {
      partyType,
      partyId,
      amount,
      paymentMode = 'CASH',
      referenceNumber,
      notes,
      entryType,
      transactionDateTime,
    } = body;

    const paymentAmount = Number(amount);
    if (!partyId || isNaN(paymentAmount) || paymentAmount <= 0) {
      return NextResponse.json({ error: 'Valid party and positive amount are required' }, { status: 400 });
    }

    // Parse transaction date and time
    let txDate = new Date();
    if (transactionDateTime) {
      const parsed = new Date(transactionDateTime);
      if (!isNaN(parsed.getTime())) {
        txDate = parsed;
      }
    }

    const refNumber = referenceNumber?.trim() || `REC-${Date.now().toString().slice(-6)}`;
    const validPaymentMode = paymentMode?.toUpperCase() || 'CASH';

    if (partyType === 'CUSTOMER') {
      // Determine DR (Debit) vs CR (Credit)
      // DR increases customer receivable / due balance (e.g. goods delivered, manual debit, or refund out)
      // CR decreases customer due balance or creates advance credit (e.g. payment received, advance deposit)
      const isDebit =
        entryType === 'DR' ||
        body.direction === 'OUT' ||
        body.transactionType === 'PAYMENT_OUT' ||
        body.transactionType === 'MANUAL_DEBIT';

      const coveredInvoices: Array<{ invoiceNumber: string; covered: number; remaining: number; status: string }> = [];

      const txResult = await prisma.$transaction(async (tx) => {
        const customer = await tx.customer.findUnique({ where: { id: partyId } });
        if (!customer) {
          return null;
        }

        const prevBalance = Number(customer.currentBalance || 0);
        const newBalance = isDebit
          ? prevBalance + paymentAmount
          : prevBalance - paymentAmount;

        // 1. Update customer Khata balance
        await tx.customer.update({
          where: { id: partyId },
          data: { currentBalance: newBalance },
        });

        // 2. If it's a CREDIT (Payment In), settle unpaid/partial invoices chronologically (FIFO)
        if (!isDebit) {
          const unpaidInvoices = await tx.invoice.findMany({
            where: {
              customerId: partyId,
              isDeleted: false,
              balanceAmount: { gt: 0 },
              status: { in: ['UNPAID', 'PARTIAL'] },
            },
            orderBy: { date: 'asc' },
          });

          let remainingToAllocate = paymentAmount;
          for (const inv of unpaidInvoices) {
            if (remainingToAllocate <= 0) break;

            const coverAmount = Math.min(inv.balanceAmount, remainingToAllocate);
            const updatedPaid = inv.paidAmount + coverAmount;
            const updatedBal = Math.max(0, inv.balanceAmount - coverAmount);
            const updatedStatus = updatedBal === 0 ? 'PAID' : 'PARTIAL';

            let history: any[] = [];
            try {
              if ((inv as any).paymentHistory) history = JSON.parse((inv as any).paymentHistory);
            } catch {}

            history.push({
              id: `PAY-${Date.now()}-${inv.id.slice(-4)}`,
              amount: coverAmount,
              paymentMode: validPaymentMode,
              date: txDate.toISOString(),
              referenceNumber: refNumber,
              remainingBalance: updatedBal,
              notes: notes || 'Khata Udhaar Settlement',
            });

            await (tx.invoice as any).update({
              where: { id: inv.id },
              data: {
                paidAmount: updatedPaid,
                balanceAmount: updatedBal,
                status: updatedStatus,
                paymentHistory: JSON.stringify(history),
              },
            });

            coveredInvoices.push({
              invoiceNumber: inv.invoiceNumber,
              covered: coverAmount,
              remaining: updatedBal,
              status: updatedStatus,
            });

            remainingToAllocate -= coverAmount;
          }
        }

        // 3. Create chronological ledger entry with Date, Time, DR/CR, and Payment Mode
        const txType = isDebit
          ? (body.direction === 'OUT' || body.transactionType === 'PAYMENT_OUT' ? 'PAYMENT_OUT' : 'DEBIT_NOTE')
          : 'PAYMENT_IN';

        const defaultNotes = isDebit
          ? (body.direction === 'OUT' ? 'Refund / Cash Paid to Customer' : 'Debit Entry (Added to Due)')
          : (newBalance < 0 ? 'Advance / Deposit Credit (Jama)' : 'Payment Received');

        await tx.ledgerEntry.create({
          data: {
            partyType: 'CUSTOMER',
            partyId,
            partyName: customer.name,
            transactionType: txType,
            referenceNumber: refNumber,
            debit: isDebit ? paymentAmount : 0,
            credit: isDebit ? 0 : paymentAmount,
            runningBalance: newBalance,
            paymentMode: validPaymentMode,
            notes: notes?.trim() || defaultNotes,
            date: txDate,
          },
        });

        return { customer, newBalance };
      });

      if (!txResult) {
        return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
      }
      const { customer, newBalance } = txResult;

      await logAudit({
        action: isDebit ? 'KHATA_DEBIT_ENTRY' : 'KHATA_CREDIT_ENTRY',
        entityType: 'CUSTOMER',
        entityId: partyId,
        performedByUserId: session?.userId,
        performedByRole: session?.role,
        performedByName: session?.name,
        newValue: `${isDebit ? 'Debited' : 'Credited'} ₹${paymentAmount.toFixed(2)} to ${customer.name}. New Balance: ₹${newBalance.toFixed(2)}. Mode: ${validPaymentMode}`,
      });

      return NextResponse.json({
        success: true,
        partyName: customer.name,
        entryType: isDebit ? 'DR' : 'CR',
        amount: paymentAmount,
        newBalance,
        coveredInvoices,
        message: `${isDebit ? 'Debit entry of' : 'Credit entry of'} ₹${paymentAmount.toFixed(2)} recorded. ${
          newBalance < 0
            ? `Customer has ₹${Math.abs(newBalance).toFixed(2)} Advance (Jama).`
            : newBalance > 0
            ? `Outstanding Due: ₹${newBalance.toFixed(2)}.`
            : 'Account is fully settled (₹0.00).'
        }`,
      });
    }

    if (partyType === 'SUPPLIER') {
      // For suppliers: DR reduces payable (Payment Made to Supplier), CR increases payable (Purchase / Due)
      const isDebit = entryType === 'DR' || body.direction === 'OUT' || !entryType;

      const txResult = await prisma.$transaction(async (tx) => {
        const supplier = await tx.supplier.findUnique({ where: { id: partyId } });
        if (!supplier) {
          return null;
        }

        const prevBal = Number(supplier.currentBalance || 0);
        const newBalance = isDebit ? prevBal - paymentAmount : prevBal + paymentAmount;

        await tx.supplier.update({
          where: { id: partyId },
          data: { currentBalance: newBalance },
        });

        await tx.ledgerEntry.create({
          data: {
            partyType: 'SUPPLIER',
            partyId,
            partyName: supplier.name,
            transactionType: isDebit ? 'PAYMENT_OUT' : 'CREDIT_NOTE',
            referenceNumber: refNumber,
            debit: isDebit ? paymentAmount : 0,
            credit: isDebit ? 0 : paymentAmount,
            runningBalance: newBalance,
            paymentMode: validPaymentMode,
            notes: notes?.trim() || (isDebit ? 'Payment Made (Payment Out)' : 'Supplier Credit Entry'),
            date: txDate,
          },
        });

        return { supplier, newBalance };
      });

      if (!txResult) {
        return NextResponse.json({ error: 'Supplier not found' }, { status: 404 });
      }
      const { supplier, newBalance } = txResult;

      await logAudit({
        action: isDebit ? 'SUPPLIER_PAYMENT_OUT' : 'SUPPLIER_CREDIT_ENTRY',
        entityType: 'SUPPLIER',
        entityId: partyId,
        performedByUserId: session?.userId,
        performedByRole: session?.role,
        performedByName: session?.name,
        newValue: `${isDebit ? 'Paid' : 'Credited'} ₹${paymentAmount.toFixed(2)} for ${supplier.name}. New Balance: ₹${newBalance.toFixed(2)}`,
      });

      return NextResponse.json({
        success: true,
        partyName: supplier.name,
        entryType: isDebit ? 'DR' : 'CR',
        amount: paymentAmount,
        newBalance,
        message: 'Supplier transaction recorded successfully',
      });
    }

    return NextResponse.json({ error: 'Invalid party type' }, { status: 400 });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
