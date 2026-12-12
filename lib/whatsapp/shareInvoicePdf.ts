'use client';

import { toast } from 'sonner';

interface ShareInvoiceWhatsAppParams {
  invoiceId: string;
  invoiceNumber: string;
  whatsAppText: string;
  whatsAppUrl: string;
}

/**
 * Share a real A4 Invoice PDF along with the formatted WhatsApp receipt:
 * - On devices supporting Web Share Level 2 (files), attaches the PDF File directly into WhatsApp.
 * - On Desktop / Electron, downloads the real Invoice PDF automatically and opens wa.me externally.
 */
export async function shareInvoicePdfOnWhatsApp({
  invoiceId,
  invoiceNumber,
  whatsAppText,
  whatsAppUrl,
}: ShareInvoiceWhatsAppParams): Promise<void> {
  const safeNo = invoiceNumber.replace(/[\/\\:*?"<>|]/g, '_');
  const fileName = `Invoice-${safeNo}.pdf`;

  let pdfFile: File | null = null;
  let pdfBlobUrl: string | null = null;

  try {
    const res = await fetch(`/api/invoices/${invoiceId}/pdf`, { credentials: 'include' });
    if (res.ok) {
      const blob = await res.blob();
      pdfFile = new File([blob], fileName, { type: 'application/pdf' });
      pdfBlobUrl = URL.createObjectURL(blob);
    }
  } catch {
    // Proceed with text sharing if PDF download fails transiently
  }

  try {
    // 1. Mobile / Supported Browsers: Share actual PDF file + receipt summary directly
    if (
      pdfFile &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [pdfFile] })
    ) {
      await navigator.share({
        title: `Tax Invoice ${invoiceNumber}`,
        text: whatsAppText,
        files: [pdfFile],
      });
      toast.success(`Shared PDF Invoice ${invoiceNumber}`);
      return;
    }

    // 2. Desktop / Electron: Download real PDF ready for attachment + open WhatsApp message link
    if (pdfBlobUrl) {
      const link = document.createElement('a');
      link.href = pdfBlobUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success(`PDF downloaded (${fileName}) — attach it in the WhatsApp chat!`);
    }

    if (typeof window !== 'undefined' && (window as any).electron?.openExternal) {
      (window as any).electron.openExternal(whatsAppUrl);
    } else if (typeof window !== 'undefined') {
      window.open(whatsAppUrl, '_blank', 'noopener,noreferrer');
    }
  } catch (err: any) {
    // Ignore user cancellation of native Share Sheet
    if (err?.name !== 'AbortError') {
      if (typeof window !== 'undefined') {
        window.open(whatsAppUrl, '_blank', 'noopener,noreferrer');
      }
    }
  } finally {
    if (pdfBlobUrl) {
      setTimeout(() => URL.revokeObjectURL(pdfBlobUrl!), 5000);
    }
  }
}
