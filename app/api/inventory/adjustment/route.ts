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
    const adjustments = await prisma.stockAdjustment.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return NextResponse.json({ adjustments });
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
    const { productId, adjustmentType, quantity, reason } = body;

    const qty = Number(quantity);
    if (!productId || isNaN(qty) || qty <= 0 || !reason) {
      return NextResponse.json({ error: 'Product, valid quantity, and reason are required' }, { status: 400 });
    }

    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    const isAddition = adjustmentType === 'ADD';
    const oldStock = product.currentStock;

    if (!isAddition && qty > oldStock) {
      return NextResponse.json(
        {
          error: `Cannot reduce ${qty} items: only ${oldStock} available in current stock. Stock cannot go negative.`,
          currentStock: oldStock,
          requestedQty: qty,
        },
        { status: 400 }
      );
    }

    const newStock = isAddition ? oldStock + qty : oldStock - qty;

    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: productId },
        data: { currentStock: newStock },
      });

      await tx.stockAdjustment.create({
        data: {
          productId,
          productName: product.name,
          adjustmentType: adjustmentType || 'DAMAGE',
          quantity: qty,
          reason,
          createdByName: session?.name || 'Admin',
        },
      });
    });

    await logAudit({
      action: 'STOCK_ADJUST',
      entityType: 'PRODUCT',
      entityId: productId,
      performedByUserId: session?.userId,
      performedByRole: session?.role,
      performedByName: session?.name,
      oldValue: `Stock: ${oldStock}`,
      newValue: `Stock: ${newStock} (${adjustmentType}: ${qty} - ${reason})`,
    });

    return NextResponse.json({
      success: true,
      oldStock,
      newStock,
      message: 'Stock updated successfully',
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
