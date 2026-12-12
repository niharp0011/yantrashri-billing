import { NextResponse } from 'next/server';
import { apiErrorResponse } from '@/lib/error-formatter';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth/session';
import { checkRateLimit, getClientIp } from '@/lib/security/rate-limiter';
import { askUniversalAI } from '@/lib/ai-provider';
import { checkLocalGuardrails } from '@/lib/ai/localGuardrails';
import { buildSystemPrompt, buildUserPrompt } from '@/lib/ai/systemPrompt';
import { DetectedScript } from '@/lib/ai/languageDetector';

type Lang = 'en' | 'hi' | 'gu';

function normalizeLang(lang: unknown): Lang {
  if (lang === 'hi' || lang === 'gu' || lang === 'en') return lang;
  return 'en';
}

interface ChatHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

export async function POST(request: Request) {
  try {
    const session = await getSession(request);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized: Authentication required to use AI Assistant' }, { status: 401 });
    }

    const clientIp = getClientIp(request);
    const rateCheck = checkRateLimit('ai-insights', `${clientIp}_${session.userId}`, 30, 60);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: 'Rate limit exceeded: Too many AI requests. Please wait a moment.' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const query = typeof body?.query === 'string' ? body.query.trim() : '';
    const lang = normalizeLang(body?.language);
    const activeScreen = typeof body?.screen === 'string' ? body.screen.trim() : '/';
    const rawHistory = Array.isArray(body?.history) ? body.history : [];

    const history: ChatHistoryItem[] = rawHistory
      .filter(
        (item: any) =>
          item &&
          (item.role === 'user' || item.role === 'assistant') &&
          typeof item.content === 'string'
      )
      .slice(-6);

    if (!query) {
      const msg =
        lang === 'hi'
          ? 'कृपया एक मान्य प्रश्न दर्ज करें।'
          : lang === 'gu'
            ? 'કૃપા કરીને માન્ય પ્રશ્ન દાખલ કરો.'
            : 'Please enter a valid question.';
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    // =========================================================================
    // PHASE 2: ZERO-CREDIT LOCAL PRE-FILTER (Intercept BEFORE DB or LLM call)
    // Handles Off-Topic, Privacy, Greetings, Date/Time & FAQs with 0 API tokens
    // =========================================================================
    const guardrail = checkLocalGuardrails(query);
    if (guardrail.handledLocally && guardrail.answer) {
      return NextResponse.json({
        success: true,
        source: 'offline-engine',
        query,
        language: lang,
        detectedScript: guardrail.detectedScript,
        reason: guardrail.reason,
        answer: guardrail.answer,
      });
    }

    // 1. Fetch verified live shop metrics from database
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [products, invoices, expenses, customers] = await Promise.all([
      prisma.product.findMany({ where: { isActive: true } }),
      prisma.invoice.findMany({
        where: {
          invoiceType: { in: ['B2B', 'B2C'] },
          status: { not: 'CANCELLED' },
        },
        include: { items: true },
        orderBy: { date: 'desc' },
      }),
      prisma.expense.findMany({ orderBy: { date: 'desc' } }),
      prisma.customer.findMany(),
    ]);

    const productById = new Map(products.map((p) => [p.id, p]));
    const productByName = new Map(products.map((p) => [p.name.toLowerCase(), p]));

    const totalSales = invoices.reduce((sum, i) => sum + Number(i.grandTotal || 0), 0);
    const totalGst = invoices.reduce((sum, i) => sum + Number(i.taxTotal || 0), 0);
    const totalTaxable = invoices.reduce((sum, i) => sum + Number(i.subTotal || 0), 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const totalCustomerCredit = customers.reduce(
      (sum, c) => sum + Math.max(0, Number(c.currentBalance || 0)),
      0
    );

    // Today's metrics
    const todayInvoices = invoices.filter((i) => new Date(i.date) >= startOfToday);
    const todaySales = todayInvoices.reduce((sum, i) => sum + Number(i.grandTotal || 0), 0);
    const todayTaxable = todayInvoices.reduce((sum, i) => sum + Number(i.subTotal || 0), 0);
    const todayExpenses = expenses
      .filter((e) => new Date(e.date) >= startOfToday)
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);

    const itemSalesStats = new Map<
      string,
      { name: string; qty: number; revenue: number; profit: number }
    >();
    let totalCogs = 0;
    let todayCogs = 0;

    for (const inv of invoices) {
      const isToday = new Date(inv.date) >= startOfToday;
      for (const item of inv.items) {
        const prod =
          (item.productId ? productById.get(item.productId) : undefined) ||
          productByName.get(item.productName.toLowerCase());

        const qty = Number(item.quantity || 0);
        const revenue = Number(item.totalAmount || 0);
        const taxable = Number(item.taxableAmount ?? revenue);
        const purchaseRate = Number(prod?.purchaseRate || 0);
        const itemCost = purchaseRate * qty;
        const itemProfit = taxable - itemCost;

        totalCogs += itemCost;
        if (isToday) todayCogs += itemCost;

        const key = prod?.id || item.productName;
        const existing = itemSalesStats.get(key) || {
          name: item.productName,
          qty: 0,
          revenue: 0,
          profit: 0,
        };
        existing.qty += qty;
        existing.revenue += revenue;
        existing.profit += itemProfit;
        itemSalesStats.set(key, existing);
      }
    }

    const sortedByProfit = Array.from(itemSalesStats.values()).sort(
      (a, b) => b.profit - a.profit
    );
    const topProducts = sortedByProfit.slice(0, 5);
    const estimatedNetProfit = totalTaxable - totalCogs - totalExpenses;
    const todayEstimatedProfit = todayTaxable - todayCogs - todayExpenses;

    const lowStockItems = products
      .filter((p) => Number(p.currentStock || 0) <= Number(p.minStockAlert || 0))
      .map((p) => ({ name: p.name, stock: p.currentStock, minAlert: p.minStockAlert, unit: p.unit }));

    const topDebtors = customers
      .filter((c) => Number(c.currentBalance || 0) > 0)
      .sort((a, b) => Number(b.currentBalance) - Number(a.currentBalance))
      .slice(0, 5)
      .map((c) => ({ name: c.name, balance: Number(c.currentBalance).toFixed(2), phone: c.phone }));

    const kpiSnapshot = {
      todaySales,
      todayInvoicesCount: todayInvoices.length,
      todayEstimatedProfit,
      totalSales,
      invoicesCount: invoices.length,
      totalGst,
      totalTaxable,
      totalExpenses,
      estimatedNetProfit,
      totalCustomerCredit,
      lowStockCount: lowStockItems.length,
      topItem: topProducts[0]?.name || 'N/A',
    };

    // =========================================================================
    // PHASE 3: INJECT COMPLETE SYSTEM PROMPT & CALL MULTILINGUAL LLM
    // =========================================================================
    const promptContext = {
      detectedScript: guardrail.detectedScript,
      activeScreen,
      liveMetrics: {
        totalSales,
        todaySales,
        todayEstimatedProfit,
        estimatedNetProfit,
        totalGst,
        totalExpenses,
        totalCustomerCredit,
        invoicesCount: invoices.length,
        todayInvoicesCount: todayInvoices.length,
        lowStockCount: lowStockItems.length,
        topProducts,
        topDebtors,
        lowStockItems,
      },
    };

    const systemPrompt = buildSystemPrompt(promptContext);
    const userPrompt = buildUserPrompt(query, promptContext);

    const aiAnswer = await askUniversalAI({ systemPrompt, userPrompt, history });

    if (aiAnswer) {
      return NextResponse.json({
        success: true,
        source: 'ai',
        query,
        language: lang,
        detectedScript: guardrail.detectedScript,
        answer: aiAnswer,
        kpiSnapshot,
      });
    }

    // =========================================================================
    // PHASE 4: DETERMINISTIC LOCAL ENGINE FALLBACK (Script-Aware & Grounded)
    // =========================================================================
    const fallbackAnswer = buildOfflineFallback({
      query,
      script: guardrail.detectedScript,
      invoicesCount: invoices.length,
      todayInvoicesCount: todayInvoices.length,
      todaySales,
      todayEstimatedProfit,
      totalSales,
      totalGst,
      totalExpenses,
      totalCustomerCredit,
      estimatedNetProfit,
      topProducts,
      lowStockItems,
      topDebtors,
    });

    return NextResponse.json({
      success: true,
      source: 'offline-engine',
      query,
      language: lang,
      detectedScript: guardrail.detectedScript,
      answer: fallbackAnswer,
      kpiSnapshot,
    });
  } catch (error: unknown) {
    return apiErrorResponse(error, 'Failed to generate insights');
  }
}

