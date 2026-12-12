'use client';

import React, { useState, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { CopilotMessageRenderer } from './CopilotMessageRenderer';
import {
  Sparkles,
  Send,
  X,
  RotateCcw,
  Bot,
  User,
  Copy,
  Check,
} from 'lucide-react';
import { toast } from 'sonner';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  source?: 'ai' | 'offline-engine';
  timestamp: string;
}

export type CornerPosition = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

export const FloatingChatPopup: React.FC = () => {
  const { language, setLanguage } = useLanguage();
  const pathname = usePathname();

  // Strictly hide Copilot on the login screen
  if (pathname === '/login') return null;

  // Persistent isOpen across route transitions & tab changes
  const [isOpen, setIsOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        return (localStorage.getItem('copilot_is_open') ?? localStorage.getItem('yantrashri_copilot_isOpen')) === 'true';
      } catch { }
    }
    return false;
  });

  const [inputQuery, setInputQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastSource, setLastSource] = useState<'ai' | 'offline-engine'>('ai');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Movable Corner Snapping State
  const [corner, setCorner] = useState<CornerPosition>('bottom-right');
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number } | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const dragStartPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const hasDraggedRef = useRef<boolean>(false);
  const btnRef = useRef<HTMLDivElement | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Load persisted corner on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem('yantrashri_copilot_corner') as CornerPosition;
      if (saved && ['bottom-right', 'bottom-left', 'top-right', 'top-left'].includes(saved)) {
        setCorner(saved);
      }
    } catch { }
  }, []);

  // Persist isOpen across page navigations, router.push, and tab switches
  useEffect(() => {
    try {
      const str = isOpen ? 'true' : 'false'; localStorage.setItem('copilot_is_open', str); localStorage.setItem('yantrashri_copilot_isOpen', str);
    } catch { }
  }, [isOpen]);

  const getGreeting = (lang: string) => {
    if (lang === 'hi') {
      return 'नमस्ते! मैं **Yantrashri AI** हूँ। किसी भी स्क्रीन से अपने व्यापार, बिक्री, मुनाफा, जीएसटी या उधारी के बारे में पूछें।';
    }
    if (lang === 'gu') {
      return 'નમસ્તે! હું **Yantrashri AI** છું. કોઈપણ સ્ક્રીન પરથી તમારા વેચાણ, નફો, GST કે બાકી ઉધારી વિશે પૂછો.';
    }
    return 'Hi! I am **Yantrashri AI**. Ask me anything about your today\'s sales, net profit, GST liabilities, or customer credit due right from this screen.';
  };

  // Persistent messages array across route transitions & tab switches
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('copilot_messages') ?? localStorage.getItem('yantrashri_copilot_messages');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch { }
    }
    return [
      {
        id: 'greeting',
        role: 'assistant',
        content: getGreeting(language),
        source: 'ai',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ];
  });

  // Persist messages whenever updated
  useEffect(() => {
    try {
      const str = JSON.stringify(messages); localStorage.setItem('copilot_messages', str); localStorage.setItem('yantrashri_copilot_messages', str);
    } catch { }
  }, [messages]);

  // Keyboard shortcut Alt + C to toggle chat
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 'c' || e.key === 'C')) {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Auto-scroll when messages update or loading
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, isOpen]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [isOpen]);

  // Update greeting on language switch if only greeting exists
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

  // Drag Event Handlers with Corner Snapping
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return; // Only primary mouse button / touch
    const btn = btnRef.current;
    if (!btn) return;

    const rect = btn.getBoundingClientRect();
    setDragOffset({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
    dragStartPos.current = { x: e.clientX, y: e.clientY };
    hasDraggedRef.current = false;

    try {
      btn.setPointerCapture(e.pointerId);
    } catch { }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOffset) return;

    const dist = Math.hypot(e.clientX - dragStartPos.current.x, e.clientY - dragStartPos.current.y);
    if (dist > 6) {
      if (!isDragging) setIsDragging(true);
      hasDraggedRef.current = true;
    }

    if (hasDraggedRef.current) {
      const newX = Math.max(12, Math.min(window.innerWidth - 60, e.clientX - dragOffset.x));
      const newY = Math.max(72, Math.min(window.innerHeight - 60, e.clientY - dragOffset.y));
      setDragPos({ x: newX, y: newY });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const btn = btnRef.current;
    if (btn) {
      try {
        btn.releasePointerCapture(e.pointerId);
      } catch { }
    }

    if (hasDraggedRef.current && dragPos) {
      const width = btn ? btn.offsetWidth : 140;
      const height = btn ? btn.offsetHeight : 44;

      const centerX = dragPos.x + width / 2;
      const centerY = dragPos.y + height / 2;

      const isLeft = centerX < window.innerWidth / 2;
      const isTop = centerY < window.innerHeight / 2;

      let newCorner: CornerPosition = 'bottom-right';
      if (isTop && isLeft) newCorner = 'top-left';
      else if (isTop && !isLeft) newCorner = 'top-right';
      else if (!isTop && isLeft) newCorner = 'bottom-left';
      else newCorner = 'bottom-right';

      setCorner(newCorner);
      try {
        localStorage.setItem('yantrashri_copilot_corner', newCorner);
      } catch { }

      toast.info(
        newCorner === 'bottom-right'
          ? 'Docked to Bottom-Right'
          : newCorner === 'bottom-left'
            ? 'Docked to Bottom-Left'
            : newCorner === 'top-right'
              ? 'Docked to Top-Right'
              : 'Docked to Top-Left',
        { duration: 1500 }
      );
    } else {
      // Normal click / tap without dragging
      toggleChat();
    }

    setIsDragging(false);
    setDragOffset(null);
    setDragPos(null);
  };

  const lastToggleTimeRef = useRef(0);
  const toggleChat = () => {
    const now = Date.now();
    if (now - lastToggleTimeRef.current < 250) return;
    lastToggleTimeRef.current = now;
    setIsOpen((prev) => !prev);
  };

  const handleButtonClick = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (hasDraggedRef.current) return;
    toggleChat();
  };

  // Quick Starter Chips
  const starterChips = {
    en: [
      { label: "Today's Sales & Profit", query: "What are my today's sales and estimated net profit?" },
      { label: "Credit Due", query: "Who owes the most pending credit and what is total outstanding credit due?" },
      { label: "Low Stock Alerts", query: "Which products are running low on stock?" },
      { label: "GST Summary", query: "How much total GST have I collected to date?" },
    ],
    hi: [
      { label: "आज की बिक्री और मुनाफा", query: "आज की कुल बिक्री और अनुमानित शुद्ध लाभ कितना है?" },
      { label: "ग्राहकों का उधार", query: "ग्राहकों पर कुल कितना उधार बाकी है?" },
      { label: "कम स्टॉक अलर्ट", query: "कौन से उत्पाद कम स्टॉक में हैं?" },
      { label: "जीएसटी सारांश", query: "अब तक कुल कितना जीएसटी जमा हुआ है?" },
    ],
    gu: [
      { label: "આજનું વેચાણ અને નફો", query: "આજનું કુલ વેચાણ અને અંદાજિત ચોખ્ખો નફો કેટલો છે?" },
      { label: "બાકી ઉધારી", query: "કુલ કેટલી ઉધારી બાકી છે અને કોની સૌથી વધુ છે?" },
      { label: "ઓછો સ્ટોક એલર્ટ", query: "કઈ વસ્તુઓ ઓછા સ્ટોકમાં છે?" },
      { label: "GST સારાંશ", query: "અત્યાર સુધીમાં કુલ કેટલો GST એકત્રિત થયો છે?" },
    ],
  }[language];

  // Send query to /api/ai/insights
  const handleSendMessage = async (textToSend?: string) => {
    const query = (textToSend || inputQuery).trim();
    if (!query || loading) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMessage]);
    if (!textToSend) setInputQuery('');
    setLoading(true);

    try {
      const historyPayload = messages
        .filter((m) => m.id !== 'greeting' && !m.id.startsWith('err-'))
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch('/api/ai/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query,
          language,
          screen: pathname || (typeof window !== 'undefined' ? window.location.pathname : '/'),
          history: historyPayload,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to get answer');

      const sourceUsed = data.source === 'ai' ? 'ai' : 'offline-engine';
      setLastSource(sourceUsed);

      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: data.answer,
        source: sourceUsed,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err: any) {
      toast.error(err.message || 'Error communicating with Copilot');
      const errorMessage: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        content: `Sorry, I encountered an issue: ${err.message}. Please try asking in a simpler format.`,
        source: 'offline-engine',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleResetChat = () => {
    try {
      localStorage.removeItem('copilot_messages'); localStorage.removeItem('yantrashri_copilot_messages');
    } catch { }
    setMessages([
      {
        id: 'greeting',
        role: 'assistant',
        content: getGreeting(language),
        source: 'ai',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    toast.success('New conversation started');
  };

  const placeholderText = {
    en: "Ask Yantrashri AI... (e.g. 'how many bills', 'today profit')",
    hi: "यहाँ पूछें... (जैसे 'आज कितने बिल कटे', 'शुद्ध मुनाफा')",
    gu: "અહીં પૂછો... (જેમ કે 'આજે કેટલા બિલ બન્યા', 'ચોખ્ખો નફો')",
  }[language];

  // Mobile viewport detection for responsive bottom positioning
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Dynamic Button Position
  const getButtonPositionStyle = (): React.CSSProperties => {
    // On mobile devices, dock strictly above the 64px mobile bottom nav (bottom-20 / 80px)
    if (isMobile) {
      return {
        right: '16px',
        bottom: '80px',
        left: 'auto',
        top: 'auto',
        transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
      };
    }

    if (isDragging && dragPos) {
      return {
        left: `${dragPos.x}px`,
        top: `${dragPos.y}px`,
        right: 'auto',
        bottom: 'auto',
        transition: 'none',
      };
    }

    const baseTransition = 'all 0.35s cubic-bezier(0.16, 1, 0.3, 1)';
    switch (corner) {
      case 'top-left':
        return { left: '24px', top: '76px', right: 'auto', bottom: 'auto', transition: baseTransition };
      case 'top-right':
        return { right: '24px', top: '76px', left: 'auto', bottom: 'auto', transition: baseTransition };
      case 'bottom-left':
        return { left: '24px', bottom: '24px', right: 'auto', top: 'auto', transition: baseTransition };
      case 'bottom-right':
      default:
        return { right: '24px', bottom: '24px', left: 'auto', top: 'auto', transition: baseTransition };
    }
  };

  // Dynamic Popup Position based on docked corner & mobile bottom sheet
  const getPopupPositionStyle = (): React.CSSProperties => {
    if (isMobile) {
      return {
        left: '0px',
        right: '0px',
        bottom: '0px',
        top: 'auto',
      };
    }

    switch (corner) {
      case 'top-left':
        return { left: '24px', top: '136px', right: 'auto', bottom: 'auto' };
      case 'top-right':
        return { right: '24px', top: '136px', left: 'auto', bottom: 'auto' };
      case 'bottom-left':
        return { left: '24px', bottom: '82px', right: 'auto', top: 'auto' };
      case 'bottom-right':
      default:
        return { right: '24px', bottom: '82px', left: 'auto', top: 'auto' };
    }
  };

  // Determine current active preview corner while dragging
  const getActiveDraggingCorner = (): CornerPosition => {
    if (!dragPos) return corner;
    const isLeft = dragPos.x + 70 < window.innerWidth / 2;
    const isTop = dragPos.y + 22 < window.innerHeight / 2;
    if (isTop && isLeft) return 'top-left';
    if (isTop && !isLeft) return 'top-right';
    if (!isTop && isLeft) return 'bottom-left';
    return 'bottom-right';
  };

  const activeHoverCorner = isDragging ? getActiveDraggingCorner() : null;

  return (
    <>
      {/* Visual Corner Drop Guides (Visible while dragging) */}
      {isDragging && (
        <div className="fixed inset-0 pointer-events-none z-30 select-none">
          {/* Top-Left Target */}
          <div
            className={`fixed top-18 left-6 px-3.5 py-2.5 rounded-2xl border-2 border-dashed transition-all flex items-center gap-1.5 text-xs font-bold ${activeHoverCorner === 'top-left'
              ? 'border-[#A66A35] bg-[#F5ECE2]/90 text-[#805025] scale-105 shadow-md'
              : 'border-[#D4CCC0]/60 bg-[#FAF8F5]/60 text-[#8A8278]'
              }`}
          >
            <span>Top-Left Corner</span>
          </div>

          {/* Top-Right Target */}
          <div
            className={`fixed top-18 right-6 px-3.5 py-2.5 rounded-2xl border-2 border-dashed transition-all flex items-center gap-1.5 text-xs font-bold ${activeHoverCorner === 'top-right'
              ? 'border-[#A66A35] bg-[#F5ECE2]/90 text-[#805025] scale-105 shadow-md'
              : 'border-[#D4CCC0]/60 bg-[#FAF8F5]/60 text-[#8A8278]'
              }`}
          >
            <span>Top-Right Corner</span>
          </div>

          {/* Bottom-Left Target */}
          <div
            className={`fixed bottom-6 left-6 px-3.5 py-2.5 rounded-2xl border-2 border-dashed transition-all flex items-center gap-1.5 text-xs font-bold ${activeHoverCorner === 'bottom-left'
              ? 'border-[#A66A35] bg-[#F5ECE2]/90 text-[#805025] scale-105 shadow-md'
              : 'border-[#D4CCC0]/60 bg-[#FAF8F5]/60 text-[#8A8278]'
              }`}
          >
            <span>Bottom-Left Corner</span>
          </div>

          {/* Bottom-Right Target */}
          <div
            className={`fixed bottom-6 right-6 px-3.5 py-2.5 rounded-2xl border-2 border-dashed transition-all flex items-center gap-1.5 text-xs font-bold ${activeHoverCorner === 'bottom-right'
              ? 'border-[#A66A35] bg-[#F5ECE2]/90 text-[#805025] scale-105 shadow-md'
              : 'border-[#D4CCC0]/60 bg-[#FAF8F5]/60 text-[#8A8278]'
              }`}
          >
            <span>Bottom-Right Corner</span>
          </div>
        </div>
      )}

      {/* 1. Movable & Corner-Snapping Circular Floating Trigger Button */}
      <div
        ref={btnRef}
        onClick={handleButtonClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={getButtonPositionStyle()}
        className={`fixed z-30 print:hidden select-none touch-none ${isMobile && isOpen ? 'hidden' : ''} ${isDragging ? 'cursor-grabbing scale-105 shadow-2xl' : 'cursor-pointer'
          }`}
      >
        <button
          type="button"
          data-testid="copilot-trigger-btn"
          onClick={handleButtonClick}
          className={`flex items-center justify-center w-12 h-12 p-0 rounded-full text-white font-bold text-xs shadow-lg transition-all border border-[#805025] cursor-pointer ${isOpen
              ? 'bg-[#222222] hover:bg-[#333333]'
              : 'bg-[#A66A35] hover:bg-[#805025]'
            }`}
          aria-label={isOpen ? 'Close Yantrashri AI' : 'Yantrashri AI'}
          title={isOpen ? 'Close Yantrashri AI (Alt+C)' : 'Yantrashri AI (Alt+C)'}
        >
          {isOpen ? (
            <X className="w-5 h-5 text-white shrink-0" />
          ) : (
            <div className="relative shrink-0">
              <Sparkles className="w-5 h-5 text-[#FAF8F5]" />
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#1E6F50] animate-pulse" />
            </div>
          )}
        </button>
      </div>

      {/* 2. Floating Popup Chat Panel (Mobile Bottom Sheet / Desktop Drawer) */}
      {isOpen && (
        <div
          style={getPopupPositionStyle()}
          className="fixed z-40 print:hidden w-full md:w-[420px] md:max-w-[440px] h-[85vh] md:h-[540px] max-h-[85vh] md:max-h-[calc(100vh-10rem)] bg-[#FFFFFF] border-t md:border border-[#E5DFD7] rounded-t-2xl md:rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200"
          data-testid="copilot-panel"
          role="dialog"
          aria-label="Yantrashri AI"
        >
          {/* Mobile Pull Indicator */}
          <div className="pt-2 pb-0 flex justify-center md:hidden bg-[#FFFFFF] shrink-0">
            <div className="w-10 h-1 rounded-full bg-[#D4CCC0]" />
          </div>

          {/* Header */}
          <div className="p-3 sm:p-3.5 bg-[#FFFFFF] border-b border-[#E5DFD7] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-[#F5ECE2] text-[#A66A35] flex items-center justify-center border border-[#E5DFD7] shrink-0 shadow-2xs">
                <Sparkles className="w-3.5 h-3.5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="font-bold text-xs text-[#222222] font-sans">
                    Yantrashri AI
                  </h3>
                  {/* Language switch */}
                  <div className="inline-flex rounded border border-[#E5DFD7] bg-[#FAF8F5] p-0.5 text-[9px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setLanguage('en')}
                      className={`px-1 py-0.2 rounded transition-colors ${language === 'en' ? 'bg-[#A66A35] text-white' : 'text-[#5C5852]'
                        }`}
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      onClick={() => setLanguage('hi')}
                      className={`px-1 py-0.2 rounded transition-colors font-hindi ${language === 'hi' ? 'bg-[#A66A35] text-white' : 'text-[#5C5852]'
                        }`}
                    >
                      हिं
                    </button>
                    <button
                      type="button"
                      onClick={() => setLanguage('gu')}
                      className={`px-1 py-0.2 rounded transition-colors font-gujarati ${language === 'gu' ? 'bg-[#A66A35] text-white' : 'text-[#5C5852]'
                        }`}
                    >
                      ગુજ
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] text-[#1E6F50] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#1E6F50] animate-pulse" />
                  <span>{lastSource === 'offline-engine' ? 'Local Guardrail' : 'AI Online (GPT 120B)'}</span>
                </div>
              </div>
            </div>

            {/* Actions: Reset & Close */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleResetChat}
                className="p-1.5 rounded-md hover:bg-[#F2EEE8] text-[#5C5852] hover:text-[#222222] transition-colors cursor-pointer"
                title="New Chat"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-md hover:bg-[#F2EEE8] text-[#5C5852] hover:text-[#222222] transition-colors cursor-pointer"
                data-testid="copilot-close-btn"
                title="Minimize Yantrashri AI (Alt+C)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick Starter Chips */}
          <div className="p-2 bg-[#FAF8F5] border-b border-[#E5DFD7] flex items-center gap-1.5 overflow-x-auto shrink-0">
            {starterChips.map((chip, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSendMessage(chip.query)}
                disabled={loading}
                className="px-2.5 py-1 rounded-full bg-[#FFFFFF] hover:bg-[#F5ECE2] border border-[#E5DFD7] text-[10px] font-medium text-[#222222] shrink-0 transition-colors shadow-2xs cursor-pointer active:scale-95 disabled:opacity-50"
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Chat Stream */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#FAF8F5]/30 text-xs">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <div className="w-6 h-6 rounded-md bg-[#F5ECE2] text-[#A66A35] flex items-center justify-center shrink-0 border border-[#E5DFD7] mt-0.5">
                      <Bot className="w-3.5 h-3.5" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] rounded-2xl p-3 shadow-2xs ${isUser
                      ? 'bg-[#F5ECE2] border border-[#E5DFD7] text-[#222222] rounded-tr-xs ml-auto'
                      : 'bg-[#FFFFFF] border border-[#E5DFD7] text-[#222222] rounded-tl-xs'
                      }`}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap leading-relaxed font-sans">{msg.content}</p>
                    ) : (
                      <CopilotMessageRenderer text={msg.content} />
                    )}

                    <div className="flex items-center justify-between gap-2 mt-1.5 pt-1 border-t border-[#E5DFD7]/60 text-[9px] text-[#8A8278]">
                      <span>{msg.timestamp}</span>
                      {!isUser && (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[8px] uppercase text-[#A66A35]">
                            {msg.source === 'ai' ? 'Live AI' : 'Local'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyText(msg.id, msg.content)}
                            className="p-0.5 hover:text-[#222222] cursor-pointer"
                            title="Copy response"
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

                  {isUser && (
                    <div className="w-6 h-6 rounded-md bg-[#A66A35] text-white flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-3.5 h-3.5" />
                    </div>
                  )}
                </div>
              );
            })}

            {loading && (
              <div className="flex items-start gap-2">
                <div className="w-6 h-6 rounded-md bg-[#F5ECE2] text-[#A66A35] flex items-center justify-center shrink-0 border border-[#E5DFD7] mt-0.5">
                  <Sparkles className="w-3.5 h-3.5 animate-spin" />
                </div>
                <div className="p-2.5 bg-[#FFFFFF] border border-[#E5DFD7] rounded-2xl rounded-tl-xs shadow-2xs flex items-center gap-1.5 text-xs text-[#5C5852]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#A66A35] animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#A66A35] animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#A66A35] animate-bounce" />
                  <span className="text-[10px] ml-1">Analyzing...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Composer */}
          <div className="p-2.5 bg-[#FFFFFF] border-t border-[#E5DFD7] shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="flex items-center gap-1.5"
            >
              <input
                ref={inputRef}
                type="text"
                value={inputQuery}
                onChange={(e) => setInputQuery(e.target.value)}
                data-testid="copilot-input"
                placeholder={placeholderText}
                disabled={loading}
                className="flex-1 py-2 px-3 rounded-xl border border-[#D8D0C5] bg-[#FFFFFF] text-xs text-[#222222] placeholder:text-[#8A8278] focus:border-[#A66A35] focus:outline-hidden font-medium"
              />
              <button
                type="submit"
                disabled={loading || !inputQuery.trim()}
                className="py-2 px-3 rounded-xl bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs flex items-center gap-1 shadow-2xs disabled:opacity-50 transition-all cursor-pointer shrink-0"
              >
                <Send data-testid="copilot-send-btn" className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>

          {/* Footer Branding & Direct Support */}
          <div className="px-3 py-1.5 bg-[#FAF8F5] border-t border-[#E5DFD7] flex items-center justify-between text-[10px] text-[#8A8278] shrink-0">
            <span>
              Developed by{' '}
              <a
                href="https://yantrashri.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (typeof window !== 'undefined' && (window as any).electron?.openExternal) {
                    e.preventDefault();
                    (window as any).electron.openExternal('https://yantrashri.vercel.app/');
                  }
                }}
                className="text-[#A66A35] font-bold hover:underline cursor-pointer"
              >
                Yantrashri Technologies
              </a>
            </span>
            <a
              href="https://yantrashri.vercel.app/contact"
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (typeof window !== 'undefined' && (window as any).electron?.openExternal) {
                  e.preventDefault();
                  (window as any).electron.openExternal('https://yantrashri.vercel.app/contact');
                }
              }}
              className="text-[#805025] hover:underline font-semibold cursor-pointer"
            >
              Contact Support ↗
            </a>
          </div>
        </div>
      )}
    </>
  );
};


export const YantrashriCopilot = FloatingChatPopup;
export default FloatingChatPopup;
