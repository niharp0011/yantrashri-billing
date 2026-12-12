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
    const category = searchParams.get('category');

    const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '50', 10), 1), 200);
    const page = Math.max(parseInt(searchParams.get('page') || '1', 10), 1);
    const skip = (page - 1) * limit;

    const where: any = { isDeleted: false };
    if (category && category !== 'ALL') {
      where.category = category;
    }

    const [expenses, totalExpense, totalCount] = await Promise.all([
      prisma.expense.findMany({
        where,
        orderBy: { date: 'desc' },
        skip,
        take: limit,
      }),
      prisma.expense.aggregate({
        where,
        _sum: { amount: true },
      }),
      prisma.expense.count({ where }),
    ]);

    return NextResponse.json({
      expenses,
      totalAmount: totalExpense._sum.amount || 0,
      total: totalCount,
      page,
      totalPages: Math.ceil(totalCount / limit),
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
    const { title, category, amount, paymentMode, notes, date } = body;

    const amt = Number(amount);
    if (!title || isNaN(amt) || amt <= 0) {
      return NextResponse.json({ error: 'Title and valid amount are required' }, { status: 400 });
    }

    const expense = await prisma.expense.create({
      data: {
        title: title.trim(),
        category: category || 'OTHER',
        amount: amt,
        paymentMode: paymentMode || 'CASH',
        notes: notes || null,
        date: date ? new Date(date) : new Date(),
        createdById: session?.userId || null,
      },
    });

    await logAudit({
      action: 'ADD_EXPENSE',
      entityType: 'EXPENSE',
      entityId: expense.id,
      performedByUserId: session?.userId,
      performedByRole: session?.role,
      performedByName: session?.name,
      newValue: `Recorded expense "${expense.title}" of ₹${amt} (${expense.category})`,
    });

    return NextResponse.json({ success: true, expense });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
