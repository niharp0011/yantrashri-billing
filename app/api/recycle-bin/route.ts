import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { getSession } from '@/lib/auth/session';
import { isAdminOrOwnerRole } from '@/lib/auth/roles';
import {
  getRecycleBinRecords,
  restoreEntity,
  permanentDeleteEntity,
  purgeExpiredRecycleBinItems,
  RecycleEntityType,
} from '@/lib/recycle-bin';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    if (!isAdminOrOwnerRole(session.role)) {
      return NextResponse.json({ error: 'Permission denied: Only Administrators can access Recycle Bin' }, { status: 403 });
    }

    const items = await getRecycleBinRecords();
    return NextResponse.json({ success: true, items, count: items.length });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    if (!isAdminOrOwnerRole(session.role)) {
      return NextResponse.json({ error: 'Permission denied: Only Administrators can manage Recycle Bin' }, { status: 403 });
    }

    const body = await request.json();
    const { action, entityType, id } = body;

    if (action === 'RESTORE') {
      if (!entityType || !id) {
        return NextResponse.json({ error: 'entityType and id are required to restore' }, { status: 400 });
      }
      const res = await restoreEntity(entityType as RecycleEntityType, id, session);
      return NextResponse.json({ success: true, message: `Successfully restored ${res.identifier}`, record: res });
    }

    if (action === 'PERMANENT_DELETE') {
      if (!entityType || !id) {
        return NextResponse.json({ error: 'entityType and id are required for permanent deletion' }, { status: 400 });
      }
      const res = await permanentDeleteEntity(entityType as RecycleEntityType, id, session);
      return NextResponse.json({ success: true, message: 'Record permanently deleted', record: res });
    }

    if (action === 'PURGE_EXPIRED') {
      const purged = await purgeExpiredRecycleBinItems();
      return NextResponse.json({ success: true, purgedCount: purged, message: `Purged ${purged} expired records` });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
