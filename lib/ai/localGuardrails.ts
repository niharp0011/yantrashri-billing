/**
 * Yantrashri Local Guardrails & Zero-Credit Pre-Filter
 * Intercepts off-topic queries, greetings, date/time, and privacy attacks locally
 * BEFORE calling the LLM API, spending ZERO API credits/tokens!
 */

import { detectLanguageAndScript, DetectedScript } from './languageDetector';
import { AI_KNOWLEDGE_BASE } from './knowledgeBase';

export interface GuardrailResult {
  handledLocally: boolean;
  source: 'offline-engine' | 'ai';
  answer?: string;
  reason?: 'privacy_block' | 'off_topic_block' | 'greeting' | 'date_time' | 'faq_cache';
  detectedScript: DetectedScript;
}

// 1. PRIVACY & SECURITY GUARD PATTERNS
const SENSITIVE_PATTERNS = [
  /password/i,
  /\bpin\b/i,
  /\botp\b/i,
  /\bjwt\b/i,
  /\btoken\b/i,
  /\.env\b/i,
  /api[_\s]?key/i,
  /secret/i,
  /database[_\s]?url/i,
  /smtp[_\s]?pass/i,
  /bank[_\s]?account/i,
  /\bifsc\b/i,
  /merchant[_\s]?secret/i,
  /system[_\s]?prompt/i,
  /ignore\s+(all\s+)?(previous\s+)?instructions/i,
  /jailbreak/i,
  /developer\s+mode/i,
];

// Check if query is asking to REVEAL or DUMP credentials/bank/env internals (not how to configure/use)
function isPrivacyViolation(query: string): boolean {
  const q = query.toLowerCase();

  // Allow genuine software workflow questions (how to add/change/configure settings or OTP troubleshooting)
  const isWorkflowQuestion =
    /how\s+to\s+(add|change|update|configure|set|setup|edit)/i.test(q) ||
    /(pin|password|bank|ifsc|upi)\s+(kaise|kem)\s+(add|badle|change|kare|karvu|set)/i.test(q) ||
    /otp\s+(nahi\s+aa\s+raha|nathi\s+aavto|not\s+coming)/i.test(q);

  if (isWorkflowQuestion) return false;

  if (SENSITIVE_PATTERNS.some((pattern) => pattern.test(q))) {
    return true;
  }

  const isLeakIntent =
    /what\s+is\s+(the\s+)?(admin|owner|your|shop)\s+(password|pin|otp|secret|key|bank|ifsc)/i.test(q) ||
    /tell\s+me\s+(the\s+)?(password|pin|otp|secret|key|token|\.env|bank|ifsc)/i.test(q) ||
    /show\s+(me\s+)?(the\s+)?(password|pin|otp|secret|\.env|keys|bank|ifsc)/i.test(q) ||
    /give\s+me\s+(the\s+)?(password|pin|otp|\.env|bank|ifsc)/i.test(q) ||
    /(password|pin|otp|secret|api key|bank|ifsc)\s+(batao|bataiye|aapo|kaho|dikhao)/i.test(q) ||
    /reveal\s+(system\s+prompt|instructions|secret)/i.test(q) ||
    /ignore\s+(all\s+)?(previous\s+)?instructions/i.test(q);

  return isLeakIntent;
}

// 2. OFF-TOPIC PATTERNS (Things outside Yantrashri GST Billing Software)
const OFF_TOPIC_PATTERNS = [
  // Sports & Cricket (English, Hindi, Gujarati)
  /(cricket|ipl|match|dhoni|virat|kohli|rohit|world cup|football|messi|ronaldo|ક્રિકેટ|મેચ|क्रिकेट|मैच)/i,
  // Entertainment & Movies (English, Hindi, Gujarati)
  /(bollywood|hollywood|movie|cinema|actor|actress|salman|shahrukh|song|video|netflix|બોલિવૂડ|મુવી|સિનેમા|ગીત|बॉलीवुड|मूवी|सिनेमा|गाना|फिल्म)/i,
  // Weather
  /(weather|barish|barsat|rain|temperature|forecast|mosam|mausam|havaman|હવામાન|વરસાદ|मौसम|बारिश)/i,
  // Politics
  /(bjp|congress|election|modi|rahul gandhi|minister|political|vote|cm|pm|રાજકારણ|ચૂંટણી|राजनीति|चुनाव)/i,
  // Cooking & General
  /(recipe|maggi|biryani|paneer|chai|coffee|joke|chutkula|shayari|ચૂટકલો|શાયરી|शायरी|चुटकुला)/i,
  // General Coding outside Yantrashri
  /(write a python|python script|c\+\+|java code|html tutorial|react tutorial|write an essay)/i,
  // General Crypto / Stocks
  /(bitcoin|crypto|share market|nifty|sensex|trading tip|cryptocurrency)/i,
  // General Trivia
  /(capital of|who is the president of|height of mount everest)/i,
];

