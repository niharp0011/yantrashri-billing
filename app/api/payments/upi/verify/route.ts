import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';

export async function POST(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const body = await request.json();
    const { invoiceNumber, invoiceId } = body;

    if (!invoiceNumber && !invoiceId) {
      return NextResponse.json({ error: 'Either invoiceNumber or invoiceId is required' }, { status: 400 });
    }

    const invoice = await prisma.invoice.findFirst({
      where: invoiceId ? { id: invoiceId } : { invoiceNumber },
      select: {
        id: true,
        invoiceNumber: true,
        grandTotal: true,
        paidAmount: true,
        balanceAmount: true,
        status: true,
        paymentMode: true,
        paymentHistory: true,
        updatedAt: true,
      },
    });

    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    const isFullyPaid = invoice.balanceAmount <= 0 || invoice.status === 'PAID';

    return NextResponse.json({
      success: true,
      invoice: {
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        grandTotal: invoice.grandTotal,
        paidAmount: invoice.paidAmount,
        balanceAmount: invoice.balanceAmount,
        status: invoice.status,
        paymentMode: invoice.paymentMode,
        isFullyPaid,
      },
      settled: isFullyPaid,
      message: isFullyPaid ? 'Invoice is fully paid' : `Outstanding balance: Rs. ${invoice.balanceAmount.toFixed(2)}`,
    });
  } catch (error: any) {
    return apiErrorResponse(error, 'Verification failed');
  }
}
