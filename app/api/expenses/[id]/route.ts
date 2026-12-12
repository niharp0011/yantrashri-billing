import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { isAdminOrOwnerRole } from '@/lib/auth/roles';
import { logAudit } from '@/lib/auth/audit';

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
    const expense = await prisma.expense.findUnique({
      where: { id },
    });
    if (!expense) {
      return NextResponse.json({ error: 'Expense not found' }, { status: 404 });
    }
    return NextResponse.json({ expense });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const body = await request.json();
    const { title, category, amount, paymentMode, notes, date } = body;

    const amt = amount !== undefined ? Number(amount) : undefined;
    if (amt !== undefined && (isNaN(amt) || amt <= 0)) {
      return NextResponse.json({ error: 'Valid amount is required' }, { status: 400 });
    }

    const expense = await prisma.expense.update({
      where: { id },
      data: {
        title: title !== undefined ? title.trim() : undefined,
        category: category !== undefined ? category : undefined,
        amount: amt,
        paymentMode: paymentMode !== undefined ? paymentMode : undefined,
        notes: notes !== undefined ? (notes?.trim() || null) : undefined,
        date: date ? new Date(date) : undefined,
      },
    });

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'EXPENSE',
      entityId: expense.id,
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: session.name,
      newValue: `Updated expense: ${expense.title} (₹${expense.amount})`,
    });

    return NextResponse.json({ success: true, expense });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await getSession(request);
    if (!session || !isAdminOrOwnerRole(session.role)) {
      return NextResponse.json({ error: 'Admin permission required to delete expenses' }, { status: 403 });
    }

    const expense = await prisma.expense.findUnique({ where: { id } });
    if (!expense) {
      return NextResponse.json({ error: 'Expense not found' }, { status: 404 });
    }

    const now = new Date();
    const purgeAt = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);

    await prisma.expense.update({
      where: { id },
      data: {
        isDeleted: true,
        deletedAt: now,
        purgeAt,
      },
    });

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'EXPENSE',
      entityId: expense.id,
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: session.name,
      newValue: `Moved expense "${expense.title}" of ₹${expense.amount} to 15-day Recycle Bin`,
    });

    return NextResponse.json({
      success: true,
      message: `Expense "${expense.title}" moved to 15-day Recycle Bin`,
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
