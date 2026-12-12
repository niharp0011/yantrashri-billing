import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const format = searchParams.get('format') || 'pdf';

    const customers = await prisma.customer.findMany({
      orderBy: { name: 'asc' },
    });

    const profileRecord = await prisma.businessProfile.findFirst();
    const profile = profileRecord || {
      name: process.env.YANTRASHRI_BUSINESS_NAME || '',
      phone: process.env.YANTRASHRI_ADMIN_PHONE || '',
      email: process.env.YANTRASHRI_ADMIN_EMAIL || '',
      address: process.env.YANTRASHRI_ADMIN_ADDRESS || '',
      city: '',
      pincode: '',
      gstin: '',
    };

    if (format === 'json') {
      return NextResponse.json({ success: true, count: customers.length, customers });
    }

    // Build branded A4 PDF
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });

    const margin = 12;
    const pageWidth = 297;
    const contentWidth = pageWidth - margin * 2;
    let y = 12;

    // Header Bar
    doc.setFillColor(250, 248, 245);
    doc.rect(margin, y, contentWidth, 22, 'F');
    doc.setDrawColor(229, 223, 215);
    doc.rect(margin, y, contentWidth, 22, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(34, 34, 34);
    doc.text((profile.name || 'Customer Directory').toUpperCase(), margin + 5, y + 8);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(98, 98, 98);
    const metaParts = [
      [profile.address, profile.city].filter(Boolean).join(', '),
      profile.phone ? `Phone: ${profile.phone}` : '',
      profile.gstin ? `GSTIN: ${profile.gstin}` : '',
    ].filter(Boolean);
    if (metaParts.length > 0) {
      doc.text(metaParts.join(' | '), margin + 5, y + 15);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(166, 106, 53);
    doc.text('CLIENT & CUSTOMER DIRECTORY', margin + contentWidth - 5, y + 9, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(98, 98, 98);
    const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    doc.text(`Total Accounts: ${customers.length} | Export Date: ${dateStr}`, margin + contentWidth - 5, y + 15, { align: 'right' });

    y += 27;

    let totalDue = 0;
    let totalAdvance = 0;

    const rows = customers.map((c, i) => {
      const bal = c.currentBalance;
      let balStr = 'Rs. 0.00';
      if (bal < 0) {
        totalAdvance += Math.abs(bal);
        balStr = `Rs. ${Math.abs(bal).toFixed(2)} (Adv)`;
      } else if (bal > 0) {
        totalDue += bal;
        balStr = `Rs. ${bal.toFixed(2)} (Due)`;
      }

      return [
        (i + 1).toString(),
        c.name,
        c.phone || '-',
        c.email || '-',
        c.gstin || 'Unregistered',
        c.city || 'Local',
        c.creditLimit ? `Rs. ${c.creditLimit.toFixed(0)}` : 'Rs. 0',
        balStr,
      ];
    });

    autoTable(doc, {
      startY: y,
      head: [['#', 'Customer Name', 'Phone', 'Email', 'GSTIN', 'City', 'Credit Limit', 'Balance']],
      body: rows,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: {
        fontSize: 8,
        cellPadding: 2,
        font: 'helvetica',
        textColor: [34, 34, 34],
      },
      headStyles: {
        fillColor: [34, 34, 34],
        textColor: [250, 248, 245],
        fontStyle: 'bold',
        halign: 'center',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 10 },
        1: { halign: 'left', cellWidth: 'auto' },
        2: { halign: 'center', cellWidth: 28 },
        3: { halign: 'left', cellWidth: 44 },
        4: { halign: 'center', cellWidth: 34 },
        5: { halign: 'left', cellWidth: 28 },
        6: { halign: 'right', cellWidth: 26 },
        7: { halign: 'right', cellWidth: 34 },
      },
    });

    const finalY = (doc as any).lastAutoTable.finalY + 4;
    y = finalY;

    // Summary Box
    doc.setDrawColor(229, 223, 215);
    doc.setFillColor(250, 248, 245);
    doc.rect(margin, y, contentWidth, 14, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(34, 34, 34);
    doc.text(`Total Customers: ${customers.length}`, margin + 5, y + 6);
    doc.setTextColor(185, 28, 28);
    doc.text(`Total Outstanding Udhaar Due: Rs. ${totalDue.toFixed(2)}`, margin + 60, y + 6);
    doc.setTextColor(30, 111, 80);
    doc.text(`Total Advance Credit (Jama): Rs. ${totalAdvance.toFixed(2)}`, margin + 160, y + 6);

    const pdfBuffer = Buffer.from(doc.output('arraybuffer'));
    const safeDate = new Date().toISOString().split('T')[0];

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="Customer_Directory_${safeDate}.pdf"`,
      },
    });
  } catch (error: any) {
    console.error('Customer export error:', error);
    return apiErrorResponse(error, 'Export failed');
  }
}
