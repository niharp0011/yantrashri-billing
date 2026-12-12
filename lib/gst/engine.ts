export interface GSTCalculationItem {
  id?: string;
  productId?: string;
  productName: string;
  sku?: string;
  hsnCode?: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discount: number; // flat amount or value
  gstRate: number; // e.g. 0, 5, 12, 18, 28
  isTaxInclusive?: boolean;
}

export interface CalculatedItem extends GSTCalculationItem {
  taxableAmount: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  taxAmount: number;
  totalAmount: number;
}

export interface InvoiceCalculationResult {
  items: CalculatedItem[];
  subTotal: number;
  discountTotal: number;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  taxTotal: number;
  extraCharges: number;
  roundOff: number;
  grandTotal: number;
  isIntraState: boolean;
}

export const INDIAN_STATES: Record<string, string> = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '25': 'Daman & Diu',
  '26': 'Dadra & Nagar Haveli',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh (Old)',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh (New)',
  '38': 'Ladakh',
};

export function extractStateCodeFromGstin(gstin?: string | null): string | null {
  if (!gstin || gstin.trim().length < 2) return null;
  const code = gstin.trim().substring(0, 2);
  if (INDIAN_STATES[code]) return code;
  return null;
}

export function validateGstin(gstin: string): boolean {
  const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  return gstinRegex.test(gstin.trim());
}

export function calculateInvoiceTotals(
  items: GSTCalculationItem[],
  businessStateCode: string = '24',
  placeOfSupplyStateCode: string = '24',
  extraCharges: number = 0
): InvoiceCalculationResult {
  const isIntraState = (businessStateCode || '24').trim() === (placeOfSupplyStateCode || '24').trim();

  let subTotal = 0;
  let discountTotal = 0;
  let taxableTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  const calculatedItems: CalculatedItem[] = items.map((item) => {
    const qty = Number(item.quantity) || 0;
    const price = Number(item.unitPrice) || 0;
    const disc = Number(item.discount) || 0;
    const gstPct = Number(item.gstRate) || 0;

    let taxable = 0;
    let cgstRate = 0;
    let sgstRate = 0;
    let igstRate = 0;
    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;

    if (item.isTaxInclusive && gstPct > 0) {
      const gross = qty * price - disc;
      taxable = gross / (1 + gstPct / 100);
    } else {
      taxable = qty * price - disc;
    }

    taxable = Math.max(0, taxable);

    if (isIntraState) {
      cgstRate = gstPct / 2;
      sgstRate = gstPct / 2;
      cgstAmount = (taxable * cgstRate) / 100;
      sgstAmount = (taxable * sgstRate) / 100;
    } else {
      igstRate = gstPct;
      igstAmount = (taxable * igstRate) / 100;
    }

    const taxAmount = cgstAmount + sgstAmount + igstAmount;
    const totalAmount = taxable + taxAmount;

    subTotal += qty * price;
    discountTotal += disc;
    taxableTotal += taxable;
    cgstTotal += cgstAmount;
    sgstTotal += sgstAmount;
    igstTotal += igstAmount;

    return {
      ...item,
      taxableAmount: Number(taxable.toFixed(2)),
      cgstRate,
      cgstAmount: Number(cgstAmount.toFixed(2)),
      sgstRate,
      sgstAmount: Number(sgstAmount.toFixed(2)),
      igstRate,
      igstAmount: Number(igstAmount.toFixed(2)),
      taxAmount: Number(taxAmount.toFixed(2)),
      totalAmount: Number(totalAmount.toFixed(2)),
    };
  });

  const taxTotal = cgstTotal + sgstTotal + igstTotal;
  const rawGrandTotal = taxableTotal + taxTotal + (Number(extraCharges) || 0);
  const roundedGrandTotal = Math.round(rawGrandTotal);
  const roundOff = Number((roundedGrandTotal - rawGrandTotal).toFixed(2));

  return {
    items: calculatedItems,
    subTotal: Number(subTotal.toFixed(2)),
    discountTotal: Number(discountTotal.toFixed(2)),
    taxableTotal: Number(taxableTotal.toFixed(2)),
    cgstTotal: Number(cgstTotal.toFixed(2)),
    sgstTotal: Number(sgstTotal.toFixed(2)),
    igstTotal: Number(igstTotal.toFixed(2)),
    taxTotal: Number(taxTotal.toFixed(2)),
    extraCharges: Number(extraCharges || 0),
    roundOff,
    grandTotal: roundedGrandTotal,
    isIntraState,
  };
}
