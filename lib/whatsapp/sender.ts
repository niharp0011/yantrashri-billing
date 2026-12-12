export interface InvoiceWhatsAppDetails {
  customerName: string;
  customerPhone: string;
  invoiceNumber: string;
  invoiceType?: string;
  date: string;
  subTotal?: number;
  taxTotal?: number;
  extraCharges?: number;
  discountTotal?: number;
  grandTotal: number;
  paidAmount: number;
  balanceAmount: number;
  businessName: string;
  businessAddress?: string;
  businessPhone?: string;
  businessEmail?: string;
  businessGstin?: string;
  upiLink?: string;
  items: Array<{ name: string; qty: number; total: number }>;
}

function formatSupportPhone(rawPhone?: string): string {
  const trimmed = (rawPhone || '').trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) return `+91 ${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+91 ${digits.slice(2)}`;
  return trimmed.startsWith('+') ? trimmed : `+91 ${digits || trimmed}`;
}

export function formatWhatsAppInvoiceMessage(details: InvoiceWhatsAppDetails): string {
  const headerTitle =
    details.invoiceType === 'ESTIMATE' || details.invoiceType === 'PROFORMA'
      ? 'ESTIMATE / QUOTATION'
      : 'TAX INVOICE';

  const itemsText = details.items
    .slice(0, 15)
    .map((item, idx) => `${idx + 1}. *${item.name}* × ${item.qty} — *₹${Number(item.total || 0).toFixed(2)}*`)
    .join('\n');

  const moreItems =
    details.items.length > 15 ? `\n_...and ${details.items.length - 15} more items_` : '';

  const subTotal = Number(details.subTotal ?? 0);
  const taxTotal = Number(details.taxTotal ?? 0);
  const extraCharges = Number(details.extraCharges ?? 0);
  const discountTotal = Number(details.discountTotal ?? 0);

  const headerLines: string[] = [`🧾 *${headerTitle}*`];
  if (details.businessName?.trim()) {
    headerLines.push(`*${details.businessName.trim()}*`);
  }
  if (details.businessAddress?.trim()) {
    headerLines.push(`_${details.businessAddress.trim()}_`);
  }
  if (details.businessGstin?.trim()) {
    headerLines.push(`🏢 *GSTIN:* \`${details.businessGstin.trim()}\``);
  }

  const summaryLines: string[] = [
    `💵 *Subtotal:* ₹${subTotal.toFixed(2)}`,
    `🏛️ *GST:* ₹${taxTotal.toFixed(2)}`,
  ];
  if (extraCharges > 0) {
    summaryLines.push(`📦 *Delivery/Packing:* ₹${extraCharges.toFixed(2)}`);
  }
  if (discountTotal > 0) {
    summaryLines.push(`🏷️ *Discount:* -₹${discountTotal.toFixed(2)}`);
  }

  const footerLines: string[] = [];
  const formattedPhone = formatSupportPhone(details.businessPhone);
  if (formattedPhone) {
    footerLines.push(`📞 *Support:* ${formattedPhone}`);
  }
  if (details.businessEmail?.trim()) {
    footerLines.push(`✉️ *Email:* ${details.businessEmail.trim()}`);
  }
  if (details.balanceAmount > 0 && details.upiLink) {
    footerLines.push(`📲 *Pay via UPI:* ${details.upiLink}`);
  }
  footerLines.push(`_Thank you for shopping with us!_ 🙏`);
  footerLines.push(`_Powered by Yantrashri Smart POS_`);

  const sections = [
    headerLines.join('\n'),
    '━━━━━━━━━━━━━━━━━━',
    [
      `👤 *Customer:* ${details.customerName}`,
      `📅 *Date:* ${details.date}`,
      `🆔 *Invoice No:* \`${details.invoiceNumber}\``,
    ].join('\n'),
    '━━━━━━━━━━━━━━━━━━',
    `🛒 *ITEMS PURCHASED*\n${itemsText}${moreItems}`,
    '━━━━━━━━━━━━━━━━━━',
    summaryLines.join('\n'),
    '━━━━━━━━━━━━━━━━━━',
    [
      `💰 *GRAND TOTAL: ₹${Number(details.grandTotal || 0).toFixed(2)}*`,
      `✅ *Paid:* ₹${Number(details.paidAmount || 0).toFixed(2)} | ⏳ *Due:* ₹${Number(details.balanceAmount || 0).toFixed(2)}`,
    ].join('\n'),
    '━━━━━━━━━━━━━━━━━━',
    footerLines.join('\n'),
  ];

  return sections.join('\n');
}

export function generateWhatsAppWebUrl(phone: string, message: string): string {
  let cleanPhone = (phone || '').replace(/[^0-9]/g, '');
  if (cleanPhone.length === 10) {
    cleanPhone = '91' + cleanPhone;
  }
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}