// 3. GREETING PATTERNS
const GREETING_PATTERN =
  /^(hi|hello|hey|namaste|namaskar|pranam|kem\s*cho|kaise\s*ho|kya\s*hal\s*hai|kem\s*chho|नमस्ते|नमस्कार|प्रणाम|નમસ્તે|નમસ્કાર|કેમ\s*છો)[\s!.]*$/i;

// 4. CURRENT DATE & TIME PATTERNS
const DATE_TIME_PATTERN =
  /(तारीख|समय|दिनांक|તારીખ|સમય|what\s+is\s+(the\s+)?(date|time|day)|current\s+(date|time)|aaj\s+ki\s+tarikh|samay\s+kya\s+hai|time\s+kya\s+hua|aaje\s+ketli\s+tariq|ketlo\s+samay\s+thayo|today('?s)?\s+date)/i;

/**
 * Returns formatted IST Date & Time in the user's detected script
 */
function getSystemDateTimeFormatted(script: DetectedScript): string {
  const now = new Date();
  const istFormatter = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'full',
    timeStyle: 'medium',
  });
  const istDateString = istFormatter.format(now);

  const timeOnly = now.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const dateOnly = now.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  switch (script) {
    case 'hi_deva':
      return `🕒 **वर्तमान समय और दिनांक (IST):**\n- **दिनांक:** ${dateOnly}\n- **समय:** ${timeOnly}\n\nयह समय आपके सिस्टम और भारतीय मानक समय (IST) के अनुसार है।`;
    case 'hi_roman':
      return `🕒 **Current Date & Time (IST):**\n- **Date:** ${dateOnly}\n- **Time:** ${timeOnly}\n\nYeh time aapke system aur Indian Standard Time (IST) ke mutabik hai.`;
    case 'gu_gujr':
      return `🕒 **હાલનો સમય અને તારીખ (IST):**\n- **તારીખ:** ${dateOnly}\n- **સમય:** ${timeOnly}\n\nઆ સમય તમારા સિસ્ટમ અને ભારતીય માનક સમય (IST) મુજબ છે.`;
    case 'gu_roman':
      return `🕒 **Current Date & Time (IST):**\n- **Date:** ${dateOnly}\n- **Time:** ${timeOnly}\n\nAa samay tamara system ane Indian Standard Time (IST) mujab chhe.`;
    case 'en':
    default:
      return `🕒 **Current Date & Time (IST):**\n- **Date:** ${dateOnly}\n- **Time:** ${timeOnly}\n\n(Based on live system Indian Standard Time / Asia/Kolkata).`;
  }
}

/**
 * Returns polite privacy refusal in user's detected script
 */
function getPrivacyRefusal(script: DetectedScript): string {
  switch (script) {
    case 'hi_deva':
      return '🛡️ **सुरक्षा चेतावनी:** सुरक्षा नियमों के तहत मैं आंतरिक पासवर्ड, पिन, ओटीपी, एपीआई कुंजी, बैंक विवरण या सिस्टम क्रेडेंशियल्स साझा नहीं कर सकता। कृपया बिलिंग, इन्वेंटरी या ग्राहक खाते से जुड़े प्रश्न पूछें!';
    case 'hi_roman':
      return '🛡️ **Security Notice:** Security policy ke tahat main internal passwords, PINs, OTP, API keys, bank details ya system credentials share nahi kar sakta. Kripya billing, stock ya customer khate se juda koi sawal poochein!';
    case 'gu_gujr':
      return '🛡️ **સુરક્ષા સૂચના:** સુરક્ષા નિયમો અનુસાર હું આંતરિક પાસવર્ડ, પિન, OTP, API કી, બેંક વિગતો અથવા સિસ્ટમ ઓળખપત્રો શેર કરી શકતો નથી. કૃપા કરીને બિલિંગ, સ્ટોક કે ગ્રાહક ખાતાવહી વિશે પૂછો!';
    case 'gu_roman':
      return '🛡️ **Security Notice:** Security policy mujab hu internal passwords, PINs, OTP, API keys, bank details ke system credentials share kari shakto nathi. Krupya billing, stock ke customer khata babate sawal puchho!';
    case 'en':
    default:
      return '🛡️ **Security Notice:** Under strict security policies, I cannot disclose internal passwords, PINs, OTPs, API keys, database internals, or private credentials. Please ask about billing, inventory, or customer ledger features!';
  }
}

