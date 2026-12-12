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

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
      },
    });

    const business = await prisma.businessProfile.findFirst({
      select: {
        name: true,
        tradeName: true,
        address: true,
        city: true,
        pincode: true,
        stateName: true,
        stateCode: true,
        gstin: true,
        phone: true,
        email: true,
      },
    });

    return NextResponse.json({
      success: true,
      user,
      business,
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    if (!isAdminOrOwnerRole(session.role)) {
      return NextResponse.json({ error: 'Permission denied: Admin credentials required' }, { status: 403 });
    }

    const body = await request.json();
    const { adminName, address, city, pincode } = body;

    // STEP 6 Security Hardening: Email and Phone are strictly read-only/locked
    if (body.email || body.phone) {
      // Log notice that attempt to change locked fields was ignored
      console.warn(`[ProfileSecurity] Attempt to modify locked email/phone ignored for user ${session.userId}`);
    }

    if (!adminName || !adminName.trim()) {
      return NextResponse.json({ error: 'Admin name is required' }, { status: 400 });
    }

    // 1. Update Admin User Name
    const updatedUser = await prisma.user.update({
      where: { id: session.userId },
      data: {
        name: adminName.trim(),
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
      },
    });

    // 2. Update Business Profile Address (reflects on invoices & billing)
    const business = await prisma.businessProfile.findFirst();
    let updatedBusiness = null;
    if (business) {
      updatedBusiness = await prisma.businessProfile.update({
        where: { id: business.id },
        data: {
          address: address !== undefined ? address.trim() : business.address,
          city: city !== undefined ? city.trim() : business.city,
          pincode: pincode !== undefined ? pincode.trim() : business.pincode,
        },
      });
    }

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'SETTINGS',
      entityId: session.userId,
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: updatedUser.name,
      newValue: `Updated Admin Profile: Name="${updatedUser.name}", Address="${address || business?.address}"`,
    });

    return NextResponse.json({
      success: true,
      message: 'Admin profile and business address updated successfully',
      user: updatedUser,
      business: updatedBusiness,
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
