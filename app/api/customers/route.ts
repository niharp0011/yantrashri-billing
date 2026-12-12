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

    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search');

    const where: any = { isDeleted: false };
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { phone: { contains: search } },
        { gstin: { contains: search } },
        { email: { contains: search } },
      ];
    }

    const customers = await prisma.customer.findMany({
      where,
      orderBy: { name: 'asc' },
    });

    return NextResponse.json({ customers });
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
    const { name, phone, email, gstin, address, city, stateCode, creditLimit, openingBalance } = body;

    if (!name || !phone) {
      return NextResponse.json({ error: 'Customer name and phone number are required' }, { status: 400 });
    }

    const opening = Number(openingBalance) || 0;

    const customer = await prisma.customer.create({
      data: {
        name: name.trim(),
        phone: phone.trim(),
        email: email?.trim() || null,
        gstin: gstin?.trim() || null,
        address: address?.trim() || null,
        city: city?.trim() || null,
        stateCode: stateCode?.trim() || '24',
        creditLimit: Number(creditLimit) || 50000,
        openingBalance: opening,
        currentBalance: opening,
      },
    });

    if (opening !== 0) {
      await prisma.ledgerEntry.create({
        data: {
          partyType: 'CUSTOMER',
          partyId: customer.id,
          partyName: customer.name,
          transactionType: 'OPENING_BALANCE',
          debit: opening > 0 ? opening : 0,
          credit: opening < 0 ? Math.abs(opening) : 0,
          runningBalance: opening,
          notes: 'Initial Opening Balance',
        },
      });
    }

    await logAudit({
      action: 'ADD_CUSTOMER',
      entityType: 'CUSTOMER',
      entityId: customer.id,
      performedByUserId: session?.userId,
      performedByRole: session?.role,
      performedByName: session?.name,
      newValue: `Added customer ${customer.name} (Phone: ${customer.phone}, Balance: ₹${customer.currentBalance})`,
    });

    return NextResponse.json({ success: true, customer });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
