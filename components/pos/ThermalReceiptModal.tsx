'use client';

import React, { useState, useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import { AppLoader } from '@/components/ui/AppLoader';

export type ReceiptSize = '58mm' | '80mm';

interface ThermalReceiptModalProps {
  invoice: any;
  profile: any;
  upiQrUrl?: string;
  onClose: () => void;
}

export const ThermalReceiptModal: React.FC<ThermalReceiptModalProps> = ({
  invoice,
  profile,
  upiQrUrl,
  onClose,
}) => {
  if (!invoice) return null;

  const [receiptSize, setReceiptSize] = useState<ReceiptSize>('80mm');
  const [isPrinting, setIsPrinting] = useState(false);

  // Load remembered default receipt size from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem('yantrashri_receipt_size');
      if (saved === '58mm' || saved === '80mm') {
        setReceiptSize(saved);
      }
    } catch {
      // ignore in environments without localStorage
    }
  }, []);

  // Update size & remember in localStorage
  const handleSizeChange = (size: ReceiptSize) => {
    setReceiptSize(size);
    try {
      localStorage.setItem('yantrashri_receipt_size', size);
    } catch {
      // ignore
    }
  };

  const is58mm = receiptSize === '58mm';

  const handlePrint = () => {
    if (isPrinting) return;
    const receiptElement = document.getElementById('thermal-receipt');
    if (!receiptElement) return;
    setIsPrinting(true);

    const pageSize = is58mm ? '58mm auto' : '80mm auto';
    const bodyWidth = is58mm ? '52mm' : '74mm';
    const fontSize = is58mm ? '9.5px' : '11px';

    // Create a dedicated isolated hidden iframe for clean thermal receipt printing
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document || iframe.contentDocument;
    if (!doc) {
      iframe.remove();
      return;
    }

    const safeInvTitle = String(invoice.invoiceNumber || 'bill').replace(/[<>&"']/g, '');
    const receiptHtml = receiptElement.outerHTML;
    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Receipt-${safeInvTitle}-${receiptSize}</title>
          <meta charset="utf-8" />
          <style>
            @page {
              size: ${pageSize};
              margin: 1.5mm;
            }
            * {
              box-sizing: border-box;
              margin: 0;
              padding: 0;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Courier New", Courier, monospace;
              font-size: ${fontSize};
              line-height: 1.3;
              color: #111111;
              background-color: #ffffff;
              width: ${bodyWidth};
              margin: 0 auto;
              padding: 1.5mm 0;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            #thermal-receipt {
              width: 100% !important;
              box-shadow: none !important;
              border: none !important;
              padding: 0 !important;
              background: #ffffff !important;
              color: #111111 !important;
            }
            table {
              width: 100% !important;
              border-collapse: collapse !important;
              table-layout: fixed !important;
            }
            td, th {
              vertical-align: top;
            }
            img {
              max-width: 100% !important;
              height: auto !important;
              display: block !important;
              margin: 0 auto !important;
            }
            button, .no-print, nav, aside, header {
              display: none !important;
            }
          </style>
        </head>
        <body>
          ${receiptHtml}
        </body>
      </html>
    `);
    doc.close();

    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch (err) {
        console.error('Print iframe error:', err);
      } finally {
        setIsPrinting(false);
        setTimeout(() => {
          iframe.remove();
        }, 1500);
      }
    }, 250);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto no-print">
      <div className="relative w-[95vw] sm:w-full max-w-sm max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl shadow-xl border border-[#E5DFD7] my-auto">
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#222222] text-[#FAF8F5] border-b border-[#333333]">
          <div className="flex items-center gap-2 text-xs font-bold">
            <Printer className="w-4 h-4 text-[#A66A35]" />
            <span>Thermal Receipt ({is58mm ? '58mm Compact' : '80mm Standard'})</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#E5DFD7]/70 hover:text-white hover:bg-[#333333] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Size Selection Segmented Bar */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#FAF8F5] border-b border-[#E5DFD7]">
          <span className="text-[11px] font-semibold text-[#5C5852]">Slip Format:</span>
          <div className="flex gap-1 bg-[#FFFFFF] p-0.5 rounded-lg border border-[#E5DFD7] shadow-2xs text-[11px]">
            <button
              type="button"
              onClick={() => handleSizeChange('58mm')}
              className={`px-3 py-1 rounded-md font-semibold transition-all cursor-pointer ${
                is58mm
                  ? 'bg-[#A66A35] text-white shadow-2xs'
                  : 'text-[#5C5852] hover:text-[#222222] hover:bg-[#F5ECE2]'
              }`}
            >
              Small (58mm)
            </button>
            <button
              type="button"
              onClick={() => handleSizeChange('80mm')}
              className={`px-3 py-1 rounded-md font-semibold transition-all cursor-pointer ${
                !is58mm
                  ? 'bg-[#A66A35] text-white shadow-2xs'
                  : 'text-[#5C5852] hover:text-[#222222] hover:bg-[#F5ECE2]'
              }`}
            >
              Large (80mm)
            </button>
          </div>
        </div>

        {/* Printable Thermal Paper Body (Shared Preview & Print Template) */}
        <div className="p-4 md:p-6 bg-[#FAF8F5] flex justify-center transition-all duration-200">
          <div
            id="thermal-receipt"
            style={{
              width: is58mm ? '52mm' : '74mm',
              maxWidth: is58mm ? '52mm' : '74mm',
              padding: is58mm ? '8px 4px' : '12px 8px',
              fontSize: is58mm ? '9.5px' : '11px',
              lineHeight: 1.3,
              backgroundColor: '#FFFFFF',
              color: '#111111',
              fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Courier New", Courier, monospace',
              boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
              border: '1px solid #E5DFD7',
              boxSizing: 'border-box',
            }}
          >
            {/* Store Header */}
            <div
              style={{
                textAlign: 'center',
                paddingBottom: '6px',
                borderBottom: '1px dashed #777777',
              }}
            >
              <div
                style={{
                  fontWeight: 'bold',
                  fontSize: is58mm ? '11px' : '13px',
                  textTransform: 'uppercase',
                  color: '#111111',
                  letterSpacing: '0.3px',
                }}
              >
                {profile?.name || ''}
              </div>
              {profile?.tradeName && profile.tradeName !== profile?.name && (
                <div style={{ fontSize: is58mm ? '9px' : '10px', color: '#444444' }}>
                  {profile.tradeName}
                </div>
              )}
              {[profile?.address, profile?.city].filter(Boolean).length > 0 && (
                <div style={{ fontSize: is58mm ? '8.5px' : '9px', color: '#555555', marginTop: '1px' }}>
                  {[profile?.address, profile?.city].filter(Boolean).join(', ')}
                </div>
              )}
              {profile?.phone && (
                <div style={{ fontSize: is58mm ? '8.5px' : '9px', color: '#555555' }}>
                  Phone: {profile.phone}
                </div>
              )}
              {profile?.gstin && (
                <div style={{ fontSize: is58mm ? '8.5px' : '9px', fontWeight: 'bold', color: '#222222', marginTop: '2px' }}>
                  GSTIN: {profile.gstin}
                </div>
              )}
            </div>

            {/* Bill Details */}
            <div
              style={{
                padding: '6px 0',
                borderBottom: '1px dashed #777777',
                fontSize: is58mm ? '9px' : '10px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 600 }}>Bill: {invoice.invoiceNumber}</span>
                <span>{invoice.invoiceType}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#555555', marginTop: '1px' }}>
                <span>Date: {new Date(invoice.date).toLocaleDateString('en-IN')}</span>
                <span>
                  {new Date(invoice.date).toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <div style={{ marginTop: '2px' }}>
                <span style={{ color: '#555555' }}>Customer: </span>
                <span style={{ fontWeight: 600 }}>{invoice.customerName}</span>
              </div>
              {invoice.customerPhone && (
                <div style={{ color: '#555555' }}>Phone: {invoice.customerPhone}</div>
              )}
            </div>

            {/* Items Table (Fixed Layout - Zero Column Overlap or Merged Numbers) */}
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                tableLayout: 'fixed',
                marginTop: '4px',
                marginBottom: '4px',
              }}
            >
              <thead>
                <tr
                  style={{
                    borderBottom: '1px solid #333333',
                    fontSize: is58mm ? '8.5px' : '9.5px',
                    fontWeight: 'bold',
                    color: '#222222',
                  }}
                >
                  <th style={{ width: '44%', textAlign: 'left', padding: '3px 2px 3px 0' }}>ITEM</th>
                  <th style={{ width: '12%', textAlign: 'center', padding: '3px 2px' }}>QTY</th>
                  <th style={{ width: '20%', textAlign: 'right', padding: '3px 2px' }}>RATE</th>
                  <th style={{ width: '24%', textAlign: 'right', padding: '3px 0 3px 2px' }}>AMT</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items?.map((it: any, idx: number) => (
                  <tr
                    key={idx}
                    style={{
                      borderBottom: '1px dashed #E5DFD7',
                      fontSize: is58mm ? '9px' : '10px',
                    }}
                  >
                    <td
                      style={{
                        width: '44%',
                        textAlign: 'left',
                        padding: '3px 2px 3px 0',
                        wordBreak: 'break-word',
                        overflow: 'hidden',
                      }}
                    >
                      {it.productName}
                    </td>
                    <td
                      style={{
                        width: '12%',
                        textAlign: 'center',
                        padding: '3px 2px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {it.quantity}
                    </td>
                    <td
                      style={{
                        width: '20%',
                        textAlign: 'right',
                        padding: '3px 2px',
                        whiteSpace: 'nowrap',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {it.unitPrice.toFixed(2)}
                    </td>
                    <td
                      style={{
                        width: '24%',
                        textAlign: 'right',
                        padding: '3px 0 3px 2px',
                        whiteSpace: 'nowrap',
                        fontVariantNumeric: 'tabular-nums',
                        fontWeight: 600,
                      }}
                    >
                      {it.totalAmount.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals & Tax Calculation Breakdown */}
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: is58mm ? '9px' : '10px',
                borderTop: '1px solid #777777',
                paddingTop: '4px',
              }}
            >
              <tbody>
                <tr>
                  <td style={{ textAlign: 'left', padding: '1.5px 0' }}>Subtotal:</td>
                  <td style={{ textAlign: 'right', padding: '1.5px 0', fontVariantNumeric: 'tabular-nums' }}>
                    Rs. {invoice.subTotal.toFixed(2)}
                  </td>
                </tr>
                {invoice.discountTotal > 0 && (
                  <tr>
                    <td style={{ textAlign: 'left', padding: '1.5px 0' }}>Discount:</td>
                    <td style={{ textAlign: 'right', padding: '1.5px 0', fontVariantNumeric: 'tabular-nums' }}>
                      -Rs. {invoice.discountTotal.toFixed(2)}
                    </td>
                  </tr>
                )}
                {invoice.cgstTotal > 0 && (
                  <tr>
                    <td style={{ textAlign: 'left', padding: '1.5px 0' }}>CGST:</td>
                    <td style={{ textAlign: 'right', padding: '1.5px 0', fontVariantNumeric: 'tabular-nums' }}>
                      Rs. {invoice.cgstTotal.toFixed(2)}
                    </td>
                  </tr>
                )}
                {invoice.sgstTotal > 0 && (
                  <tr>
                    <td style={{ textAlign: 'left', padding: '1.5px 0' }}>SGST:</td>
                    <td style={{ textAlign: 'right', padding: '1.5px 0', fontVariantNumeric: 'tabular-nums' }}>
                      Rs. {invoice.sgstTotal.toFixed(2)}
                    </td>
                  </tr>
                )}
                {invoice.igstTotal > 0 && (
                  <tr>
                    <td style={{ textAlign: 'left', padding: '1.5px 0' }}>IGST:</td>
                    <td style={{ textAlign: 'right', padding: '1.5px 0', fontVariantNumeric: 'tabular-nums' }}>
                      Rs. {invoice.igstTotal.toFixed(2)}
                    </td>
                  </tr>
                )}
                {invoice.roundOff !== 0 && (
                  <tr>
                    <td style={{ textAlign: 'left', padding: '1.5px 0' }}>Round Off:</td>
                    <td style={{ textAlign: 'right', padding: '1.5px 0', fontVariantNumeric: 'tabular-nums' }}>
                      Rs. {invoice.roundOff.toFixed(2)}
                    </td>
                  </tr>
                )}
                <tr
                  style={{
                    borderTop: '1px solid #222222',
                    fontWeight: 'bold',
                    fontSize: is58mm ? '11px' : '12px',
                    color: '#000000',
                  }}
                >
                  <td style={{ textAlign: 'left', padding: '4px 0 2px 0' }}>GRAND TOTAL:</td>
                  <td style={{ textAlign: 'right', padding: '4px 0 2px 0', fontVariantNumeric: 'tabular-nums' }}>
                    Rs. {invoice.grandTotal.toFixed(2)}
                  </td>
                </tr>
                <tr style={{ fontSize: is58mm ? '8.5px' : '9px', color: '#555555' }}>
                  <td style={{ textAlign: 'left', padding: '1.5px 0' }}>Mode: {invoice.paymentMode}</td>
                  <td style={{ textAlign: 'right', padding: '1.5px 0' }}>Paid: Rs. {invoice.paidAmount.toFixed(2)}</td>
                </tr>
                {invoice.balanceAmount > 0 && (
                  <tr style={{ fontWeight: 'bold', color: '#B91C1C', fontSize: is58mm ? '9px' : '10px' }}>
                    <td style={{ textAlign: 'left', padding: '2px 0' }}>Balance Due:</td>
                    <td style={{ textAlign: 'right', padding: '2px 0', fontVariantNumeric: 'tabular-nums' }}>
                      Rs. {invoice.balanceAmount.toFixed(2)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Conditional UPI QR Code (Only if Balance Due) OR Paid in Full Badge */}
            {invoice.balanceAmount > 0 ? (
              upiQrUrl && (
                <div
                  style={{
                    padding: '6px 0',
                    textAlign: 'center',
                    borderTop: '1px dashed #777777',
                    marginTop: '4px',
                  }}
                >
                  <div style={{ fontSize: is58mm ? '8px' : '9px', fontWeight: 'bold', marginBottom: '3px' }}>
                    SCAN UPI TO PAY (Rs. {invoice.balanceAmount.toFixed(2)})
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center' }}>
                    <img
                      src={upiQrUrl}
                      alt="UPI QR"
                      style={{
                        width: is58mm ? '76px' : '96px',
                        height: is58mm ? '76px' : '96px',
                        objectFit: 'contain',
                        margin: '0 auto',
                      }}
                    />
                  </div>
                  <div style={{ fontSize: '8px', color: '#555555', marginTop: '2px' }}>{profile?.upiId}</div>
                </div>
              )
            ) : (
              <div
                style={{
                  padding: '6px 0',
                  textAlign: 'center',
                  borderTop: '1px dashed #777777',
                  marginTop: '4px',
                }}
              >
                <div style={{ fontSize: is58mm ? '9px' : '10.5px', fontWeight: 'bold', color: '#166534', letterSpacing: '0.5px' }}>
                  ✓ PAID IN FULL
                </div>
                <div style={{ fontSize: is58mm ? '8px' : '9px', color: '#555555', marginTop: '2px' }}>
                  Mode: {invoice.paymentMode || 'CASH'} • Thank you!
                </div>
              </div>
            )}

            {/* Footer */}
            <div
              style={{
                paddingTop: '6px',
                textAlign: 'center',
                borderTop: '1px dashed #777777',
                fontSize: is58mm ? '8px' : '9px',
                color: '#444444',
                marginTop: '4px',
              }}
            >
              <div style={{ fontWeight: 600 }}>*** THANK YOU! VISIT AGAIN ***</div>
              <div style={{ fontSize: '7.5px', color: '#777777', marginTop: '2px' }}>
                Powered by Yantrashri Technologies
              </div>
            </div>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="p-3 bg-[#FFFFFF] border-t border-[#E5DFD7] flex gap-2">
          <button
            type="button"
            disabled={isPrinting}
            onClick={handlePrint}
            className="flex-1 py-2 px-4 rounded-md bg-[#A66A35] hover:bg-[#805025] text-white font-medium text-xs flex items-center justify-center gap-1.5 shadow-2xs transition-all disabled:opacity-50 cursor-pointer active:scale-[0.99]"
          >
            {isPrinting ? <AppLoader size="sm" onDark /> : <Printer className="w-4 h-4" />}
            <span>{isPrinting ? 'Preparing Print...' : `Print Receipt (${is58mm ? '58mm' : '80mm'})`}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="py-2 px-4 rounded-md border border-[#E5DFD7] text-[#222222] hover:bg-[#F2EEE8] text-xs font-medium cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
