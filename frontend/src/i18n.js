import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import enCommon from './locales/en/common.json';
import teCommon from './locales/te/common.json';
import hiCommon from './locales/hi/common.json';

const STORAGE_KEY = 'lg_language';
const SUPPORTED_LANGS = ['en', 'te', 'hi'];

const savedLang = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : 'en';
const initialLang = SUPPORTED_LANGS.includes(savedLang) ? savedLang : 'en';

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: enCommon },
    te: { translation: teCommon },
    hi: { translation: hiCommon },
  },
  lng: initialLang,
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLang;
}

i18n.on('languageChanged', (lng) => {
  if (typeof window !== 'undefined' && SUPPORTED_LANGS.includes(lng)) {
    localStorage.setItem(STORAGE_KEY, lng);
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lng;
  }
});

export default i18n;
