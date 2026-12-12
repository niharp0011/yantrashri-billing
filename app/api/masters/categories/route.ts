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
    const categories = await prisma.productCategory.findMany({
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
    const { name, description } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'Category name is required' }, { status: 400 });
    }

    const cleanName = name.trim();

    const existing = await prisma.productCategory.findUnique({
      where: { name: cleanName },
    });

    if (existing) {
      if (!existing.isActive) {
        const reactivated = await prisma.productCategory.update({
          where: { id: existing.id },
          data: { isActive: true, description: description?.trim() || null },
        });
        return NextResponse.json({ success: true, category: reactivated, message: 'Category reactivated' });
      }
      return NextResponse.json({ error: `Category "${cleanName}" already exists` }, { status: 400 });
    }

    const category = await prisma.productCategory.create({
      data: {
        name: cleanName,
        description: description?.trim() || null,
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
      newValue: `Created product category ${cleanName}`,
    });

    return NextResponse.json({ success: true, category });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