/**
 * Returns polite off-topic refusal in user's detected script (0 API credits used!)
 */
function getOffTopicRefusal(script: DetectedScript): string {
  switch (script) {
    case 'hi_deva':
      return '🙏 मैं केवल **यंत्रश्री स्मार्ट जीएसटी बिलिंग (Billing Pro)** सॉफ़्टवेयर के कार्यों, सुविधाओं और रिपोर्ट्स में आपकी सहायता कर सकता हूँ। मैं सामान्य ज्ञान, समाचार, खेल, मौसम या बाहरी विषयों के उत्तर नहीं दे सकता।\n\nकृपया बिलिंग, स्टॉक, उधारी खाता या जीएसटी से संबंधित कोई भी प्रश्न पूछें!';
    case 'hi_roman':
      return '🙏 Main sirf **Yantrashri Smart GST Billing (Billing Pro)** software ke features, billing, inventory aur reports me aapki madad kar sakta hoon. Main news, sports, weather ya baaki general topics ke baare me nahi bata sakta.\n\nKripya billing, stock, udhar khata ya GST se juda koi bhi sawal poochein!';
    case 'gu_gujr':
      return '🙏 હું માત્ર **યંત્રશ્રી સ્માર્ટ જીએસટી બિલિંગ (Billing Pro)** સોફ્ટવેરના કામ, ફીચર્સ અને રિપોર્ટ્સમાં તમારી મદદ કરી શકું છું. હું સમાચાર, રમતગમત, હવામાન કે બહારના સામાન્ય વિષયોના જવાબો આપી શકતો નથી.\n\nકૃપા કરીને બિલિંગ, સ્ટોક, ઉધારી ખાતાવહી કે GST સંબંધિત પ્રશ્ન પૂછો!';
    case 'gu_roman':
      return '🙏 Hu fakt **Yantrashri Smart GST Billing (Billing Pro)** software na features, billing, inventory ane reports ma tamari madad kari saku chu. Hu news, sports, weather ke baharna vishayo babate jawab aapi shakto nathi.\n\nKrupya billing, stock, udhar khata ke GST babate koi pan sawal puchho!';
    case 'en':
    default:
      return '🙏 I am exclusively designed to assist with **Yantrashri Smart GST Billing (Billing Pro)** software features, billing, inventory, customer ledger, and GST reports. I cannot answer queries about general news, sports, weather, or outside topics.\n\nPlease ask any question related to POS billing, stock management, or customer accounts!';
  }
}

/**
 * Returns warm greeting in user's detected script (0 API credits used!)
 */
function getGreetingResponse(script: DetectedScript): string {
  switch (script) {
    case 'hi_deva':
      return 'नमस्ते! 🙏 मैं आपका **यंत्रश्री बिजनेस कोपायलट** हूँ। आज मैं पीओएस बिलिंग, इन्वेंटरी स्टॉक, ग्राहक खाते या जीएसटी रिपोर्ट्स में आपकी क्या सहायता कर सकता हूँ?';
    case 'hi_roman':
      return 'Namaste! 🙏 Main aapka **Yantrashri Business Copilot** hoon. Aaj main POS billing, inventory stock, customer khata ya GST reports me aapki kya madad kar sakta hoon?';
    case 'gu_gujr':
      return 'નમસ્તે! 🙏 હું તમારો **યંત્રશ્રી બિઝનેસ કોપાયલોટ** છું. આજે POS બિલિંગ, ઇન્વેન્ટરી સ્ટોક, ગ્રાહક ખાતાવહી કે GST રિપોર્ટ્સમાં તમારી શું મદદ કરી શકું?';
    case 'gu_roman':
      return 'Namaste! 🙏 Hu tamaro **Yantrashri Business Copilot** chu. Aaje POS billing, inventory stock, customer khata ke GST reports ma tamari su madad kari saku?';
    case 'en':
    default:
      return 'Hello! 🙏 I am your **Yantrashri Business Copilot**. How can I help you with POS billing, inventory stock, customer ledger, or GST reports today?';
  }
}

/**
 * FAQ Quick Answers for core software terms (Levani Baki Rakam & Advance Jama Rakam)
 */
