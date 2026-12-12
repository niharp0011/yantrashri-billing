import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';

export interface ActiveOtpStatusResponse {
  hasActiveOtp: boolean;
  serverNow: string;
  expiresAt: string | null;
  resendAvailableAt: string | null;
  activeRole: 'ADMIN' | 'CASHIER' | string | null;
  email: string | null;
  expiresInSeconds: number;
  resendInSeconds: number;
}

/**
 * Creates or updates the server-authoritative active OTP session.
 */
export async function createOrUpdateActiveOtpSession(
  email: string,
  role: 'ADMIN' | 'CASHIER' = 'ADMIN',
  otp: string,
  resendCooldownSeconds = 60
): Promise<{
  session: any;
  serverNow: string;
  expiresAt: string;
  resendAvailableAt: string;
  activeRole: string;
  expiresInSeconds: number;
  resendInSeconds: number;
}> {
  const cleanEmail = email.toLowerCase().trim();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 300 * 1000); // 5 minutes strictly (300 seconds)
  const resendAvailableAt = new Date(now.getTime() + resendCooldownSeconds * 1000);
  const otpHash = bcrypt.hashSync(otp, 10);

  const session = await prisma.activeOtpSession.upsert({
    where: { email: cleanEmail },
    create: {
      email: cleanEmail,
      role: role.toUpperCase(),
      otpHash,
      tokenPlain: null, // Zero plaintext OTP storage
      attempts: 0,
      maxAttempts: 5,
      resendAvailableAt,
      expiresAt,
      createdAt: now,
    },
    update: {
      role: role.toUpperCase(),
      otpHash,
      tokenPlain: null, // Zero plaintext OTP storage
      attempts: 0,
      resendAvailableAt,
      expiresAt,
      updatedAt: now,
    },
  });

  return {
    session,
    serverNow: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    resendAvailableAt: resendAvailableAt.toISOString(),
    activeRole: session.role,
    expiresInSeconds: 300,
    resendInSeconds: resendCooldownSeconds,
  };
}

/**
 * Reads server-authoritative active OTP session status for hydrations across page reloads.
 */
export async function getActiveOtpSessionStatus(
  email?: string | null,
  role?: string | null
): Promise<ActiveOtpStatusResponse> {
  const now = new Date();
  let session = null;

  if (email && email.trim()) {
    session = await prisma.activeOtpSession.findUnique({
      where: { email: email.toLowerCase().trim() },
    });
  } else {
    // Find latest active unexpired session
    session = await prisma.activeOtpSession.findFirst({
      where: {
        expiresAt: { gt: now },
        ...(role ? { role: role.toUpperCase() } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  if (session) {
    if (session.expiresAt > now) {
      const expiresInSeconds = Math.max(0, Math.ceil((session.expiresAt.getTime() - now.getTime()) / 1000));
      const resendInSeconds = Math.max(0, Math.ceil((session.resendAvailableAt.getTime() - now.getTime()) / 1000));

      return {
        hasActiveOtp: true,
        serverNow: now.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
        resendAvailableAt: session.resendAvailableAt.toISOString(),
        activeRole: session.role,
        email: session.email,
        expiresInSeconds,
        resendInSeconds,
      };
    } else {
      // Clean up expired session
      try {
        await prisma.activeOtpSession.delete({ where: { id: session.id } });
      } catch {}
    }
  }

  return {
    hasActiveOtp: false,
    serverNow: now.toISOString(),
    expiresAt: null,
    resendAvailableAt: null,
    activeRole: null,
    email: null,
    expiresInSeconds: 0,
    resendInSeconds: 0,
  };
}

/**
 * Validates OTP against active session strictly enforcing expiration and attempts on server.
 */
export async function verifyActiveOtpSession(
  email: string,
  otp: string,
  role?: string | null
): Promise<{
  success: boolean;
  error?: string;
  activeRole?: string;
  isExpired?: boolean;
}> {
  const cleanEmail = email.toLowerCase().trim();
  const cleanOtp = otp.toString().trim();
  const now = new Date();

  const session = await prisma.activeOtpSession.findUnique({
    where: { email: cleanEmail },
  });

  if (!session) {
    return {
      success: false,
      error: 'No active OTP verification session found. Please request a new OTP.',
    };
  }

  // 1. Strict Server Expiration Check
  if (now > session.expiresAt) {
    try {
      await prisma.activeOtpSession.delete({ where: { id: session.id } });
    } catch {}
    return {
      success: false,
      error: 'OTP code has expired. Please request a new verification code.',
      isExpired: true,
    };
  }

  // 2. Max attempts check
  if (session.attempts >= session.maxAttempts) {
    try {
      await prisma.activeOtpSession.delete({ where: { id: session.id } });
    } catch {}
    return {
      success: false,
      error: 'Maximum verification attempts exceeded. Please request a new OTP.',
    };
  }

  // 3. Match comparison (bcrypt hash or fallback plaintext)
  let isMatch = false;
  try {
    isMatch = bcrypt.compareSync(cleanOtp, session.otpHash);
  } catch {}
  if (!isMatch && session.tokenPlain && session.tokenPlain === cleanOtp) {
    isMatch = true;
  }

  if (!isMatch) {
    const updatedAttempts = session.attempts + 1;
    if (updatedAttempts >= session.maxAttempts) {
      await prisma.activeOtpSession.delete({ where: { id: session.id } });
      return {
        success: false,
        error: 'Too many incorrect attempts. OTP invalidated. Please request a new code.',
      };
    } else {
      await prisma.activeOtpSession.update({
        where: { id: session.id },
        data: { attempts: updatedAttempts },
      });
      return {
        success: false,
        error: `Incorrect verification code. ${session.maxAttempts - updatedAttempts} attempt(s) remaining.`,
      };
    }
  }

  // 4. Verification Succeeded -> Purge active session
  await prisma.activeOtpSession.delete({ where: { id: session.id } });

  return {
    success: true,
    activeRole: session.role,
  };
}

/**
 * Clears active OTP session on cancellation / logout / switch back to password.
 */
export async function clearActiveOtpSession(email?: string): Promise<void> {
  try {
    if (email) {
      await prisma.activeOtpSession.deleteMany({
        where: { email: email.toLowerCase().trim() },
      });
    } else {
      const now = new Date();
      await prisma.activeOtpSession.deleteMany({
        where: { expiresAt: { lte: now } },
      });
    }
  } catch {}
}
