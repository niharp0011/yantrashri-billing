import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import {
  getActiveOtpSessionStatus,
  clearActiveOtpSession,
} from '@/lib/auth/active-otp-session';
import { getSession } from '@/lib/auth/session';
import { verifyPendingOtpToken, PENDING_OTP_COOKIE } from '@/lib/auth/jwt';

function extractCookieValue(cookieHeader: string, name: string): string | undefined {
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : undefined;
}

async function authorizeOtpStatusAccess(request: Request, requestedEmail: string | null) {
  const session = await getSession(request);
  if (session) {
    return { authorized: true, email: requestedEmail || session.email };
  }

  const cookieHeader = request.headers.get('cookie') || '';
  const pendingCookie = extractCookieValue(cookieHeader, PENDING_OTP_COOKIE);
  const pending = pendingCookie ? await verifyPendingOtpToken(pendingCookie) : null;

  if (pending && (!requestedEmail || pending.email.toLowerCase() === requestedEmail.toLowerCase().trim())) {
    return { authorized: true, email: pending.email };
  }

  return { authorized: false, email: null };
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedEmail = url.searchParams.get('email');
    const role = url.searchParams.get('role');

    const auth = await authorizeOtpStatusAccess(request, requestedEmail);
    if (!auth.authorized || !auth.email) {
      return NextResponse.json({ error: 'Unauthorized: No active OTP session for caller' }, { status: 401 });
    }

    const status = await getActiveOtpSessionStatus(auth.email, role);
    return NextResponse.json({ ...status, active: status.hasActiveOtp });
  } catch (error: any) {
    console.error('API /api/auth/otp/status GET error:', error);
    return apiErrorResponse(error, 'Internal server error');
  }
}

export async function DELETE(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedEmail = url.searchParams.get('email');

    const auth = await authorizeOtpStatusAccess(request, requestedEmail);
    if (!auth.authorized || !auth.email) {
      return NextResponse.json({ error: 'Unauthorized: Authentication or matching OTP session required' }, { status: 401 });
    }

    await clearActiveOtpSession(auth.email);
    const res = NextResponse.json({ success: true, message: 'Active OTP session cleared' });
    res.cookies.delete(PENDING_OTP_COOKIE);
    return res;
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
