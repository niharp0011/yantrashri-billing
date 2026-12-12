import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { getSession, COOKIE_NAME } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { logAudit } from '@/lib/auth/audit';

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        phone: true,
        avatar: true,
      },
    });

    if (!user) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    return NextResponse.json({
      authenticated: true,
      user: {
        ...user,
        role: session.role,
      },
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function POST() {
  const session = await getSession();
  if (session) {
    await logAudit({
      action: 'LOGOUT',
      entityType: 'AUTH',
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: session.name,
      newValue: 'User logged out',
    });
  }

  const response = NextResponse.json({ success: true, message: 'Logged out successfully' });
  response.cookies.delete(COOKIE_NAME);
  return response;
}
