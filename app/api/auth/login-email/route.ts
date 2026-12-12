import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { createAndSendOtp } from '@/lib/auth/otp';
import { createOrUpdateActiveOtpSession } from '@/lib/auth/active-otp-session';
import { signToken, signPendingOtpToken, PENDING_OTP_COOKIE } from '@/lib/auth/jwt';
import { COOKIE_NAME } from '@/lib/auth/session';
import { logAudit } from '@/lib/auth/audit';
import { ensureSystemUsersBootstrap, isMasterAdminEmail } from '@/lib/auth/bootstrap';
import { isAdminOrOwnerRole, isCashierRole, normalizeRoleLower } from '@/lib/auth/roles';
import { normalizeIndianMobile } from '@/lib/validation/onboarding';
import { checkRateLimit, resetRateLimit, getClientIp } from '@/lib/security/rate-limiter';

export async function POST(request: Request) {
  try {
    await ensureSystemUsersBootstrap();

    const body = await request.json();
    const { email, identifier, phone, password, pin, role } = body;

    const rawIdentifier = String(email || identifier || phone || '').trim();
    const secretInput = String(password ?? pin ?? '');

    if (!rawIdentifier || !secretInput) {
      return NextResponse.json({ error: 'Email/mobile and password/PIN are required' }, { status: 400 });
    }

    const cleanIdentifier = rawIdentifier.toLowerCase();
    const clientIp = getClientIp(request);
    const rateCheck = checkRateLimit('login-email', `${clientIp}_${cleanIdentifier}`, 10, 60);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: `Too many login attempts. Please wait ${rateCheck.retryAfterSeconds}s and try again.` },
        { status: 429 }
      );
    }

    let user = await prisma.user.findUnique({
      where: { email: cleanIdentifier },
    });

    if (!user) {
      user = await prisma.user.findFirst({
        where: { email: { equals: cleanIdentifier, mode: 'insensitive' } },
      });
    }

    // Allow Cashier / PIN login via 10-digit mobile number if an email wasn't entered
    if (!user && !rawIdentifier.includes('@')) {
      const cleanPhone = normalizeIndianMobile(rawIdentifier);
      if (cleanPhone.length >= 10) {
        const phoneCandidates = await prisma.user.findMany({
          where: {
            isActive: true,
            phone: { not: null },
          },
        });
        const matchingByPhone = phoneCandidates.filter(
          (candidate) => normalizeIndianMobile(candidate.phone || '') === cleanPhone
        );
        user =
          matchingByPhone.find((candidate) => bcrypt.compareSync(secretInput, candidate.passwordHash)) ||
          matchingByPhone[0] ||
          null;
      }
    }

    if (!user || !user.isActive) {
      return NextResponse.json({ error: 'Invalid credentials or user is deactivated' }, { status: 401 });
    }

    if (user.isBlocked) {
      return NextResponse.json(
        { error: 'Account is blocked by Admin. Contact shop owner.' },
        { status: 403 }
      );
    }

    const isValidPassword = bcrypt.compareSync(secretInput, user.passwordHash);
    if (!isValidPassword) {
      return NextResponse.json({ error: 'Invalid password or PIN' }, { status: 401 });
    }

    resetRateLimit('login-email', `${clientIp}_${cleanIdentifier}`);

    const isYantrashriMaster = isMasterAdminEmail(user.email);
    const dbRoleLower = normalizeRoleLower(user.role);
    const rawRequestedRole = role ?? body.rolePreset;
    const hasExplicitRequestedRole =
      rawRequestedRole !== undefined && rawRequestedRole !== null && String(rawRequestedRole).trim() !== '';
    const requestedRoleLower = hasExplicitRequestedRole
      ? normalizeRoleLower(String(rawRequestedRole))
      : isYantrashriMaster
      ? 'admin'
      : dbRoleLower;
    const isHttps = request.url.startsWith('https://') || request.headers.get('x-forwarded-proto') === 'https';

    // 1. Dual-Role Handling for Yantrashri Common Account
    // Always requires 2FA OTP verification for both Admin and Counter logins
    if (isYantrashriMaster) {
      const targetRole: 'ADMIN' | 'CASHIER' = requestedRoleLower === 'cashier' ? 'CASHIER' : 'ADMIN';

      const otpResult = await createAndSendOtp(user.email, 'LOGIN');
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

      const activeSession = await createOrUpdateActiveOtpSession(
        user.email,
        targetRole,
        otpResult.internalOtp,
        60
      );

      const pendingToken = await signPendingOtpToken({ email: user.email, role: targetRole });
      const res = NextResponse.json({
        requiresOtp: true,
        email: user.email,
        message: otpResult.message,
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
    }

    // 2. Standard Admin/Owner Accounts (Requires 2FA OTP)
    if (isAdminOrOwnerRole(dbRoleLower)) {
      const targetRole: 'ADMIN' | 'CASHIER' = requestedRoleLower === 'cashier' ? 'CASHIER' : 'ADMIN';

      const otpResult = await createAndSendOtp(user.email, 'LOGIN');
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

      const activeSession = await createOrUpdateActiveOtpSession(
        user.email,
        targetRole,
        otpResult.internalOtp,
        60
      );

      const pendingToken = await signPendingOtpToken({ email: user.email, role: targetRole });
      const res = NextResponse.json({
        requiresOtp: true,
        email: user.email,
        message: otpResult.message,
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
    }

    // 3. Cashier Role Enforcement (case-insensitive via .toLowerCase())
    if (isCashierRole(dbRoleLower) && isAdminOrOwnerRole(requestedRoleLower)) {
      return NextResponse.json(
        {
          error: 'This account has Cashier permissions only. Please select Cashier role.',
          code: 'CASHIER_ROLE_REQUIRED',
        },
        { status: 403 }
      );
    }

    // Cashier direct password/PIN login without Admin-only 2FA OTP
    const token = await signToken({
      userId: user.id,
      name: user.name,
      email: user.email,
      role: 'CASHIER',
      phone: user.phone,
    });

    await logAudit({
      action: 'LOGIN',
      entityType: 'AUTH',
      performedByUserId: user.id,
      performedByRole: 'CASHIER',
      performedByName: user.name,
      newValue: 'Successful Direct Login as Cashier',
    });

    const response = NextResponse.json({
      success: true,
      redirectTo: '/pos',
      user: { id: user.id, name: user.name, email: user.email, role: 'CASHIER' },
    });

    response.cookies.set({
      name: COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      maxAge: 8 * 60 * 60, // 8 hours
      path: '/',
    });

    return response;
  } catch (error: any) {
    console.error('Login error:', error);
    return apiErrorResponse(error, 'Internal server error');
  }
}
