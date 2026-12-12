import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { logAudit } from '@/lib/auth/audit';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    const suppliers = await prisma.supplier.findMany({
      orderBy: { name: 'asc' },
    });
    return NextResponse.json({ suppliers });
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
    const body = await request.json();
    const { name, phone, email, gstin, address, city, stateCode, openingBalance, bankDetails } = body;

    if (!name || !phone) {
      return NextResponse.json({ error: 'Supplier name and phone are required' }, { status: 400 });
    }

    const opening = Number(openingBalance) || 0;

    const supplier = await prisma.supplier.create({
      data: {
        name: name.trim(),
        phone: phone.trim(),
        email: email?.trim() || null,
        gstin: gstin?.trim() || null,
        address: address?.trim() || null,
        city: city?.trim() || null,
        stateCode: stateCode?.trim() || '24',
        openingBalance: opening,
        currentBalance: opening,
        bankDetails: bankDetails || null,
      },
    });

    if (opening !== 0) {
      await prisma.ledgerEntry.create({
        data: {
          partyType: 'SUPPLIER',
          partyId: supplier.id,
          partyName: supplier.name,
          transactionType: 'OPENING_BALANCE',
          debit: opening < 0 ? Math.abs(opening) : 0,
          credit: opening > 0 ? opening : 0,
          runningBalance: opening,
          notes: 'Initial Supplier Balance',
        },
      });
    }

    await logAudit({
      action: 'ADD_SUPPLIER',
      entityType: 'SUPPLIER',
      entityId: supplier.id,
      performedByUserId: session?.userId,
      performedByRole: session?.role,
      performedByName: session?.name,
      newValue: `Added supplier ${supplier.name} (Phone: ${supplier.phone})`,
    });

    return NextResponse.json({ success: true, supplier });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
