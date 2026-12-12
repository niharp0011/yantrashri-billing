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
    const supplier = await prisma.supplier.findUnique({
      where: { id },
      include: {
        purchases: {
          where: { isDeleted: false },
          orderBy: { date: 'desc' },
          take: 10,
        },
      },
    });

    if (!supplier) {
      return NextResponse.json({ error: 'Supplier not found' }, { status: 404 });
    }

    const ledgerEntries = await prisma.ledgerEntry.findMany({
      where: { partyId: id, partyType: 'SUPPLIER' },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 200,
    });

    return NextResponse.json({ supplier, ledgerEntries });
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
    if (!session || !isAdminOrOwnerRole(session.role)) {
      return NextResponse.json({ error: 'Admin permission required' }, { status: 403 });
    }

    const body = await request.json();
    const { name, phone, email, gstin, address, city, stateCode, notes, bankDetails } = body;

    const supplier = await prisma.supplier.update({
      where: { id },
      data: {
        name: name !== undefined ? name.trim() : undefined,
        phone: phone !== undefined ? phone.trim() : undefined,
        email: email !== undefined ? (email?.trim() || null) : undefined,
        gstin: gstin !== undefined ? (gstin?.trim() || null) : undefined,
        address: address !== undefined ? (address?.trim() || null) : undefined,
        city: city !== undefined ? (city?.trim() || null) : undefined,
        stateCode: stateCode !== undefined ? (stateCode?.trim() || null) : undefined,
        bankDetails: bankDetails !== undefined ? (bankDetails?.trim() || null) : undefined,
      },
    });

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'SUPPLIER',
      entityId: supplier.id,
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: session.name,
      newValue: `Updated supplier details: ${supplier.name}`,
    });

    return NextResponse.json({ success: true, supplier });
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

    const supplier = await prisma.supplier.findUnique({ where: { id } });
    if (!supplier) {
      return NextResponse.json({ error: 'Supplier not found' }, { status: 404 });
    }

    // Soft delete with 15-day retention
    const now = new Date();
    const purgeAt = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);

    await prisma.supplier.update({
      where: { id },
      data: {
        isDeleted: true,
        deletedAt: now,
        purgeAt,
      },
    });

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'SUPPLIER',
      entityId: supplier.id,
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: session.name,
      newValue: `Moved supplier ${supplier.name} to 15-day Recycle Bin`,
    });

    return NextResponse.json({
      success: true,
      message: `Supplier "${supplier.name}" moved to 15-day Recycle Bin`,
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
