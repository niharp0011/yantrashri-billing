import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { calculateInvoiceTotals, GSTCalculationItem } from '@/lib/gst/engine';
import { generateUPILink } from '@/lib/upi/qrcode';
import { formatWhatsAppInvoiceMessage, generateWhatsAppWebUrl } from '@/lib/whatsapp/sender';
import { generateInvoicePdfBuffer } from '@/lib/pdf/generator';
import { logAudit } from '@/lib/auth/audit';
import { sendMailWithRetry } from '@/lib/email/mailer';
import { z } from 'zod';

const CheckoutSchema = z.object({
  invoiceType: z.enum(['B2B', 'B2C', 'ESTIMATE', 'PROFORMA']).default('B2C'),
  customerId: z.string().optional().nullable(),
  customerName: z.string().min(1, 'Customer name is required'),
  customerPhone: z.string().optional().nullable(),
  customerEmail: z.string().optional().nullable(),
  customerGstin: z.string().optional().nullable(),
  customerAddress: z.string().optional().nullable(),
  placeOfSupply: z.string().default('24'),
  ewayBillNo: z.string().optional().nullable(),
  extraCharges: z.number().min(0, 'Extra charges cannot be negative').default(0),
  paymentMode: z.enum(['CASH', 'UPI', 'CARD', 'CREDIT', 'SPLIT']).default('CASH'),
  paidAmount: z.number().min(0, 'Paid amount cannot be negative').default(0),
  appliedJama: z.number().min(0, 'Applied advance cannot be negative').default(0),
  splitDetails: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  idempotencyKey: z.string().optional().nullable(),
  items: z.array(
    z.object({
      productId: z.string().optional().nullable(),
      productName: z.string().min(1, 'Product name is required'),
      sku: z.string().optional().nullable(),
      hsnCode: z.string().optional().nullable(),
      quantity: z.number().positive('Item quantity must be greater than 0'),
      unit: z.string().default('PCS'),
      unitPrice: z.number().min(0, 'Unit price cannot be negative'),
      discount: z.number().min(0, 'Discount cannot be negative').default(0),
      gstRate: z.number().min(0, 'GST rate cannot be negative').max(100, 'GST rate cannot exceed 100%').default(18),
      isTaxInclusive: z.boolean().default(false),
    }).refine((item) => item.discount <= item.quantity * item.unitPrice, {
      message: 'Item discount cannot exceed line subtotal',
    })
  ).min(1, 'At least 1 item is required to generate an invoice'),
});

