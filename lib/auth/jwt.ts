import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { normalizeCanonicalRole, normalizeRoleLower } from './roles';

const secret = process.env.JWT_SECRET || 'yantrashri_pos_billing_super_secret_jwt_key_2026_at_least_32_bytes!';

if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET environment variable is required in production');
}

const JWT_SECRET = new TextEncoder().encode(secret);

export const COOKIE_NAME = 'yantrashri_pos_token';
export const PENDING_OTP_COOKIE = 'yantrashri_otp_pending';
export const TOKEN_EXPIRY = '8h';

export interface SessionPayload {
  userId: string;
  name: string;
  email: string;
  role: 'OWNER' | 'ADMIN' | 'CASHIER';
  phone?: string | null;
}

export interface PendingOtpPayload {
  email: string;
  role: 'ADMIN' | 'CASHIER';
}

export async function signPendingOtpToken(payload: PendingOtpPayload): Promise<string> {
  return await new SignJWT({ ...payload, purpose: 'OTP_PENDING' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(JWT_SECRET);
}

export async function verifyPendingOtpToken(token: string): Promise<PendingOtpPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    if ((payload as any).purpose !== 'OTP_PENDING' || typeof payload.email !== 'string') {
      return null;
    }
    return {
      email: payload.email,
      role: normalizeRoleLower(payload.role as string) === 'cashier' ? 'CASHIER' : 'ADMIN',
    };
  } catch {
    return null;
  }
}

// 1. Sign a new JWS/JWT token
export async function signToken(payload: SessionPayload): Promise<string> {
  return await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(TOKEN_EXPIRY)
    .sign(JWT_SECRET);
}

// 2. Verify a JWS/JWT token string
export async function verifyToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    const typed = payload as unknown as SessionPayload;
    return {
      ...typed,
      role: normalizeCanonicalRole(typed.role),
    };
  } catch {
    return null;
  }
}

// 3. Read & verify the current session from Next.js 16 async cookies (Server Components / Route Handlers)
export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return await verifyToken(token);
}

// 4. Set the HttpOnly session cookie on login
export async function setSessionCookie(token: string, isHttps?: boolean): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttps ?? (process.env.NODE_ENV === 'production'),
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 8, // 8 hours (matches TOKEN_EXPIRY)
  });
}

// 5. Clear the session cookie on logout
export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}
