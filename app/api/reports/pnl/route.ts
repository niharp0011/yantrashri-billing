import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';

// Short-lived 2-second in-memory cache for dashboard PnL metrics
const pnlCache = new Map<string, { timestamp: number; data: any }>();
const CACHE_TTL_MS = 2000;

export async function GET(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const startDateParam = searchParams.get('startDate');
    const endDateParam = searchParams.get('endDate');
    const preset = searchParams.get('preset') || 'this_month';

    const cacheKey = `${preset}_${startDateParam || ''}_${endDateParam || ''}`;
    const cached = pnlCache.get(cacheKey);
    const nowMs = Date.now();
    if (cached && (nowMs - cached.timestamp) < CACHE_TTL_MS) {
      return NextResponse.json(cached.data);
    }

    const now = new Date();
    let filterStart: Date | null = null;
    let filterEnd: Date | null = null;

    if (preset === 'today') {
      filterStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      filterEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    } else if (preset === 'this_month') {
      filterStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      filterEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    } else if (startDateParam || endDateParam) {
      if (startDateParam) filterStart = new Date(`${startDateParam}T00:00:00`);
      if (endDateParam) filterEnd = new Date(`${endDateParam}T23:59:59.999`);
    }

    // Invoice Date filter
    const invoiceWhere: any = {
      invoiceType: { in: ['B2B', 'B2C'] },
      status: { not: 'CANCELLED' },
      isDeleted: false,
    };

    const expenseWhere: any = {
      isDeleted: false,
    };

    if (filterStart || filterEnd) {
      invoiceWhere.date = {};
      expenseWhere.date = {};
      if (filterStart) {
        invoiceWhere.date.gte = filterStart;
        expenseWhere.date.gte = filterStart;
      }
      if (filterEnd) {
        invoiceWhere.date.lte = filterEnd;
        expenseWhere.date.lte = filterEnd;
      }
    }

    // Parallel fetch: Invoices, Expenses, Products, Customers
    const [invoices, expenses, allProducts, customerAggregate] = await Promise.all([
      prisma.invoice.findMany({
        where: invoiceWhere,
        select: {
          id: true,
          date: true,
          grandTotal: true,
          taxTotal: true,
          subTotal: true,
          discountTotal: true,
          paymentMode: true,
          items: {
            select: {
              productId: true,
              quantity: true,
            },
          },
        },
      }),
      prisma.expense.findMany({
        where: expenseWhere,
        select: {
          amount: true,
          date: true,
          category: true,
        },
      }),
      prisma.product.findMany({
        where: { isActive: true, isDeleted: false },
        select: {
          id: true,
          name: true,
          sku: true,
          unit: true,
          purchaseRate: true,
          sellingPrice: true,
          currentStock: true,
          minStockAlert: true,
          expiryDate: true,
          updatedAt: true,
        },
      }),
      prisma.customer.aggregate({
        where: { isDeleted: false, currentBalance: { gt: 0 } },
        _sum: { currentBalance: true },
      }),
    ]);

    let totalRevenue = 0;
    let totalTaxCollected = 0;
    let netSales = 0;
    const paymentModeBreakdown: Record<string, number> = {
      CASH: 0,
      UPI: 0,
      CARD: 0,
      CREDIT: 0,
      SPLIT: 0,
    };

    const productCostMap = new Map<string, number>();
    for (const p of allProducts) {
      productCostMap.set(p.id, p.purchaseRate || 0);
    }

    let totalCogs = 0;
    for (const inv of invoices) {
      totalRevenue += inv.grandTotal;
      totalTaxCollected += inv.taxTotal;
      netSales += (inv.subTotal - inv.discountTotal);
      paymentModeBreakdown[inv.paymentMode] = (paymentModeBreakdown[inv.paymentMode] || 0) + inv.grandTotal;

      for (const item of inv.items) {
        const cost = item.productId ? (productCostMap.get(item.productId) || 0) : 0;
        totalCogs += item.quantity * cost;
      }
    }

    const grossProfit = netSales - totalCogs;

    // Expenses aggregation
    let totalOperatingExpenses = 0;
    const expenseByCategory: Record<string, number> = {};
    for (const exp of expenses) {
      totalOperatingExpenses += exp.amount;
      expenseByCategory[exp.category] = (expenseByCategory[exp.category] || 0) + exp.amount;
    }

    const netProfit = grossProfit - totalOperatingExpenses;
    const isProfit = netProfit >= 0;

    // Single-pass product stock valuation & alerts
    let stockValuation = 0;
    let retailStockValuation = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    const lowStockItems: any[] = [];
    const expiringItems: any[] = [];
    const deadStockItems: any[] = [];

    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(now.getDate() + 30);
    const sixtyDaysAgo = new Date();
    sixtyDaysAgo.setDate(now.getDate() - 60);

    for (const p of allProducts) {
      stockValuation += p.currentStock * p.purchaseRate;
      retailStockValuation += p.currentStock * p.sellingPrice;
      if (p.currentStock <= p.minStockAlert) {
        lowStockCount++;
        lowStockItems.push(p);
      }
      if (p.currentStock <= 0) {
        outOfStockCount++;
      }
      if (p.expiryDate && new Date(p.expiryDate) <= thirtyDaysFromNow) {
        expiringItems.push(p);
      }
      if (new Date(p.updatedAt) <= sixtyDaysAgo || p.currentStock > 50) {
        if (deadStockItems.length < 5) {
          deadStockItems.push(p);
        }
      }
    }

    const totalCustomerCredit = customerAggregate._sum.currentBalance || 0;

    // Fast resolution for today & month sales
    let todaySales = 0;
    let monthlySales = 0;

    if (preset === 'today') {
      todaySales = totalRevenue;
    } else {
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      const todayAgg = await prisma.invoice.aggregate({
        where: {
          invoiceType: { in: ['B2B', 'B2C'] },
          status: { not: 'CANCELLED' },
          isDeleted: false,
          date: { gte: startOfToday },
        },
        _sum: { grandTotal: true },
      });
      todaySales = todayAgg._sum.grandTotal || 0;
    }

    if (preset === 'this_month') {
      monthlySales = totalRevenue;
    } else {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const monthAgg = await prisma.invoice.aggregate({
        where: {
          invoiceType: { in: ['B2B', 'B2C'] },
          status: { not: 'CANCELLED' },
          isDeleted: false,
          date: { gte: startOfMonth },
        },
        _sum: { grandTotal: true },
      });
      monthlySales = monthAgg._sum.grandTotal || 0;
    }

    // Build accurate daily trend dataset based on preset or custom date range
    let trendDaysCount = 7;
    let trendStart: Date;
    let trendEnd: Date = filterEnd || now;
    let trendTitle = '30-Day Sales vs Expense Trend';
    let trendSubtitle = 'Daily sales revenue vs shop operating expenses';

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    if (preset === 'today') {
      trendDaysCount = 7;
      trendStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0);
      trendTitle = '7-Day Sales vs Expense Trend';
      trendSubtitle = 'Weekly sales revenue vs shop operating expenses (Past 7 Days)';
    } else if (preset === 'this_month') {
      trendStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
      trendDaysCount = daysInMonth;
      const currentMonthName = monthNames[now.getMonth()];
      trendTitle = `${currentMonthName} Monthly Sales vs Expense Trend`;
      trendSubtitle = `Daily sales revenue vs shop operating expenses (${currentMonthName} ${now.getFullYear()})`;
    } else if (filterStart && filterEnd) {
      trendStart = filterStart;
      trendEnd = filterEnd;
      const diffDays = Math.max(1, Math.min(60, Math.ceil((filterEnd.getTime() - filterStart.getTime()) / (1000 * 60 * 60 * 24))));
      trendDaysCount = diffDays;
      trendTitle = 'Sales vs Expense Trend';
      trendSubtitle = `Daily sales revenue vs shop operating expenses (${startDateParam || ''} to ${endDateParam || ''})`;
    } else {
      trendDaysCount = 30;
      trendStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29, 0, 0, 0, 0);
      trendTitle = '30-Day Sales vs Expense Trend';
      trendSubtitle = 'Daily sales revenue vs shop operating expenses (Past 30 Days)';
    }

    // Determine invoices and expenses for trend
    let trendInvoices = invoices;
    let trendExpenses = expenses;

    // If preset is today, we only fetched today's invoices above, so fetch past 7 days for trend
    if (preset === 'today') {
      const [past7Invoices, past7Expenses] = await Promise.all([
        prisma.invoice.findMany({
          where: {
            invoiceType: { in: ['B2B', 'B2C'] },
            status: { not: 'CANCELLED' },
            isDeleted: false,
            date: { gte: trendStart, lte: trendEnd },
          },
          select: { grandTotal: true, date: true },
        }),
        prisma.expense.findMany({
          where: {
            isDeleted: false,
            date: { gte: trendStart, lte: trendEnd },
          },
          select: { amount: true, date: true },
        }),
      ]);
      trendInvoices = past7Invoices as any;
      trendExpenses = past7Expenses as any;
    }

    // Build day map with 0 baseline for each day in range
    const trendData: Array<{ day: string; date: string; sales: number; expense: number }> = [];
    const dayMap = new Map<string, { day: string; date: string; sales: number; expense: number }>();

    for (let i = 0; i < trendDaysCount; i++) {
      const d = new Date(trendStart);
      d.setDate(d.getDate() + i);
      const isoDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

      let dayLabel = '';
      if (trendDaysCount <= 7) {
        dayLabel = weekdayNames[d.getDay()]; // Mon, Tue...
      } else if (trendDaysCount <= 31) {
        dayLabel = `${d.getDate()} ${monthNames[d.getMonth()]}`; // e.g. 1 Nov, 2 Nov...
      } else {
        dayLabel = `${d.getDate()}/${d.getMonth() + 1}`;
      }

      const item = {
        day: dayLabel,
        date: isoDate,
        sales: 0,
        expense: 0,
      };
      trendData.push(item);
      dayMap.set(isoDate, item);
    }

    // Sum actual invoice revenue per day
    for (const inv of trendInvoices) {
      if (!inv.date) continue;
      const invDate = new Date(inv.date);
      const iso = `${invDate.getFullYear()}-${String(invDate.getMonth() + 1).padStart(2, '0')}-${String(invDate.getDate()).padStart(2, '0')}`;
      const entry = dayMap.get(iso);
      if (entry) {
        entry.sales = Number((entry.sales + (Number(inv.grandTotal) || 0)).toFixed(2));
      }
    }

    // Sum actual expenses per day
    for (const exp of trendExpenses) {
      if (!exp.date) continue;
      const expDate = new Date(exp.date);
      const iso = `${expDate.getFullYear()}-${String(expDate.getMonth() + 1).padStart(2, '0')}-${String(expDate.getDate()).padStart(2, '0')}`;
      const entry = dayMap.get(iso);
      if (entry) {
        entry.expense = Number((entry.expense + (Number(exp.amount) || 0)).toFixed(2));
      }
    }

    const responseData = {
      success: true,
      period: {
        preset: preset || 'custom',
        startDate: filterStart ? filterStart.toISOString() : null,
        endDate: filterEnd ? filterEnd.toISOString() : null,
      },
      totalRevenue,
      netSales,
      totalTaxCollected,
      totalCogs,
      grossProfit,
      totalOperatingExpenses,
      expenseByCategory,
      netProfit,
      isProfit,
      stockValuation,
      retailStockValuation,
      lowStockCount,
      outOfStockCount,
      totalCustomerCredit,
      todaySales,
      monthlySales,
      invoiceCount: invoices.length,
      expenseCount: expenses.length,
      paymentModeBreakdown,
      lowStockItems,
      expiringItems,
      deadStockItems,
      trendData,
      trendTitle,
      trendSubtitle,
    };

    // Cache the result for 5 seconds
    pnlCache.set(cacheKey, { timestamp: Date.now(), data: responseData });

    return NextResponse.json(responseData);
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}