export async function POST(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const body = await request.json();
    const validation = CheckoutSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json({ error: validation.error.issues[0]?.message || 'Invalid input data' }, { status: 400 });
    }

    const data = validation.data;
    const headerIdempotency = request.headers.get('x-idempotency-key');
    const idempotencyKey = (headerIdempotency || data.idempotencyKey || '').trim();

    // Idempotency check: if an invoice with this idempotency key was created in the last 15 minutes, return it
    if (idempotencyKey) {
      const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
      const existingInvoice = await prisma.invoice.findFirst({
        where: {
          notes: { contains: `[IDEMPOTENCY:${idempotencyKey}]` },
          createdAt: { gte: fifteenMinutesAgo },
        },
        include: { items: true },
      });

      if (existingInvoice) {
        return NextResponse.json({
          success: true,
          invoice: existingInvoice,
          idempotent: true,
          message: 'Retrieved existing invoice for idempotency key',
        });
      }
    }

    const isEstimate = data.invoiceType === 'ESTIMATE' || data.invoiceType === 'PROFORMA';

    // Atomic transaction executing profile counter read/increment and all database writes
    const { newInvoice: result, profile }: { newInvoice: any; profile: any } = await prisma.$transaction(async (tx) => {
      let profile = await tx.businessProfile.findFirst();
      if (!profile) {
        profile = await tx.businessProfile.create({
          data: { id: 'default-profile' },
        });
      }

      const prefix = isEstimate ? 'EST-26-27/' : (profile.invoicePrefix || 'YNT/26-27/');
      const invNumber = `${prefix}${profile.nextInvoiceNumber}`;

      // Server-side calculation of GST & totals (prevents client-side price/tax tampering)
      const gstResult = calculateInvoiceTotals(
        data.items as GSTCalculationItem[],
        profile.stateCode || '24',
        data.placeOfSupply || '24',
        data.extraCharges || 0
      );

      // 1. Advance Credit (Jama) validation against live customer database record
      let verifiedAppliedJama = 0;
      if (data.customerId && Number(data.appliedJama || 0) > 0) {
        const liveCustomer = await tx.customer.findUnique({
          where: { id: data.customerId },
          select: { id: true, currentBalance: true },
        });

        // Negative balance represents Jama (advance credit deposited by customer)
        const availableCredit = liveCustomer && liveCustomer.currentBalance < 0
          ? Math.abs(liveCustomer.currentBalance)
          : 0;

        // Clamp applied Jama so it cannot exceed available customer balance or grand total
        verifiedAppliedJama = Math.min(Number(data.appliedJama), availableCredit, gstResult.grandTotal);
      }

      // 2. Net payable after advance credit deduction
      const netPayable = Math.max(0, gstResult.grandTotal - verifiedAppliedJama);

      // Strict Payment Cap: Paid amount cannot exceed net payable
      const rawPaid = Number(data.paidAmount ?? netPayable);
      const paid = Math.min(netPayable, Math.max(0, isNaN(rawPaid) ? netPayable : rawPaid));
      const balance = Math.max(0, netPayable - paid);

      let invoiceStatus = 'PAID';
      if (balance > 0) {
        invoiceStatus = (paid > 0 || verifiedAppliedJama > 0) ? 'PARTIAL' : 'UNPAID';
      }

      const initialPaymentHistory = JSON.stringify([
        {
          id: `PAY-INIT-${Date.now()}`,
          amount: paid,
          appliedJama: verifiedAppliedJama,
          paymentMode: data.paymentMode,
          date: new Date().toISOString(),
          remainingBalance: balance,
          notes: balance > 0 ? 'Initial partial bill payment' : 'Full payment at counter',
        },
      ]);

      // Tag idempotency key in notes if present
      const finalNotes = idempotencyKey
        ? `${data.notes || ''} [IDEMPOTENCY:${idempotencyKey}]`.trim()
        : data.notes || null;

      // 3. Increment invoice counter in Business Profile
      await tx.businessProfile.update({
        where: { id: profile.id },
        data: { nextInvoiceNumber: { increment: 1 } },
      });

      // 4. Create Invoice with verified totals
      const newInvoice = await (tx.invoice as any).create({
        data: {
          invoiceNumber: invNumber,
          invoiceType: data.invoiceType,
          customerId: data.customerId || null,
          customerName: data.customerName,
          customerPhone: data.customerPhone || null,
          customerEmail: data.customerEmail || null,
          customerGstin: data.customerGstin || null,
          customerAddress: data.customerAddress || null,
          placeOfSupply: data.placeOfSupply,
          ewayBillNo: data.ewayBillNo || null,
          subTotal: gstResult.subTotal,
          discountTotal: gstResult.discountTotal,
          taxTotal: gstResult.taxTotal,
          cgstTotal: gstResult.cgstTotal,
          sgstTotal: gstResult.sgstTotal,
          igstTotal: gstResult.igstTotal,
          extraCharges: gstResult.extraCharges,
          roundOff: gstResult.roundOff,
          grandTotal: gstResult.grandTotal,
          paidAmount: paid,
          balanceAmount: balance,
          paymentMode: data.paymentMode,
          splitDetails: data.splitDetails || null,
          paymentHistory: initialPaymentHistory,
          status: invoiceStatus,
          notes: finalNotes,
          createdById: session?.userId || null,
          items: {
            create: gstResult.items.map((it) => ({
              productId: it.productId || null,
              productName: it.productName,
              sku: it.sku || null,
              hsnCode: it.hsnCode || null,
              quantity: it.quantity,
              unit: it.unit,
              unitPrice: it.unitPrice,
              discount: it.discount,
              gstRate: it.gstRate,
              taxableAmount: it.taxableAmount,
              cgstAmount: it.cgstAmount,
              sgstAmount: it.sgstAmount,
              igstAmount: it.igstAmount,
              totalAmount: it.totalAmount,
            })),
          },
        },
        include: {
          items: true,
        },
      });

      // 5. Atomically check and decrement stock for actual invoices (not estimates)
      if (!isEstimate) {
        for (const item of gstResult.items) {
          if (item.productId) {
            const dbProduct = await tx.product.findUnique({
              where: { id: item.productId },
              select: { id: true, name: true, currentStock: true },
            });

            if (dbProduct && dbProduct.currentStock < item.quantity) {
              throw new Error(
                `Insufficient stock for "${dbProduct.name}". Available: ${dbProduct.currentStock}, Requested: ${item.quantity}.`
              );
            }

            await tx.product.update({
              where: { id: item.productId },
              data: {
                currentStock: {
                  decrement: item.quantity,
                },
              },
            });
          }
        }
      }

      // 6. If verified customer advance credit was applied, deduct from Jama and record in ledger
      if (data.customerId && verifiedAppliedJama > 0) {
        const updatedCust = await tx.customer.update({
          where: { id: data.customerId },
          data: {
            currentBalance: {
              increment: verifiedAppliedJama, // reduces negative advance credit toward 0
            },
          },
        });

        await tx.ledgerEntry.create({
          data: {
            partyType: 'CUSTOMER',
            partyId: data.customerId,
            partyName: data.customerName,
            transactionType: 'JAMA_DEDUCTION',
            referenceId: newInvoice.id,
            referenceNumber: newInvoice.invoiceNumber,
            debit: verifiedAppliedJama,
            credit: 0,
            runningBalance: updatedCust.currentBalance,
            paymentMode: 'JAMA',
            notes: `Auto-deducted from customer advance balance on Bill ${newInvoice.invoiceNumber}`,
          },
        });
      }

      // 7. Update Customer Khata balance & Ledger if outstanding credit / balance exists
      if (data.customerId && (balance > 0 || data.paymentMode === 'CREDIT')) {
        const updatedCust = await tx.customer.update({
          where: { id: data.customerId },
          data: {
            currentBalance: {
              increment: balance,
            },
          },
        });

        await tx.ledgerEntry.create({
          data: {
            partyType: 'CUSTOMER',
            partyId: data.customerId,
            partyName: data.customerName,
            transactionType: 'INVOICE',
            referenceId: newInvoice.id,
            referenceNumber: newInvoice.invoiceNumber,
            debit: balance,
            credit: 0,
            runningBalance: updatedCust.currentBalance,
            paymentMode: data.paymentMode,
            notes: `Invoice ${newInvoice.invoiceNumber} (Credit Due)`,
          },
        });
      }

      return { newInvoice, profile };
    });

    // Log Audit Trail
    await logAudit({
      action: 'CREATE_INVOICE',
      entityType: 'INVOICE',
      entityId: result.id,
      performedByUserId: session.userId,
      performedByRole: session.role || 'CASHIER',
      performedByName: session.name || 'Counter Staff',
      newValue: `Created ${result.invoiceType} invoice ${result.invoiceNumber} for Rs. ${result.grandTotal.toFixed(2)} (Paid: Rs. ${result.paidAmount.toFixed(2)}, Balance: Rs. ${result.balanceAmount.toFixed(2)})`,
    });

    // Dynamic UPI Link (only if balance amount is due)
    const upiLink = (profile.upiId && result.balanceAmount > 0)
      ? generateUPILink({
          upiId: profile.upiId,
          payeeName: profile.upiPayeeName || profile.name,
          amount: result.balanceAmount,
          invoiceNumber: result.invoiceNumber,
        })
      : '';

    // WhatsApp Message & 1-Click Link using real database business profile
    const businessAddress = [
      profile.address,
      [profile.city, profile.pincode].filter(Boolean).join(' - '),
    ]
      .filter(Boolean)
      .join(', ');

    const waText = formatWhatsAppInvoiceMessage({
      customerName: result.customerName,
      customerPhone: result.customerPhone || '',
      invoiceNumber: result.invoiceNumber,
      invoiceType: result.invoiceType,
      date: new Date(result.date).toLocaleDateString('en-IN'),
      subTotal: result.subTotal,
      taxTotal: result.taxTotal,
      extraCharges: result.extraCharges,
      discountTotal: result.discountTotal,
      grandTotal: result.grandTotal,
      paidAmount: result.paidAmount,
      balanceAmount: result.balanceAmount,
      businessName: profile.name || '',
      businessAddress,
      businessPhone: profile.phone || '',
      businessEmail: profile.email || '',
      businessGstin: profile.gstin || '',
      upiLink,
      items: (result.items || []).map((i: any) => ({ name: i.productName, qty: i.quantity, total: i.totalAmount })),
    });

    const waLink = result.customerPhone ? generateWhatsAppWebUrl(result.customerPhone, waText) : '';

    // Automated Email Dispatch (if email provided and enabled)
    let emailStatus = { sent: false, error: null as string | null };
    if (data.customerEmail && profile.autoEmailEnabled && process.env.SMTP_USER && process.env.SMTP_PASS) {
      try {
        const pdfBuffer = await generateInvoicePdfBuffer(
          {
            ...result,
            items: result.items as any,
          },
          profile as any
        );

        await sendMailWithRetry({
          from: `"${profile.name}" <${process.env.SMTP_USER}>`,
          to: data.customerEmail,
          subject: `Tax Invoice ${result.invoiceNumber} from ${profile.name}`,
          text: `Dear ${result.customerName},\n\nPlease find attached your tax invoice ${result.invoiceNumber} for Rs. ${result.grandTotal.toFixed(2)}.\n\nThank you for choosing ${profile.name}!`,
          attachments: [
            {
              filename: `Invoice-${result.invoiceNumber.replace(/\//g, '_')}.pdf`,
              content: pdfBuffer,
              contentType: 'application/pdf',
            },
          ],
        });

        emailStatus.sent = true;
      } catch (mailErr: any) {
        console.warn('Auto-email sending error:', mailErr.message);
        emailStatus.error = mailErr.message;
      }
    }

    return NextResponse.json({
      success: true,
      invoice: result,
      upiLink,
      whatsAppText: waText,
      whatsAppUrl: waLink,
      emailStatus,
    });
  } catch (error: any) {
    console.error('POS Checkout error:', error);
    const isStockError = typeof error?.message === 'string' && error.message.includes('Insufficient stock');
    return apiErrorResponse(error, 'Checkout failed', isStockError ? 400 : undefined);
  }
}
