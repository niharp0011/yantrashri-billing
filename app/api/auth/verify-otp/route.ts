import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { verifyOtpToken } from '@/lib/auth/otp';
import { verifyActiveOtpSession, clearActiveOtpSession } from '@/lib/auth/active-otp-session';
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
      return NextResponse.json({ error: 'Email and OTP are required' }, { status: 400 });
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

    // Verify against active session first, or fallback to token table
    const activeResult = await verifyActiveOtpSession(cleanEmail, cleanOtp, role);
    if (!activeResult.success) {
      const verifyResult = await verifyOtpToken(cleanEmail, cleanOtp, 'LOGIN');
      if (!verifyResult.success) {
        return NextResponse.json(
          {
            error: activeResult.error || verifyResult.error || 'Invalid or expired OTP code',
            cooldownUntil: verifyResult.cooldownUntil,
            cooldownSeconds: verifyResult.cooldownSeconds,
            cooldownType: verifyResult.cooldownType,
            isLocked24h: verifyResult.isLocked24h,
          },
          { status: 400 }
        );
      }
    }

    await clearActiveOtpSession(cleanEmail);

    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: 'User not found or inactive' }, { status: 401 });
    }

    if (user.isBlocked) {
      return NextResponse.json(
        { error: 'Account is blocked by Admin. Contact shop owner.' },
        { status: 403 }
      );
    }

    const isYantrashriMaster = isMasterAdminEmail(cleanEmail);
    const resolvedRequestedRoleLower = normalizeRoleLower(role || activeResult.activeRole || 'admin');
    const activeRoleLower = normalizeRoleLower(activeResult.activeRole);
    const dbRoleLower = normalizeRoleLower(user.role);

    // Dual-role resolution: Yantrashri Common Account can issue either ADMIN or CASHIER session
    const effectiveRole: 'OWNER' | 'ADMIN' | 'CASHIER' = isYantrashriMaster
      ? (resolvedRequestedRoleLower === 'cashier' ? 'CASHIER' : 'ADMIN')
      : (activeRoleLower === 'cashier' && isAdminOrOwnerRole(dbRoleLower))
      ? 'CASHIER'
      : normalizeCanonicalRole(user.role);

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
      newValue: `Successful Email + 2FA OTP Login as ${effectiveRole}`,
    });

    resetRateLimit('verify-otp', `${clientIp}_${cleanEmail}`);

    const response = NextResponse.json({
      success: true,
      user: { id: user.id, name: user.name, email: user.email, role: effectiveRole },
    });

    const isHttps = request.url.startsWith('https://') || request.headers.get('x-forwarded-proto') === 'https';
    response.cookies.set({
      name: COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      maxAge: 8 * 60 * 60, // 8 hours
      path: '/',
    });
    response.cookies.delete(PENDING_OTP_COOKIE);

    return response;
  } catch (error: any) {
    console.error('Verify OTP error:', error);
    return apiErrorResponse(error, 'Internal server error');
  }
}
