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
    const godowns = await prisma.godown.findMany({
      where: { isDeleted: false, isActive: true },
      orderBy: { name: 'asc' },
    });
    return NextResponse.json({ godowns });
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
    const { name, code, location, managerName, phone, isDefault } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'Godown name is required' }, { status: 400 });
    }

    const cleanName = name.trim();
    const generatedCode = (code || `GOD-${Date.now().toString().slice(-4)}`).toUpperCase().trim();

    const existing = await prisma.godown.findUnique({
      where: { code: generatedCode },
    });

    if (existing) {
      return NextResponse.json({ error: `Godown code ${generatedCode} already exists` }, { status: 400 });
    }

    if (isDefault) {
      await prisma.godown.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }

    const godown = await prisma.godown.create({
      data: {
        name: cleanName,
        code: generatedCode,
        location: location?.trim() || null,
        managerName: managerName?.trim() || null,
        phone: phone?.trim() || null,
        isDefault: Boolean(isDefault),
        isActive: true,
        isDeleted: false,
      },
    });

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'SETTINGS',
      entityId: godown.id,
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: session.name,
      newValue: `Created godown ${godown.name} (${godown.code})`,
    });

    return NextResponse.json({ success: true, godown });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
