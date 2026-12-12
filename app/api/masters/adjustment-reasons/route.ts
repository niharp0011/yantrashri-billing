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
    const reasons = await prisma.adjustmentReason.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
    return NextResponse.json({ reasons });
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
    const { name, type, isDefault } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'Adjustment reason is required' }, { status: 400 });
    }

    const cleanName = name.trim();
    const cleanType = type === 'ADD' ? 'ADD' : 'REDUCE';

    const existing = await prisma.adjustmentReason.findUnique({
      where: { name: cleanName },
    });

    if (existing) {
      if (!existing.isActive) {
        const reactivated = await prisma.adjustmentReason.update({
          where: { id: existing.id },
          data: { isActive: true, type: cleanType },
        });
        return NextResponse.json({ success: true, reason: reactivated, message: 'Reason reactivated' });
      }
      return NextResponse.json({ error: `Reason "${cleanName}" already exists` }, { status: 400 });
    }

    const reason = await prisma.adjustmentReason.create({
      data: {
        name: cleanName,
        type: cleanType,
        isDefault: Boolean(isDefault),
        isActive: true,
      },
    });

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'SETTINGS',
      entityId: reason.id,
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: session.name,
      newValue: `Created adjustment reason ${cleanName} (${cleanType})`,
    });

    return NextResponse.json({ success: true, reason });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
