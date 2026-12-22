import { describe, expect, it } from 'vitest';
import { ar } from '@/lib/i18n/ar';
import { arPages } from '@/lib/i18n/ar-pages';
import { en } from '@/lib/i18n/en';
import { enPages } from '@/lib/i18n/en-pages';
import { enPortal } from '@/lib/i18n/en-portal';
import { translate } from '@/lib/i18n';

describe('dictionaries', () => {
  const arabicKeys = [...Object.keys(ar), ...Object.keys(arPages)].sort();
  const englishKeys = [...Object.keys(en), ...Object.keys(enPages), ...Object.keys(enPortal)].sort();

  it('has the same keys in Arabic and English', () => {
    const missingInEnglish = arabicKeys.filter((key) => !englishKeys.includes(key));
    const missingInArabic = englishKeys.filter((key) => !arabicKeys.includes(key));
    expect(missingInEnglish).toEqual([]);
    expect(missingInArabic).toEqual([]);
  });

  it('has no empty strings', () => {
    const empty = arabicKeys.filter((key) => {
      const values = [
        (ar as Record<string, string>)[key],
        (arPages as Record<string, string>)[key],
        (en as Record<string, string>)[key],
        (enPages as Record<string, string>)[key],
        (enPortal as Record<string, string>)[key],
      ].filter(Boolean);
      return values.some((value) => (value ?? '').trim().length === 0);
    });
    expect(empty).toEqual([]);
  });

  it('interpolates variables', () => {
    expect(translate('ar', 'actions.loading')).toBe('جارٍ التحميل…');
    expect(translate('en', 'actions.loading')).toBe('Loading…');
  });
});
