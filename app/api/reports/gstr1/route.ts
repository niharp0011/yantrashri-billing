import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { isAdminOrOwnerRole } from '@/lib/auth/roles';
import ExcelJS from 'exceljs';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }
    if (!isAdminOrOwnerRole(session.role)) {
      return NextResponse.json({ error: 'Permission denied: Administrator privileges required to access GST returns' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const format = searchParams.get('format'); // 'json' or 'xlsx'

    // 1. Fetch Outward Invoices (Sales)
    const invoices = await prisma.invoice.findMany({
      where: {
        invoiceType: { in: ['B2B', 'B2C'] },
        status: { not: 'CANCELLED' },
        isDeleted: false,
      },
      include: { items: true },
      orderBy: { date: 'desc' },
    });

    // 2. Fetch Inward Purchases (ITC)
    const purchases = await prisma.purchase.findMany({
      where: { isDeleted: false },
      include: { items: true },
      orderBy: { date: 'desc' },
    });

    // Outward GST Breakdown
    const totalTaxableSales = invoices.reduce((acc, i) => acc + (i.subTotal - i.discountTotal), 0);
    const totalOutputGst = invoices.reduce((acc, i) => acc + i.taxTotal, 0);
    const outputCgst = invoices.reduce((acc, i) => acc + i.cgstTotal, 0);
    const outputSgst = invoices.reduce((acc, i) => acc + i.sgstTotal, 0);
    const outputIgst = invoices.reduce((acc, i) => acc + i.igstTotal, 0);

    // Sales Slabs Breakdown
    const salesSlabs: Record<number, { taxable: number; tax: number; count: number }> = {
      0: { taxable: 0, tax: 0, count: 0 },
      5: { taxable: 0, tax: 0, count: 0 },
      12: { taxable: 0, tax: 0, count: 0 },
      18: { taxable: 0, tax: 0, count: 0 },
      28: { taxable: 0, tax: 0, count: 0 },
    };

    for (const inv of invoices) {
      for (const it of inv.items) {
        const rate = it.gstRate || 18;
        if (!salesSlabs[rate]) salesSlabs[rate] = { taxable: 0, tax: 0, count: 0 };
        salesSlabs[rate].taxable += it.taxableAmount;
        salesSlabs[rate].tax += it.cgstAmount + it.sgstAmount + it.igstAmount;
        salesSlabs[rate].count += 1;
      }
    }

    // Inward GST / ITC Breakdown
    const totalTaxablePurchases = purchases.reduce((acc, p) => acc + p.subTotal, 0);
    const totalInwardItc = purchases.reduce((acc, p) => acc + p.taxTotal, 0);
    
    // Split purchase tax into CGST/SGST by default (or IGST if outside state)
    let inwardCgst = 0;
    let inwardSgst = 0;
    let inwardIgst = 0;

    const purchaseSlabs: Record<number, { taxable: number; tax: number; count: number }> = {
      0: { taxable: 0, tax: 0, count: 0 },
      5: { taxable: 0, tax: 0, count: 0 },
      12: { taxable: 0, tax: 0, count: 0 },
      18: { taxable: 0, tax: 0, count: 0 },
      28: { taxable: 0, tax: 0, count: 0 },
    };

    for (const pur of purchases) {
      for (const it of pur.items) {
        const rate = it.gstRate || 18;
        const tax = it.taxAmount || 0;
        const taxable = it.quantity * it.unitPrice;
        if (!purchaseSlabs[rate]) purchaseSlabs[rate] = { taxable: 0, tax: 0, count: 0 };
        purchaseSlabs[rate].taxable += taxable;
        purchaseSlabs[rate].tax += tax;
        purchaseSlabs[rate].count += 1;

        // Inward local vs inter-state
        inwardCgst += tax / 2;
        inwardSgst += tax / 2;
      }
    }

    // Net GST Estimator Position
    const netGstPayable = totalOutputGst - totalInwardItc;
    const isNetPayable = netGstPayable > 0;
    const netCgst = outputCgst - inwardCgst;
    const netSgst = outputSgst - inwardSgst;
    const netIgst = outputIgst - inwardIgst;

    // B2B & B2C Rows
    const b2bInvoices = invoices.filter((i) => i.invoiceType === 'B2B');
    const b2bRows = b2bInvoices.map((inv) => ({
      'GSTIN/UIN of Recipient': inv.customerGstin || 'N/A',
      'Receiver Name': inv.customerName,
      'Invoice Number': inv.invoiceNumber,
      'Invoice Date': new Date(inv.date).toISOString().split('T')[0],
      'Invoice Value (₹)': inv.grandTotal,
      'Place Of Supply': inv.placeOfSupply,
      'Reverse Charge': 'N',
      'Invoice Type': 'Regular',
      'Taxable Value (₹)': inv.subTotal - inv.discountTotal,
      'CGST Amount (₹)': inv.cgstTotal,
      'SGST Amount (₹)': inv.sgstTotal,
      'IGST Amount (₹)': inv.igstTotal,
      'Total Cess (₹)': 0,
    }));

    const b2cInvoices = invoices.filter((i) => i.invoiceType === 'B2C');
    const b2cRows = b2cInvoices.map((inv) => ({
      'Invoice Number': inv.invoiceNumber,
      'Date': new Date(inv.date).toISOString().split('T')[0],
      'Place Of Supply': inv.placeOfSupply,
      'Taxable Value (₹)': inv.subTotal - inv.discountTotal,
      'CGST (₹)': inv.cgstTotal,
      'SGST (₹)': inv.sgstTotal,
      'IGST (₹)': inv.igstTotal,
      'Invoice Value (₹)': inv.grandTotal,
    }));

    // HSN Rows
    const hsnMap = new Map<string, any>();
    for (const inv of invoices) {
      for (const item of inv.items) {
        const hsn = item.hsnCode || '8471';
        const existing = hsnMap.get(hsn) || {
          hsn,
          desc: item.productName,
          uqc: item.unit || 'PCS',
          qty: 0,
          taxable: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          total: 0,
        };
        existing.qty += item.quantity;
        existing.taxable += item.taxableAmount;
        existing.cgst += item.cgstAmount;
        existing.sgst += item.sgstAmount;
        existing.igst += item.igstAmount;
        existing.total += item.totalAmount;
        hsnMap.set(hsn, existing);
      }
    }

    const hsnRows = Array.from(hsnMap.values()).map((h) => ({
      'HSN': h.hsn,
      'Description': h.desc,
      'UQC': h.uqc,
      'Total Quantity': h.qty,
      'Total Taxable Value (₹)': Number(h.taxable.toFixed(2)),
      'Integrated Tax (₹)': Number(h.igst.toFixed(2)),
      'Central Tax (₹)': Number(h.cgst.toFixed(2)),
      'State/UT Tax (₹)': Number(h.sgst.toFixed(2)),
      'Total Value (₹)': Number(h.total.toFixed(2)),
    }));

    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();

      const addJsonSheet = (sheetName: string, dataRows: Record<string, any>[]) => {
        const sheet = workbook.addWorksheet(sheetName);
        if (dataRows.length > 0) {
          const keys = Object.keys(dataRows[0]);
          sheet.columns = keys.map((k) => ({ header: k, key: k }));
          dataRows.forEach((r) => sheet.addRow(r));
        }
      };

      addJsonSheet('b2b', b2bRows);
      addJsonSheet('b2cs', b2cRows);
      addJsonSheet('hsn', hsnRows);

      // Net Return Estimator Sheet
      const estimatorRows = [
        { Parameter: 'Outward Taxable Sales (₹)', Value: totalTaxableSales },
        { Parameter: 'Total Outward GST Collected (₹)', Value: totalOutputGst },
        { Parameter: '  - CGST Collected (₹)', Value: outputCgst },
        { Parameter: '  - SGST Collected (₹)', Value: outputSgst },
        { Parameter: '  - IGST Collected (₹)', Value: outputIgst },
        { Parameter: 'Inward Taxable Purchases (₹)', Value: totalTaxablePurchases },
        { Parameter: 'Eligible Input Tax Credit (ITC) (₹)', Value: totalInwardItc },
        { Parameter: '  - Inward CGST ITC (₹)', Value: inwardCgst },
        { Parameter: '  - Inward SGST ITC (₹)', Value: inwardSgst },
        { Parameter: 'Net GST Position (Output - ITC) (₹)', Value: netGstPayable },
        {
          Parameter: 'Final Operational Status',
          Value: isNetPayable ? `NET GST TO PAY: ₹${netGstPayable.toFixed(2)}` : `NET ITC CARRY-FORWARD: ₹${Math.abs(netGstPayable).toFixed(2)}`,
        },
      ];
      addJsonSheet('gst_estimator', estimatorRows);

      const buffer = await workbook.xlsx.writeBuffer();

      return new NextResponse(buffer as any, {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': 'attachment; filename="GSTR1_Return_CA_Export.xlsx"',
        },
      });
    }

    return NextResponse.json({
      success: true,
      // Step 1: Outward GST Collected
      step1Outward: {
        totalTaxable: totalTaxableSales,
        totalOutputGst,
        cgst: outputCgst,
        sgst: outputSgst,
        igst: outputIgst,
        invoiceCount: invoices.length,
        slabs: salesSlabs,
      },
      // Step 2: Inward GST / ITC
      step2Inward: {
        totalTaxable: totalTaxablePurchases,
        totalInwardItc,
        cgst: inwardCgst,
        sgst: inwardSgst,
        igst: inwardIgst,
        purchaseCount: purchases.length,
        slabs: purchaseSlabs,
      },
      // Step 3: Net GST Payable vs Carry-Forward
      step3Net: {
        netGstPayable,
        isNetPayable,
        netCgst,
        netSgst,
        netIgst,
        amountToPay: isNetPayable ? netGstPayable : 0,
        creditAvailable: !isNetPayable ? Math.abs(netGstPayable) : 0,
      },
      b2bRows,
      b2cRows,
      hsnRows,
      totalTaxable: totalTaxableSales,
      totalGst: totalOutputGst,
      totalInvoices: invoices.length,
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
