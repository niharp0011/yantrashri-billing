import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { createAndSendOtp } from '@/lib/auth/otp';
import {
  createOrUpdateActiveOtpSession,
  getActiveOtpSessionStatus,
} from '@/lib/auth/active-otp-session';
import { signPendingOtpToken, PENDING_OTP_COOKIE } from '@/lib/auth/jwt';
import { ensureSystemUsersBootstrap, isMasterAdminEmail } from '@/lib/auth/bootstrap';
import { isAdminOrOwnerRole, isCashierRole, normalizeRoleLower } from '@/lib/auth/roles';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limiter';

export async function POST(request: Request) {
  try {
    await ensureSystemUsersBootstrap();

    const body = await request.json();
    const { email, password, role } = body;

    if (!email || !email.trim() || !password) {
      return NextResponse.json(
        { error: 'Email and password are required to issue a login OTP' },
        { status: 400 }
      );
    }

    const cleanEmail = email.toLowerCase().trim();
    const clientIp = getClientIp(request);
    const rateCheck = checkRateLimit('otp-send', `${clientIp}_${cleanEmail}`, 5, 60);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: `Too many OTP requests. Please wait ${rateCheck.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    // 1. Check user exists, is active, and verify password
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

    if (!bcrypt.compareSync(password, user.passwordHash)) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const isYantrashriMaster = isMasterAdminEmail(cleanEmail);
    const reqRoleLower = normalizeRoleLower(role);
    const dbRoleLower = normalizeRoleLower(user.role);
    const targetRole: 'ADMIN' | 'CASHIER' = isYantrashriMaster
      ? (reqRoleLower === 'cashier' ? 'CASHIER' : 'ADMIN')
      : (reqRoleLower === 'cashier' && isAdminOrOwnerRole(dbRoleLower))
      ? 'CASHIER'
      : (isCashierRole(dbRoleLower) ? 'CASHIER' : 'ADMIN');

    // 2. Check server-authoritative resend cooldown
    const currentStatus = await getActiveOtpSessionStatus(cleanEmail, targetRole);
    const now = new Date();

    if (currentStatus.hasActiveOtp && currentStatus.resendAvailableAt) {
      const resendAt = new Date(currentStatus.resendAvailableAt);
      if (now < resendAt) {
        const remainingSeconds = Math.max(0, Math.ceil((resendAt.getTime() - now.getTime()) / 1000));
        return NextResponse.json(
          {
            error: `Please wait ${remainingSeconds}s before requesting a new OTP code.`,
            serverNow: now.toISOString(),
            expiresAt: currentStatus.expiresAt,
            resendAvailableAt: currentStatus.resendAvailableAt,
            activeRole: currentStatus.activeRole,
            resendInSeconds: remainingSeconds,
            expiresInSeconds: currentStatus.expiresInSeconds,
          },
          { status: 429 }
        );
      }
    }

    // 3. Generate OTP via standard lifecycle
    const otpResult = await createAndSendOtp(cleanEmail, 'LOGIN');
    if (!otpResult.success || !otpResult.internalOtp) {
      return NextResponse.json(
        {
          error: otpResult.error || otpResult.message,
          cooldownUntil: otpResult.cooldownUntil,
          cooldownSeconds: otpResult.cooldownSeconds,
          cooldownType: otpResult.cooldownType,
          isLocked24h: otpResult.isLocked24h,
        },
        { status: 429 }
      );
    }

    // 4. Save hashed server-generated OTP (never fall back to a static literal)
    const activeSession = await createOrUpdateActiveOtpSession(
      cleanEmail,
      targetRole,
      otpResult.internalOtp,
      60
    );

    const pendingToken = await signPendingOtpToken({ email: cleanEmail, role: targetRole });
    const isHttps = request.url.startsWith('https://') || request.headers.get('x-forwarded-proto') === 'https';

    const res = NextResponse.json({
      success: true,
      message: 'Verification code sent to your registered email.',
      serverNow: activeSession.serverNow,
      expiresAt: activeSession.expiresAt,
      resendAvailableAt: activeSession.resendAvailableAt,
      activeRole: activeSession.activeRole,
      expiresInSeconds: activeSession.expiresInSeconds,
      resendInSeconds: activeSession.resendInSeconds,
    });
    res.cookies.set({
      name: PENDING_OTP_COOKIE,
      value: pendingToken,
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      maxAge: 10 * 60,
      path: '/',
    });
    return res;
  } catch (error: any) {
    console.error('API /api/auth/otp/send error:', error);
    return apiErrorResponse(error, 'Internal server error');
  }
}
