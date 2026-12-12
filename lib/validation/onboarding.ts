import { INDIAN_STATES } from '@/lib/gst/engine';

export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const UPI_ID_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;

/**
 * Normalize an Indian phone string into a 10-digit mobile number if possible.
 */
export function normalizeIndianMobile(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export interface UserOnboardingInput {
  name?: string;
  businessName?: string;
  phone?: string;
  email?: string;
  address?: string;
  stateCode?: string;
  password?: string;
  role?: string;
  gstin?: string;
  upiId?: string;
}

export interface ValidatedUserOnboarding {
  name: string;
  businessName: string;
  phone: string;
  email: string;
  address: string;
  stateCode: string;
  stateName: string;
  password: string;
  role: 'CASHIER' | 'ADMIN';
  gstin: string | null;
  upiId: string | null;
}

export function validateUserOnboardingInput(
  raw: UserOnboardingInput
): { ok: true; data: ValidatedUserOnboarding } | { ok: false; error: string } {
  const name = String(raw.name || '').trim();
  if (name.length < 2) {
    return { ok: false, error: 'Full Name / Owner Name is required (minimum 2 characters).' };
  }

  const businessName = String(raw.businessName || '').trim();
  if (businessName.length < 2) {
    return { ok: false, error: 'Business / Shop Name is required (minimum 2 characters).' };
  }

  const cleanPhone = normalizeIndianMobile(raw.phone || '');
  if (!INDIAN_MOBILE_REGEX.test(cleanPhone)) {
    return { ok: false, error: 'A valid 10-digit Indian Mobile Number starting with 6-9 is required.' };
  }

  const email = String(raw.email || '').trim().toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    return { ok: false, error: 'A valid Email Address is required.' };
  }

  const address = String(raw.address || '').trim();
  if (address.length < 4) {
    return { ok: false, error: 'Business Address is required (minimum 4 characters).' };
  }

  const stateCode = String(raw.stateCode || '').trim().padStart(2, '0');
  const stateName = INDIAN_STATES[stateCode];
  if (!stateName) {
    return { ok: false, error: 'Valid Business State selection is required.' };
  }

  const password = String(raw.password || '');
  if (password.length < 6) {
    return { ok: false, error: 'Password / Login PIN is required (minimum 6 characters).' };
  }

  const gstinRaw = String(raw.gstin || '').trim().toUpperCase();
  if (gstinRaw && !GSTIN_REGEX.test(gstinRaw)) {
    return { ok: false, error: 'Invalid GSTIN format. Must be a valid 15-character GSTIN (e.g. 24ABCDE1234F1Z5).' };
  }

  const upiRaw = String(raw.upiId || '').trim();
  if (upiRaw && !UPI_ID_REGEX.test(upiRaw)) {
    return { ok: false, error: 'Invalid UPI ID format (expected format like name@bank).' };
  }

  const roleLower = String(raw.role || 'cashier').trim().toLowerCase();
  if (roleLower !== 'cashier' && roleLower !== 'admin') {
    return { ok: false, error: 'Invalid role specified. Must be Cashier (POS) or Administrator.' };
  }

  return {
    ok: true,
    data: {
      name,
      businessName,
      phone: cleanPhone,
      email,
      address,
      stateCode,
      stateName,
      password,
      role: roleLower === 'admin' ? 'ADMIN' : 'CASHIER',
      gstin: gstinRaw || null,
      upiId: upiRaw || null,
    },
  };
}
