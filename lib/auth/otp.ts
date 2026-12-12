import nodemailer from 'nodemailer';
import { sendMailWithRetry, isSmtpConfigured } from '@/lib/email/mailer';
import { prisma } from '@/lib/prisma';
import crypto from 'crypto';

export function generate6DigitOtp(): string {
  return crypto.randomInt(100000, 999999).toString();
}

export function formatSecondsToMmSs(totalSeconds: number): string {
  if (totalSeconds <= 0) return '00:00';
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export interface OtpStatusResult {
  hasActiveOtp: boolean;
  expiresAt: string | null;
  expiresInSeconds: number;
  attemptCount: number;
  cooldownActive: boolean;
  cooldownType: '5_MIN' | '15_MIN' | '24_HOUR' | null;
  cooldownUntil: string | null;
  cooldownSeconds: number;
  isLocked24h: boolean;
}

/**
 * Inspect active OTP lifecycle & cooldown state for an email
 */
export async function getOtpStatus(email: string, type = 'LOGIN'): Promise<OtpStatusResult> {
  const cleanEmail = email.toLowerCase().trim();
  const now = new Date();

  const [lifecycle, latestToken] = await Promise.all([
    prisma.otpLifecycle.findUnique({ where: { email: cleanEmail } }),
    prisma.otpToken.findFirst({
      where: { email: cleanEmail, type, used: false },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  let cooldownActive = false;
  let cooldownSeconds = 0;
  let cooldownUntilStr: string | null = null;
  let cooldownType: '5_MIN' | '15_MIN' | '24_HOUR' | null = null;
  let isLocked24h = false;

  if (lifecycle?.cooldownUntil && lifecycle.cooldownUntil > now) {
    cooldownActive = true;
    cooldownSeconds = Math.ceil((lifecycle.cooldownUntil.getTime() - now.getTime()) / 1000);
    cooldownUntilStr = lifecycle.cooldownUntil.toISOString();
    cooldownType = (lifecycle.cooldownType as any) || '5_MIN';
    isLocked24h = cooldownType === '24_HOUR';
  }

  let hasActiveOtp = false;
  let expiresInSeconds = 0;
  let expiresAtStr: string | null = null;

  if (latestToken && latestToken.expiresAt > now) {
    hasActiveOtp = true;
    expiresInSeconds = Math.ceil((latestToken.expiresAt.getTime() - now.getTime()) / 1000);
    expiresAtStr = latestToken.expiresAt.toISOString();
  }

  return {
    hasActiveOtp,
    expiresAt: expiresAtStr,
    expiresInSeconds,
    attemptCount: lifecycle?.attemptCount || 0,
    cooldownActive,
    cooldownType,
    cooldownUntil: cooldownUntilStr,
    cooldownSeconds,
    isLocked24h,
  };
}

/**
 * Generate and send 6-digit OTP with strict 3-minute expiry and progressive cooldowns
 */
export async function createAndSendOtp(
  email: string,
  type = 'LOGIN'
): Promise<{
  success: boolean;
  message: string;
  error?: string;
  internalOtp?: string;
  devOtp?: string;
  expiresAt?: string;
  expiresInSeconds?: number;
  attemptCount?: number;
  cooldownUntil?: string | null;
  cooldownSeconds?: number;
  cooldownType?: string | null;
  isLocked24h?: boolean;
}> {
  const cleanEmail = email.toLowerCase().trim();
  const now = new Date();

  // 1. Fetch current lifecycle state
  let lifecycle = await prisma.otpLifecycle.findUnique({ where: { email: cleanEmail } });

  // Check active cooldown or lockout
  if (lifecycle?.cooldownUntil && lifecycle.cooldownUntil > now) {
    const remainingSeconds = Math.ceil((lifecycle.cooldownUntil.getTime() - now.getTime()) / 1000);
    const mmss = formatSecondsToMmSs(remainingSeconds);
    const is24h = lifecycle.cooldownType === '24_HOUR';

    const errMessage = is24h
      ? 'Too many failed/expired OTP attempts. Account OTP locked for 24 hours.'
      : lifecycle.cooldownType === '15_MIN'
      ? `Resend locked for ${mmss} (15-min security cooldown).`
      : `Resend locked for ${mmss} (5-min security cooldown).`;

    return {
      success: false,
      message: errMessage,
      error: errMessage,
      cooldownUntil: lifecycle.cooldownUntil.toISOString(),
      cooldownSeconds: remainingSeconds,
      cooldownType: lifecycle.cooldownType,
      isLocked24h: is24h,
      attemptCount: lifecycle.attemptCount,
    };
  }

  // 2. Cooldown has elapsed or no cooldown yet — check if previous attempt failed/expired
  let nextAttempt = (lifecycle?.attemptCount || 0) + 1;

  // If previous cooldown was 24_HOUR and expired, reset attempt count to 1
  if (lifecycle?.cooldownType === '24_HOUR' && lifecycle.cooldownUntil && lifecycle.cooldownUntil <= now) {
    nextAttempt = 1;
  }

  // Check if 6th OTP expired without verification before requesting 7th
  if (lifecycle?.attemptCount === 6 && !lifecycle.cooldownType) {
    const lastToken = await prisma.otpToken.findFirst({
      where: { email: cleanEmail, type, used: false },
      orderBy: { createdAt: 'desc' },
    });
    if (lastToken && lastToken.expiresAt <= now) {
      // 6th OTP expired without login -> Enforce 15-minute cooldown now!
      const cooldownUntil = new Date(Date.now() + 15 * 60 * 1000);
      await prisma.otpLifecycle.update({
        where: { email: cleanEmail },
        data: {
          cooldownUntil,
          cooldownType: '15_MIN',
        },
      });
      return {
        success: false,
        message: '6th OTP expired. Mandatory 15-minute cooldown active before next attempt.',
        error: '6th OTP expired. Mandatory 15-minute cooldown active before next attempt.',
        cooldownUntil: cooldownUntil.toISOString(),
        cooldownSeconds: 15 * 60,
        cooldownType: '15_MIN',
        attemptCount: 6,
      };
    }
  }

  // Check if 7th attempt expired without verification
  if (lifecycle && lifecycle.attemptCount >= 7 && !lifecycle.cooldownType) {
    const lastToken = await prisma.otpToken.findFirst({
      where: { email: cleanEmail, type, used: false },
      orderBy: { createdAt: 'desc' },
    });
    if (lastToken && lastToken.expiresAt <= now) {
      // 7th attempt expired without login -> Enforce 24-hour lockout!
      const cooldownUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await prisma.otpLifecycle.update({
        where: { email: cleanEmail },
        data: {
          cooldownUntil,
          cooldownType: '24_HOUR',
        },
      });
      return {
        success: false,
        message: 'Too many failed/expired OTP attempts. Please try again after 24 hours.',
        error: 'Too many failed/expired OTP attempts. Please try again after 24 hours.',
        cooldownUntil: cooldownUntil.toISOString(),
        cooldownSeconds: 24 * 60 * 60,
        cooldownType: '24_HOUR',
        isLocked24h: true,
        attemptCount: lifecycle.attemptCount,
      };
    }
  }

  // Determine next cooldown scheduled right after this OTP generation
  let nextCooldownUntil: Date | null = null;
  let nextCooldownType: string | null = null;

  // "After 5th OTP (Before 6th OTP): Enforce a mandatory 5-minute cooldown before the 6th OTP can be requested."
  if (nextAttempt === 5) {
    nextCooldownUntil = new Date(Date.now() + 5 * 60 * 1000);
    nextCooldownType = '5_MIN';
  }

  // 3. Invalidate ALL previous unused OTPs for this email immediately
  await prisma.otpToken.updateMany({
    where: { email: cleanEmail, type, used: false },
    data: { used: true },
  });

  // 4. Generate new OTP strictly valid for 5 minutes (300 seconds)
  const otp = generate6DigitOtp();
  const validitySeconds = 300; // 5 minutes (300 seconds)
  const expiresAt = new Date(Date.now() + validitySeconds * 1000);

  // Store new OTP
  await prisma.otpToken.create({
    data: {
      email: cleanEmail,
      token: otp,
      type,
      expiresAt,
    },
  });

  // Persist updated lifecycle state
  await prisma.otpLifecycle.upsert({
    where: { email: cleanEmail },
    create: {
      email: cleanEmail,
      attemptCount: nextAttempt,
      failedVerifies: 0,
      cooldownUntil: nextCooldownUntil,
      cooldownType: nextCooldownType,
      lastOtpCreatedAt: now,
    },
    update: {
      attemptCount: nextAttempt,
      failedVerifies: 0,
      cooldownUntil: nextCooldownUntil,
      cooldownType: nextCooldownType,
      lastOtpCreatedAt: now,
    },
  });

  // 5. Send Email via Nodemailer with Warm Ivory / White / Copper Bronze Design System
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
  const smtpPort = parseInt(process.env.SMTP_PORT || '465', 10);
  const smtpSecure = process.env.SMTP_SECURE !== 'false';
  const fromName = process.env.SMTP_FROM_NAME || 'Yantrashri Billing Pro';
  const emailFrom = process.env.EMAIL_FROM || `"${fromName}" <${smtpUser}>`;

  if (isSmtpConfigured()) {
    try {
      const mailOptions = {
        from: emailFrom,
        to: cleanEmail,
        subject: `Your Security Verification Code: ${otp} - Yantrashri Billing Pro`,
        html: `
          <div style="background-color: #FAF8F5; padding: 32px 16px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #222222;">
            <div style="max-width: 480px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E5DFD7; border-radius: 14px; overflow: hidden; box-shadow: 0 4px 20px rgba(34, 34, 34, 0.05);">
              
              <!-- Header Bar -->
              <div style="padding: 24px; text-align: center; border-bottom: 1px solid #E5DFD7; background-color: #FAF8F5;">
                <h1 style="margin: 0; font-size: 18px; font-weight: 700; color: #222222; letter-spacing: 0.5px;">YANTRASHRI BILLING PRO</h1>
                <p style="margin: 4px 0 0; font-size: 11px; font-weight: 600; color: #A66A35; text-transform: uppercase; letter-spacing: 1px;">Ideas Into Impact • Smart GST Billing & POS</p>
              </div>

              <!-- Main Card Body -->
              <div style="padding: 32px 24px; text-align: center;">
                <p style="margin: 0 0 16px; font-size: 14px; color: #5C5852; font-weight: 500;">
                  Your 6-Digit Verification Code:
                </p>

                <!-- OTP Code Display -->
                <div style="display: inline-block; background-color: #F5ECE2; border: 1px solid #E5DFD7; border-radius: 10px; padding: 14px 28px; margin: 0 auto;">
                  <span style="font-family: 'Courier New', Courier, monospace; font-size: 34px; font-weight: 700; letter-spacing: 8px; color: #222222;">
                    ${otp}
                  </span>
                </div>

                <!-- Strict Expiry & Warning -->
                <p style="margin: 20px 0 0; font-size: 13px; font-weight: 600; color: #805025;">
                  Valid for 5 minutes (300 seconds). Do NOT share this OTP with anyone, including staff.
                </p>

                <p style="margin: 12px 0 0; font-size: 12px; color: #8A8278; line-height: 1.5;">
                  If you did not request this verification code, please ignore this email or contact your shop administrator immediately to secure your terminal.
                </p>
              </div>

              <!-- Footer -->
              <div style="padding: 16px 24px; text-align: center; border-top: 1px solid #E5DFD7; background-color: #FAF8F5; font-size: 11px; color: #8A8278;">
                Automated security verification for Yantrashri Billing Terminal
              </div>
            </div>
          </div>
        `,
      };

      const sendResult = await sendMailWithRetry(mailOptions);
      return {
        success: true,
        message: 'OTP sent to your email.',
        expiresAt: expiresAt.toISOString(),
        expiresInSeconds: validitySeconds,
        attemptCount: nextAttempt,
        cooldownUntil: nextCooldownUntil ? nextCooldownUntil.toISOString() : null,
        cooldownSeconds: nextCooldownUntil ? Math.ceil((nextCooldownUntil.getTime() - now.getTime()) / 1000) : 0,
        cooldownType: nextCooldownType,
        internalOtp: otp,
        devOtp: process.env.NODE_ENV !== 'production' ? otp : undefined,
      };
    } catch (err: any) {
      console.error('[SMTP FAILED] Could not send OTP email:', err.message);
      // Return clear error without silently pretending it succeeded
      return {
        success: false,
        error: `Email delivery failed: ${err.message}. Please check SMTP configuration.`,
        message: 'Could not send OTP email. Please try again or check email settings.',
        devOtp: process.env.NODE_ENV !== 'production' ? otp : undefined,
      };
    }
  }

  return {
    success: true,
    message: 'OTP generated in development mode.',
    internalOtp: otp,
    devOtp: process.env.NODE_ENV !== 'production' ? otp : undefined,
    expiresAt: expiresAt.toISOString(),
    expiresInSeconds: validitySeconds,
    attemptCount: nextAttempt,
    cooldownUntil: nextCooldownUntil ? nextCooldownUntil.toISOString() : null,
    cooldownSeconds: nextCooldownUntil ? Math.ceil((nextCooldownUntil.getTime() - now.getTime()) / 1000) : 0,
    cooldownType: nextCooldownType,
  };
}

/**
 * Timing-safe string comparison to protect against side-channel timing attacks
 */
function isOtpMatch(inputOtp: string, expectedOtp: string): boolean {
  if (!inputOtp || !expectedOtp || inputOtp.length !== expectedOtp.length) {
    return false;
  }
  const a = Buffer.from(inputOtp, 'utf8');
  const b = Buffer.from(expectedOtp, 'utf8');
  return crypto.timingSafeEqual(a, b);
}

/**
 * Handle verification failure and escalate progressive cooldowns (15-min after 6th, 24-hr lockout after that)
 * Enforces maximum 5 failed verification guesses per OTP before token invalidation.
 */
export async function recordOtpFailure(cleanEmail: string): Promise<{
  cooldownUntil: string | null;
  cooldownSeconds: number;
  cooldownType: string | null;
  isLocked24h: boolean;
}> {
  const now = new Date();
  const lifecycle = await prisma.otpLifecycle.findUnique({ where: { email: cleanEmail } });

  if (!lifecycle) {
    return { cooldownUntil: null, cooldownSeconds: 0, cooldownType: null, isLocked24h: false };
  }

  const failedCount = (lifecycle.failedVerifies || 0) + 1;
  let cooldownUntil: Date | null = lifecycle.cooldownUntil;
  let cooldownType: string | null = lifecycle.cooldownType;
  let isLocked24h = false;

  // Max 5 failed guesses per OTP: invalidate token and activate security cooldown
  if (failedCount >= 5) {
    await prisma.otpToken.updateMany({
      where: { email: cleanEmail, used: false },
      data: { used: true },
    });
    // Set at least a 5-minute cooldown if none was active
    if (!cooldownUntil || cooldownUntil <= now) {
      cooldownUntil = new Date(Date.now() + 5 * 60 * 1000);
      cooldownType = '5_MIN';
    }
  }

  // After 6th OTP Fails / Expires: 15-minute cooldown
  if (lifecycle.attemptCount === 6) {
    cooldownUntil = new Date(Date.now() + 15 * 60 * 1000);
    cooldownType = '15_MIN';
  }
  // After 15-Minute Cooldown Attempt Also Fails / Expires: 24-hour lockout
  else if (lifecycle.attemptCount >= 7) {
    cooldownUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);
    cooldownType = '24_HOUR';
    isLocked24h = true;
  }

  await prisma.otpLifecycle.update({
    where: { email: cleanEmail },
    data: {
      failedVerifies: failedCount,
      cooldownUntil,
      cooldownType,
    },
  });

  return {
    cooldownUntil: cooldownUntil ? cooldownUntil.toISOString() : null,
    cooldownSeconds: cooldownUntil ? Math.ceil((cooldownUntil.getTime() - now.getTime()) / 1000) : 0,
    cooldownType,
    isLocked24h,
  };
}

/**
 * Verify OTP token with strict 3-minute expiry and state reset on success
 */
export async function verifyOtpToken(
  email: string,
  token: string,
  type = 'LOGIN'
): Promise<{
  success: boolean;
  error?: string;
  cooldownUntil?: string | null;
  cooldownSeconds?: number;
  cooldownType?: string | null;
  isLocked24h?: boolean;
}> {
  const cleanEmail = email.toLowerCase().trim();
  const cleanToken = token.trim();
  const now = new Date();

  // Find latest active OTP for this email
  const record = await prisma.otpToken.findFirst({
    where: {
      email: cleanEmail,
      type,
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!record || record.used) {
    const failure = await recordOtpFailure(cleanEmail);
    return {
      success: false,
      error: 'Invalid OTP code. Please check and try again.',
      ...failure,
    };
  }

  // Check strict 3-minute expiration
  if (record.expiresAt <= now) {
    // Invalidate expired token
    await prisma.otpToken.update({
      where: { id: record.id },
      data: { used: true },
    });
    const failure = await recordOtpFailure(cleanEmail);
    return {
      success: false,
      error: 'OTP expired. Please request a new OTP.',
      ...failure,
    };
  }

  // Constant-time check token match
  if (!isOtpMatch(cleanToken, record.token)) {
    const failure = await recordOtpFailure(cleanEmail);
    return {
      success: false,
      error: 'Invalid OTP code. Please check and try again.',
      ...failure,
    };
  }

  // Token is valid! Mark as used
  await prisma.otpToken.update({
    where: { id: record.id },
    data: { used: true },
  });

  // Reset lifecycle & cooldowns completely on successful verification
  await prisma.otpLifecycle.deleteMany({
    where: { email: cleanEmail },
  });

  return { success: true };
}
