import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { isAdminOrOwnerRole } from '@/lib/auth/roles';
import { logAudit } from '@/lib/auth/audit';
import { softDeleteEntity } from '@/lib/recycle-bin';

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
    const customer = await prisma.customer.findUnique({
      where: { id },
      include: {
        invoices: {
          orderBy: { date: 'desc' },
          take: 20,
        },
      },
    });

    if (!customer) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
    }

    const ledgerEntries = await prisma.ledgerEntry.findMany({
      where: { partyId: id, partyType: 'CUSTOMER' },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 200,
    });

    return NextResponse.json({ customer, ledgerEntries });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    const { id } = await params;
    const body = await request.json();

    const updated = await prisma.customer.update({
      where: { id },
      data: {
        name: body.name,
        phone: body.phone,
        email: body.email,
        gstin: body.gstin,
        address: body.address,
        city: body.city,
        stateCode: body.stateCode,
        creditLimit: Number(body.creditLimit) || 50000,
        notes: body.notes,
      },
    });

    await logAudit({
      action: 'EDIT_CUSTOMER',
      entityType: 'CUSTOMER',
      entityId: id,
      performedByUserId: session?.userId,
      performedByRole: session?.role,
      performedByName: session?.name,
      newValue: `Updated customer ${updated.name}`,
    });

    return NextResponse.json({ success: true, customer: updated });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    if (!isAdminOrOwnerRole(session.role)) {
      return NextResponse.json({ error: 'Permission denied: Only Owner/Admin can delete customers' }, { status: 403 });
    }

    const { id } = await params;
    const existing = await prisma.customer.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
    }

    await softDeleteEntity('CUSTOMER', id, session);
    return NextResponse.json({ success: true, message: 'Customer moved to 15-day Recycle Bin' });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
