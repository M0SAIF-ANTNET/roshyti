export type DateLocale = 'ar' | 'en';

const LOCALE_TAG: Record<DateLocale, string> = { ar: 'ar-EG-u-nu-latn', en: 'en-GB' };

export function formatDate(iso: string | null | undefined, locale: DateLocale): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

export function formatDateTime(iso: string | null | undefined, locale: DateLocale): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/** Minutes from midnight -> "09:00" (used by operating hours). */
export function minutesToClock(minutes: number): string {
  const hours = Math.floor(minutes / 60) % 24;
  const mins = minutes % 60;
  return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
}

/** "09:30" -> 570. Returns null for malformed input. */
export function clockToMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours > 23 || mins > 59) return null;
  return hours * 60 + mins;
}

/** 0 = Sunday … 6 = Saturday, matching the backend. */
export const WEEK_DAYS: { index: number; ar: string; en: string }[] = [
  { index: 6, ar: 'السبت', en: 'Saturday' },
  { index: 0, ar: 'الأحد', en: 'Sunday' },
  { index: 1, ar: 'الإثنين', en: 'Monday' },
  { index: 2, ar: 'الثلاثاء', en: 'Tuesday' },
  { index: 3, ar: 'الأربعاء', en: 'Wednesday' },
  { index: 4, ar: 'الخميس', en: 'Thursday' },
  { index: 5, ar: 'الجمعة', en: 'Friday' },
];
