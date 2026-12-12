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
    const transfers = await prisma.stockTransfer.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const godowns = await prisma.godown.findMany();
    return NextResponse.json({ transfers, godowns });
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
    const { productId, fromGodownId, toGodownId, quantity, notes } = body;

    const qty = Number(quantity);
    if (!productId || !fromGodownId || !toGodownId || isNaN(qty) || qty <= 0) {
      return NextResponse.json({ error: 'Please select valid product, godowns, and quantity' }, { status: 400 });
    }

    if (fromGodownId === toGodownId) {
      return NextResponse.json({ error: 'Source and destination godowns cannot be identical' }, { status: 400 });
    }

    const product = await prisma.product.findUnique({ where: { id: productId } });
    const fromGodown = await prisma.godown.findUnique({ where: { id: fromGodownId } });
    const toGodown = await prisma.godown.findUnique({ where: { id: toGodownId } });

    if (!product || !fromGodown || !toGodown) {
      return NextResponse.json({ error: 'Product or godown not found' }, { status: 404 });
    }

    if (qty > product.currentStock) {
      return NextResponse.json(
        {
          error: `Transfer quantity (${qty}) exceeds available stock (${product.currentStock}) of ${product.name}`,
          currentStock: product.currentStock,
        },
        { status: 400 }
      );
    }

    await prisma.$transaction(async (tx) => {
      // Record transfer
      await tx.stockTransfer.create({
        data: {
          productId,
          productName: product.name,
          fromGodownName: fromGodown.name,
          toGodownName: toGodown.name,
          quantity: qty,
          notes: notes || null,
          createdByName: session?.name || 'Admin',
        },
      });

      // Update product default location if moved
      await tx.product.update({
        where: { id: productId },
        data: { godownId: toGodownId },
      });
    });

    await logAudit({
      action: 'STOCK_TRANSFER',
      entityType: 'PRODUCT',
      entityId: productId,
      performedByUserId: session?.userId,
      performedByRole: session?.role,
      performedByName: session?.name,
      newValue: `Transferred ${qty} of ${product.name} from ${fromGodown.name} to ${toGodown.name}`,
    });

    return NextResponse.json({ success: true, message: 'Stock transferred successfully' });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