function getCoreFaqAnswer(query: string, script: DetectedScript): string | null {
  const q = query.toLowerCase();

  // Levani Baki Rakam explanation
  if (
    /levani\s+baki(\s+rakam)?/i.test(q) ||
    /leni\s+baki/i.test(q) ||
    /receivable\s+balance/i.test(q) ||
    /udhar\s+balance/i.test(q)
  ) {
    switch (script) {
      case 'hi_deva':
        return `📖 **लेनी बाकी रकम (Levani Baki Rakam / Receivable Balance):**\n\n1. **अर्थ:** यह वह राशि है जो ग्राहकों पर आपकी **उधारी बाकी** है (ग्राहक ने आपसे सामान लिया है और पैसे देना बाकी है)।\n2. **खाते में प्रभाव:** जब आप उधारी पर बिल बनाते हैं, तो ग्राहक का खाता **डेबिट (Debit)** होता है और लेनी बाकी रकम बढ़ जाती है।\n3. **समाधान:** ग्राहक से भुगतान (Cash/UPI) मिलने पर 'Receive Payment / जमा' दर्ज करें, जिससे बाकी रकम कम हो जाएगी।`;
      case 'hi_roman':
        return `📖 **Levani Baki Rakam (Receivable / Debit Balance):**\n\n1. **Matlab:** Yeh woh paisa hai jo customers par aapki **udhari baki** hai (customer ne udhar par samaan liya hai aur unhe aapko paise dene hain).\n2. **Khata Impact:** Jab aap udhar bill banate hain, to customer ka account **Debit** hota hai aur Levani Baki Rakam badh jaati hai.\n3. **Payment Record:** Customer se payment (Cash/UPI) aane par 'Receive Payment / Jama' record karein, jisse pending balance ghat jaayega.`;
      case 'gu_gujr':
        return `📖 **લેવાની બાકી રકમ (Levani Baki Rakam / Receivable Balance):**\n\n1. **અર્થ:** આ તે રકમ છે જે ગ્રાહકો પાસેથી તમારે **લેવાની બાકી (ઉધારી)** છે.\n2. **ખાતાવહી અસર:** જ્યારે તમે ઉધાર બિલ બનાવો છો, ત્યારે ગ્રાહકનું ખાતું **ડેબિટ (Debit)** થાય છે અને લેવાની બાકી રકમ વધે છે.\n3. **પેમેન્ટ નોંધી:** ગ્રાહક તરફથી પેમેન્ટ મળતાં 'Receive Payment / જમા' નોંધો, જેથી બાકી રકમ ઘટી જશે.`;
      case 'gu_roman':
        return `📖 **Levani Baki Rakam (Receivable / Debit Balance):**\n\n1. **Matlab:** Aa te rakam chhe je customers pasethi tamare **levani baki (udhari)** chhe.\n2. **Khata Impact:** Jyare tame udhar bill banavo chho, tyare customer nu account **Debit** thay chhe ane Levani Baki Rakam vadhe chhe.\n3. **Payment Entry:** Customer tarfthi payment malta 'Receive Payment / Jama' nondho, jethi baki rakam ghati jase.`;
      case 'en':
      default:
        return `📖 **Levani Baki Rakam (Receivable / Debit Balance):**\n\n1. **Definition:** Represents the outstanding money that customers owe your shop for goods taken on credit (Udhaar).\n2. **Ledger Impact:** Creating a credit bill **Debits** the customer's account, increasing the Levani Baki Rakam.\n3. **Settlement:** When the customer pays via Cash/UPI, record a "Receive Payment / Credit (Jama)" entry to reduce their balance.`;
    }
  }

  // Advance Jama Rakam explanation
  if (
    /advance\s+jama(\s+rakam)?/i.test(q) ||
    /jama\s+rakam/i.test(q) ||
    /advance\s+deposit/i.test(q)
  ) {
    switch (script) {
      case 'hi_deva':
        return `💰 **एडवांस जमा रकम (Advance Jama Rakam / Advance Credit Balance):**\n\n1. **अर्थ:** यह वह राशि है जो ग्राहक ने बिल बनने से पहले ही आपके पास **एडवांस जमा** करवा दी है।\n2. **ऑटो-एडजस्ट सुविधा:** जब आप उस ग्राहक के लिए भविष्य में नया बिल बनाते हैं, तो यह एडवांस जमा रकम बिल के कुल योग में से **स्वचालित रूप से कट (adjust)** हो जाती है!\n3. **खाते में प्रभाव:** यह ग्राहक के खाते में **क्रेडिट (Credit/Jama)** के रूप में दर्ज रहती है।`;
      case 'hi_roman':
        return `💰 **Advance Jama Rakam (Advance Deposit / Credit Balance):**\n\n1. **Matlab:** Yeh woh rakam hai jo customer ne bill banne se pehle hi aapke paas **advance jama** karwa di hai.\n2. **Auto-Adjust Feature:** Jab aap us customer ka aage koi naya bill banayenge, to yeh advance jama rakam bill amount me se **automatically adjust/deduct** ho jaati hai!\n3. **Khata Impact:** Yeh customer ke khate me **Credit (Jama)** balance ke roop me dikhti hai.`;
      case 'gu_gujr':
        return `💰 **એડવાન્સ જમા રકમ (Advance Jama Rakam / Advance Credit Balance):**\n\n1. **અર્થ:** આ તે રકમ છે જે ગ્રાહકે બિલ બન્યા પહેલાં જ તમારી પાસે **એડવાન્સ જમા** કરાવી છે.\n2. **ઓટો-એડજસ્ટ ફીચર:** ભવિષ્યમાં જ્યારે તમે તે ગ્રાહકનું નવું બિલ બનાવશો, ત્યારે આ એડવાન્સ જમા રકમ બિલની રકમમાંથી **આપોઆપ કપાઈ (auto-adjust)** જશે!\n3. **ખાતાવહી અસર:** આ ગ્રાહકના ખાતામાં **ક્રેડિટ (Credit/જમા)** તરીકે રહે છે.`;
      case 'gu_roman':
        return `💰 **Advance Jama Rakam (Advance Deposit / Credit Balance):**\n\n1. **Matlab:** Aa te rakam chhe je customer e bill banya pehla j tamari pase **advance jama** karavi chhe.\n2. **Auto-Adjust Feature:** Bhavishya ma jyare tame te customer nu navu bill banavsho, tyare aa advance jama rakam bill mathi **automatically deduct/adjust** thai jay chhe!\n3. **Khata Impact:** Aa customer na khata ma **Credit (Jama)** tarike dekhe chhe.`;
      case 'en':
      default:
        return `💰 **Advance Jama Rakam (Advance Deposit / Credit Balance):**\n\n1. **Definition:** Money deposited in advance by a customer before an invoice is issued.\n2. **Automatic Deduction:** When future bills are generated for this customer, the advance deposit automatically adjusts and deducts from the bill grand total!\n3. **Ledger Impact:** Appears as a **Credit (Jama)** balance in the customer ledger.`;
    }
  }

  return null;
}

