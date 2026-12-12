'use client';

import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { Language, translations } from './translations';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (
    key: string,
    paramsOrFallback?: Record<string, string | number> | string,
    fallback?: string
  ) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  language: 'en',
  setLanguage: () => {},
  t: (key: string, paramsOrFallback?: any, fallback?: string) =>
    typeof paramsOrFallback === 'string' ? paramsOrFallback : fallback || key,
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>('en');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('yantrashri_pos_lang') as Language;
      if (saved && (saved === 'en' || saved === 'hi' || saved === 'gu')) {
        setLanguageState(saved);
      }
    } catch {
      // ignore
    }
    setMounted(true);
  }, []);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem('yantrashri_pos_lang', lang);
    } catch {
      // ignore
    }
  };

  const t = useMemo(() => {
    return (
      key: string,
      paramsOrFallback?: Record<string, string | number> | string,
      fallback?: string
    ): string => {
      const dict = translations[language] || translations.en;
      let template =
        dict?.[key] ||
        translations.en?.[key] ||
        (typeof paramsOrFallback === 'string' ? paramsOrFallback : fallback) ||
        key;

      if (typeof paramsOrFallback === 'object' && paramsOrFallback !== null) {
        Object.entries(paramsOrFallback).forEach(([paramKey, paramVal]) => {
          template = template.replace(new RegExp(`\\{${paramKey}\\}`, 'g'), String(paramVal));
        });
      }
      return template;
    };
  }, [language]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);

export const LanguageSelector: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { language, setLanguage } = useLanguage();

  return (
    <div className={`inline-flex items-center rounded-md border border-[#D4CCC0] bg-[#FAF8F5] p-0.5 text-xs font-medium shadow-2xs ${className}`}>
      <button
        type="button"
        onClick={() => setLanguage('en')}
        className={`px-2.5 py-1 rounded transition-all ${
          language === 'en'
            ? 'bg-[#A66A35] text-white font-bold shadow-2xs'
            : 'text-[#5C5852] hover:text-[#222222] hover:bg-[#F2EEE8]'
        }`}
        title="English (Default)"
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLanguage('hi')}
        className={`px-2.5 py-1 rounded transition-all ${
          language === 'hi'
            ? 'bg-[#A66A35] text-white font-bold shadow-2xs'
            : 'text-[#5C5852] hover:text-[#222222] hover:bg-[#F2EEE8]'
        }`}
        title="हिंदी (Hindi)"
      >
        हिंदी
      </button>
      <button
        type="button"
        onClick={() => setLanguage('gu')}
        className={`px-2.5 py-1 rounded transition-all ${
          language === 'gu'
            ? 'bg-[#A66A35] text-white font-bold shadow-2xs'
            : 'text-[#5C5852] hover:text-[#222222] hover:bg-[#F2EEE8]'
        }`}
        title="ગુજરાતી (Gujarati)"
      >
        ગુજરાતી
      </button>
    </div>
  );
};
