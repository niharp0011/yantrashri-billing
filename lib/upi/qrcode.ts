import QRCode from 'qrcode';

export interface UPIParams {
  upiId: string;
  payeeName: string;
  amount: number;
  invoiceNumber: string;
}

export function generateUPILink({ upiId, payeeName, amount, invoiceNumber }: UPIParams): string {
  const cleanId = (upiId || '').trim();
  const cleanName = encodeURIComponent((payeeName || 'Yantrashri').trim());
  const note = encodeURIComponent(`Bill ${invoiceNumber}`);
  const formattedAmount = Number(amount || 0).toFixed(2);

  return `upi://pay?pa=${cleanId}&pn=${cleanName}&am=${formattedAmount}&cu=INR&tn=${note}`;
}

export async function generateUPIQRCodeDataUrl(params: UPIParams): Promise<string> {
  const upiUrl = generateUPILink(params);
  try {
    return await QRCode.toDataURL(upiUrl, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 256,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
  } catch (err) {
    console.error('Error generating UPI QR code:', err);
    return '';
  }
}
