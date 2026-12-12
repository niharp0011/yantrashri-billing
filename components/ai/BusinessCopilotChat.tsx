'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { CopilotMessageRenderer } from './CopilotMessageRenderer';
import {
  Sparkles,
  Send,
  RotateCcw,
  Bot,
  User,
  Copy,
  Check,
  Zap,
  TrendingUp,
  BookOpen,
  Boxes,
  FileSpreadsheet,
  ArrowUpRight,
} from 'lucide-react';
import { toast } from 'sonner';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  source?: 'ai' | 'offline-engine';
  timestamp: string;
}

interface KPISnapshot {
  todaySales?: number;
  todayInvoicesCount?: number;
  todayEstimatedProfit?: number;
  totalSales?: number;
  invoicesCount?: number;
  totalGst?: number;
  estimatedNetProfit?: number;
  totalCustomerCredit?: number;
  lowStockCount?: number;
  topItem?: string;
}

interface BusinessCopilotChatProps {
  fullHeight?: boolean;
  initialKpiData?: {
    todaySales?: number;
    netProfit?: number;
    totalCustomerCredit?: number;
    stockValuation?: number;
  };
}

export const BusinessCopilotChat: React.FC<BusinessCopilotChatProps> = ({
  fullHeight = false,
  initialKpiData,
}) => {
  const { language, setLanguage } = useLanguage();

  const getGreeting = (lang: string) => {
    if (lang === 'hi') {
      return 'नमस्ते! मैं आपका **यंत्रश्री बिजनेस कोपायलट** हूँ। आप मुझसे अपनी दैनिक बिक्री, शुद्ध मुनाफा, जीएसटी देयता या ग्राहकों की उधारी के बारे में हिंदी, गुजराती या अंग्रेजी में पूछ सकते हैं।';
    }
    if (lang === 'gu') {
      return 'નમસ્તે! હું તમારો **યંત્રશ્રી બિઝનેસ કોપાયલોટ** છું. તમે તમારા રોજના વેચાણ, ચોખ્ખા નફા, GST કે ગ્રાહકોની બાકી ઉધારી વિશે ગુજરાતી, હિન્દી કે અંગ્રેજીમાં પૂછી શકો છો.';
    }
    return 'Welcome! I am your **Yantrashri Business Copilot**. Ask me anything about your today\'s sales, net profit, GST liabilities, customer credit due, or inventory reorders in English, Hindi, or Gujarati.';
  };

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'greeting',
      role: 'assistant',
      content: getGreeting(language),
      source: 'offline-engine',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const [inputQuery, setInputQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastSource, setLastSource] = useState<'ai' | 'offline-engine'>('offline-engine');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [kpiSnapshot, setKpiSnapshot] = useState<KPISnapshot | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll on new messages
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  // Update greeting when language changes if only greeting exists
  useEffect(() => {
    if (messages.length === 1 && messages[0].id === 'greeting') {
      setMessages([
        {
          id: 'greeting',
          role: 'assistant',
          content: getGreeting(language),
          source: 'offline-engine',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    }
  }, [language]);

  // Quick Prompt Chips in Active Language
  const promptChips = {
    en: [
      { label: "Today's Sales & Net Profit", query: "What are my today's sales and estimated net profit?" },
      { label: "Customer Credit Due", query: "Who owes the most pending credit and what is total outstanding credit due?" },
      { label: "Low Stock & Reorder Alerts", query: "Which products are running low on stock and need reordering?" },
      { label: "GST Collected & GSTR-1 Summary", query: "How much total GST have I collected to date?" },
      { label: "Top Profitable Items", query: "Which items generated the highest profit margins?" },
    ],
    hi: [
      { label: "आज की बिक्री और शुद्ध मुनाफा", query: "आज की कुल बिक्री और अनुमानित शुद्ध लाभ कितना है?" },
      { label: "ग्राहकों की कुल बकाया उधारी (खाता)", query: "ग्राहकों पर कुल कितना उधार बाकी है और सबसे बड़ा खाता किसका है?" },
      { label: "कम स्टॉक और री-ऑर्डर अलर्ट", query: "कौन से उत्पाद कम स्टॉक में हैं जिन्हें दोबारा मंगाना है?" },
      { label: "जीएसटी और GSTR-1 सारांश", query: "अब तक कुल कितना जीएसटी जमा हुआ है?" },
      { label: "सबसे ज्यादा मुनाफे वाले आइटम", query: "सबसे अधिक मुनाफा किस आइटम में हुआ है?" },
    ],
    gu: [
      { label: "આજનું વેચાણ અને ચોખ્ખો નફો", query: "આજનું કુલ વેચાણ અને અંદાજિત ચોખ્ખો નફો કેટલો છે?" },
      { label: "ગ્રાહકોની બાકી ઉધારી (ખાતું)", query: "કુલ કેટલી ઉધારી બાકી છે અને કયા ગ્રાહકનું સૌથી વધુ ખાતું છે?" },
      { label: "ઓછો સ્ટોક અને રી-ઓર્ડર એલર્ટ", query: "કઈ વસ્તુઓ ઓછા સ્ટોકમાં છે અને ફરીથી મંગાવવી પડશે?" },
      { label: "GST સંગ્રહ અને સારાંશ", query: "અત્યાર સુધીમાં કુલ કેટલો GST એકત્રિત થયો છે?" },
      { label: "સૌથી વધુ નફો આપતી વસ્તુઓ", query: "કઈ વસ્તુઓમાં સૌથી વધુ નફો મળ્યો છે?" },
    ],
  }[language] || [
    { label: "Today's Sales & Net Profit", query: "What are my today's sales and estimated net profit?" },
    { label: "Customer Credit Due", query: "Who owes the most pending credit and what is total outstanding credit due?" },
    { label: "Low Stock & Reorder Alerts", query: "Which products are running low on stock and need reordering?" },
    { label: "GST Collected & GSTR-1 Summary", query: "How much total GST have I collected to date?" },
    { label: "Top Profitable Items", query: "Which items generated the highest profit margins?" },
  ];

  const handleSendMessage = async (queryText?: string) => {
    const q = (queryText || inputQuery).trim();
    if (!q || loading) return;

    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: q,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextHistory = [...messages, userMessage];
    setMessages(nextHistory);
    setInputQuery('');
    setLoading(true);

    try {
      // Build conversation history for multi-turn context
      const historyPayload = nextHistory
        .filter((m) => m.id !== 'greeting')
        .slice(-6)
        .map((m) => ({
          role: m.role,
          content: m.content,
        }));

      const res = await fetch('/api/ai/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          language,
          history: historyPayload,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to analyze');

      const source = data.source || 'offline-engine';
      setLastSource(source);

      if (data.kpiSnapshot) {
        setKpiSnapshot(data.kpiSnapshot);
      }

      const assistantMessage: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.answer || 'No response available.',
        source,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err: any) {
      toast.error(err.message || 'Error communicating with Business Copilot');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success('Response copied to clipboard');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleResetChat = () => {
    setMessages([
      {
        id: 'greeting',
        role: 'assistant',
        content: getGreeting(language),
        source: 'offline-engine',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    toast.success('Conversation cleared. Ready for new questions.');
  };

  const placeholderText = {
    en: "Ask Yantrashri Copilot... (e.g. 'how many bills today', 'credit due', 'which product made top profit')",
    hi: "यहाँ प्रश्न पूछें... (जैसे 'आज कितने बिल कटे', 'ग्राहकों की उधारी कितनी है', 'सबसे ज्यादा मुनाफा')",
    gu: "અહીં પૂછો... (જેમ કે 'આજે કેટલા બિલ બન્યા', 'બાકી ઉધારી કેટલી છે', 'સૌથી વધુ નફો')",
  }[language];

  return (
    <div
      className={`bg-[#FFFFFF] border border-[#E5DFD7] rounded-xl shadow-xs overflow-hidden flex flex-col transition-all ${
        fullHeight ? 'h-full flex-1' : 'w-full'
      }`}
    >
      {/* 1. Header Strip */}
      <div className="px-4 py-3 bg-[#FFFFFF] border-b border-[#E5DFD7] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#F5ECE2] text-[#A66A35] flex items-center justify-center border border-[#E5DFD7] shrink-0 shadow-2xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#222222] font-sans">
                Yantrashri Business Copilot
              </h3>
              {/* Language Selector Pill */}
              <div className="inline-flex rounded-md border border-[#E5DFD7] bg-[#FAF8F5] p-0.5 text-[10px] font-semibold">
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`px-1.5 py-0.5 rounded transition-colors ${
                    language === 'en'
                      ? 'bg-[#A66A35] text-white'
                      : 'text-[#5C5852] hover:text-[#222222]'
                  }`}
                  title="Switch to English"
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('hi')}
                  className={`px-1.5 py-0.5 rounded transition-colors font-hindi ${
                    language === 'hi'
                      ? 'bg-[#A66A35] text-white'
                      : 'text-[#5C5852] hover:text-[#222222]'
                  }`}
                  title="हिंदी में बदलें"
                >
                  हिं
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('gu')}
                  className={`px-1.5 py-0.5 rounded transition-colors font-gujarati ${
                    language === 'gu'
                      ? 'bg-[#A66A35] text-white'
                      : 'text-[#5C5852] hover:text-[#222222]'
                  }`}
                  title="ગુજરાતીમાં બદલો"
                >
                  ગુજ
                </button>
              </div>
            </div>
            <p className="text-[10px] text-[#5C5852]">
              Real-time conversational financial advisor & inventory copilot
            </p>
          </div>
        </div>

        {/* Status chip + Reset Button */}
        <div className="flex items-center gap-2 text-xs">
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
              lastSource === 'ai'
                ? 'bg-[#ECFDF5] text-[#1E6F50] border-[#A7F3D0]'
                : 'bg-[#F5ECE2] text-[#805025] border-[#E5DFD7]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                lastSource === 'ai' ? 'bg-[#1E6F50] animate-pulse' : 'bg-[#A66A35]'
              }`}
            />
            <span>{lastSource === 'ai' ? 'Live AI Copilot' : 'Instant Local Engine'}</span>
          </div>

          <button
            type="button"
            onClick={handleResetChat}
            className="p-1.5 rounded-lg border border-[#E5DFD7] hover:bg-[#F2EEE8] text-[#5C5852] hover:text-[#222222] transition-colors flex items-center gap-1 text-[11px] font-medium"
            title="Start New Conversation"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Chat</span>
          </button>
        </div>
      </div>

      {/* 2. Grounded Financial Snapshot Ribbon */}
      <div className="px-4 py-2 bg-[#FAF8F5] border-b border-[#E5DFD7] flex items-center justify-between text-[11px] overflow-x-auto gap-4">
        <div className="flex items-center gap-4 shrink-0 font-medium text-[#5C5852]">
          <span className="text-[10px] uppercase font-bold tracking-wider text-[#A66A35] flex items-center gap-1">
            <Zap className="w-3 h-3 text-[#A66A35]" />
            Live Grounding:
          </span>
          <span className="tabular-nums">
            Sales:{' '}
            <strong className="text-[#222222] font-mono">
              ₹{(kpiSnapshot?.todaySales ?? initialKpiData?.todaySales ?? 0).toFixed(2)}
            </strong>
          </span>
          <span className="tabular-nums">
            Net Profit:{' '}
            <strong className="text-[#1E6F50] font-mono">
              ₹{(kpiSnapshot?.todayEstimatedProfit ?? initialKpiData?.netProfit ?? 0).toFixed(2)}
            </strong>
          </span>
          <span className="tabular-nums">
            Credit Due:{' '}
            <strong className="text-[#B45309] font-mono">
              ₹{(kpiSnapshot?.totalCustomerCredit ?? initialKpiData?.totalCustomerCredit ?? 0).toFixed(2)}
            </strong>
          </span>
          {kpiSnapshot?.lowStockCount !== undefined && (
            <span className="tabular-nums">
              Low Stock:{' '}
              <strong className="text-[#B91C1C] font-mono">{kpiSnapshot.lowStockCount}</strong>
            </span>
          )}
        </div>
        <span className="text-[10px] text-[#8A8278] shrink-0 font-mono hidden md:inline">
          100% Zero-Hallucination Prisma DB
        </span>
      </div>

      {/* 3. Quick Prompt Chips */}
      <div className="p-2.5 bg-[#FFFFFF] border-b border-[#E5DFD7] flex items-center gap-1.5 overflow-x-auto">
        <span className="text-[10px] uppercase font-bold text-[#8A8278] tracking-wider shrink-0 mr-1 pl-1">
          Quick Ask:
        </span>
        {promptChips.map((chip, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handleSendMessage(chip.query)}
            disabled={loading}
            className="px-2.5 py-1 rounded-full bg-[#FAF8F5] hover:bg-[#F5ECE2] border border-[#E5DFD7] hover:border-[#D4CCC0] text-[11px] font-medium text-[#222222] shrink-0 transition-colors cursor-pointer shadow-2xs active:scale-95 disabled:opacity-50"
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* 4. Conversation Stream */}
      <div
        className={`p-4 space-y-3.5 overflow-y-auto bg-[#FAF8F5]/40 ${
          fullHeight ? 'flex-1 min-h-[300px]' : 'max-h-[320px] min-h-[220px]'
        }`}
      >
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex items-start gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              {/* Assistant Icon */}
              {!isUser && (
                <div className="w-7 h-7 rounded-lg bg-[#F5ECE2] text-[#A66A35] flex items-center justify-center shrink-0 border border-[#E5DFD7] mt-0.5 shadow-2xs">
                  <Bot className="w-3.5 h-3.5" />
                </div>
              )}

              {/* Message Bubble */}
              <div
                className={`max-w-[85%] md:max-w-[78%] rounded-2xl p-3.5 text-xs shadow-2xs transition-all ${
                  isUser
                    ? 'bg-[#F5ECE2] border border-[#E5DFD7] text-[#222222] rounded-tr-xs ml-auto'
                    : 'bg-[#FFFFFF] border border-[#E5DFD7] text-[#222222] rounded-tl-xs'
                }`}
              >
                {/* Message Content */}
                {isUser ? (
                  <p className="whitespace-pre-wrap leading-relaxed font-sans">{msg.content}</p>
                ) : (
                  <CopilotMessageRenderer text={msg.content} />
                )}

                {/* Footer Metadata */}
                <div className="flex items-center justify-between gap-3 mt-2 pt-1.5 border-t border-[#E5DFD7]/60 text-[10px] text-[#8A8278]">
                  <span>{msg.timestamp}</span>

                  {!isUser && (
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[9px] uppercase tracking-wider text-[#A66A35]">
                        {msg.source === 'ai' ? 'Live AI' : 'Local Engine'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(msg.id, msg.content)}
                        className="p-1 hover:text-[#222222] transition-colors"
                        title="Copy message"
                      >
                        {copiedId === msg.id ? (
                          <Check className="w-3 h-3 text-[#1E6F50]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* User Avatar */}
              {isUser && (
                <div className="w-7 h-7 rounded-lg bg-[#A66A35] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                  <User className="w-3.5 h-3.5" />
                </div>
              )}
            </div>
          );
        })}

        {/* Loading Indicator */}
        {loading && (
          <div className="flex items-start gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#F5ECE2] text-[#A66A35] flex items-center justify-center shrink-0 border border-[#E5DFD7] mt-0.5">
              <Sparkles className="w-3.5 h-3.5 animate-spin" />
            </div>
            <div className="p-3 bg-[#FFFFFF] border border-[#E5DFD7] rounded-2xl rounded-tl-xs shadow-2xs flex items-center gap-2 text-xs text-[#5C5852]">
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#A66A35] animate-bounce [animation-delay:-0.3s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#A66A35] animate-bounce [animation-delay:-0.15s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#A66A35] animate-bounce" />
              </div>
              <span className="text-[11px] font-medium text-[#5C5852]">
                Analyzing live transactions & calculating margins...
              </span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* 5. Composer / Input Bar */}
      <div className="p-3 bg-[#FFFFFF] border-t border-[#E5DFD7]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            placeholder={placeholderText}
            disabled={loading}
            className="flex-1 py-2.5 px-3.5 rounded-xl border border-[#D8D0C5] bg-[#FFFFFF] text-xs text-[#222222] placeholder:text-[#8A8278] focus:border-[#A66A35] focus:outline-hidden font-medium transition-colors"
          />
          <button
            type="submit"
            disabled={loading || !inputQuery.trim()}
            className="py-2.5 px-4 rounded-xl bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs disabled:opacity-50 transition-all cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
};
