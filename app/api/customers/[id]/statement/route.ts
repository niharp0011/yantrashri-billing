import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { sendMailWithRetry } from '@/lib/email/mailer';

export async function GET(
  request: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const { id } = await props.params;
    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const sendEmail = searchParams.get('email') === 'true';

    const customer = await prisma.customer.findUnique({
      where: { id },
    });

    if (!customer) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
    }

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

    // Filter date condition for ledger entries
    const dateFilter: any = {
      partyId: id,
      partyType: 'CUSTOMER',
    };

    if (startDate || endDate) {
      dateFilter.date = {};
      if (startDate) dateFilter.date.gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        dateFilter.date.lte = end;
      }
    }

    const ledgerEntries = await prisma.ledgerEntry.findMany({
      where: dateFilter,
      orderBy: { date: 'asc' },
    });

    // Create branded A4 PDF
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const margin = 12;
    const pageWidth = 210;
    const contentWidth = pageWidth - margin * 2;
    let y = 14;

    // Header Background Accent Bar
    doc.setFillColor(250, 248, 245); // Warm Ivory
    doc.rect(margin, y, contentWidth, 26, 'F');
    doc.setDrawColor(229, 223, 215);
    doc.rect(margin, y, contentWidth, 26, 'S');

    // Business Name & Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(34, 34, 34); // Charcoal Black
    doc.text((profile.name || 'Account Ledger Statement').toUpperCase(), margin + 5, y + 8);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(98, 98, 98);
    const addrPart = [profile.address, [profile.city, profile.pincode].filter(Boolean).join(' - ')].filter(Boolean).join(', ');
    const line1Parts = [addrPart, profile.phone ? `Phone: ${profile.phone}` : ''].filter(Boolean);
    const line2Parts = [profile.gstin ? `GSTIN: ${profile.gstin}` : '', profile.email ? `Email: ${profile.email}` : ''].filter(Boolean);
    if (line1Parts.length > 0) doc.text(line1Parts.join(' | '), margin + 5, y + 14);
    if (line2Parts.length > 0) doc.text(line2Parts.join(' | '), margin + 5, y + 20);

    // Document Title (Right)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(166, 106, 53); // Copper Bronze
    doc.text('ACCOUNT LEDGER STATEMENT', margin + contentWidth - 5, y + 9, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(98, 98, 98);
    const generatedOn = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    doc.text(`Generated: ${generatedOn}`, margin + contentWidth - 5, y + 15, { align: 'right' });

    const periodStr = startDate && endDate
      ? `${new Date(startDate).toLocaleDateString('en-IN')} to ${new Date(endDate).toLocaleDateString('en-IN')}`
      : 'Complete Transaction History';
    doc.text(`Period: ${periodStr}`, margin + contentWidth - 5, y + 20, { align: 'right' });

    y += 31;

    // Customer Detail Card
    doc.setDrawColor(229, 223, 215);
    doc.setFillColor(255, 255, 255);
    doc.rect(margin, y, contentWidth, 22, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(166, 106, 53);
    doc.text('CUSTOMER / ACCOUNT HOLDER:', margin + 4, y + 5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(34, 34, 34);
    doc.text(customer.name, margin + 4, y + 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(98, 98, 98);
    doc.text(`Phone: ${customer.phone || 'N/A'} | GSTIN: ${customer.gstin || 'Unregistered'}`, margin + 4, y + 16);

    // Current Balance Box inside Customer Card (Right side)
    const isAdvance = customer.currentBalance < 0;
    const balanceColor = isAdvance ? [30, 111, 80] : customer.currentBalance > 0 ? [185, 28, 28] : [34, 34, 34];
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(98, 98, 98);
    doc.text('Current Account Balance:', margin + contentWidth - 6, y + 6, { align: 'right' });

    doc.setFontSize(11);
    doc.setTextColor(balanceColor[0], balanceColor[1], balanceColor[2]);
    const balanceLabel = isAdvance
      ? `Rs. ${Math.abs(customer.currentBalance).toFixed(2)} (Advance Credit)`
      : customer.currentBalance > 0
      ? `Rs. ${customer.currentBalance.toFixed(2)} (Amount Due)`
      : 'Rs. 0.00 (Fully Settled)';
    doc.text(balanceLabel, margin + contentWidth - 6, y + 14, { align: 'right' });

    y += 26;

    // Ledger Transactions Table
    let totalDebit = 0;
    let totalCredit = 0;

    const tableRows = ledgerEntries.map((entry, idx) => {
      totalDebit += entry.debit;
      totalCredit += entry.credit;

      const dateStr = new Date(entry.date).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

      const entryBal = entry.runningBalance;
      const runningStr = entryBal < 0
        ? `Rs. ${Math.abs(entryBal).toFixed(2)} (Adv)`
        : `Rs. ${entryBal.toFixed(2)}`;

      return [
        (idx + 1).toString(),
        dateStr,
        entry.referenceNumber || '-',
        entry.notes || entry.transactionType,
        entry.paymentMode || '-',
        entry.debit > 0 ? entry.debit.toFixed(2) : '-',
        entry.credit > 0 ? entry.credit.toFixed(2) : '-',
        runningStr,
      ];
    });

    autoTable(doc, {
      startY: y,
      head: [['#', 'Date', 'Ref No.', 'Description', 'Mode', 'Debit (Rs.)', 'Credit (Rs.)', 'Balance']],
      body: tableRows,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: {
        fontSize: 7.5,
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
        0: { halign: 'center', cellWidth: 8 },
        1: { halign: 'center', cellWidth: 20 },
        2: { halign: 'center', cellWidth: 24 },
        3: { halign: 'left', cellWidth: 'auto' },
        4: { halign: 'center', cellWidth: 16 },
        5: { halign: 'right', cellWidth: 22 },
        6: { halign: 'right', cellWidth: 22 },
        7: { halign: 'right', cellWidth: 26 },
      },
    });

    const finalY = (doc as any).lastAutoTable.finalY + 4;
    y = finalY;

    // Summary Box
    doc.setDrawColor(229, 223, 215);
    doc.setFillColor(250, 248, 245);
    doc.rect(margin, y, contentWidth, 20, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(34, 34, 34);
    doc.text(`Total Invoiced / Debited: Rs. ${totalDebit.toFixed(2)}`, margin + 6, y + 7);
    doc.text(`Total Payments / Credited: Rs. ${totalCredit.toFixed(2)}`, margin + 6, y + 14);

    doc.setFontSize(9.5);
    doc.setTextColor(166, 106, 53);
    doc.text(`Closing Ledger Balance: ${balanceLabel}`, margin + contentWidth - 6, y + 11, { align: 'right' });

    y += 26;

    // Footer Statement
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(120, 120, 120);
    doc.text(
      'This is a computer-generated official ledger statement. For any discrepancies, please notify the accounting department.',
      margin,
      y
    );

    const pdfBuffer = Buffer.from(doc.output('arraybuffer'));

    // If email requested
    let emailStatus = { sent: false, error: null as string | null };
    if (sendEmail && customer.email && process.env.SMTP_USER && process.env.SMTP_PASS) {
      try {
        await sendMailWithRetry({
          from: `"${profile.name}" <${process.env.SMTP_USER}>`,
          to: customer.email,
          subject: `Statement of Account from ${profile.name}`,
          text: `Dear ${customer.name},\n\nPlease find attached your updated statement of account.\nCurrent Balance: ${balanceLabel}.\n\nThank you for doing business with us!`,
          attachments: [
            {
              filename: `Statement-${customer.name.replace(/\s+/g, '_')}.pdf`,
              content: pdfBuffer,
              contentType: 'application/pdf',
            },
          ],
        });
        emailStatus.sent = true;
      } catch (err: any) {
        emailStatus.error = err.message;
      }
    }

    if (searchParams.get('json') === 'true') {
      return NextResponse.json({
        success: true,
        customer,
        entriesCount: ledgerEntries.length,
        totalDebit,
        totalCredit,
        closingBalance: customer.currentBalance,
        emailStatus,
      });
    }

    const safeName = customer.name.replace(/[^a-zA-Z0-9]/g, '_');
    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="Statement_${safeName}.pdf"`,
      },
    });
  } catch (error: any) {
    console.error('Statement generation error:', error);
    return apiErrorResponse(error, 'Statement generation failed');
  }
}
