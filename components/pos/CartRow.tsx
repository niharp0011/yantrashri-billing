'use client';

import React from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { GSTCalculationItem } from '@/lib/gst/engine';

export interface CartItem extends GSTCalculationItem {
  id: string;
  discountPercent?: number;
  availableStock?: number;
  scannedUnits?: string[];
  scannedKeys?: string[];
}

interface CartRowProps {
  item: CartItem;
  onUpdateQuantity: (id: string, qty: number) => void;
  onUpdatePrice: (id: string, price: number) => void;
  onUpdateDiscountPercent: (id: string, percent: number) => void;
  onUpdateDiscountRupees: (id: string, rupees: number) => void;
  onRemoveItem: (id: string) => void;
  maxStockMessage?: string;
}

export const CartRow: React.FC<CartRowProps> = React.memo(
  ({
    item,
    onUpdateQuantity,
    onUpdatePrice,
    onUpdateDiscountPercent,
    onUpdateDiscountRupees,
    onRemoveItem,
    maxStockMessage,
  }) => {
    const lineTotal = item.quantity * item.unitPrice - item.discount;
    const isAtStockLimit = typeof item.availableStock === 'number' && item.quantity >= item.availableStock;

    return (
      <tr className="hover:bg-[#FAF8F5] transition-colors">
        <td className="py-2.5 px-3">
          <div className="font-semibold text-[#222222]">{item.productName}</div>
          <div className="text-[10px] text-[#5C5852] font-mono">
            HSN: {item.hsnCode} | {item.unit}
          </div>
          {item.scannedUnits && item.scannedUnits.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 mt-1">
              {item.scannedUnits.map((unitTag, idx) => (
                <span
                  key={`${unitTag}-${idx}`}
                  className="px-1.5 py-0.2 rounded bg-[#F5ECE2] text-[#805025] border border-[#E5DFD7] font-mono text-[9px] font-bold"
                >
                  {unitTag}
                </span>
              ))}
            </div>
          )}
        </td>

        <td className="py-2.5 px-2 text-center">
          <div className="inline-flex items-center border border-[#D4CCC0] rounded bg-[#FFFFFF]">
            <button
              type="button"
              onClick={() => onUpdateQuantity(item.id, item.quantity - 1)}
              className="p-1 hover:bg-[#F2EEE8] text-[#5C5852] transition-colors cursor-pointer"
            >
              <Minus className="w-3 h-3" />
            </button>
            <input
              type="number"
              min="1"
              max={item.availableStock}
              value={item.quantity}
              onChange={(e) => onUpdateQuantity(item.id, Number(e.target.value) || 1)}
              className="w-10 text-center text-xs font-mono font-bold bg-transparent focus:outline-hidden text-[#222222]"
            />
            <button
              type="button"
              disabled={isAtStockLimit}
              onClick={() => onUpdateQuantity(item.id, item.quantity + 1)}
              className="p-1 hover:bg-[#F2EEE8] text-[#5C5852] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title={isAtStockLimit ? maxStockMessage : undefined}
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </td>

        <td className="py-2.5 px-2 text-right">
          <input
            type="number"
            step="0.01"
            value={item.unitPrice}
            onChange={(e) => onUpdatePrice(item.id, Number(e.target.value) || 0)}
            className="w-20 text-right font-mono text-xs px-1.5 py-0.5 rounded border border-[#D4CCC0] bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
          />
        </td>

        {/* Percentage (%) and Rupees (₹) Discount Inputs */}
        <td className="py-2.5 px-2 text-right">
          <div className="flex items-center justify-end gap-1">
            <div className="relative">
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                placeholder="0"
                value={item.discountPercent || ''}
                onChange={(e) => onUpdateDiscountPercent(item.id, Number(e.target.value) || 0)}
                className="w-12 text-right font-mono text-xs pr-4 py-0.5 rounded border border-[#D4CCC0] bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
                title="Discount in Percentage (%)"
              />
              <span className="text-[10px] text-[#8A8278] absolute right-1 top-1 pointer-events-none">%</span>
            </div>
            <div className="relative">
              <input
                type="number"
                step="0.01"
                placeholder="0.00"
                value={item.discount || ''}
                onChange={(e) => onUpdateDiscountRupees(item.id, Number(e.target.value) || 0)}
                className="w-16 text-right font-mono text-xs px-1.5 py-0.5 rounded border border-[#D4CCC0] bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden font-semibold"
                title="Discount in Rupees (₹)"
              />
            </div>
          </div>
        </td>

        <td className="py-2.5 px-2 text-center">
          <span className="px-1.5 py-0.5 rounded bg-[#F5ECE2] text-[#805025] font-bold border border-[#E5DFD7] text-[10px]">
            {item.gstRate}%
          </span>
        </td>

        <td className="py-2.5 px-3 text-right font-bold font-mono tabular-nums text-[#222222]">
          ₹{lineTotal.toFixed(2)}
        </td>

        <td className="py-2.5 px-2 text-center">
          <button
            type="button"
            onClick={() => onRemoveItem(item.id)}
            className="text-[#8A8278] hover:text-[#B91C1C] transition-colors p-1 cursor-pointer"
            title="Remove item"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </td>
      </tr>
    );
  }
);

CartRow.displayName = 'CartRow';
