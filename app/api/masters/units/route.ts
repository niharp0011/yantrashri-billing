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
    const units = await prisma.unit.findMany({
      where: { isActive: true },
      orderBy: { code: 'asc' },
    });
    return NextResponse.json({ units });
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
    const { code, name, isDefault } = body;

    if (!code || !name) {
      return NextResponse.json({ error: 'Unit code and name are required' }, { status: 400 });
    }

    const cleanCode = code.toUpperCase().trim();
    const cleanName = name.trim();

    const existing = await prisma.unit.findUnique({
      where: { code: cleanCode },
    });

    if (existing) {
      if (!existing.isActive) {
        const reactivated = await prisma.unit.update({
          where: { id: existing.id },
          data: { isActive: true, name: cleanName },
        });
        return NextResponse.json({ success: true, unit: reactivated, message: 'Unit reactivated' });
      }
      return NextResponse.json({ error: `Unit code ${cleanCode} already exists` }, { status: 400 });
    }

    const unit = await prisma.unit.create({
      data: {
        code: cleanCode,
        name: cleanName,
        isDefault: Boolean(isDefault),
        isActive: true,
      },
    });

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'SETTINGS',
      entityId: unit.id,
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: session.name,
      newValue: `Created master unit ${cleanCode} (${cleanName})`,
    });

    return NextResponse.json({ success: true, unit });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
