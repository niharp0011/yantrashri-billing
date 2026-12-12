import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import fs from 'fs';
import path from 'path';

export interface InvoicePdfData {
  invoiceNumber: string;
  invoiceType: string;
  date: string | Date;
  dueDate?: string | Date | null;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  customerGstin?: string | null;
  customerAddress?: string | null;
  placeOfSupply: string;
  ewayBillNo?: string | null;
  subTotal: number;
  discountTotal: number;
  taxTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  extraCharges: number;
  roundOff: number;
  grandTotal: number;
  paidAmount: number;
  balanceAmount: number;
  paymentMode: string;
  terms?: string | null;
  items: Array<{
    productName: string;
    sku?: string | null;
    hsnCode?: string | null;
    quantity: number;
    unit: string;
    unitPrice: number;
    discount: number;
    taxableAmount: number;
    gstRate: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    totalAmount: number;
  }>;
}

export interface BusinessPdfProfile {
  name: string;
  tradeName?: string | null;
  gstin?: string | null;
  pan?: string | null;
  address: string;
  city: string;
  pincode: string;
  phone: string;
  email: string;
  stateCode: string;
  stateName: string;
  upiId?: string | null;
  upiPayeeName?: string | null;
  bankName?: string | null;
  bankAccountNo?: string | null;
  bankIfsc?: string | null;
  bankBranch?: string | null;
  termsAndConditions?: string | null;
}