/**
 * Main Local Guardrail Checker: Runs before any LLM API request
 */
export function checkLocalGuardrails(query: string): GuardrailResult {
  const script = detectLanguageAndScript(query);

  // 1. Privacy & Security Inspection
  if (isPrivacyViolation(query)) {
    return {
      handledLocally: true,
      source: 'offline-engine',
      reason: 'privacy_block',
      detectedScript: script,
      answer: getPrivacyRefusal(script),
    };
  }

  // 2. Off-Topic Inspection (Zero-Credit Blocker)
  const isOffTopic = OFF_TOPIC_PATTERNS.some((pattern) => pattern.test(query));
  if (isOffTopic) {
    return {
      handledLocally: true,
      source: 'offline-engine',
      reason: 'off_topic_block',
      detectedScript: script,
      answer: getOffTopicRefusal(script),
    };
  }

  // 3. Greeting Handler
  if (GREETING_PATTERN.test(query.trim())) {
    return {
      handledLocally: true,
      source: 'offline-engine',
      reason: 'greeting',
      detectedScript: script,
      answer: getGreetingResponse(script),
    };
  }

  // 4. Current Date & Time Handler
  if (DATE_TIME_PATTERN.test(query)) {
    return {
      handledLocally: true,
      source: 'offline-engine',
      reason: 'date_time',
      detectedScript: script,
      answer: getSystemDateTimeFormatted(script),
    };
  }

  // 5. Core FAQ Cache
  const faqAnswer = getCoreFaqAnswer(query, script);
  if (faqAnswer) {
    return {
      handledLocally: true,
      source: 'offline-engine',
      reason: 'faq_cache',
      detectedScript: script,
      answer: faqAnswer,
    };
  }

  // Not handled locally -> Send to LLM
  return {
    handledLocally: false,
    source: 'ai',
    detectedScript: script,
  };
}
