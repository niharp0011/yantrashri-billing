import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { isAdminOrOwnerRole } from '@/lib/auth/roles';
import { logAudit } from '@/lib/auth/audit';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    const categories = await prisma.expenseCategory.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
    return NextResponse.json({ categories });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession(request);
    if (!session || !isAdminOrOwnerRole(session.role)) {
      return NextResponse.json({ error: 'Admin permission required' }, { status: 403 });
    }

    const body = await request.json();
    const { name, code, isDefault } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'Expense category name is required' }, { status: 400 });
    }

    const cleanName = name.trim();
    const cleanCode = (code || cleanName.toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 20)).trim();

    const existing = await prisma.expenseCategory.findUnique({
      where: { name: cleanName },
    });

    if (existing) {
      if (!existing.isActive) {
        const reactivated = await prisma.expenseCategory.update({
          where: { id: existing.id },
          data: { isActive: true },
        });
        return NextResponse.json({ success: true, category: reactivated, message: 'Expense category reactivated' });
      }
      return NextResponse.json({ error: `Expense category "${cleanName}" already exists` }, { status: 400 });
    }

    const category = await prisma.expenseCategory.create({
      data: {
        name: cleanName,
        code: cleanCode,
        isDefault: Boolean(isDefault),
        isActive: true,
      },
    });

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'SETTINGS',
      entityId: category.id,
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: session.name,
      newValue: `Created expense category ${cleanName}`,
    });

    return NextResponse.json({ success: true, category });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
