export interface ParsedBarcode {
  fullCode: string;
  normalizedFull: string;
  baseCode: string;
  normalizedBase: string;
  unitTag: string | null;
  isSerialized: boolean;
}

/**
 * Parse a scanned barcode or SKU string into its base product code and optional per-unit serial suffix.
 * Supports:
 * - "AASH-ATT-5KG-01#001" -> baseCode: "AASH-ATT-5KG-01", unitTag: "#001"
 * - "AASH-ATT-5KG-01-U01" -> baseCode: "AASH-ATT-5KG-01", unitTag: "-U01"
 * - "AASH-ATT-5KG-01"     -> baseCode: "AASH-ATT-5KG-01", unitTag: null
 */
export function parseSerializedBarcode(rawCode: string): ParsedBarcode {
  const fullCode = rawCode.trim();
  const normalizedFull = fullCode.toLowerCase();

  const hashIdx = fullCode.lastIndexOf('#');
  if (hashIdx > 0 && hashIdx < fullCode.length - 1) {
    const baseCode = fullCode.slice(0, hashIdx).trim();
    const suffix = fullCode.slice(hashIdx).trim();
    if (baseCode && /^#[A-Za-z0-9_-]+$/.test(suffix)) {
      return {
        fullCode,
        normalizedFull,
        baseCode,
        normalizedBase: baseCode.toLowerCase(),
        unitTag: suffix,
        isSerialized: true,
      };
    }
  }

  const dashUnitMatch = fullCode.match(/^(.+?)(-U\d+)$/i);
  if (dashUnitMatch && dashUnitMatch[1].trim()) {
    const baseCode = dashUnitMatch[1].trim();
    const suffix = dashUnitMatch[2].trim();
    return {
      fullCode,
      normalizedFull,
      baseCode,
      normalizedBase: baseCode.toLowerCase(),
      unitTag: suffix,
      isSerialized: true,
    };
  }

  return {
    fullCode,
    normalizedFull,
    baseCode: fullCode,
    normalizedBase: normalizedFull,
    unitTag: null,
    isSerialized: false,
  };
}

/**
 * Format a serialized unit-level barcode label (e.g. "SKU-01#001").
 */
export function formatUnitBarcode(baseCode: string, index1Based: number, padLength = 3): string {
  const cleanBase = baseCode.trim();
  const serial = String(Math.max(1, index1Based)).padStart(padLength, '0');
  return `${cleanBase}#${serial}`;
}

/**
 * Find the matching inventory product for either an exact barcode/SKU
 * or the parent product SKU/barcode of a serialized unit barcode.
 */
export function findProductForBarcode(products: any[], parsed: ParsedBarcode): any | undefined {
  if (!Array.isArray(products) || !parsed.normalizedFull) return undefined;

  // 1. Exact full match against barcode or sku
  const exactFull = products.find(
    (p) =>
      p?.barcode?.trim().toLowerCase() === parsed.normalizedFull ||
      p?.sku?.trim().toLowerCase() === parsed.normalizedFull
  );
  if (exactFull) return exactFull;

  // 2. If serialized (#001 / -U01), match parent product barcode or sku
  if (parsed.isSerialized) {
    return products.find(
      (p) =>
        p?.barcode?.trim().toLowerCase() === parsed.normalizedBase ||
        p?.sku?.trim().toLowerCase() === parsed.normalizedBase
    );
  }

  return undefined;
}
