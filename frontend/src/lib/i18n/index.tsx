'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ar } from './ar';
import { arDoctor } from './ar-doctor';
import { arPages } from './ar-pages';
import { en } from './en';
import { enDoctor } from './en-doctor';
import { enPages } from './en-pages';
import { enPortal } from './en-portal';

export type Locale = 'ar' | 'en';
export type Direction = 'rtl' | 'ltr';
export type DictKey = keyof typeof ar | keyof typeof arPages | keyof typeof arDoctor;

type Messages = Record<DictKey, string>;

const AR = { ...ar, ...arPages, ...arDoctor } as Messages;
const EN = { ...en, ...enPages, ...enPortal, ...enDoctor } as Messages;

const MESSAGES: Record<Locale, Messages> = { ar: AR, en: EN };
const STORAGE_KEY = 'roshyti.locale';

export function translate(locale: Locale, key: DictKey, vars?: Record<string, string | number>): string {
  const raw = MESSAGES[locale][key] ?? MESSAGES.ar[key] ?? key;
  if (!vars) return raw;
  return Object.entries(vars).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), raw);
}

interface I18nValue {
  locale: Locale;
  dir: Direction;
  isRtl: boolean;
  t: (key: DictKey, vars?: Record<string, string | number>) => string;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
  /** Locale tag for Intl formatters (Latin digits, so amounts stay readable). */
  numberLocale: string;
}

const I18nContext = createContext<I18nValue | null>(null);

function readStoredLocale(): Locale {
  if (typeof window === 'undefined') return 'ar';
  return window.localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'ar';
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('ar');

  // The server renders Arabic (the default); the stored preference applies on mount.
  useEffect(() => {
    setLocaleState(readStoredLocale());
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    window.localStorage.setItem(STORAGE_KEY, next);
  }, []);

  const value = useMemo<I18nValue>(
    () => ({
      locale,
      dir: locale === 'ar' ? 'rtl' : 'ltr',
      isRtl: locale === 'ar',
      t: (key, vars) => translate(locale, key, vars),
      setLocale,
      toggleLocale: () => setLocale(locale === 'ar' ? 'en' : 'ar'),
      numberLocale: locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-EG',
    }),
    [locale, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used inside I18nProvider');
  return context;
}
