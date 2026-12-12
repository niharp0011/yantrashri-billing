/**
 * Yantrashri Language & Script Detector
 * Detects 5 distinct language/script variants:
 * 1. 'en'        - Standard English
 * 2. 'hi_deva'   - Hindi in Devanagari script (e.g., नमस्ते, बिल कैसे बनाएं?)
 * 3. 'hi_roman'  - Hinglish / Hindi in Latin script (e.g., Namaste, bill kaise banaye?)
 * 4. 'gu_gujr'   - Gujarati in Gujarati script (e.g., નમસ્તે, બિલ કેવી રીતે બનાવવું?)
 * 5. 'gu_roman'  - Gujlish / Gujarati in Latin script (e.g., Namaste, bill kem banavu?)
 */

export type DetectedScript = 'en' | 'hi_deva' | 'hi_roman' | 'gu_gujr' | 'gu_roman';

const GUJLISH_KEYWORDS = new Set([
  'kem', 'cho', 'su', 'shu', 'che', 'chhe', 'baki', 'levani', 'rakam', 'aaje',
  'karvu', 'banavu', 'nathi', 'tame', 'krupya', 'haji', 'kharidi', 'bhav',
  'ketla', 'ketli', 'apvo', 'aapo', 'joiye', 'mari', 'maru', 'tamaro', 'tamari',
  'hova', 'thay', 'karyu', 'karine', 'paisa', 'udhari', 'khata', 'jama', 'mal',
  'dukan', 'chalavu', 'nathi', 'thase', 'aavse', 'kevi', 'rite', 'kone', 'koni'
]);

const HINGLISH_KEYWORDS = new Set([
  'kaise', 'kare', 'karna', 'karo', 'karein', 'karen', 'hoga', 'hogi', 'hai',
  'hain', 'kya', 'kripya', 'aap', 'batao', 'nikale', 'nikalein', 'daale', 'daalein',
  'bheje', 'bhejein', 'kitna', 'kitne', 'kitni', 'paise', 'dekhe', 'dekhein',
  'mera', 'meri', 'mere', 'hume', 'humko', 'mujhe', 'bataiye', 'chahiye', 'nahi',
  'nahin', 'matlab', 'hua', 'khatam', 'milta', 'milte', 'dekhna', 'sikhao',
  'samjhao', 'karega', 'karegi', 'banao', 'banae', 'banaye', 'banayein', 'bata'
]);

const ENGLISH_MARKERS = new Set([
  'what', 'is', 'the', 'how', 'do', 'i', 'can', 'you', 'explain', 'tell', 'me',
  'meaning', 'of', 'in', 'english', 'to', 'for', 'why', 'where', 'when', 'which',
  'who', 'my', 'your', 'please', 'show', 'give', 'generate', 'create', 'download',
  'invoice', 'customer', 'supplier', 'product', 'inventory', 'stock', 'balance'
]);

export function detectLanguageAndScript(text: string): DetectedScript {
  if (!text || !text.trim()) return 'en';

  const trimmed = text.trim();

  // 1. Check for Devanagari script (Unicode range \u0900-\u097F)
  const hasDevanagari = /[\u0900-\u097F]/.test(trimmed);
  if (hasDevanagari) {
    return 'hi_deva';
  }

  // 2. Check for Gujarati script (Unicode range \u0A80-\u0AFF)
  const hasGujarati = /[\u0A80-\u0AFF]/.test(trimmed);
  if (hasGujarati) {
    return 'gu_gujr';
  }

  // 3. For Latin/Roman alphabet text, inspect token vocabulary
  const tokens = trimmed
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let gujlishScore = 0;
  let hinglishScore = 0;
  let englishScore = 0;

  for (const token of tokens) {
    if (GUJLISH_KEYWORDS.has(token)) gujlishScore++;
    if (HINGLISH_KEYWORDS.has(token)) hinglishScore++;
    if (ENGLISH_MARKERS.has(token)) englishScore++;
  }

  // If user explicitly asks in English or English markers dominate
  if (englishScore >= 2 && englishScore > gujlishScore && englishScore > hinglishScore) {
    return 'en';
  }

  // Strong Gujlish match
  if (gujlishScore > 0 && gujlishScore >= hinglishScore && gujlishScore >= englishScore) {
    return 'gu_roman';
  }

  // Strong Hinglish match
  if (hinglishScore > 0 && hinglishScore >= gujlishScore && hinglishScore >= englishScore) {
    return 'hi_roman';
  }

  // Fallback to English
  return 'en';
}

export function getScriptHumanLabel(script: DetectedScript): string {
  switch (script) {
    case 'hi_deva':
      return 'Hindi in Devanagari script';
    case 'hi_roman':
      return 'Hinglish (Hindi written in English alphabet / Roman letters)';
    case 'gu_gujr':
      return 'Gujarati in Gujarati script';
    case 'gu_roman':
      return 'Gujlish (Gujarati written in English alphabet / Roman letters)';
    case 'en':
    default:
      return 'Simple Indian English';
  }
}
