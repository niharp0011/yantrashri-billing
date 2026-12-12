import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { logAudit } from '@/lib/auth/audit';
import { resolveValidGodownId, formatProductApiError } from '@/lib/inventory/godown';

// In-memory 5s cache for full product catalog
let cachedProductsData: { timestamp: number; data: any } | null = null;
const CACHE_TTL_MS = 5000;

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search');
    const category = searchParams.get('category');
    const filter = searchParams.get('filter'); // lowStock, expiring, deadStock
    const limitParam = searchParams.get('limit');
    const limit = limitParam ? Math.min(Math.max(parseInt(limitParam, 10), 1), 500) : undefined;

    // Fast cache return for unfiltered default catalog fetch
    if (!search && (!category || category === 'ALL') && !filter && !limit) {
      const now = Date.now();
      if (cachedProductsData && (now - cachedProductsData.timestamp) < CACHE_TTL_MS) {
        return NextResponse.json(cachedProductsData.data);
      }
    }

    const where: any = { isActive: true, isDeleted: false };

    if (search) {
      where.OR = [
        { name: { contains: search } },
        { nameHi: { contains: search } },
        { nameGu: { contains: search } },
        { sku: { contains: search } },
        { barcode: { contains: search } },
        { hsnCode: { contains: search } },
      ];
    }

    if (category && category !== 'ALL') {
      where.category = category;
    }

    if (filter === 'lowStock') {
      where.currentStock = { lte: 10 };
    }

    if (filter === 'expiring') {
      const thirtyDays = new Date();
      thirtyDays.setDate(thirtyDays.getDate() + 30);
      where.expiryDate = {
        not: null,
        lte: thirtyDays,
      };
    }

    const [products, categories] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy: { name: 'asc' },
        include: { godown: true },
        take: limit,
      }),
      // Only query categories if not searching
      !search
        ? prisma.product.findMany({
            where: { isActive: true, isDeleted: false },
            select: { category: true },
            distinct: ['category'],
          })
        : Promise.resolve([]),
    ]);

    const result = {
      products,
      categories: categories.map((c: any) => c.category),
    };

    if (!search && (!category || category === 'ALL') && !filter && !limit) {
      cachedProductsData = { timestamp: Date.now(), data: result };
    }

    return NextResponse.json(result);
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

    const {
      name,
      nameHi,
      nameGu,
      sku,
      barcode,
      category,
      unit,
      hsnCode,
      purchaseRate,
      sellingPrice,
      mrp,
      wholesalePrice,
      gstRate,
      cessRate,
      isTaxInclusive,
      batchNo,
      expiryDate,
      currentStock,
      minStockAlert,
      godownId,
    } = body;

    if (!name || !sku) {
      return NextResponse.json({ error: 'Name and SKU are required' }, { status: 400 });
    }

    const pRate = Number(purchaseRate ?? 0);
    const sPrice = Number(sellingPrice ?? 0);
    const mPrice = mrp !== undefined && mrp !== '' ? Number(mrp) : sPrice;
    const wPrice = Number(wholesalePrice ?? 0);
    const gRate = gstRate !== undefined && gstRate !== '' ? Number(gstRate) : 18;
    const cStock = Number(currentStock ?? 0);
    const minAlert = minStockAlert !== undefined && minStockAlert !== '' ? Number(minStockAlert) : 10;

    if (
      [pRate, sPrice, mPrice, wPrice, gRate, cStock, minAlert].some((n) => isNaN(n) || n < 0) ||
      gRate > 100
    ) {
      return NextResponse.json(
        { error: 'Product prices, stock, and GST rate cannot be negative (GST max 100%)' },
        { status: 400 }
      );
    }

    // Check duplicate SKU
    const existing = await prisma.product.findUnique({
      where: { sku: sku.trim() },
    });

    if (existing) {
      return NextResponse.json({ error: `Product with SKU "${sku}" already exists` }, { status: 400 });
    }

    const validGodownId = await resolveValidGodownId(godownId);

    const product = await prisma.product.create({
      data: {
        name: name.trim(),
        nameHi: nameHi?.trim() || null,
        nameGu: nameGu?.trim() || null,
        sku: sku.trim(),
        barcode: barcode?.trim() || sku.trim(),
        category: category || 'General',
        unit: unit || 'PCS',
        hsnCode: hsnCode || '8471',
        purchaseRate: Number(purchaseRate) || 0,
        sellingPrice: Number(sellingPrice) || 0,
        mrp: Number(mrp) || Number(sellingPrice) || 0,
        wholesalePrice: Number(wholesalePrice) || 0,
        gstRate: Number(gstRate) || 18,
        cessRate: Number(cessRate) || 0,
        isTaxInclusive: Boolean(isTaxInclusive),
        batchNo: batchNo || null,
        expiryDate: expiryDate ? new Date(expiryDate) : null,
        currentStock: Number(currentStock) || 0,
        minStockAlert: Number(minStockAlert) || 10,
        godownId: validGodownId,
      },
    });

    cachedProductsData = null;

    await logAudit({
      action: 'ADD_PRODUCT',
      entityType: 'PRODUCT',
      entityId: product.id,
      performedByUserId: session?.userId,
      performedByRole: session?.role,
      performedByName: session?.name,
      newValue: `Created product ${product.name} (SKU: ${product.sku}) with stock ${product.currentStock}`,
    });

    return NextResponse.json({ success: true, product });
  } catch (error: any) {
    const formatted = formatProductApiError(error, 'Failed to create product');
    return NextResponse.json({ error: formatted.message }, { status: formatted.status });
  }
}
