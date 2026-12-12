import { prisma } from '@/lib/prisma';

/**
 * Recalculates and updates the live Khata currentBalance of a customer
 * based on their opening balance and all chronological ledger entries.
 */
export async function recalculateCustomerBalance(
  customerId: string,
  txClient?: any
): Promise<number> {
  const db = txClient || prisma;

  const customer = await db.customer.findUnique({
    where: { id: customerId },
    select: { id: true, openingBalance: true },
  });

  if (!customer) {
    throw new Error(`Customer with ID ${customerId} not found`);
  }

  // Fetch all ledger entries in chronological order
  const entries = await db.ledgerEntry.findMany({
    where: {
      partyType: 'CUSTOMER',
      partyId: customerId,
    },
    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
  });

  let runningBalance = Number(customer.openingBalance || 0);

  // Recalculate running balance through each entry
  for (const entry of entries) {
    const debit = Number(entry.debit || 0);
    const credit = Number(entry.credit || 0);

    // Debit increases receivable/due; Credit decreases due (or creates advance credit)
    runningBalance = runningBalance + debit - credit;

    // If entry's stored runningBalance differs, update it
    if (Math.abs(Number(entry.runningBalance) - runningBalance) > 0.001) {
      await db.ledgerEntry.update({
        where: { id: entry.id },
        data: { runningBalance },
      });
    }
  }

  // Update customer current balance
  await db.customer.update({
    where: { id: customerId },
    data: { currentBalance: runningBalance },
  });

  return runningBalance;
}

/**
 * Recalculates and updates the live balance of a supplier.
 */
export async function recalculateSupplierBalance(
  supplierId: string,
  txClient?: any
): Promise<number> {
  const db = txClient || prisma;

  const supplier = await db.supplier.findUnique({
    where: { id: supplierId },
    select: { id: true, openingBalance: true },
  });

  if (!supplier) {
    throw new Error(`Supplier with ID ${supplierId} not found`);
  }

  const entries = await db.ledgerEntry.findMany({
    where: {
      partyType: 'SUPPLIER',
      partyId: supplierId,
    },
    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
  });

  let runningBalance = Number(supplier.openingBalance || 0);

  for (const entry of entries) {
    const debit = Number(entry.debit || 0);
    const credit = Number(entry.credit || 0);

    // For suppliers: credit increases payable, debit decreases payable
    runningBalance = runningBalance + credit - debit;

    if (Math.abs(Number(entry.runningBalance) - runningBalance) > 0.001) {
      await db.ledgerEntry.update({
        where: { id: entry.id },
        data: { runningBalance },
      });
    }
  }

  await db.supplier.update({
    where: { id: supplierId },
    data: { currentBalance: runningBalance },
  });

  return runningBalance;
}
