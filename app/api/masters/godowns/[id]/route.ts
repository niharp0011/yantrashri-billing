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
    const { name, location, managerName, phone, isDefault, isActive } = body;

    if (isDefault) {
      await prisma.godown.updateMany({
        where: { id: { not: id }, isDefault: true },
        data: { isDefault: false },
      });
    }

    const godown = await prisma.godown.update({
      where: { id },
      data: {
        name: name !== undefined ? name.trim() : undefined,
        location: location !== undefined ? location?.trim() || null : undefined,
        managerName: managerName !== undefined ? managerName?.trim() || null : undefined,
        phone: phone !== undefined ? phone?.trim() || null : undefined,
        isDefault: isDefault !== undefined ? Boolean(isDefault) : undefined,
        isActive: isActive !== undefined ? Boolean(isActive) : undefined,
      },
    });

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'SETTINGS',
      entityId: godown.id,
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: session.name,
      newValue: `Updated godown ${godown.name}`,
    });

    return NextResponse.json({ success: true, godown });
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

    const godown = await prisma.godown.findUnique({ where: { id } });
    if (!godown) {
      return NextResponse.json({ error: 'Godown not found' }, { status: 404 });
    }

    const productCount = await prisma.product.count({
      where: { godownId: id, isDeleted: false },
    });

    if (productCount > 0) {
      return NextResponse.json(
        {
          error: `Cannot delete godown "${godown.name}": it currently holds stock for ${productCount} products. Transfer stock first or deactivate this godown.`,
          referencedCount: productCount,
        },
        { status: 409 }
      );
    }

    const now = new Date();
    const purgeAt = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);

    await prisma.godown.update({
      where: { id },
      data: {
        isDeleted: true,
        isActive: false,
        deletedAt: now,
        purgeAt,
      },
    });

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'SETTINGS',
      entityId: godown.id,
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: session.name,
      newValue: `Soft-deleted godown ${godown.name}`,
    });

    return NextResponse.json({ success: true, message: `Godown "${godown.name}" removed` });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