/**
 * Multi-Script Offline Fallback Engine
 * Mirrors the exact detected language/script (EN, HI Devanagari, Hinglish, GU Gujarati, Gujlish)
 */
function buildOfflineFallback({
  query,
  script,
  invoicesCount,
  todayInvoicesCount,
  todaySales,
  todayEstimatedProfit,
  totalSales,
  totalGst,
  totalExpenses,
  totalCustomerCredit,
  estimatedNetProfit,
  topProducts,
  lowStockItems,
  topDebtors,
}: {
  query: string;
  script: DetectedScript;
  invoicesCount: number;
  todayInvoicesCount: number;
  todaySales: number;
  todayEstimatedProfit: number;
  totalSales: number;
  totalGst: number;
  totalExpenses: number;
  totalCustomerCredit: number;
  estimatedNetProfit: number;
  topProducts: { name: string; qty: number; revenue: number; profit: number }[];
  lowStockItems: { name: string; stock: number; minAlert: number }[];
  topDebtors: { name: string; balance: string }[];
}): string {
  const q = query.toLowerCase();

  const isHowToBill =
    /(kai\s+rite|kaise|kem|tarika|step|process|how\s+to|kya\s+kare|su\s+karvu|kadhavu|banavu|banaye|sikhao|banaun).*(bill|invoice|pos|challan|billi)/i.test(q) ||
    /(bill|invoice|pos|challan|billi).*(kai\s+rite|kaise|kem|tarika|step|process|how\s+to|kya\s+kare|su\s+karvu|kadhavu|banavu|banaye|sikhao|banaun|create|make)/i.test(q);

  const isBillsCount =
    !isHowToBill &&
    /(how\s+many|total\s+bills?|invoices?\s+count|kul\s+kitne\s+bill|kitne\s+bill|ketla\s+bill|kul\s+bill|bill\s+count|bill\s+number|संख्या|કેટલા\s*બિલ|કેટલું\s*વેચાણ)/i.test(q);

  const isToday = /today|आज|આજ|aaj|aaje/.test(q);
  const isProfit = /profit|margin|net profit|मुनाफा|नफा|कमाई|લાભ|નફો|munafa|nafo|kamai/.test(q);
  const isGst = /gst|tax|gstr|टैक्स|कर|ટેક્સ|જીએસટી/.test(q);
  const isCredit = /credit|udhaar|udhar|khata|pending|balance|debt|उधार|खाता|બાકી|ઉધારી|ખાતું|baki|jama/.test(q);
  const isStock = /stock|inventory|reorder|alert|item|माल|सामान|સ્ટોક|ખતમ|mal|saman/.test(q);
  const isExpense = /expense|खर्च|ખર્ચ|cost|kharch/.test(q);
  const isTopItem = /top|best|selling|popular|मुनाफेदार|વધુ|fayda/.test(q);

  // 0. How to Create Bill / POS Workflow Steps
  if (isHowToBill) {
    switch (script) {
      case 'hi_deva':
        return `🧾 **नया जीएसटी/पीओएस बिल बनाने के आसान चरण:**\n\n1. **पीओएस स्क्रीन खोलें:** कीबोर्ड से **F2** दबाएँ या साइडबार में **POS Billing** पर क्लिक करें।\n2. **ग्राहक चुनें:** ग्राहक का नाम या फ़ोन नंबर खोजें, या नकद बिक्री के लिए 'Walk-in Customer' रहने दें।\n3. **आइटम जोड़ें:** बारकोड स्कैनर से स्कैन करें या उत्पाद का नाम लिखकर कार्ट में जोड़ें और मात्रा (Qty) दर्ज करें।\n4. **भुगतान मोड चुनें:** Cash, UPI QR, या उधारी (Credit Khata) चुनें।\n5. **बिल सेव और प्रिंट करें:** **F10** या **Enter** दबाकर बिल सेव करें और तुरंत A4/Thermal प्रिंट या WhatsApp बिल भेजें।`;
      case 'hi_roman':
        return `🧾 **Naya Bill / POS Invoice banane ke aasan steps:**\n\n1. **POS Screen kholein:** Keyboard par **F2** dabayein ya sidebar me **POS Billing** par click karein.\n2. **Customer select karein:** Customer ka naam ya mobile number search karein, ya cash sale ke liye 'Walk-in Customer' rakhein.\n3. **Product add karein:** Barcode scan karein ya product name search karke cart me daalein aur Qty set karein.\n4. **Payment mode select karein:** Cash, UPI QR, ya Udhar (Credit Khata) chunein.\n5. **Bill save & print karein:** **F10** ya **Enter** dabakar bill confirm karein aur turant print ya WhatsApp bill share karein.`;
      case 'gu_gujr':
        return `🧾 **નવું જીએસટી / POS બિલ બનાવવાની સરળ રીત:**\n\n1. **POS સ્ક્રીન ખોલો:** કીબોર્ડ પર **F2** દબાવો અથવા ડાબી બાજુથી **POS Billing** પર ક્લિક કરો.\n2. **ગ્રાહક પસંદ કરો:** ગ્રાહકનું નામ કે મોબાઈલ નંબર શોધો, અથવા રોકડ વેચાણ માટે 'Walk-in Customer' રાખો.\n3. **પ્રોડક્ટ ઉમેરો:** બારકોડ સ્કેન કરો અથવા સર્ચ બોક્સમાં નામ ટાઈપ કરીને કાર્ટમાં ઉમેરો અને જથ્થો (Qty) દાખલ કરો.\n4. **પેમેન્ટ મોડ પસંદ કરો:** Cash, UPI QR, અથવા ઉધારી (Credit Khata) પસંદ કરો.\n5. **બિલ સેવ અને પ્રિન્ટ કરો:** **F10** અથવા **Enter** દબાવીને બિલ સેવ કરો અને પ્રિન્ટ અથવા WhatsApp બિલ મોકલો.`;
      case 'gu_roman':
        return `🧾 **Navu Bill / POS Invoice banavani saral rit:**\n\n1. **POS Screen kholo:** Keyboard par **F2** dabavo athva sidebar mathi **POS Billing** par click karo.\n2. **Customer select karo:** Customer nu naam ke mobile number shodho, athva cash sale mate 'Walk-in Customer' rakho.\n3. **Product add karo:** Barcode scan karo athva product nu naam search kari cart ma add karo ane Qty nakho.\n4. **Payment mode pasand karo:** Cash, UPI QR, ke Udhar (Credit Khata) pasand karo.\n5. **Bill save & print karo:** **F10** athva **Enter** dabavi bill save karo ane turant thermal print ke WhatsApp bill moklo.`;
      case 'en':
      default:
        return `🧾 **How to create a new POS Tax Invoice:**\n\n1. **Open POS:** Press **F2** shortcut or click **POS Billing** in the sidebar.\n2. **Select Customer:** Search customer by name/phone, or keep 'Walk-in Customer' for cash sales.\n3. **Add Items:** Scan barcode or type product name/SKU to add to cart, and adjust quantity.\n4. **Select Payment:** Choose Cash, UPI QR, Split, or Credit (Khata Udhaar).\n5. **Save & Print:** Press **F10** or **Enter** to finalize, print thermal/A4 invoice, and send via WhatsApp.`;
    }
  }

  // 1. Bills / Invoice Count Query
  if (isBillsCount && !isProfit && !isCredit && !isStock) {
    if (isToday) {
      switch (script) {
        case 'hi_deva':
          return `आज आपने कुल **${todayInvoicesCount} बिल** बनाए हैं, जिनकी कुल बिक्री **₹${todaySales.toFixed(2)}** है।`;
        case 'hi_roman':
          return `Aaj aapne kul **${todayInvoicesCount} bills** banaye hain, jinki total sale **₹${todaySales.toFixed(2)}** hai.`;
        case 'gu_gujr':
          return `આજે તમે કુલ **${todayInvoicesCount} બિલ** બનાવ્યા છે, જેનું કુલ વેચાણ **₹${todaySales.toFixed(2)}** છે.`;
        case 'gu_roman':
          return `Aaje tame kul **${todayInvoicesCount} bills** banavya chhe, jenu total vechan **₹${todaySales.toFixed(2)}** chhe.`;
        case 'en':
        default:
          return `Today you have created **${todayInvoicesCount} invoices** with total sales of **₹${todaySales.toFixed(2)}**.`;
      }
    }

    switch (script) {
      case 'hi_deva':
        return `अब तक आपने कुल **${invoicesCount} बिल** जारी किए हैं। कुल सकल बिक्री **₹${totalSales.toFixed(2)}** दर्ज की गई है।`;
      case 'hi_roman':
        return `Ab tak aapne kul **${invoicesCount} bills** issue kiye hain. Gross total sale **₹${totalSales.toFixed(2)}** record hui hai.`;
      case 'gu_gujr':
        return `અત્યાર સુધીમાં તમે કુલ **${invoicesCount} બિલ** બનાવ્યા છે. કુલ વેચાણ **₹${totalSales.toFixed(2)}** નોંધાયેલ છે.`;
      case 'gu_roman':
        return `Atyar sudhima tame kul **${invoicesCount} bills** banavya chhe. Gross total vechan **₹${totalSales.toFixed(2)}** record thael chhe.`;
      case 'en':
      default:
        return `You have issued **${invoicesCount} invoices** to date with gross sales of **₹${totalSales.toFixed(2)}**.`;
    }
  }

  // 2. Today's Sales & Net Profit
  if (isToday && (isProfit || isBillsCount || /sale|बिक्री|वेચાણ|bikri|vechan/.test(q))) {
    switch (script) {
      case 'hi_deva':
        return `आज की व्यापारिक स्थिति:\n- आज की कुल बिक्री: **₹${todaySales.toFixed(2)}** (${todayInvoicesCount} बिल)\n- अनुमानित आज का शुद्ध मुनाफा: **₹${todayEstimatedProfit.toFixed(2)}**`;
      case 'hi_roman':
        return `Aaj ki business report:\n- Aaj ki total sale: **₹${todaySales.toFixed(2)}** (${todayInvoicesCount} bills)\n- Aaj ka estimated net profit: **₹${todayEstimatedProfit.toFixed(2)}**`;
      case 'gu_gujr':
        return `આજની વેપાર સ્થિતિ:\n- આજનું કુલ વેચાણ: **₹${todaySales.toFixed(2)}** (${todayInvoicesCount} બિલ)\n- અંદાજિત આજનો ચોખ્ખો નફો: **₹${todayEstimatedProfit.toFixed(2)}**`;
      case 'gu_roman':
        return `Aajni business status:\n- Aajnu total vechan: **₹${todaySales.toFixed(2)}** (${todayInvoicesCount} bills)\n- Aajno estimated net nafo: **₹${todayEstimatedProfit.toFixed(2)}**`;
      case 'en':
      default:
        return `Today's Performance:\n- Total Sales Today: **₹${todaySales.toFixed(2)}** across **${todayInvoicesCount} invoices**\n- Estimated Today's Net Profit: **₹${todayEstimatedProfit.toFixed(2)}**`;
    }
  }

  // 3. Top Profitable Items
  if (isTopItem || (isProfit && topProducts.length > 0)) {
    const top = topProducts[0];
    const topList = topProducts
      .slice(0, 3)
      .map((p, idx) => `${idx + 1}. **${p.name}** (~₹${p.profit.toFixed(2)} profit, ${p.qty} sold)`)
      .join('\n');

    switch (script) {
      case 'hi_deva':
        return `सबसे ज्यादा मुनाफा देने वाला आइटम **${top?.name || 'N/A'}** है।\n\nशीर्ष 3 उत्पाद:\n${topList}\n\nकुल अनुमानित शुद्ध लाभ: **₹${estimatedNetProfit.toFixed(2)}**।`;
      case 'hi_roman':
        return `Sabse zyada munafa dene wala item **${top?.name || 'N/A'}** hai.\n\nTop 3 profitable items:\n${topList}\n\nTotal estimated net profit: **₹${estimatedNetProfit.toFixed(2)}**.`;
      case 'gu_gujr':
        return `સૌથી વધુ નફો આપતી વસ્તુ **${top?.name || 'N/A'}** છે.\n\nટોચની 3 વસ્તુઓ:\n${topList}\n\nકુલ અંદાજિત ચોખ્ખો નફો: **₹${estimatedNetProfit.toFixed(2)}** છે.`;
      case 'gu_roman':
        return `Sauthi vadhu nafo aapva vali vastu **${top?.name || 'N/A'}** chhe.\n\nTop 3 items nafo mujab:\n${topList}\n\nTotal estimated net nafo: **₹${estimatedNetProfit.toFixed(2)}**.`;
      case 'en':
      default:
        return `Top profit item is **${top?.name || 'N/A'}**.\n\nTop 3 Items by Profit:\n${topList}\n\nTotal estimated net profit across all sales is **₹${estimatedNetProfit.toFixed(2)}**.`;
    }
  }

  // 4. GST & GSTR-1 Summary
  if (isGst) {
    switch (script) {
      case 'hi_deva':
        return `जीएसटी सारांश:\n- कुल संग्रहित GST: **₹${totalGst.toFixed(2)}**\n- कुल कर योग्य बिक्री: **₹${(totalSales - totalGst).toFixed(2)}**\n- कुल बिल: **${invoicesCount}**\n\nआप इस डेटा को **Reports > GSTR-1** से सीधे Excel में एक्सपोर्ट कर सकते हैं।`;
      case 'hi_roman':
        return `GST Summary:\n- Total collected GST: **₹${totalGst.toFixed(2)}**\n- Taxable sales: **₹${(totalSales - totalGst).toFixed(2)}**\n- Total bills: **${invoicesCount}**\n\nAap yeh data **Reports > GSTR-1** se seedhe Excel me export kar sakte hain.`;
      case 'gu_gujr':
        return `GST સારાંશ:\n- કુલ એકત્રિત GST: **₹${totalGst.toFixed(2)}**\n- કુલ કરપાત્ર વેચાણ: **₹${(totalSales - totalGst).toFixed(2)}**\n- કુલ બિલ: **${invoicesCount}**\n\nઆ ડેટા તમે **Reports > GSTR-1** માંથી સીધો Excel માં ડાઉનલોડ કરી શકો છો.`;
      case 'gu_roman':
        return `GST Summary:\n- Total ekatrit GST: **₹${totalGst.toFixed(2)}**\n- Taxable vechan: **₹${(totalSales - totalGst).toFixed(2)}**\n- Total bills: **${invoicesCount}**\n\nTame aa data **Reports > GSTR-1** mathi direct Excel ma export kari shako chho.`;
      case 'en':
      default:
        return `GST Liability Summary:\n- Total GST Collected: **₹${totalGst.toFixed(2)}**\n- Taxable Sales: **₹${(totalSales - totalGst).toFixed(2)}** across **${invoicesCount} invoices**\n\nYou can export your GSTR-1 return in CA-ready Excel format directly from the **Reports** section.`;
    }
  }

  // 5. Customer Udhaar / Khata
  if (isCredit) {
    const debtorList = topDebtors.slice(0, 3).map((d) => `• **${d.name}**: ₹${d.balance}`).join('\n');
    switch (script) {
      case 'hi_deva':
        return `ग्राहकों की कुल बकाया उधारी **₹${totalCustomerCredit.toFixed(2)}** है।\n\nशीर्ष बकाया खाते:\n${debtorList || 'कोई बड़ा बकाया नहीं'}\n\nआप खाता सेक्शन से 1-क्लिक व्हाट्सएप भुगतान अनुस्मारक भेज सकते हैं।`;
      case 'hi_roman':
        return `Customers ki total baki udhari **₹${totalCustomerCredit.toFixed(2)}** hai.\n\nTop pending balances:\n${debtorList || 'Koi baki nahi hai'}\n\nAap Khata page se 1-click WhatsApp payment reminder bhej sakte hain.`;
      case 'gu_gujr':
        return `ગ્રાહકોની કુલ બાકી ઉધારી **₹${totalCustomerCredit.toFixed(2)}** છે.\n\nમુખ્ય બાકી ખાતા:\n${debtorList || 'કોઈ મોટી બાકી રકમ નથી'}\n\nતમે ખાતા વિભાગમાંથી ગ્રાહકોને 1-ક્લિક WhatsApp રિમાઇન્ડર મોકલી શકો છો.`;
      case 'gu_roman':
        return `Customers ni total baki udhari **₹${totalCustomerCredit.toFixed(2)}** chhe.\n\nTop baki khata:\n${debtorList || 'Koi moti baki nathi'}\n\nTame Khata section mathi 1-click WhatsApp payment reminder mokli shako chho.`;
      case 'en':
      default:
        return `Total customer credit pending in Khata is **₹${totalCustomerCredit.toFixed(2)}**.\n\nTop Pending Balances:\n${debtorList || 'No pending balances'}\n\nYou can send 1-click WhatsApp payment reminders with UPI QR links directly from the **Khata** page.`;
    }
  }

  // 6. Stock / Reorder Alerts
  if (isStock) {
    const list = lowStockItems.slice(0, 4).map((i) => `• **${i.name}** (Stock: ${i.stock}, Alert: ${i.minAlert})`).join('\n');
    switch (script) {
      case 'hi_deva':
        return `वर्तमान में **${lowStockItems.length} उत्पाद** कम स्टॉक स्तर पर हैं और उन्हें री-ऑर्डर करने की आवश्यकता है:\n${list || 'कोई उत्पाद कम स्टॉक में नहीं है।'}`;
      case 'hi_roman':
        return `Filhal **${lowStockItems.length} products** low stock alert par hain jinko re-order karne ki zaroorat hai:\n${list || 'Sabhi items well-stocked hain.'}`;
      case 'gu_gujr':
        return `હાલમાં **${lowStockItems.length} વસ્તુઓ** ઓછા સ્ટોક પર છે અને ફરીથી ઓર્ડર કરવાની જરૂર છે:\n${list || 'કોઈ વસ્તુ ઓછા સ્ટોકમાં નથી.'}`;
      case 'gu_roman':
        return `Filhal **${lowStockItems.length} vastu** low stock alert par chhe jene reorder karvani jarur chhe:\n${list || 'Badhi vastu well-stocked chhe.'}`;
      case 'en':
      default:
        return `Currently **${lowStockItems.length} products** are below minimum stock alert:\n${list || 'All inventory items are well-stocked.'}`;
    }
  }

  // 7. Expenses
  if (isExpense) {
    switch (script) {
      case 'hi_deva':
        return `दुकान के कुल दर्ज परिचालन खर्चे **₹${totalExpenses.toFixed(2)}** हैं। खर्च घटाने के बाद अनुमानित शुद्ध लाभ **₹${estimatedNetProfit.toFixed(2)}** है।`;
      case 'hi_roman':
        return `Shop ke total recorded operating expenses **₹${totalExpenses.toFixed(2)}** hain. Kharch ghatane ke baad estimated net profit **₹${estimatedNetProfit.toFixed(2)}** hai.`;
      case 'gu_gujr':
        return `દુકાનનો કુલ નોંધાયેલ ઓપરેટિંગ ખર્ચ **₹${totalExpenses.toFixed(2)}** છે. ખર્ચ બાદ કરતાં અંદાજિત ચોખ્ખો નફો **₹${estimatedNetProfit.toFixed(2)}** છે.`;
      case 'gu_roman':
        return `Dukan no total recorded operating kharch **₹${totalExpenses.toFixed(2)}** chhe. Kharch bad karta estimated net nafo **₹${estimatedNetProfit.toFixed(2)}** chhe.`;
      case 'en':
      default:
        return `Total recorded shop operating expenses stand at **₹${totalExpenses.toFixed(2)}**. Estimated net business profit after expenses is **₹${estimatedNetProfit.toFixed(2)}**.`;
    }
  }

  // Default Business Overview Summary
  switch (script) {
    case 'hi_deva':
      return `यंत्रश्री व्यापार सिंहावलोकन:\n• कुल बिक्री: **₹${totalSales.toFixed(2)}** (${invoicesCount} बिल)\n• कुल GST: **₹${totalGst.toFixed(2)}**\n• अनुमानित शुद्ध लाभ: **₹${estimatedNetProfit.toFixed(2)}**\n• ग्राहकों की उधारी: **₹${totalCustomerCredit.toFixed(2)}**\n• कम स्टॉक अलर्ट: **${lowStockItems.length} आइटम**`;
    case 'hi_roman':
      return `Yantrashri Business Summary:\n• Total Sales: **₹${totalSales.toFixed(2)}** (${invoicesCount} bills)\n• Total GST: **₹${totalGst.toFixed(2)}**\n• Estimated Net Profit: **₹${estimatedNetProfit.toFixed(2)}**\n• Customers Credit Due: **₹${totalCustomerCredit.toFixed(2)}**\n• Low Stock Alert: **${lowStockItems.length} items**`;
    case 'gu_gujr':
      return `યંત્રશ્રી વેપાર સિહંાવલોકન:\n• કુલ વેચાણ: **₹${totalSales.toFixed(2)}** (${invoicesCount} બિલ)\n• કુલ GST: **₹${totalGst.toFixed(2)}**\n• અંદાજિત ચોખ્ખો નફો: **₹${estimatedNetProfit.toFixed(2)}**\n• ગ્રાહકોની ઉધારી: **₹${totalCustomerCredit.toFixed(2)}**\n• ઓછો સ્ટોક એલર્ટ: **${lowStockItems.length} વસ્તુઓ**`;
    case 'gu_roman':
      return `Yantrashri Business Summary:\n• Total Vechan: **₹${totalSales.toFixed(2)}** (${invoicesCount} bills)\n• Total GST: **₹${totalGst.toFixed(2)}**\n• Estimated Net Nafo: **₹${estimatedNetProfit.toFixed(2)}**\n• Customers Baki Udhari: **₹${totalCustomerCredit.toFixed(2)}**\n• Low Stock Alert: **${lowStockItems.length} vastu**`;
    case 'en':
    default:
      return `Yantrashri Live Business Summary:\n• Gross Sales: **₹${totalSales.toFixed(2)}** across **${invoicesCount} invoices**\n• Total GST Collected: **₹${totalGst.toFixed(2)}**\n• Estimated Net Profit: **₹${estimatedNetProfit.toFixed(2)}**\n• Pending Customer Credit: **₹${totalCustomerCredit.toFixed(2)}**\n• Low Stock Reorders: **${lowStockItems.length} items**`;
  }
}
