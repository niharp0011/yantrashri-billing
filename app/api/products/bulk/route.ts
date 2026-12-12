import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { isAdminOrOwnerRole } from '@/lib/auth/roles';
import { logAudit } from '@/lib/auth/audit';
import ExcelJS from 'exceljs';

// Export all products as Excel (.xlsx) - Protected (Admin/Owner)
export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    if (!isAdminOrOwnerRole(session.role)) {
      return NextResponse.json({ error: 'Permission denied: Administrator privileges required' }, { status: 403 });
    }

    const products = await prisma.product.findMany({
      where: { isActive: true },
      include: { godown: true },
    });

    const rows = products.map((p) => ({
      'Item Name': p.name,
      'Hindi Name': p.nameHi || '',
      'Gujarati Name': p.nameGu || '',
      'SKU': p.sku,
      'Barcode': p.barcode || p.sku,
      'Category': p.category,
      'Unit': p.unit,
      'HSN Code': p.hsnCode,
      'Purchase Rate (Rs)': p.purchaseRate,
      'Selling Price (Rs)': p.sellingPrice,
      'MRP (Rs)': p.mrp,
      'GST Slab (%)': p.gstRate,
      'Current Stock': p.currentStock,
      'Min Stock Alert': p.minStockAlert,
      'Godown': p.godown?.name || 'Main Warehouse',
      'Batch No': p.batchNo || '',
      'Expiry Date': p.expiryDate ? new Date(p.expiryDate).toISOString().split('T')[0] : '',
    }));

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Products');
    if (rows.length > 0) {
      const headers = Object.keys(rows[0]);
      worksheet.columns = headers.map((key) => ({ header: key, key }));
      rows.forEach((row) => worksheet.addRow(row));
    }

    const buffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(buffer as any, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="Yantrashri_Products_Master.xlsx"',
      },
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

// Bulk import products from JSON array - Strictly Protected (Admin/Owner)
export async function POST(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    if (!isAdminOrOwnerRole(session.role)) {
      return NextResponse.json({ error: 'Permission denied: Administrator privileges required to bulk import products' }, { status: 403 });
    }

    const body = await request.json();
    const { items } = body;

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'No items provided for import' }, { status: 400 });
    }

    let importedCount = 0;
    for (const item of items) {
      if (!item.name || !item.sku) continue;

      await prisma.product.upsert({
        where: { sku: item.sku.toString().trim() },
        update: {
          name: item.name,
          category: item.category || 'General',
          unit: item.unit || 'PCS',
          hsnCode: item.hsnCode || '8471',
          purchaseRate: Number(item.purchaseRate) || 0,
          sellingPrice: Number(item.sellingPrice) || 0,
          mrp: Number(item.mrp) || Number(item.sellingPrice) || 0,
          gstRate: Number(item.gstRate) || 18,
          currentStock: Number(item.currentStock) || 0,
        },
        create: {
          name: item.name,
          sku: item.sku.toString().trim(),
          barcode: item.barcode ? item.barcode.toString().trim() : item.sku.toString().trim(),
          category: item.category || 'General',
          unit: item.unit || 'PCS',
          hsnCode: item.hsnCode || '8471',
          purchaseRate: Number(item.purchaseRate) || 0,
          sellingPrice: Number(item.sellingPrice) || 0,
          mrp: Number(item.mrp) || Number(item.sellingPrice) || 0,
          gstRate: Number(item.gstRate) || 18,
          currentStock: Number(item.currentStock) || 0,
        },
      });
      importedCount++;
    }

    await logAudit({
      action: 'BULK_IMPORT_PRODUCTS',
      entityType: 'PRODUCT',
      performedByUserId: session.userId,
      performedByRole: session.role,
      performedByName: session.name,
      newValue: `Bulk imported/updated ${importedCount} products`,
    });

    return NextResponse.json({ success: true, count: importedCount });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
