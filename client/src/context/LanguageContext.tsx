import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { useAuth } from './AuthContext';
import { Language } from '../types';
import { amharicTranslations } from '../locales/amharic';

interface LanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => Promise<void>;
  t: (text: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);
const storedLanguage = (): Language => {
  const savedLanguage = localStorage.getItem('irfa_language');
  return savedLanguage === 'am' ? 'am' : 'en';
};

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, updateUser } = useAuth();
  const [language, setCurrentLanguage] = useState<Language>(
    user?.language === 'am' ? 'am' : user?.language === 'en' ? 'en' : storedLanguage(),
  );

  useEffect(() => {
    const savedLanguage = user?.language === 'am' ? 'am' : user?.language === 'en' ? 'en' : storedLanguage();
    setCurrentLanguage(savedLanguage);
    document.documentElement.lang = savedLanguage;
    if (user?.language) {
      localStorage.setItem('irfa_language', savedLanguage);
    }
  }, [user?.language]);

  const setLanguage = useCallback(async (nextLanguage: Language) => {
    const response = await api.put('/auth/language', { language: nextLanguage });
    if (!response.data.success) {
      throw new Error(response.data.message || 'Unable to update language preference');
    }

    setCurrentLanguage(nextLanguage);
    localStorage.setItem('irfa_language', nextLanguage);
    updateUser({ language: nextLanguage });
  }, [updateUser]);

  const t = useCallback(
    (text: string) => (language === 'am' ? amharicTranslations[text] || text : text),
    [language],
  );

  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export const useLanguage = (): LanguageContextValue => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
