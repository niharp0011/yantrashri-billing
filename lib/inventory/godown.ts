import { prisma } from '@/lib/prisma';
import { formatCleanError } from '@/lib/error-formatter';

/**
 * Normalize an incoming godownId and verify that it references an active Godown row.
 * - Empty string, "none", "null", undefined, or null -> explicitly returns null.
 * - Non-empty string -> verifies existence in Prisma; if stale/missing, falls back
 *   to the active default godown or null instead of throwing P2003 foreign key errors.
 */
export async function resolveValidGodownId(rawGodownId: unknown): Promise<string | null> {
  if (typeof rawGodownId !== 'string') {
    return null;
  }

  const trimmed = rawGodownId.trim();
  if (!trimmed || trimmed.toLowerCase() === 'none' || trimmed.toLowerCase() === 'null') {
    return null;
  }

  const existing = await prisma.godown.findUnique({
    where: { id: trimmed },
    select: { id: true, isDeleted: true },
  });

  if (existing && !existing.isDeleted) {
    return existing.id;
  }

  const defaultGodown = await prisma.godown.findFirst({
    where: { isDeleted: false, isActive: true },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    select: { id: true },
  });

  return defaultGodown ? defaultGodown.id : null;
}

/**
 * Convert Prisma/database errors into safe, user-friendly API error responses
 * via the central error formatter.
 */
export function formatProductApiError(error: any, fallback = 'Failed to save product'): { message: string; status: number } {
  return formatCleanError(error, fallback);
}
