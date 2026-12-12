import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { isAdminOrOwnerRole } from '@/lib/auth/roles';
import { logAudit } from '@/lib/auth/audit';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await getSession(request);
    if (!session || !isAdminOrOwnerRole(session.role)) {
      return NextResponse.json({ error: 'Admin permission required' }, { status: 403 });
    }

    const body = await request.json();
    const { name, isDefault, isActive } = body;

    const category = await prisma.expenseCategory.update({
      where: { id },
      data: {
        name: name !== undefined ? name.trim() : undefined,
        isDefault: isDefault !== undefined ? Boolean(isDefault) : undefined,
        isActive: isActive !== undefined ? Boolean(isActive) : undefined,
      },
    });

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'SETTINGS',
      entityId: category.id,
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: session.name,
      newValue: `Updated expense category ${category.name}`,
    });

    return NextResponse.json({ success: true, category });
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
      return NextResponse.json({ error: 'Admin permission required' }, { status: 403 });
    }

    const category = await prisma.expenseCategory.findUnique({ where: { id } });
    if (!category) {
      return NextResponse.json({ error: 'Expense category not found' }, { status: 404 });
    }

    const expenseCount = await prisma.expense.count({
      where: { category: category.name, isDeleted: false },
    });

    if (expenseCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete expense category "${category.name}": it is actively used in ${expenseCount} expense entries. Please deactivate it instead.`,
          referencedCount: expenseCount,
        },
        { status: 409 }
      );
    }

    await prisma.expenseCategory.update({
      where: { id },
      data: { isActive: false },
    });

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'SETTINGS',
      entityId: category.id,
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: session.name,
      newValue: `Deactivated expense category ${category.name}`,
    });

    return NextResponse.json({ success: true, message: `Category "${category.name}" deactivated successfully` });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
