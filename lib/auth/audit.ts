import { prisma } from '@/lib/prisma';

export interface AuditLogParams {
  action: string;
  entityType?: string;
  entityId?: string;
  performedByUserId?: string;
  performedByRole?: string;
  performedByName?: string;
  oldValue?: any;
  newValue?: any;
  ipAddress?: string;
  userAgent?: string;
}

export async function logAudit(params: AuditLogParams) {
  try {
    await prisma.auditLog.create({
      data: {
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        performedByUserId: params.performedByUserId,
        performedByRole: params.performedByRole || 'CASHIER',
        performedByName: params.performedByName || 'Counter Staff',
        oldValue: params.oldValue ? (typeof params.oldValue === 'string' ? params.oldValue : JSON.stringify(params.oldValue)) : null,
        newValue: params.newValue ? (typeof params.newValue === 'string' ? params.newValue : JSON.stringify(params.newValue)) : null,
        ipAddress: params.ipAddress || '127.0.0.1',
        userAgent: params.userAgent,
      },
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}
