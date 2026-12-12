/**
 * Client-Side In-Memory Cache for Instant Sub-10ms POS Billing
 * Pre-caches products, customers, godowns, and units.
 * Supports instantaneous local search across name, sku, barcode & HSN.
 */

interface CacheStore {
  products: any[] | null;
  customers: any[] | null;
  godowns: any[] | null;
  units: any[] | null;
  lastFetchedAt: number;
}

const cache: CacheStore = {
  products: null,
  customers: null,
  godowns: null,
  units: null,
  lastFetchedAt: 0,
};

const CACHE_TTL_MS = 60000; // 1 minute fresh window (auto-revalidates or invalidated on mutation)

export const posCache = {
  getProducts(): any[] | null {
    if (!cache.products) return null;
    if (Date.now() - cache.lastFetchedAt > CACHE_TTL_MS) return null;
    return cache.products;
  },

  setProducts(products: any[]) {
    cache.products = products;
    cache.lastFetchedAt = Date.now();
  },

  getCustomers(): any[] | null {
    return cache.customers;
  },

  setCustomers(customers: any[]) {
    cache.customers = customers;
  },

  getUnits(): any[] | null {
    return cache.units;
  },

  setUnits(units: any[]) {
    cache.units = units;
  },

  invalidate() {
    cache.products = null;
    cache.customers = null;
    cache.lastFetchedAt = 0;
  },

  /**
   * Instantaneous synchronous in-memory search (< 5ms response)
   */
  searchLocally(query: string, limit = 20): any[] {
    if (!cache.products || !query.trim()) return [];
    const q = query.trim().toLowerCase();

    const matches: any[] = [];
    for (const p of cache.products) {
      if (
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        (p.hsnCode && p.hsnCode.toLowerCase().includes(q)) ||
        (p.nameHi && p.nameHi.toLowerCase().includes(q)) ||
        (p.nameGu && p.nameGu.toLowerCase().includes(q))
      ) {
        matches.push(p);
        if (matches.length >= limit) break;
      }
    }
    return matches;
  },
};
