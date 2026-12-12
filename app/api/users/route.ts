import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { getSession } from '@/lib/auth/session';
import { isAdminOrOwnerRole } from '@/lib/auth/roles';
import { logAudit } from '@/lib/auth/audit';
import { isMasterAdminEmail } from '@/lib/auth/bootstrap';
import { validateUserOnboardingInput } from '@/lib/validation/onboarding';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    if (!isAdminOrOwnerRole(session.role)) {
      return NextResponse.json(
        { error: 'Permission denied: Only Owners and Administrators can view staff accounts' },
        { status: 403 }
      );
    }

    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        phone: true,
        avatar: true,
        isActive: true,
        isBlocked: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({
      users: users.map((u) => ({
        ...u,
        isMasterAccount: isMasterAdminEmail(u.email),
      })),
    });
  } catch (error: any) {
    console.error('Error fetching users:', error);
    return apiErrorResponse(error, 'Failed to fetch user accounts');
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    if (!isAdminOrOwnerRole(session.role)) {
      return NextResponse.json(
        { error: 'Permission denied: Only Owners and Administrators can create staff accounts' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const validation = validateUserOnboardingInput(body);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const { name, businessName, phone, email, address, stateCode, stateName, password, role, gstin, upiId } =
      validation.data;

    const existing = await prisma.user.findUnique({
      where: { email },
    });

    if (existing) {
      return NextResponse.json(
        { error: `A user with email ${email} already exists in the system` },
        { status: 400 }
      );
    }

    const passwordHash = bcrypt.hashSync(password, 10);

    const newUser = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name,
          email,
          passwordHash,
          role,
          phone,
          isActive: true,
          isBlocked: false,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          phone: true,
          avatar: true,
          isActive: true,
          isBlocked: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      // Initialize BusinessProfile if missing or still unconfigured
      const existingProfile = await tx.businessProfile.findFirst();
      if (!existingProfile) {
        await tx.businessProfile.create({
          data: {
            id: 'default-profile',
            name: businessName,
            tradeName: businessName,
            address,
            stateCode,
            stateName,
            phone,
            email,
            gstin: gstin || '',
            upiId: upiId || '',
            upiPayeeName: businessName,
          },
        });
      } else if (!existingProfile.name?.trim() || body.syncBusinessProfile === true) {
        await tx.businessProfile.update({
          where: { id: existingProfile.id },
          data: {
            name: businessName,
            address,
            stateCode,
            stateName,
            ...(gstin !== null ? { gstin } : {}),
            ...(upiId !== null ? { upiId } : {}),
          },
        });
      }

      return created;
    });

    await logAudit({
      action: 'USER_CREATE',
      entityType: 'AUTH',
      entityId: newUser.id,
      performedByUserId: session?.userId,
      performedByRole: session?.role || 'ADMIN',
      performedByName: session?.name || 'Administrator',
      newValue: `Created ${newUser.role} account for ${newUser.name} (${newUser.email}, ${businessName}, State ${stateName})`,
    });

    return NextResponse.json({ success: true, user: newUser }, { status: 201 });
  } catch (error: any) {
    console.error('Error creating staff user:', error);
    return apiErrorResponse(error, 'Failed to create user account');
  }
}
