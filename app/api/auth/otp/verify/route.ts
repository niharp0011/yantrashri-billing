import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { verifyActiveOtpSession, clearActiveOtpSession } from '@/lib/auth/active-otp-session';
import { verifyOtpToken } from '@/lib/auth/otp';
import { signToken, PENDING_OTP_COOKIE } from '@/lib/auth/jwt';
import { COOKIE_NAME } from '@/lib/auth/session';
import { logAudit } from '@/lib/auth/audit';
import { ensureSystemUsersBootstrap, isMasterAdminEmail } from '@/lib/auth/bootstrap';
import { isAdminOrOwnerRole, normalizeCanonicalRole, normalizeRoleLower } from '@/lib/auth/roles';
import { checkRateLimit, resetRateLimit, getClientIp } from '@/lib/security/rate-limiter';

export async function POST(request: Request) {
  try {
    await ensureSystemUsersBootstrap();

    const body = await request.json();
    const { email, otp, role } = body;

    if (!email || !otp) {
      return NextResponse.json({ error: 'Email and 6-digit OTP code are required' }, { status: 400 });
    }

    const cleanEmail = email.toLowerCase().trim();
    const cleanOtp = otp.toString().trim();
    const clientIp = getClientIp(request);
    const rateCheck = checkRateLimit('verify-otp', `${clientIp}_${cleanEmail}`, 10, 60);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: `Too many OTP verification attempts. Please wait ${rateCheck.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    // 1. Verify via server-authoritative active session first
    const activeResult = await verifyActiveOtpSession(cleanEmail, cleanOtp, role);

    if (!activeResult.success) {
      // Also check standard token for backward compatibility with existing tests
      const fallbackResult = await verifyOtpToken(cleanEmail, cleanOtp, 'LOGIN');
      if (!fallbackResult.success) {
        return NextResponse.json(
          {
            error: activeResult.error || fallbackResult.error || 'Invalid or expired verification code',
            isExpired: activeResult.isExpired || false,
          },
          { status: 400 }
        );
      }
    }

    await clearActiveOtpSession(cleanEmail);
    resetRateLimit('verify-otp', `${clientIp}_${cleanEmail}`);

    // 2. Fetch authenticated user
    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: 'User account not found or inactive' }, { status: 401 });
    }

    if (user.isBlocked) {
      return NextResponse.json(
        { error: 'Account has been blocked by Administrator. Terminal access revoked.' },
        { status: 403 }
      );
    }

    const isYantrashriMaster = isMasterAdminEmail(cleanEmail);
    const resolvedRoleLower = normalizeRoleLower(role || activeResult.activeRole || 'admin');
    const activeRoleLower = normalizeRoleLower(activeResult.activeRole);
    const dbRoleLower = normalizeRoleLower(user.role);

    // Dual-role resolution
    const effectiveRole: 'OWNER' | 'ADMIN' | 'CASHIER' = isYantrashriMaster
      ? (resolvedRoleLower === 'cashier' ? 'CASHIER' : 'ADMIN')
      : (activeRoleLower === 'cashier' && isAdminOrOwnerRole(dbRoleLower))
      ? 'CASHIER'
      : normalizeCanonicalRole(user.role);

    // 3. Issue JWT Token & Set Auth Cookie
    const token = await signToken({
      userId: user.id,
      name: user.name,
      email: user.email,
      role: effectiveRole,
      phone: user.phone,
    });

    await logAudit({
      action: 'LOGIN',
      entityType: 'AUTH',
      performedByUserId: user.id,
      performedByRole: effectiveRole,
      performedByName: user.name,
      newValue: `Successful Server-Authoritative 2FA OTP Login as ${effectiveRole}`,
    });

    const response = NextResponse.json({
      success: true,
      message: `Welcome back, ${user.name}!`,
      user: { id: user.id, name: user.name, email: user.email, role: effectiveRole },
    });

    const isHttps = request.url.startsWith('https://') || request.headers.get('x-forwarded-proto') === 'https';
    response.cookies.set({
      name: COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 8 * 60 * 60, // 8 hours
    });
    response.cookies.delete(PENDING_OTP_COOKIE);

    return response;
  } catch (error: any) {
    console.error('API /api/auth/otp/verify error:', error);
    return apiErrorResponse(error, 'Internal server error');
  }
}
