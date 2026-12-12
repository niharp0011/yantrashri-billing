export type CanonicalUserRole = 'OWNER' | 'ADMIN' | 'CASHIER';

/**
 * Normalize any raw role string using `.toLowerCase()` so
 * 'CASHIER', 'Cashier', and 'cashier' behave identically.
 */
export function normalizeRoleLower(role?: string | null): string {
  return String(role ?? '').trim().toLowerCase();
}

export function isCashierRole(role?: string | null): boolean {
  return normalizeRoleLower(role) === 'cashier';
}

export function isAdminOrOwnerRole(role?: string | null): boolean {
  const normalized = normalizeRoleLower(role);
  return normalized === 'owner' || normalized === 'admin';
}

export function normalizeCanonicalRole(role?: string | null): CanonicalUserRole {
  const normalized = normalizeRoleLower(role);
  if (normalized === 'owner') return 'OWNER';
  if (normalized === 'admin') return 'ADMIN';
  return 'CASHIER';
}

/**
 * Resolve default landing route after authentication.
 * Cashiers go directly to the POS billing terminal; Owners/Admins go to Dashboard ('/').
 */
export function getPostLoginRedirectPath(role?: string | null): string {
  return isCashierRole(role) ? '/pos' : '/';
}
