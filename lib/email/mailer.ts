import nodemailer from 'nodemailer';
import type { SendMailOptions, Transporter } from 'nodemailer';

let cachedTransporter: Transporter | null = null;

/**
 * Returns true if SMTP credentials (user and password) are configured in environment.
 */
export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

/**
 * Creates or returns a configured nodemailer transporter with explicit production timeouts.
 * Timeouts:
 *  - connectionTimeout: 15000ms (15s)
 *  - greetingTimeout: 15000ms (15s)
 *  - socketTimeout: 20000ms (20s)
 */
export function getMailTransporter(): Transporter | null {
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  if (!smtpUser || !smtpPass) {
    return null;
  }

  const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
  const smtpPort = parseInt(process.env.SMTP_PORT || '465', 10);
  const smtpSecure = process.env.SMTP_SECURE !== 'false';
  const isGmail = smtpHost.includes('gmail') || process.env.SMTP_SERVICE === 'gmail';

  const transportOptions: any = isGmail
    ? {
        service: 'gmail',
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
        connectionTimeout: 15000,
        greetingTimeout: 15000,
        socketTimeout: 20000,
      }
    : {
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
        connectionTimeout: 15000,
        greetingTimeout: 15000,
        socketTimeout: 20000,
      };

  cachedTransporter = nodemailer.createTransport(transportOptions);
  return cachedTransporter;
}

/**
 * Sends an email using nodemailer with explicit timeouts and a 1-retry mechanism.
 * If the first attempt fails due to connection/DNS/TLS/socket errors, it waits 1000ms and retries once.
 */
export async function sendMailWithRetry(mailOptions: SendMailOptions): Promise<any> {
  const transporter = getMailTransporter();
  if (!transporter) {
    throw new Error('SMTP credentials not configured (SMTP_USER / SMTP_PASS missing).');
  }

  try {
    const info = await transporter.sendMail(mailOptions);
    return info;
  } catch (firstErr: any) {
    console.warn(`[SMTP Warning] First email attempt failed (${firstErr.message}). Retrying in 1000ms...`);

    // Wait 1000ms before retrying to allow transient network/DNS/TLS state to settle
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // Force recreate transporter on retry to establish a fresh socket connection
    const freshTransporter = getMailTransporter() || transporter;
    try {
      const retryInfo = await freshTransporter.sendMail(mailOptions);
      console.log('[SMTP Success] Email sent successfully on second attempt.');
      return retryInfo;
    } catch (retryErr: any) {
      console.error('[SMTP Error] Second email attempt also failed:', retryErr.message);
      throw retryErr;
    }
  }
}
