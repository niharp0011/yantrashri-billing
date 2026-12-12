/**
 * Yantrashri Smart GST Billing Pro - AI Knowledge Base
 * Complete, structured, and token-optimized product documentation.
 * Imported directly into the AI Copilot backend prompt pipeline.
 */

export interface ScreenDocumentation {
  name: string;
  route: string;
  summary: string;
  keyFieldsAndButtons: string[];
  stepByStepWorkflows: Record<string, string[]>;
  troubleshootingGuide: Record<string, string>;
}

export const AI_KNOWLEDGE_BASE = {
  softwareName: 'Yantrashri Smart GST Billing Pro (Yantrashri Billing Pro)',
  developer: 'Yantrashri Technologies',
  website: 'https://yantrashri.vercel.app/',
  contactSupportUrl: 'https://yantrashri.vercel.app/contact',
  version: '2.0.0 Pro',
  supportedLanguages: ['en', 'hi', 'gu'],
  currency: 'INR (₹)',
  timezone: 'Asia/Kolkata (IST)',
  roles: {
    ADMIN: 'Administrator / Owner - Full access to P&L, GST returns, settings, staff management, and system configuration.',
    CASHIER: 'Cashier - Access to POS billing, invoice creation, customer khata, and inventory lookup; restricted from system settings.',
  },

  screens: {
    pos: {
      name: 'POS Billing & Invoice Generation',
      route: '/pos',
      summary: 'High-speed Point-of-Sale billing screen for scanning, item entry, GST calculation, multi-mode payment, and thermal/A4 printing.',
      keyFieldsAndButtons: [
        'New Bill (F2)',
        'Barcode / SKU / Name Search Box',
        'Unit Selector (pcs, kg, grams, ml, box, meter, pack)',
        'Quantity (+ / - buttons and direct numeric input)',
        'Discount (Item % or flat ₹ / Bill discount % or flat ₹)',
        'Select Customer / Party (+ Add New Customer inline)',
        'Payment Mode Tabs (Cash, UPI QR, Card, Split Payment, Credit / Udhar)',
        'GST Slabs (0%, 5%, 12%, 18%, 28%)',
        'Save & Print Bill',
        'Thermal 58mm / 80mm Print & A4 Tax Invoice PDF',
        'WhatsApp Share (wa.me link with formatted bill)',
      ],
      stepByStepWorkflows: {
        createBill: [
          '1. Open POS Billing by clicking "POS & Billing" in the sidebar or pressing F2.',
          '2. Scan barcode or type product name/SKU in the top search bar.',
          '3. Select the correct selling unit (e.g. pcs, grams, kg) and quantity.',
          '4. (Optional) Apply item discount or overall bill discount.',
          '5. Select an existing customer or click "+ Add New" to record customer details.',
          '6. Choose the payment method: Cash, dynamic UPI QR, Card, Split Payment, or Credit (Udhar).',
          '7. Verify GST calculation (CGST + SGST for intra-state Gujarat, or IGST for inter-state).',
          '8. Click "Save & Print" to generate a thermal receipt (58mm/80mm) or A4 Tax Invoice PDF, or click WhatsApp to send via wa.me.',
        ],
        splitPayment: [
          '1. In payment modes, click "Split Payment".',
          '2. Enter specific amounts for Cash, UPI, Card, and Credit (Udhar).',
          '3. The live headroom counter shows remaining balance; the sum of all split payments must equal the Grand Total exactly before saving.',
        ],
      },
      troubleshootingGuide: {
        outOfStockBlock: 'Cause: The quantity exceeds available stock in the database. Fix: Cannot oversell stock. Either record a new purchase bill in "/purchases" or adjust stock count in "/inventory".',
        splitPaymentMismatch: 'Cause: Sum of allocated payment modes does not equal bill grand total. Fix: Check the remaining balance indicator and adjust cash/UPI/credit amounts to match the grand total exactly.',
        invoiceEditLocked: 'Cause: Invoices are locked against editing after 10 minutes (or if Admin disabled cashier editing in Settings). Fix: Admin must unlock or edit the invoice from an Admin account.',
      },
    },

    dashboard: {
      name: 'Business Dashboard & Analytics',
      route: '/',
      summary: 'Central dashboard showing live sales, estimated net profit, GST liability, customer credit dues, and low stock warnings.',
      keyFieldsAndButtons: [
        "Today's Sales & Invoice Count",
        "Today's Estimated Net Profit",
        'Gross Total Sales & Taxable Sales',
        'Total GST Collected',
        'Total Operating Expenses',
        'Customer Credit Due (Total Pending Udhaar)',
        'Low Stock Alert Counter',
        'Date-Range Toggle: Today / Weekly / Monthly / Custom',
      ],
      stepByStepWorkflows: {
        viewMetrics: [
          '1. Navigate to "Dashboard" from the sidebar.',
          '2. Select date range: Today, Weekly, Monthly, or Custom.',
          '3. Review total sales, estimated net profit (Sales - Cost of Goods - Expenses), and low-stock alerts.',
        ],
      },
      troubleshootingGuide: {
        profitCalculation: 'Estimated Net Profit = Taxable Sales Revenue - Cost of Goods Sold (Purchase Rates) - Operating Expenses. Ensure accurate purchase rates in inventory and recorded shop expenses for accurate profit calculation.',
      },
    },

    inventory: {
      name: 'Stock, Barcodes & Multi-Godown Inventory',
      route: '/inventory',
      summary: 'Product catalog management, HSN codes, GST slabs, barcode generation & printing, stock adjustments, and multi-godown transfers.',
      keyFieldsAndButtons: [
        '+ Add Product',
        'Barcode / SKU Generator (e.g., HAV-9W-LED-01)',
        'HSN / SAC Code',
        'Purchase Rate & Selling Rate (MRP)',
        'GST Slab (0%, 5%, 12%, 18%, 28%)',
        'Current Stock & Minimum Stock Alert Limit',
        'Generate Barcode Labels & Print Batch',
        'Stock Adjustment (Damage, Expire, Audit Correction)',
        'Multi-Godown Stock Transfer (+ Transfer Stock)',
      ],
      stepByStepWorkflows: {
        addProduct: [
          '1. Go to "Items & Stock" and click "+ Add Item".',
          '2. Enter Product Name, Category, HSN Code, and Unit.',
          '3. Enter Purchase Rate (cost price) and Selling Rate (sale price).',
          '4. Select GST Slab (0%, 5%, 12%, 18%, 28%).',
          '5. Set Opening Stock and Minimum Stock Alert threshold.',
          '6. Click "Save Item". A unique SKU and barcode are automatically generated.',
        ],
        multiGodownTransfer: [
          '1. In Items & Stock, click "Godown Transfers".',
          '2. Select Source Godown (From) and Destination Godown (To).',
          '3. Select the products and enter the transfer quantities.',
          '4. Click "Confirm Transfer". Stock is instantly deducted from source and credited to destination.',
        ],
      },
      troubleshootingGuide: {
        barcodeNotPrinting: 'Cause: Print layout or zoom mismatch. Fix: In the barcode print preview dialog, select standard 50x25mm label size and set printer scale to 100%.',
        outOfStockAlert: 'Cause: Current stock is at or below the Minimum Stock Alert limit. Fix: Reorder from supplier in "/purchases" to replenish stock.',
      },
    },

    khata: {
      name: 'Party Khata Ledger (Udhar / Jama Management)',
      route: '/khata',
      summary: 'Two-way customer and vendor ledger tracking credit sales (Udhar), payments received (Jama), advance customer deposits, and statements.',
      keyFieldsAndButtons: [
        '+ Add Party / Customer',
        'Search Customer by Name, Phone, or GSTIN',
        'Levani Baki Rakam (Total Customer Credit / Receivable / Debit Balance)',
        'Advance Jama Rakam (Advance Deposit / Credit Balance)',
        'Record Payment (Cash, UPI, Bank Transfer, Cheque)',
        'Add Debit (Udhar) Entry with Date & Reason',
        'Add Credit (Jama) Entry with Date & Payment Mode',
        'Download Statement (PDF / Excel)',
        'WhatsApp Payment Reminder (Send wa.me message with balance)',
      ],
      stepByStepWorkflows: {
        recordPayment: [
          '1. Go to "Customers & Khata" (/khata).',
          '2. Click on the customer\'s name to open their Khata Ledger.',
          '3. Click "Receive Payment" / "Add Credit (Jama)".',
          '4. Enter the amount received, date, payment mode (Cash, UPI, Bank), and reference/note.',
          '5. Click "Save". The customer\'s pending balance (Levani Baki Rakam) is instantly reduced.',
        ],
        explainLevaniBakiRakam: [
          'Levani Baki Rakam (લેવાની બાકી રકમ / लेनी बाकी रकम) represents RECEIVABLE DEBIT BALANCE:',
          'It is the money that a customer owes the shopkeeper for goods taken on credit (Udhar).',
          'Positive balance = Customer must pay this amount to the shopkeeper.',
        ],
        explainAdvanceJamaRakam: [
          'Advance Jama Rakam (એડવાન્સ જમા રકમ / एडवांस जमा रकम) represents ADVANCE CREDIT BALANCE:',
          'It is money deposited in advance by the customer before a bill is created.',
          'When future bills are generated for this customer, the advance deposit automatically adjusts and deducts from the bill total!',
        ],
      },
      troubleshootingGuide: {
        khataBalanceDifference: 'An Udhar bill creates a Debit entry (increases receivable balance). A payment received creates a Credit (Jama) entry (reduces receivable balance). Check individual ledger entries by opening the party statement.',
      },
    },

    purchases: {
      name: 'Supplier Purchase Invoices',
      route: '/purchases',
      summary: 'Recording purchase bills from distributors and manufacturers to restock inventory with purchase rates and ITC tax credits.',
      keyFieldsAndButtons: [
        '+ New Purchase Entry',
        'Supplier Name & GSTIN',
        'Purchase Invoice Number & Date',
        'Item Entry (Quantity, Purchase Rate, GST Slab)',
        'Payment Mode (Paid or Supplier Udhar)',
        'Save Purchase (Automatically increments warehouse stock)',
      ],
      stepByStepWorkflows: {
        recordPurchase: [
          '1. Go to "Purchases" in the sidebar.',
          '2. Click "+ New Purchase Entry".',
          '3. Select or add the Supplier name.',
          '4. Add products with purchase rates, quantities, and GST rates.',
          '5. Click "Save Purchase". Warehouse inventory stock is automatically incremented.',
        ],
      },
      troubleshootingGuide: {
        stockNotUpdated: 'Ensure the purchase bill status is marked as "Completed / Received", not "Draft".',
      },
    },

    expenses: {
      name: 'Daily Shop Operating Expenses',
      route: '/expenses',
      summary: 'Logging day-to-day business operational costs to accurately calculate Net Profit.',
      keyFieldsAndButtons: [
        '+ Add Expense',
        'Expense Category (Rent, Electricity, Salary, Refreshments, Repairs, Transport, Miscellaneous)',
        'Amount, Date, Payment Mode (Cash, UPI, Bank)',
        'Expense Receipt / Bill Attachment',
      ],
      stepByStepWorkflows: {
        addExpense: [
          '1. Go to "Expenses" in the sidebar.',
          '2. Click "+ Add Expense".',
          '3. Select Category, enter Amount, Date, and Payment Mode.',
          '4. Click "Save Expense". This amount is deducted from gross profit to compute true Net Profit.',
        ],
      },
      troubleshootingGuide: {
        expenseNotInProfit: 'Operating expenses are reflected in the Dashboard Estimated Net Profit metric: (Taxable Sales - COGS - Expenses).',
      },
    },

    reports: {
      name: 'GST Tax Returns & Financial Reports',
      route: '/reports',
      summary: 'GSTR-1 outward tax supplies, GSTR-3B tax summary, Daybook, and P&L financial statements.',
      keyFieldsAndButtons: [
        'GSTR-1 Summary (B2B Taxable Invoices with GSTIN, B2C Large & Small, HSN Summary)',
        'GSTR-3B Monthly Tax Overview (Output Tax vs Input Tax Credit ITC)',
        'Daybook (Daily transactions, cash drawer total, UPI collection)',
        'Profit & Loss Statement',
        'Export to Excel & PDF',
      ],
      stepByStepWorkflows: {
        exportGstr1: [
          '1. Go to "Reports & GST" (/reports).',
          '2. Select the tax period (Month/Quarter).',
          '3. Review B2B invoices, B2C sales, and HSN-wise tax breakdown.',
          '4. Click "Export GSTR-1 Excel" to share the structured report with your Chartered Accountant (CA).',
        ],
      },
      troubleshootingGuide: {
        caComplianceDisclaimer: 'The software provides accurate mathematical tax totals based on recorded bills. For final government GST portal filing and legal tax advice, always confirm with your registered Chartered Accountant (CA).',
      },
    },

    recycleBin: {
      name: 'Recycle Bin',
      route: '/settings',
      summary: 'Safety net preserving deleted invoices, products, customers, suppliers, and expenses for 15 days.',
      keyFieldsAndButtons: [
        'Recycle Bin Tab (in Settings)',
        'Item Type Filter (All, Invoices, Products, Customers, Purchases, Expenses)',
        'Restore / Recover Button',
        'Automatic Purge Counter (15 days retention)',
      ],
      stepByStepWorkflows: {
        restoreItem: [
          '1. Go to "Settings" -> click "Recycle Bin".',
          '2. Locate the deleted record (invoice, customer, product).',
          '3. Click "Restore". The item is immediately recovered back to its original active list.',
        ],
      },
      troubleshootingGuide: {
        itemNotFoundInRecycleBin: 'Records older than 15 days are automatically permanently deleted to protect storage and maintain audit hygiene.',
      },
    },

    security: {
      name: 'Authentication, Roles & PIN Security',
      route: '/settings',
      summary: 'Admin vs Cashier role separation, 2FA OTP security, terminal PIN updates, and auto-lock.',
      keyFieldsAndButtons: [
        'Admin Email & Password Login with 6-Digit OTP Verification',
        'Cashier 4-Digit Terminal PIN Login',
        'Change Terminal PIN (via verified current PIN or 6-digit email OTP)',
        'Auto-Lock Counter Duration (e.g. 15 minutes of inactivity)',
        'Multi-Language Switcher (English, Hindi, Gujarati)',
      ],
      stepByStepWorkflows: {
        changePin: [
          '1. Click "Forgot or need to change terminal PIN?" on login or in Settings.',
          '2. Choose verification method: "Verify with Old PIN" or "Verify with 6-Digit Email OTP".',
          '3. Enter new 4-digit PIN, confirm it, and submit.',
        ],
      },
      troubleshootingGuide: {
        otpCooldownError: 'Cause: Multiple consecutive OTP requests triggered security rate limiting. Fix: Wait for the cooldown timer (30s, 5m, or 15m) to expire before requesting a new OTP.',
      },
    },
  },
};
