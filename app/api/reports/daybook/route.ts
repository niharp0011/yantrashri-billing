import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const dateStr = searchParams.get('date');

    const targetDate = dateStr ? new Date(dateStr) : new Date();
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    const invoices = await prisma.invoice.findMany({
      where: {
        date: { gte: startOfDay, lte: endOfDay },
        status: { not: 'CANCELLED' },
        isDeleted: false,
      },
    });

    const expenses = await prisma.expense.findMany({
      where: {
        date: { gte: startOfDay, lte: endOfDay },
        isDeleted: false,
      },
    });

    const ledger = await prisma.ledgerEntry.findMany({
      where: {
        date: { gte: startOfDay, lte: endOfDay },
      },
    });

    const cashIn = invoices.filter((i) => i.paymentMode === 'CASH').reduce((sum, i) => sum + i.paidAmount, 0);
    const upiIn = invoices.filter((i) => i.paymentMode === 'UPI').reduce((sum, i) => sum + i.paidAmount, 0);
    const cardIn = invoices.filter((i) => i.paymentMode === 'CARD').reduce((sum, i) => sum + i.paidAmount, 0);
    const cashOut = expenses.filter((e) => e.paymentMode === 'CASH').reduce((sum, e) => sum + e.amount, 0);

    return NextResponse.json({
      date: startOfDay.toISOString().split('T')[0],
      invoices,
      expenses,
      ledger,
      summary: {
        cashIn,
        upiIn,
        cardIn,
        cashOut,
        netCashFlow: cashIn - cashOut,
        totalCollections: cashIn + upiIn + cardIn,
      },
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
