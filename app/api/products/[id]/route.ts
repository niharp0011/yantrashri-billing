import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { isAdminOrOwnerRole } from '@/lib/auth/roles';
import { logAudit } from '@/lib/auth/audit';
import { softDeleteEntity } from '@/lib/recycle-bin';
import { resolveValidGodownId, formatProductApiError } from '@/lib/inventory/godown';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    const { id } = await params;
    const product = await prisma.product.findUnique({
      where: { id },
      include: { godown: true },
    });

    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    return NextResponse.json({ product });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    const { id } = await params;
    const body = await request.json();

    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    const numericChecks = [
      body.purchaseRate !== undefined ? Number(body.purchaseRate) : 0,
      body.sellingPrice !== undefined ? Number(body.sellingPrice) : 0,
      body.mrp !== undefined ? Number(body.mrp) : 0,
      body.wholesalePrice !== undefined ? Number(body.wholesalePrice) : 0,
      body.gstRate !== undefined ? Number(body.gstRate) : 0,
      body.currentStock !== undefined ? Number(body.currentStock) : 0,
      body.minStockAlert !== undefined ? Number(body.minStockAlert) : 0,
    ];
    if (numericChecks.some((n) => isNaN(n) || n < 0) || (body.gstRate !== undefined && Number(body.gstRate) > 100)) {
      return NextResponse.json(
        { error: 'Product prices, stock, and GST rate cannot be negative (GST max 100%)' },
        { status: 400 }
      );
    }

    const validGodownId =
      body.godownId !== undefined
        ? await resolveValidGodownId(body.godownId)
        : existing.godownId
          ? await resolveValidGodownId(existing.godownId)
          : null;

    const updated = await prisma.product.update({
      where: { id },
      data: {
        name: body.name !== undefined ? body.name.trim() : existing.name,
        nameHi: body.nameHi !== undefined ? body.nameHi?.trim() || null : existing.nameHi,
        nameGu: body.nameGu !== undefined ? body.nameGu?.trim() || null : existing.nameGu,
        sku: body.sku !== undefined ? body.sku.trim() : existing.sku,
        barcode: body.barcode !== undefined ? body.barcode?.trim() || existing.sku : existing.barcode,
        category: body.category !== undefined ? body.category : existing.category,
        unit: body.unit !== undefined ? body.unit : existing.unit,
        hsnCode: body.hsnCode !== undefined ? body.hsnCode : existing.hsnCode,
        purchaseRate: body.purchaseRate !== undefined ? Number(body.purchaseRate) : existing.purchaseRate,
        sellingPrice: body.sellingPrice !== undefined ? Number(body.sellingPrice) : existing.sellingPrice,
        mrp: body.mrp !== undefined ? Number(body.mrp) : existing.mrp,
        wholesalePrice: body.wholesalePrice !== undefined ? Number(body.wholesalePrice) : existing.wholesalePrice,
        gstRate: body.gstRate !== undefined ? Number(body.gstRate) : existing.gstRate,
        currentStock: body.currentStock !== undefined ? Number(body.currentStock) : existing.currentStock,
        minStockAlert: body.minStockAlert !== undefined ? Number(body.minStockAlert) : existing.minStockAlert,
        batchNo: body.batchNo !== undefined ? body.batchNo || null : existing.batchNo,
        expiryDate: body.expiryDate !== undefined ? (body.expiryDate ? new Date(body.expiryDate) : null) : existing.expiryDate,
        godownId: validGodownId,
      },
    });

    await logAudit({
      action: 'EDIT_PRODUCT',
      entityType: 'PRODUCT',
      entityId: id,
      performedByUserId: session?.userId,
      performedByRole: session?.role,
      performedByName: session?.name,
      oldValue: `Price: ₹${existing.sellingPrice}, Stock: ${existing.currentStock}`,
      newValue: `Price: ₹${updated.sellingPrice}, Stock: ${updated.currentStock}`,
    });

    return NextResponse.json({ success: true, product: updated });
  } catch (error: any) {
    const formatted = formatProductApiError(error, 'Failed to update product');
    return NextResponse.json({ error: formatted.message }, { status: formatted.status });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    if (!isAdminOrOwnerRole(session.role)) {
      return NextResponse.json({ error: 'Permission denied: Only Owner/Admin can delete products' }, { status: 403 });
    }

    const { id } = await params;
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    await softDeleteEntity('PRODUCT', id, session);
    return NextResponse.json({ success: true, message: 'Product moved to 15-day Recycle Bin' });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
