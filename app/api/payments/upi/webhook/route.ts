import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { logAudit } from '@/lib/auth/audit';
import crypto from 'crypto';

const WEBHOOK_SECRET = process.env.UPI_WEBHOOK_SECRET?.trim() || '';

/**
 * Verify HMAC-SHA256 signature from payment gateway / UPI switch
 */
function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!WEBHOOK_SECRET || !signature) return false;
  try {
    const expectedSignature = crypto
      .createHmac('sha256', WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');
    
    // Constant-time signature verification against timing attacks
    if (signature.length !== expectedSignature.length) return false;
    return crypto.timingSafeEqual(Buffer.from(signature, 'utf8'), Buffer.from(expectedSignature, 'utf8'));
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    if (!WEBHOOK_SECRET) {
      return NextResponse.json(
        { error: 'UPI webhook secret is not configured on this server' },
        { status: 503 }
      );
    }

    const rawBody = await request.text();
    const signature = request.headers.get('x-upi-signature') || request.headers.get('x-webhook-signature');

    // Strictly enforce signature validation across all environments
    const isValidSig = verifyWebhookSignature(rawBody, signature);

    if (!isValidSig) {
      return NextResponse.json({ error: 'Unauthorized: Invalid or missing webhook signature' }, { status: 401 });
    }

    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    const { transactionId, invoiceNumber, amount, status, payerVpa, bankRrn, notes } = payload;

    if (!invoiceNumber || !amount || !transactionId) {
      return NextResponse.json(
        { error: 'invoiceNumber, amount, and transactionId are required' },
        { status: 400 }
      );
    }

    const invoice = await prisma.invoice.findUnique({
      where: { invoiceNumber },
      include: { items: true },
    });

    if (!invoice) {
      return NextResponse.json({ error: `Invoice ${invoiceNumber} not found` }, { status: 404 });
    }

    // Ignore non-successful payment notifications
    if (status && status !== 'SUCCESS' && status !== 'COMPLETED') {
      return NextResponse.json({
        success: true,
        message: `Notification ignored: payment status is ${status}`,
      });
    }

    // Idempotency: Parse payment history and check if transactionId or bankRrn was already recorded
    let paymentHistory: any[] = [];
    try {
      if ((invoice as any).paymentHistory) {
        paymentHistory = JSON.parse((invoice as any).paymentHistory);
      }
    } catch {
      paymentHistory = [];
    }

    const alreadyProcessed = paymentHistory.some(
      (entry) => entry.id === transactionId || (bankRrn && entry.rrn === bankRrn)
    );

    if (alreadyProcessed) {
      return NextResponse.json({
        success: true,
        idempotent: true,
        message: `Transaction ${transactionId} has already been settled for bill ${invoiceNumber}`,
        invoiceNumber: invoice.invoiceNumber,
        status: invoice.status,
        remainingBalance: invoice.balanceAmount,
      });
    }

    const numericAmount = Number(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      return NextResponse.json({ error: 'Invalid settlement amount' }, { status: 400 });
    }

    // Amount cannot exceed current balance
    const settleAmount = Math.min(invoice.balanceAmount, numericAmount);
    const updatedPaid = invoice.paidAmount + settleAmount;
    const updatedBal = Math.max(0, invoice.balanceAmount - settleAmount);
    const updatedStatus = updatedBal === 0 ? 'PAID' : 'PARTIAL';

    paymentHistory.push({
      id: transactionId,
      amount: settleAmount,
      paymentMode: 'UPI',
      date: new Date().toISOString(),
      referenceNumber: bankRrn || transactionId,
      rrn: bankRrn || null,
      payerVpa: payerVpa || null,
      remainingBalance: updatedBal,
      notes: notes || 'UPI Gateway Webhook Auto-Settlement',
    });

    await prisma.$transaction(async (tx) => {
      // 1. Update invoice paid & balance amounts
      await (tx.invoice as any).update({
        where: { id: invoice.id },
        data: {
          paidAmount: updatedPaid,
          balanceAmount: updatedBal,
          status: updatedStatus,
          paymentHistory: JSON.stringify(paymentHistory),
        },
      });

      // 2. Decrement customer Khata balance if customer is attached
      if (invoice.customerId && settleAmount > 0) {
        const cust = await tx.customer.findUnique({ where: { id: invoice.customerId } });
        if (cust) {
          const newCustBal = cust.currentBalance - settleAmount;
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
              paymentMode: 'UPI',
              notes: `UPI Settlement on Bill ${invoice.invoiceNumber} (Txn: ${transactionId})`,
            },
          });
        }
      }
    });

    await logAudit({
      action: 'PAYMENT_IN',
      entityType: 'INVOICE',
      entityId: invoice.id,
      performedByName: 'UPI Webhook Auto-Settlement',
      performedByRole: 'SYSTEM',
      newValue: `Auto-settled Rs. ${settleAmount} via UPI (${transactionId}) on ${invoice.invoiceNumber}. Balance: Rs. ${updatedBal}`,
    });

    return NextResponse.json({
      success: true,
      settled: true,
      transactionId,
      invoiceNumber: invoice.invoiceNumber,
      settledAmount: settleAmount,
      remainingBalance: updatedBal,
      status: updatedStatus,
      message: `Invoice ${invoice.invoiceNumber} successfully updated via UPI payment webhook`,
    });
  } catch (error: any) {
    console.error('UPI Webhook settlement error:', error);
    return apiErrorResponse(error, 'Webhook processing failed');
  }
}
