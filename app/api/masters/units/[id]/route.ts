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

    const unit = await prisma.unit.update({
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
      entityId: unit.id,
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: session.name,
      newValue: `Updated unit ${unit.code}: ${unit.name}`,
    });

    return NextResponse.json({ success: true, unit });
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

    const unit = await prisma.unit.findUnique({ where: { id } });
    if (!unit) {
      return NextResponse.json({ error: 'Unit not found' }, { status: 404 });
    }

    // Check if unit is actively referenced by existing products
    const productCount = await prisma.product.count({
      where: { unit: unit.code, isDeleted: false },
    });

    if (productCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete unit "${unit.code}": it is actively used by ${productCount} products. Please reassign those products first or deactivate this unit.`,
          referencedCount: productCount,
        },
        { status: 409 }
      );
    }

    // Soft deactivate or remove
    await prisma.unit.update({
      where: { id },
      data: { isActive: false },
    });

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'SETTINGS',
      entityId: unit.id,
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: session.name,
      newValue: `Deactivated master unit ${unit.code}`,
    });

    return NextResponse.json({ success: true, message: `Unit ${unit.code} deactivated successfully` });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
