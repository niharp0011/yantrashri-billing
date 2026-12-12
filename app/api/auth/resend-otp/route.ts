import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { createAndSendOtp } from '@/lib/auth/otp';
import {
  createOrUpdateActiveOtpSession,
  getActiveOtpSessionStatus,
} from '@/lib/auth/active-otp-session';
import { verifyPendingOtpToken, PENDING_OTP_COOKIE } from '@/lib/auth/jwt';
import { ensureSystemUsersBootstrap, isMasterAdminEmail } from '@/lib/auth/bootstrap';
import { isAdminOrOwnerRole, isCashierRole, normalizeRoleLower } from '@/lib/auth/roles';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limiter';

function extractCookieValue(cookieHeader: string, name: string): string | undefined {
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : undefined;
}

export async function POST(request: Request) {
  try {
    await ensureSystemUsersBootstrap();

    const body = await request.json();
    const { email, role } = body;

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    const cleanEmail = email.toLowerCase().trim();
    const clientIp = getClientIp(request);
    const rateCheck = checkRateLimit('resend-otp', `${clientIp}_${cleanEmail}`, 5, 60);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: `Too many resend attempts. Please wait ${rateCheck.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    // Verify that this browser session initiated a password-verified OTP login
    const cookieHeader = request.headers.get('cookie') || '';
    const pendingCookie = extractCookieValue(cookieHeader, PENDING_OTP_COOKIE);
    const pendingPayload = pendingCookie ? await verifyPendingOtpToken(pendingCookie) : null;
    if (!pendingPayload || pendingPayload.email.toLowerCase() !== cleanEmail) {
      return NextResponse.json(
        { error: 'Please sign in with your email and password before requesting an OTP resend.' },
        { status: 401 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: 'User not found or inactive' }, { status: 404 });
    }

    if (user.isBlocked) {
      return NextResponse.json(
        { error: 'Account is blocked by Admin. Contact shop owner.' },
        { status: 403 }
      );
    }

    // Check server-enforced cooldown
    const currentStatus = await getActiveOtpSessionStatus(cleanEmail);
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

    const isYantrashriMaster = isMasterAdminEmail(cleanEmail);
    const dbRoleLower = normalizeRoleLower(user.role);
    const requestedRoleLower = normalizeRoleLower(
      pendingPayload.role || currentStatus.activeRole || role || (isCashierRole(dbRoleLower) ? 'cashier' : 'admin')
    );
    const targetRole: 'ADMIN' | 'CASHIER' = isYantrashriMaster
      ? (requestedRoleLower === 'cashier' ? 'CASHIER' : 'ADMIN')
      : (requestedRoleLower === 'cashier' && isAdminOrOwnerRole(dbRoleLower))
      ? 'CASHIER'
      : (isCashierRole(dbRoleLower) ? 'CASHIER' : 'ADMIN');

    const activeSession = await createOrUpdateActiveOtpSession(
      cleanEmail,
      targetRole,
      otpResult.internalOtp,
      60
    );

    return NextResponse.json({
      success: true,
      message: 'New OTP sent to your email.',
      serverNow: activeSession.serverNow,
      expiresAt: activeSession.expiresAt,
      resendAvailableAt: activeSession.resendAvailableAt,
      activeRole: activeSession.activeRole,
      expiresInSeconds: activeSession.expiresInSeconds,
      resendInSeconds: activeSession.resendInSeconds,
      attemptCount: otpResult.attemptCount,
      cooldownUntil: otpResult.cooldownUntil,
      cooldownSeconds: otpResult.cooldownSeconds,
      cooldownType: otpResult.cooldownType,
    });
  } catch (error: any) {
    console.error('Resend OTP error:', error);
    return apiErrorResponse(error, 'Internal server error');
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const email = searchParams.get('email');
    if (!email) {
      return NextResponse.json({ error: 'Email parameter required' }, { status: 400 });
    }
    const status = await getActiveOtpSessionStatus(email);
    return NextResponse.json(status);
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
