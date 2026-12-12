import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('--- STARTING CLEAN PRODUCTION DATABASE RESET & SEEDING ---');

  // 1. Clean existing records in strict dependency order (Child -> Parent)
  console.log('1. Wiping transactional, dummy and historical records...');
  await prisma.activeOtpSession.deleteMany({});
  await prisma.otpLifecycle.deleteMany({});
  await prisma.otpToken.deleteMany({});
  await prisma.auditLog.deleteMany({});
  await prisma.ledgerEntry.deleteMany({});
  await prisma.expense.deleteMany({});
  await prisma.returnItem.deleteMany({});
  await prisma.return.deleteMany({});
  await prisma.purchaseItem.deleteMany({});
  await prisma.purchase.deleteMany({});
  await prisma.invoiceItem.deleteMany({});
  await prisma.invoice.deleteMany({});
  await prisma.stockTransfer.deleteMany({});
  await prisma.stockAdjustment.deleteMany({});
  await prisma.product.deleteMany({});
  await prisma.godown.deleteMany({});
  await prisma.customer.deleteMany({});
  await prisma.supplier.deleteMany({});
  await prisma.user.deleteMany({});
  await prisma.businessProfile.deleteMany({});
  await prisma.unit.deleteMany({});
  await prisma.productCategory.deleteMany({});
  await prisma.expenseCategory.deleteMany({});
  await prisma.adjustmentReason.deleteMany({});

  console.log('✓ All 24 tables cleanly wiped.');

  // 2. Standard Units of Measurement (UQC compliant for GST)
  console.log('2. Seeding Standard GST Units...');
  const unitsData = [
    { name: 'Pieces', code: 'PCS', isDefault: true },
    { name: 'Kilograms', code: 'KG', isDefault: false },
    { name: 'Grams', code: 'GRAMS', isDefault: false },
    { name: 'Liters', code: 'LITER', isDefault: false },
    { name: 'Milliliters', code: 'ML', isDefault: false },
    { name: 'Boxes', code: 'BOX', isDefault: false },
    { name: 'Packs', code: 'PACK', isDefault: false },
    { name: 'Meters', code: 'MTR', isDefault: false },
    { name: 'Sets', code: 'SET', isDefault: false },
  ];
  for (const u of unitsData) {
    await prisma.unit.create({ data: u });
  }
  console.log(`✓ Seeded ${unitsData.length} standard units.`);

  // 3. Default Central Godown
  console.log('3. Seeding Central Godown...');
  await prisma.godown.create({
    data: {
      name: 'Main Store / Central Godown',
      code: 'MAIN-GDN',
      location: 'Ground Floor Store',
      isDefault: true,
      isActive: true,
    },
  });
  console.log('✓ Seeded Main Godown (MAIN-GDN).');

  // 4. Default Product Categories
  console.log('4. Seeding Standard Product Categories...');
  const productCategories = [
    { name: 'General', description: 'Standard General Merchandise' },
    { name: 'Electronics', description: 'Electronic appliances, gadgets and parts' },
    { name: 'Hardware', description: 'Tools, building materials and hardware items' },
    { name: 'Grocery', description: 'FMCG and packaged food products' },
    { name: 'Apparel', description: 'Garments and fashion accessories' },
    { name: 'Stationery', description: 'Office and school stationery' },
    { name: 'Other', description: 'Miscellaneous products' },
  ];
  for (const pc of productCategories) {
    await prisma.productCategory.create({ data: pc });
  }
  console.log(`✓ Seeded ${productCategories.length} product categories.`);

  // 5. Default Expense Categories
  console.log('5. Seeding Standard Business Expense Categories...');
  const expenseCategories = [
    { name: 'Rent', code: 'RENT', isDefault: true },
    { name: 'Electricity', code: 'ELEC', isDefault: true },
    { name: 'Salary & Wages', code: 'SALARY', isDefault: true },
    { name: 'Transport & Freight', code: 'TRANSPORT', isDefault: true },
    { name: 'Packaging Materials', code: 'PACKAGING', isDefault: false },
    { name: 'Tea & Snacks', code: 'REFRESHMENT', isDefault: false },
    { name: 'Office Supplies', code: 'OFFICE', isDefault: false },
    { name: 'Repair & Maintenance', code: 'MAINTENANCE', isDefault: false },
    { name: 'Internet & Telephone', code: 'TELECOM', isDefault: false },
    { name: 'Other Miscellaneous', code: 'OTHER', isDefault: true },
  ];
  for (const ec of expenseCategories) {
    await prisma.expenseCategory.create({ data: ec });
  }
  console.log(`✓ Seeded ${expenseCategories.length} expense categories.`);

  // 6. Stock Adjustment Reasons
  console.log('6. Seeding Stock Adjustment Reasons...');
  const adjustmentReasons = [
    { name: 'Opening Stock', type: 'ADD', isDefault: true },
    { name: 'Inventory Count Correction (+)', type: 'ADD', isDefault: false },
    { name: 'Damaged / Wastage', type: 'REDUCE', isDefault: true },
    { name: 'Expiry / Outdated', type: 'REDUCE', isDefault: false },
    { name: 'Theft / Lost Items', type: 'REDUCE', isDefault: false },
    { name: 'Inventory Count Correction (-)', type: 'REDUCE', isDefault: false },
  ];
  for (const ar of adjustmentReasons) {
    await prisma.adjustmentReason.create({ data: ar });
  }
  console.log(`✓ Seeded ${adjustmentReasons.length} stock adjustment reasons.`);

  // 7. Clean Business Profile (populated strictly from environment variables)
  console.log('7. Initializing Clean Business Profile from environment...');
  const seedBusinessName = (process.env.YANTRASHRI_BUSINESS_NAME || '').trim();
  const seedAdminName = (process.env.YANTRASHRI_ADMIN_NAME || '').trim() || 'Administrator';
  const seedAdminEmail = (process.env.YANTRASHRI_ADMIN_EMAIL || '').trim().toLowerCase();
  const seedAdminPhone = (process.env.YANTRASHRI_ADMIN_PHONE || '').trim();
  const seedAdminAddress = (process.env.YANTRASHRI_ADMIN_ADDRESS || '').trim();
  const seedUpiId = (process.env.YANTRASHRI_UPI_ID || '').trim();
  const seedAdminPassword = (process.env.YANTRASHRI_ADMIN_PASSWORD || '').trim();

  await prisma.businessProfile.create({
    data: {
      id: 'default-profile',
      name: seedBusinessName,
      tradeName: seedBusinessName,
      gstin: '',
      pan: '',
      stateCode: '24',
      stateName: 'Gujarat',
      drugLicense: '',
      fssaiLicense: '',
      address: seedAdminAddress,
      city: '',
      pincode: '',
      phone: seedAdminPhone,
      email: seedAdminEmail,
      invoicePrefix: 'INV/26-27/',
      nextInvoiceNumber: 1001,
      financialYear: '2026-2027',
      upiId: seedUpiId,
      upiPayeeName: seedBusinessName || seedAdminName,
      bankName: '',
      bankAccountNo: '',
      bankIfsc: '',
      bankBranch: '',
      termsAndConditions: '',
      defaultTemplate: 'CLASSIC_A4',
      logoUrl: '/brand/yantrashri-symbol-transparent.png',
      autoEmailEnabled: true,
      autoWhatsAppMode: 'WA_ME',
      invoiceEditWindowMinutes: 10,
      allowCashierInvoiceEdit: true,
    },
  });
  console.log('✓ Initialized clean Business Profile.');

  // 8. Seed Master Admin Account strictly from env vars
  if (seedAdminEmail && seedAdminPassword) {
    await prisma.user.create({
      data: {
        name: seedAdminName,
        email: seedAdminEmail,
        passwordHash: bcrypt.hashSync(seedAdminPassword, 10),
        role: 'ADMIN',
        phone: seedAdminPhone || null,
        isActive: true,
        isBlocked: false,
      },
    });
    console.log(`✓ Seeded Master Admin account (${seedAdminEmail}).`);
  } else {
    console.log('ℹ Skipped user seed: set YANTRASHRI_ADMIN_EMAIL and YANTRASHRI_ADMIN_PASSWORD in .env.');
  }

  console.log('================================================================');
  console.log('🎉 PRODUCTION DATABASE INITIALIZATION & SEEDING COMPLETED 🎉');
  console.log('================================================================');
}

main()
  .catch((e) => {
    console.error('Fatal error during production database seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
