'use client';

import React, { useState, useEffect, useRef } from 'react';
import { X, Printer, Barcode as BarcodeIcon } from 'lucide-react';
import JsBarcode from 'jsbarcode';
import { formatUnitBarcode } from '@/lib/pos/barcode';

interface BarcodeStickerModalProps {
  products: any[];
  profile: any;
  onClose: () => void;
}

function BarcodeSvgItem({ value }: { value: string }) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (svgRef.current && value) {
      try {
        JsBarcode(svgRef.current, value, {
          format: 'CODE128',
          width: value.length > 16 ? 1.05 : 1.3,
          height: 32,
          displayValue: true,
          font: 'monospace',
          fontSize: 8.5,
          textMargin: 2,
          margin: 6,
          background: '#ffffff',
          lineColor: '#000000',
        });
      } catch (err) {
        console.warn('Barcode render error for:', value, err);
      }
    }
  }, [value]);

  return <svg ref={svgRef} className="max-w-full h-auto mx-auto block" />;
}

export const BarcodeStickerModal: React.FC<BarcodeStickerModalProps> = ({
  products,
  profile,
  onClose,
}) => {
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id || '');
  const [count, setCount] = useState(5);
  const [columns, setColumns] = useState<3 | 4>(3);
  const [serializedMode, setSerializedMode] = useState(true);
  const [startSerial, setStartSerial] = useState(1);

  const selectedProduct = products.find((p) => p.id === selectedProductId) || products[0];
  const barcodeValue = (selectedProduct?.barcode || selectedProduct?.sku || 'YNT-ITEM').trim();

  const handlePrint = () => {
    const stickerGrid = document.getElementById('barcode-printable-sheet');
    if (!stickerGrid) return;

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

    const safeTitleSku = String(selectedProduct?.sku || 'labels').replace(/[<>&"']/g, '');
    const gridHtml = stickerGrid.innerHTML;

    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Barcode-Stickers-${safeTitleSku}</title>
          <meta charset="utf-8" />
          <style>
            @page {
              size: A4 portrait;
              margin: 6mm 8mm;
            }
            * {
              box-sizing: border-box;
              margin: 0;
              padding: 0;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
              background: #ffffff;
              color: #111111;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .sheet-grid {
              display: grid;
              grid-template-columns: repeat(${columns}, 1fr);
              gap: 3.5mm;
              width: 100%;
            }
            .sticker-cell {
              border: 1px dashed #777777;
              border-radius: 4px;
              padding: 3mm 2.5mm;
              text-align: center;
              page-break-inside: avoid;
              background: #ffffff;
            }
            .store-name {
              font-size: 7.5pt;
              font-weight: 700;
              text-transform: uppercase;
              color: #444444;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .prod-name {
              font-size: 8.5pt;
              font-weight: 800;
              margin-top: 1mm;
              color: #000000;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .barcode-wrap {
              margin: 1.5mm 0;
              display: flex;
              justify-content: center;
            }
            svg {
              max-width: 100%;
              height: auto;
              display: block;
              margin: 0 auto;
            }
            .meta-row {
              display: flex;
              justify-content: space-between;
              align-items: center;
              font-size: 7.5pt;
              font-weight: bold;
              margin-top: 1mm;
              padding: 0 1mm;
              color: #333333;
            }
            .mrp-badge {
              font-size: 8.5pt;
              font-weight: 900;
              color: #000000;
            }
          </style>
        </head>
        <body>
          <div class="sheet-grid">
            ${gridHtml}
          </div>
        </body>
      </html>
    `);
    doc.close();

    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch (e) {
        console.error(e);
      } finally {
        setTimeout(() => iframe.remove(), 2500);
      }
    }, 400);
  };

  const stickers = Array.from({ length: Math.max(1, count) });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/50 backdrop-blur-xs p-4 overflow-y-auto no-print">
      <div className="w-[95vw] sm:w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-2xl border border-[#E5DFD7] shadow-xl my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-[#FAF8F5] text-[#222222] border-b border-[#E5DFD7]">
          <div className="flex items-center gap-2">
            <BarcodeIcon className="w-5 h-5 text-[#A66A35]" />
            <div>
              <span className="font-bold text-sm text-[#222222]">Code-128 Barcode Sticker Sheet</span>
              <span className="text-[11px] text-[#5C5852] ml-2 font-normal hidden sm:inline">
                A4 Sticker Sheet (Laser / Inkjet / Thermal)
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-[#5C5852] hover:text-[#222222] hover:bg-[#F2EEE8] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls */}
        <div className="p-4 sm:p-5 border-b border-[#E5DFD7] bg-[#FAF8F5] flex flex-wrap items-end gap-3 text-xs">
          <div className="flex-1 min-w-[220px]">
            <label className="block font-semibold text-[#222222] mb-1">Select Item:</label>
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="w-full bg-[#FFFFFF] border border-[#D4CCC0] rounded-lg px-3 py-2 text-[#222222] focus:border-[#A66A35] focus:outline-hidden font-medium"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (SKU: {p.sku} | Rs. {p.sellingPrice})
                </option>
              ))}
            </select>
          </div>

          <div className="w-20">
            <label className="block font-semibold text-[#222222] mb-1">Quantity:</label>
            <input
              type="number"
              min={1}
              max={65}
              value={count}
              onChange={(e) => setCount(Math.min(65, Math.max(1, Number(e.target.value) || 1)))}
              className="w-full bg-[#FFFFFF] border border-[#D4CCC0] rounded-lg px-3 py-2 font-mono text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
            />
          </div>

          <div className="w-44">
            <label className="block font-semibold text-[#222222] mb-1">Unit Serial Mode:</label>
            <div className="flex rounded-lg border border-[#D4CCC0] bg-[#FFFFFF] p-0.5">
              <button
                type="button"
                onClick={() => setSerializedMode(true)}
                className={`flex-1 py-1.5 px-2 rounded-md font-semibold text-center transition-all cursor-pointer ${
                  serializedMode ? 'bg-[#A66A35] text-white shadow-2xs' : 'text-[#5C5852] hover:text-[#222222]'
                }`}
              >
                Per-Unit (#001)
              </button>
              <button
                type="button"
                onClick={() => setSerializedMode(false)}
                className={`flex-1 py-1.5 px-2 rounded-md font-semibold text-center transition-all cursor-pointer ${
                  !serializedMode ? 'bg-[#A66A35] text-white shadow-2xs' : 'text-[#5C5852] hover:text-[#222222]'
                }`}
              >
                Same SKU
              </button>
            </div>
          </div>

          {serializedMode && (
            <div className="w-20">
              <label className="block font-semibold text-[#222222] mb-1">Start #:</label>
              <input
                type="number"
                min={1}
                max={9999}
                value={startSerial}
                onChange={(e) => setStartSerial(Math.max(1, Number(e.target.value) || 1))}
                className="w-full bg-[#FFFFFF] border border-[#D4CCC0] rounded-lg px-2.5 py-2 font-mono text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                title="Starting unit serial number (e.g. 1 -> #001)"
              />
            </div>
          )}

          <div className="w-32">
            <label className="block font-semibold text-[#222222] mb-1">Columns / Row:</label>
            <div className="flex rounded-lg border border-[#D4CCC0] bg-[#FFFFFF] p-0.5">
              <button
                type="button"
                onClick={() => setColumns(3)}
                className={`flex-1 py-1.5 rounded-md font-semibold text-center transition-all ${
                  columns === 3 ? 'bg-[#A66A35] text-white shadow-2xs' : 'text-[#5C5852] hover:text-[#222222]'
                }`}
              >
                3 Cols
              </button>
              <button
                type="button"
                onClick={() => setColumns(4)}
                className={`flex-1 py-1.5 rounded-md font-semibold text-center transition-all ${
                  columns === 4 ? 'bg-[#A66A35] text-white shadow-2xs' : 'text-[#5C5852] hover:text-[#222222]'
                }`}
              >
                4 Cols
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePrint}
            className="py-2 px-5 rounded-lg bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs flex items-center gap-2 shadow-2xs transition-all cursor-pointer h-9"
          >
            <Printer className="w-4 h-4" />
            <span>Print Sticker Sheet</span>
          </button>
        </div>

        {/* Printable Grid Preview */}
        <div className="p-4 sm:p-6 max-h-[460px] overflow-y-auto bg-[#F2EEE8]/40">
          <div
            id="barcode-printable-sheet"
            className={`grid gap-3 bg-[#FFFFFF] p-4 rounded-xl border border-[#E5DFD7] shadow-2xs ${
              columns === 3 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'
            }`}
          >
            {stickers.map((_, i) => {
              const unitIndex = startSerial + i;
              const stickerBarcode = serializedMode
                ? formatUnitBarcode(barcodeValue, unitIndex)
                : barcodeValue;
              const unitTag = serializedMode ? `#${String(unitIndex).padStart(3, '0')}` : selectedProduct?.sku;
              return (
                <div
                  key={`${stickerBarcode}-${i}`}
                  className="sticker-cell border border-dashed border-[#D4CCC0] p-3 rounded-lg text-center bg-[#FFFFFF] text-[#222222] font-sans shadow-2xs hover:border-[#A66A35] transition-colors"
                >
                  <div className="store-name text-[9.5px] font-bold uppercase tracking-tight text-[#5C5852] truncate">
                    {profile?.name || ''}
                  </div>
                  <div className="prod-name text-[10.5px] font-extrabold truncate mt-0.5 text-[#222222]">
                    {selectedProduct?.name}
                  </div>
                  {/* Real High-Density Scannable Code-128 SVG Barcode */}
                  <div className="barcode-wrap my-1.5 flex justify-center items-center bg-[#FFFFFF] py-0.5">
                    <BarcodeSvgItem value={stickerBarcode} />
                  </div>
                  <div className="meta-row flex justify-between items-center text-[9px] font-mono font-bold mt-1 px-1 text-[#5C5852]">
                    <span className="truncate max-w-[95px]">
                      {serializedMode ? `${selectedProduct?.sku} ${unitTag}` : unitTag}
                    </span>
                    <span className="mrp-badge text-xs font-black text-[#222222]">
                      MRP: Rs. {selectedProduct?.mrp || selectedProduct?.sellingPrice}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer info bar */}
        <div className="px-5 py-3 bg-[#FAF8F5] border-t border-[#E5DFD7] flex items-center justify-between text-[11px] text-[#5C5852]">
          <span>Format: Standard Code-128 (Alphanumeric SKU & Barcode)</span>
          <span className="font-semibold text-[#A66A35]">{stickers.length} Label(s) ready</span>
        </div>
      </div>
    </div>
  );
};