// Convert number to Indian currency words
function numberToWords(num: number): string {
  const a = [
    '', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ',
    'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const n = ('000000000' + Math.floor(num)).slice(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
  if (!n) return '';
  let str = '';
  str += Number(n[1]) !== 0 ? (a[Number(n[1])] || b[Number(n[1][0])] + ' ' + a[Number(n[1][1])]) + 'Crore ' : '';
  str += Number(n[2]) !== 0 ? (a[Number(n[2])] || b[Number(n[2][0])] + ' ' + a[Number(n[2][1])]) + 'Lakh ' : '';
  str += Number(n[3]) !== 0 ? (a[Number(n[3])] || b[Number(n[3][0])] + ' ' + a[Number(n[3][1])]) + 'Thousand ' : '';
  str += Number(n[4]) !== 0 ? (a[Number(n[4])] || b[Number(n[4][0])] + ' ' + a[Number(n[4][1])]) + 'Hundred ' : '';
  str += Number(n[5]) !== 0 ? ((str !== '') ? 'and ' : '') + (a[Number(n[5])] || b[Number(n[5][0])] + ' ' + a[Number(n[5][1])]) : '';
  
  return str.trim() ? `${str.trim()} Rupees Only` : 'Zero Rupees Only';
}

export async function generateInvoicePdfDoc(
  invoice: InvoicePdfData,
  profile: BusinessPdfProfile
): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  doc.setCharSpace(0);

  const pageWidth = 210;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  // 1. Header Box
  doc.setDrawColor(229, 223, 215); // Warm Gray
  doc.setFillColor(250, 248, 245); // Warm Ivory
  doc.rect(margin, y, contentWidth, 32, 'F');
  doc.rect(margin, y, contentWidth, 32, 'S');

  // Load and embed official Yantrashri logo if present
  let textStartX = margin + 4;
  try {
    const logoPath = path.join(process.cwd(), 'public', 'brand', 'clean_symbol_v2.png');
    if (fs.existsSync(logoPath)) {
      const logoData = fs.readFileSync(logoPath).toString('base64');
      doc.addImage(`data:image/png;base64,${logoData}`, 'PNG', margin + 4, y + 4, 18, 18);
      textStartX = margin + 26;
    }
  } catch {
    // fallback without logo
  }

  // Title & Shop Name
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(34, 34, 34); // Charcoal Black
  doc.text(profile.name || 'Tax Invoice', textStartX, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(98, 98, 98); // Slate Gray
  const cityPin = [profile.city, profile.pincode].filter(Boolean).join(' - ');
  const fullAddress = [profile.address, cityPin].filter(Boolean).join(', ');
  const contactParts = [
    profile.phone ? `Phone: ${profile.phone}` : '',
    profile.email ? `Email: ${profile.email}` : '',
  ].filter(Boolean);
  const taxParts = [
    profile.gstin ? `GSTIN: ${profile.gstin}` : '',
    profile.pan ? `PAN: ${profile.pan}` : '',
    profile.stateName ? `State: ${profile.stateName}${profile.stateCode ? ` (${profile.stateCode})` : ''}` : '',
  ].filter(Boolean);

  let headerLineY = y + 13;
  if (fullAddress) {
    doc.text(fullAddress, textStartX, headerLineY);
    headerLineY += 5;
  }
  if (contactParts.length > 0) {
    doc.text(contactParts.join('  |  '), textStartX, headerLineY);
    headerLineY += 5;
  }
  if (taxParts.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.text(taxParts.join('  |  '), textStartX, headerLineY);
  }

  // Badge on the right
  const isEstimate = invoice.invoiceType === 'ESTIMATE' || invoice.invoiceType === 'PROFORMA';
  const badgeTitle = isEstimate ? 'ESTIMATE / QUOTE' : invoice.invoiceType === 'B2B' ? 'TAX INVOICE (B2B)' : 'RETAIL INVOICE (B2C)';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(166, 106, 53); // Copper Bronze
  doc.text(badgeTitle, pageWidth - margin - 4, y + 8, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(98, 98, 98);
  doc.text(`Original for Recipient`, pageWidth - margin - 4, y + 14, { align: 'right' });

  y += 36;

  // 2. Invoice & Customer Info Grid
  doc.setDrawColor(229, 223, 215);
  doc.rect(margin, y, contentWidth / 2, 28);
  doc.rect(margin + contentWidth / 2, y, contentWidth / 2, 28);

  // Left: Bill To
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(166, 106, 53); // Copper Bronze
  doc.text('BILLED TO (CUSTOMER):', margin + 3, y + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(34, 34, 34); // Charcoal Black
  doc.text(invoice.customerName, margin + 3, y + 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(98, 98, 98);
  let custY = y + 16;
  if (invoice.customerPhone) {
    doc.text(`Phone: ${invoice.customerPhone}`, margin + 3, custY);
    custY += 4.5;
  }
  if (invoice.customerGstin) {
    doc.text(`GSTIN: ${invoice.customerGstin}`, margin + 3, custY);
    custY += 4.5;
  }
  if (invoice.customerAddress) {
    doc.text(`Address: ${invoice.customerAddress.substring(0, 42)}`, margin + 3, custY);
  }

  // Right: Invoice Meta
  const rightX = margin + contentWidth / 2 + 3;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(166, 106, 53); // Copper Bronze
  doc.text('INVOICE DETAILS:', rightX, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(98, 98, 98);
  const formattedDate = new Date(invoice.date).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  doc.text(`Invoice No:`, rightX, y + 11);
  doc.setFont('helvetica', 'bold');
  doc.text(invoice.invoiceNumber, rightX + 25, y + 11);

  doc.setFont('helvetica', 'normal');
  doc.text(`Invoice Date:`, rightX, y + 16);
  doc.text(formattedDate, rightX + 25, y + 16);

  doc.text(`Place of Supply:`, rightX, y + 21);
  doc.text(`State Code: ${invoice.placeOfSupply}`, rightX + 25, y + 21);

  if (invoice.ewayBillNo) {
    doc.text(`E-Way Bill:`, rightX, y + 25);
    doc.text(invoice.ewayBillNo, rightX + 25, y + 25);
  }

  y += 31;

  // 3. Items Table
  const tableData = invoice.items.map((item, index) => {
    return [
      (index + 1).toString(),
      item.productName,
      item.hsnCode || '-',
      `${item.quantity} ${item.unit}`,
      item.unitPrice.toFixed(2),
      item.discount > 0 ? item.discount.toFixed(2) : '-',
      item.taxableAmount.toFixed(2),
      `${item.gstRate}%`,
      (item.cgstAmount + item.sgstAmount + item.igstAmount).toFixed(2),
      item.totalAmount.toFixed(2),
    ];
  });

  autoTable(doc, {
    startY: y,
    head: [['#', 'Item Description', 'HSN', 'Qty', 'Rate (Rs.)', 'Disc (Rs.)', 'Taxable (Rs.)', 'GST', 'Tax (Rs.)', 'Total (Rs.)']],
    body: tableData,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 2,
      font: 'helvetica',
      textColor: [34, 34, 34],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [34, 34, 34],
      textColor: [250, 248, 245],
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { halign: 'left', cellWidth: 'auto' },
      2: { halign: 'center', cellWidth: 16 },
      3: { halign: 'center', cellWidth: 16 },
      4: { halign: 'right', cellWidth: 18 },
      5: { halign: 'right', cellWidth: 16 },
      6: { halign: 'right', cellWidth: 20 },
      7: { halign: 'center', cellWidth: 13 },
      8: { halign: 'right', cellWidth: 18 },
      9: { halign: 'right', cellWidth: 22 },
    },
  });

  // Calculate position after table
  const finalY = (doc as any).lastAutoTable.finalY + 4;
  y = finalY;

  // 4. Tax Breakup & Dynamic UPI QR Section
  const leftBoxWidth = 110;
  const rightBoxWidth = contentWidth - leftBoxWidth - 4;

  const hasOutstandingBalance = Number(invoice.balanceAmount) > 0;

  // Dynamic UPI QR generation (only if there is an outstanding balance to pay)
  let upiQrDataUrl = '';
  if (hasOutstandingBalance && profile.upiId) {
    try {
      const upiLink = `upi://pay?pa=${profile.upiId}&pn=${encodeURIComponent(profile.upiPayeeName || profile.name)}&am=${invoice.balanceAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Bill ${invoice.invoiceNumber}`)}`;
      upiQrDataUrl = await QRCode.toDataURL(upiLink, { margin: 0, width: 128 });
    } catch {
      // ignore
    }
  }

  // Draw Left Box (Bank Details & UPI QR when balance due, or Paid in Full badge)
  doc.setDrawColor(229, 223, 215);
  doc.rect(margin, y, leftBoxWidth, 42);

  if (hasOutstandingBalance) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(166, 106, 53);
    doc.text('BANK & DIGITAL UPI PAYMENT:', margin + 3, y + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(98, 98, 98);
    let bankY = y + 10;
    if (profile.bankName) {
      doc.text(`Bank: ${profile.bankName}`, margin + 3, bankY);
      bankY += 4.5;
    }
    if (profile.bankAccountNo) {
      doc.text(`A/C No: ${profile.bankAccountNo}`, margin + 3, bankY);
      bankY += 4.5;
    }
    if (profile.bankIfsc) {
      doc.text(`IFSC: ${profile.bankIfsc}`, margin + 3, bankY);
      bankY += 4.5;
    }
    if (profile.upiId) {
      doc.text(`UPI ID: ${profile.upiId}`, margin + 3, bankY);
      bankY += 4.5;
    }
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(185, 28, 28);
    doc.text(`Pending Balance Due: Rs. ${invoice.balanceAmount.toFixed(2)}`, margin + 3, Math.max(bankY + 1, y + 26));
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7);
    doc.setTextColor(98, 98, 98);
    doc.text('Scan QR with any UPI app to pay exact pending balance', margin + 3, y + 37);

    if (upiQrDataUrl) {
      doc.addImage(upiQrDataUrl, 'PNG', margin + leftBoxWidth - 32, y + 6, 28, 28);
    }
  } else {
    // Paid in Full: Clean editorial settlement stamp
    doc.setFillColor(250, 248, 245);
    doc.rect(margin + 0.5, y + 0.5, leftBoxWidth - 1, 41, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 111, 80); // Forest Green
    doc.text('PAYMENT SETTLED - PAID IN FULL', margin + 6, y + 9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(98, 98, 98);
    doc.text(`Payment Mode: ${invoice.paymentMode || 'CASH'}`, margin + 6, y + 17);
    doc.text(`Amount Paid: Rs. ${invoice.paidAmount.toFixed(2)}`, margin + 6, y + 23);
    doc.text(`Outstanding Balance: Rs. 0.00`, margin + 6, y + 29);

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(166, 106, 53); // Copper Bronze
    doc.text('Thank you for your prompt payment and business!', margin + 6, y + 36);
  }

  // Draw Right Box (Totals & Calculations)
  const rightX2 = margin + leftBoxWidth + 4;
  doc.setDrawColor(229, 223, 215);
  doc.rect(rightX2, y, rightBoxWidth, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(98, 98, 98);

  doc.text('Subtotal:', rightX2 + 3, y + 6);
  doc.text(`Rs. ${invoice.subTotal.toFixed(2)}`, margin + contentWidth - 4, y + 6, { align: 'right' });

  doc.text('Total Discount:', rightX2 + 3, y + 11);
  doc.text(`- Rs. ${invoice.discountTotal.toFixed(2)}`, margin + contentWidth - 4, y + 11, { align: 'right' });

  if (invoice.cgstTotal > 0 || invoice.sgstTotal > 0) {
    doc.text('CGST:', rightX2 + 3, y + 16);
    doc.text(`Rs. ${invoice.cgstTotal.toFixed(2)}`, margin + contentWidth - 4, y + 16, { align: 'right' });

    doc.text('SGST:', rightX2 + 3, y + 21);
    doc.text(`Rs. ${invoice.sgstTotal.toFixed(2)}`, margin + contentWidth - 4, y + 21, { align: 'right' });
  } else if (invoice.igstTotal > 0) {
    doc.text('IGST (Inter-State):', rightX2 + 3, y + 18);
    doc.text(`Rs. ${invoice.igstTotal.toFixed(2)}`, margin + contentWidth - 4, y + 18, { align: 'right' });
  }

  if (invoice.roundOff !== 0) {
    doc.text('Round Off:', rightX2 + 3, y + 26);
    doc.text(`Rs. ${invoice.roundOff.toFixed(2)}`, margin + contentWidth - 4, y + 26, { align: 'right' });
  }

  // Grand Total Bar
  doc.setFillColor(166, 106, 53); // Copper Bronze
  doc.rect(rightX2, y + 30, rightBoxWidth, 12, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text('GRAND TOTAL:', rightX2 + 3, y + 37.5);
  doc.text(`Rs. ${invoice.grandTotal.toFixed(2)}`, margin + contentWidth - 4, y + 37.5, { align: 'right' });

  y += 46;

  // 5. Amount in Words
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(34, 34, 34);
  doc.text(`Amount in Words: `, margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(98, 98, 98);
  doc.text(numberToWords(invoice.grandTotal), margin + 30, y);

  y += 6;

  // 6. Terms & Signature Footer
  doc.setDrawColor(229, 223, 215);
  doc.line(margin, y, margin + contentWidth, y);
  y += 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(34, 34, 34);
  doc.text('Terms & Conditions:', margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(98, 98, 98);
  doc.text(
    '1. Goods once sold will not be taken back without original bill.\n2. Invoices subject to local jurisdiction.',
    margin,
    y + 4
  );

  // Signatory
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(34, 34, 34);
  doc.text(`For ${profile.name}`, margin + contentWidth - 5, y + 4, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(98, 98, 98);
  doc.text('Authorized Signatory', margin + contentWidth - 5, y + 16, { align: 'right' });

  return doc;
}

export async function generateInvoicePdfBuffer(
  invoice: InvoicePdfData,
  profile: BusinessPdfProfile
): Promise<Buffer> {
  const doc = await generateInvoicePdfDoc(invoice, profile);
  const arrayBuffer = doc.output('arraybuffer');
  return Buffer.from(arrayBuffer);
}
