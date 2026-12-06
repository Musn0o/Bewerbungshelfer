import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import de from './locales/de.json'
import en from './locales/en.json'
import ar from './locales/ar.json'

export const SUPPORTED_LANGS = ['de', 'en', 'ar'] as const
export type Lang = (typeof SUPPORTED_LANGS)[number]

const LANG_KEY = 'bh.lang'

function safeReadLang(): Lang {
  try {
    const stored = localStorage.getItem(LANG_KEY)
    if (stored && (SUPPORTED_LANGS as readonly string[]).includes(stored)) {
      return stored as Lang
    }
    const browser = navigator.language?.slice(0, 2)
    if (browser && (SUPPORTED_LANGS as readonly string[]).includes(browser)) {
      return browser as Lang
    }
  } catch {
    /* storage may be unavailable */
  }
  return 'de'
}

export function applyDocumentLanguage(lang: string) {
  const isRtl = lang === 'ar'
  document.documentElement.lang = lang
  document.documentElement.dir = isRtl ? 'rtl' : 'ltr'
}

const initialLang = safeReadLang()

void i18n.use(initReactI18next).init({
  resources: {
    de: { translation: de },
    en: { translation: en },
    ar: { translation: ar },
  },
  lng: initialLang,
  fallbackLng: 'de',
  interpolation: { escapeValue: false },
  returnNull: false,
})

i18n.on('languageChanged', (lang) => {
  applyDocumentLanguage(lang)
  try {
    localStorage.setItem(LANG_KEY, lang)
  } catch {
    /* ignore */
  }
})

if (typeof document !== 'undefined') {
  applyDocumentLanguage(initialLang)
}

export default i18n
