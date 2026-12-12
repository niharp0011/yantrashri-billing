import { NextResponse } from 'next/server';

export interface FormattedError {
  message: string;
  status: number;
}

const PRISMA_ERROR_MAP: Record<string, FormattedError> = {
  P1000: { message: 'Database authentication failed. Please check configuration.', status: 503 },
  P1001: { message: 'Database connection temporarily unavailable. Please try again.', status: 503 },
  P1002: { message: 'Database server timed out. Please try again.', status: 503 },
  P1008: { message: 'Database operation timed out. Please try again.', status: 503 },
  P1017: { message: 'Database connection was closed. Please retry your action.', status: 503 },
  P2000: { message: 'Input value is too long for the field. Please shorten it.', status: 400 },
  P2002: { message: 'This record or unique code/SKU already exists.', status: 400 },
  P2003: { message: 'Invalid reference selected. Please check your selection and try again.', status: 400 },
  P2025: { message: 'Record not found or may have already been removed.', status: 404 },
};

const INTERNAL_LEAK_PATTERN =
  /__TURBOPACK__|Invalid `|prisma\.|node_modules|[A-Za-z]:\\|\/Users\/|\/home\/|\.next[\\/]|SELECT\s+.+\s+FROM|INSERT\s+INTO|DELETE\s+FROM|\n\s*at\s+/i;

/**
 * Parse Prisma error codes, Zod validation errors, network/DB errors, and generic Errors
 * into clean, plain-English user messages without exposing internal stack traces or file paths.
 */
export function formatCleanError(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): FormattedError {
  if (!error) {
    return { message: fallback, status: 500 };
  }

  const errObj = error as Record<string, any>;
  const code = typeof errObj?.code === 'string' ? errObj.code : '';
  const name = typeof errObj?.name === 'string' ? errObj.name : '';
  const rawMessage =
    typeof error === 'string'
      ? error
      : typeof errObj?.message === 'string'
        ? errObj.message
        : '';

  // 1. Direct Prisma error code mapping
  if (code && PRISMA_ERROR_MAP[code]) {
    return PRISMA_ERROR_MAP[code];
  }

  // 2. Fallback Prisma message matching (in case code wasn't preserved)
  if (
    rawMessage.includes("Can't reach database server") ||
    rawMessage.includes('ECONNREFUSED') ||
    rawMessage.includes('ETIMEDOUT') ||
    rawMessage.includes('ENOTFOUND') ||
    rawMessage.includes('Query refused')
  ) {
    return {
      message: 'Database connection temporarily unavailable. Please try again.',
      status: 503,
    };
  }
  if (rawMessage.includes('Unique constraint failed')) {
    return { message: 'This record or unique identifier already exists.', status: 400 };
  }
  if (rawMessage.includes('Foreign key constraint')) {
    return { message: 'Invalid reference selected. Please check your selection and try again.', status: 400 };
  }
  if (rawMessage.includes('Record to update not found') || rawMessage.includes('Record to delete does not exist')) {
    return { message: 'Record not found or may have already been removed.', status: 404 };
  }

  // 3. Zod validation errors
  if (name === 'ZodError' && Array.isArray(errObj?.issues) && errObj.issues.length > 0) {
    const firstIssue = errObj.issues[0];
    const pathLabel = Array.isArray(firstIssue?.path) && firstIssue.path.length > 0
      ? `${firstIssue.path.join('.')}: `
      : '';
    const msg = `${pathLabel}${firstIssue?.message || 'Invalid input provided.'}`;
    return { message: msg.slice(0, 180), status: 400 };
  }

  // 4. JSON syntax or Prisma validation errors
  if (error instanceof SyntaxError && rawMessage.toLowerCase().includes('json')) {
    return { message: 'Invalid request data format.', status: 400 };
  }
  if (name.includes('PrismaClientValidationError') || name.includes('PrismaClientInitializationError')) {
    return { message: fallback, status: 500 };
  }

  // 5. JWT / Session errors
  if (code === 'ERR_JWT_EXPIRED' || name === 'JWTExpired') {
    return { message: 'Your session has expired. Please log in again.', status: 401 };
  }

  // 6. Scrub any stack trace, file path, Turbopack symbol, or multiline internal trace
  const trimmed = rawMessage.trim();
  if (!trimmed || INTERNAL_LEAK_PATTERN.test(trimmed) || trimmed.includes('\n')) {
    return { message: fallback, status: 500 };
  }

  return {
    message: trimmed.length > 180 ? `${trimmed.slice(0, 177)}...` : trimmed,
    status: typeof errObj?.status === 'number' ? errObj.status : 500,
  };
}

/**
 * Extract only the clean, human-readable error message string.
 */
export function formatErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  return formatCleanError(error, fallback).message;
}

/**
 * Standard JSON error response helper for Next.js API Route catch blocks.
 */
export function apiErrorResponse(
  error: unknown,
  fallback = 'Request failed. Please try again.',
  statusOverride?: number
) {
  const { message, status } = formatCleanError(error, fallback);
  return NextResponse.json({ error: message }, { status: statusOverride ?? status });
}
