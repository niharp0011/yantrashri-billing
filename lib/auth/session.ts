import { cookies } from 'next/headers';
import { verifyToken, SessionPayload } from './jwt';
import { prisma } from '@/lib/prisma';
import { NextResponse } from 'next/server';
import { ensureSystemUsersBootstrap, isMasterAdminEmail } from './bootstrap';
import { normalizeCanonicalRole, normalizeRoleLower } from './roles';

export const COOKIE_NAME = 'yantrashri_pos_token';

/**
 * Get current session and verify against the database.
 * Supports Next.js async cookies, Bearer token in Authorization header, or explicit token string.
 * If the user does not exist, is inactive, or is blocked, the session is immediately invalidated.
 */
export async function getSession(requestOrToken?: Request | string): Promise<SessionPayload | null> {
  try {
    let token: string | undefined;

    if (typeof requestOrToken === 'string') {
      token = requestOrToken;
    } else if (requestOrToken && typeof (requestOrToken as any).headers?.get === 'function') {
      const authHeader = requestOrToken.headers.get('authorization');
      if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
        token = authHeader.substring(7).trim();
      } else {
        const cookieHeader = requestOrToken.headers.get('cookie') || '';
        const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]*)`));
        if (match) {
          token = decodeURIComponent(match[1]);
        }
      }
    }

    // Fall back to Next.js cookie store
    if (!token) {
      try {
        const cookieStore = await cookies();
        token = cookieStore.get(COOKIE_NAME)?.value;
      } catch {
        // Not in Next.js request context
      }
    }

    if (!token) return null;

    const payload = await verifyToken(token);
    if (!payload || !payload.userId) return null;

    await ensureSystemUsersBootstrap();

    // Live database verification: ensure user exists, is active, and is NOT blocked
    const liveUser = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        phone: true,
        isActive: true,
        isBlocked: true,
      },
    });

    if (!liveUser || !liveUser.isActive || liveUser.isBlocked) {
      return null;
    }

    // For dual-role master account, preserve the active session role signed in JWT (ADMIN or CASHIER)
    const isYantrashriMaster = isMasterAdminEmail(liveUser.email);
    const tokenRoleLower = normalizeRoleLower(payload.role);
    const effectiveRole: SessionPayload['role'] =
      isYantrashriMaster && (tokenRoleLower === 'cashier' || tokenRoleLower === 'admin')
        ? (tokenRoleLower === 'cashier' ? 'CASHIER' : 'ADMIN')
        : normalizeCanonicalRole(liveUser.role);

    return {
      userId: liveUser.id,
      name: liveUser.name,
      email: liveUser.email,
      role: effectiveRole,
      phone: liveUser.phone,
    };
  } catch {
    return null;
  }
}

/**
 * Helper to require authentication and optional role-based authorization in API Route Handlers.
 */
export async function requireAuthUser(
  request?: Request,
  allowedRoles?: ('OWNER' | 'ADMIN' | 'CASHIER')[]
): Promise<{ session: SessionPayload } | { errorResponse: NextResponse }> {
  const session = await getSession(request);

  if (!session) {
    return {
      errorResponse: NextResponse.json(
        { error: 'Unauthorized: Authentication required' },
        { status: 401 }
      ),
    };
  }

  if (
    allowedRoles &&
    allowedRoles.length > 0 &&
    !allowedRoles.some((r) => normalizeRoleLower(r) === normalizeRoleLower(session.role))
  ) {
    return {
      errorResponse: NextResponse.json(
        { error: `Forbidden: Access denied for role ${session.role}` },
        { status: 403 }
      ),
    };
  }

  return { session };
}
