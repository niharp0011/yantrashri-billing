import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { getSession } from '@/lib/auth/session';
import { isAdminOrOwnerRole, normalizeRoleLower } from '@/lib/auth/roles';
import { logAudit } from '@/lib/auth/audit';
import { isMasterAdminEmail } from '@/lib/auth/bootstrap';

export async function PATCH(
  request: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await props.params;
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    if (!isAdminOrOwnerRole(session.role)) {
      return NextResponse.json(
        { error: 'Permission denied: Only Owners and Administrators can manage staff' },
        { status: 403 }
      );
    }

    const targetUser = await prisma.user.findUnique({
      where: { id },
    });

    if (!targetUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const body = await request.json();

    // Guard against blocking, deactivating or modifying built-in system account or primary admin
    const isBuiltinSystemAccount = isMasterAdminEmail(targetUser.email);
    const isPrimaryAdmin =
      isBuiltinSystemAccount ||
      isAdminOrOwnerRole(targetUser.role) ||
      targetUser.id === session?.userId;

    if (isBuiltinSystemAccount && (body.isBlocked === true || body.isActive === false || body.password)) {
      return NextResponse.json(
        { error: 'Cannot block, deactivate, or modify credentials of the built-in Yantrashri Master account' },
        { status: 400 }
      );
    }

    if (isPrimaryAdmin && (body.isBlocked === true || body.isActive === false)) {
      return NextResponse.json(
        { error: 'Cannot block or deactivate primary administrator or yourself' },
        { status: 400 }
      );
    }

    const updateData: any = {};
    if (typeof body.isBlocked === 'boolean') updateData.isBlocked = body.isBlocked;
    if (typeof body.isActive === 'boolean') updateData.isActive = body.isActive;
    if (body.name) updateData.name = body.name.trim();
    if (body.phone !== undefined) updateData.phone = body.phone ? body.phone.trim() : null;
    if (body.role && ['cashier', 'admin'].includes(normalizeRoleLower(body.role))) {
      updateData.role = normalizeRoleLower(body.role) === 'admin' ? 'ADMIN' : 'CASHIER';
    }
    if (body.password) {
      if (body.password.length < 6) {
        return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
      }
      updateData.passwordHash = bcrypt.hashSync(body.password, 10);
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: updateData,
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

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'AUTH',
      entityId: id,
      performedByUserId: session?.userId,
      performedByRole: session?.role || 'ADMIN',
      performedByName: session?.name || 'Administrator',
      newValue: `Updated staff user ${updatedUser.name} (${updatedUser.email}): isBlocked=${updatedUser.isBlocked}, isActive=${updatedUser.isActive}`,
    });

    return NextResponse.json({ success: true, user: updatedUser });
  } catch (error: any) {
    console.error('Error updating user:', error);
    return apiErrorResponse(error, 'Internal server error');
  }
}

export async function DELETE(
  request: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await props.params;
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    if (!isAdminOrOwnerRole(session.role)) {
      return NextResponse.json(
        { error: 'Permission denied: Only Owners and Administrators can remove staff' },
        { status: 403 }
      );
    }

    const targetUser = await prisma.user.findUnique({
      where: { id },
    });

    if (!targetUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const isBuiltinSystemAccount = isMasterAdminEmail(targetUser.email);
    if (isBuiltinSystemAccount) {
      return NextResponse.json(
        { error: 'Cannot delete the permanent built-in master account' },
        { status: 400 }
      );
    }

    const isPrimaryAdmin =
      targetUser.role === 'ADMIN' ||
      targetUser.id === session?.userId;

    if (isPrimaryAdmin) {
      return NextResponse.json(
        { error: 'Cannot delete primary administrator or yourself' },
        { status: 400 }
      );
    }

    await prisma.user.delete({
      where: { id },
    });

    await logAudit({
      action: 'SETTINGS_CHANGE',
      entityType: 'AUTH',
      entityId: id,
      performedByUserId: session?.userId,
      performedByRole: session?.role || 'ADMIN',
      performedByName: session?.name || 'Administrator',
      newValue: `Removed staff user account for ${targetUser.name} (${targetUser.email})`,
    });

    return NextResponse.json({ success: true, message: 'User removed successfully' });
  } catch (error: any) {
    console.error('Error deleting user:', error);
    return apiErrorResponse(error, 'Internal server error');
  }
}
