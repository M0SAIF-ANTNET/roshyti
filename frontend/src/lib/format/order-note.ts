import type { Locale } from '@/lib/i18n';

/**
 * The order timeline mixes two kinds of note: sentences the platform writes
 * itself, and free text a pharmacist or courier typed. Only the first kind can be
 * translated - the second must stay exactly as its author wrote it - so this maps
 * the known platform sentences and leaves everything else untouched.
 */
const AR: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
  [/^Order placed from a direct over-the-counter basket$/, () => 'الطلب اتعمل من سلة أدوية بدون وصفة'],
  [/^Order placed from an optimized plan$/, () => 'الطلب اتعمل من خطة شراء محسوبة'],
  [/^Order placed from the pharmacy store page$/, () => 'الطلب اتعمل من صفحة متجر الصيدلية'],
  [/^Payment confirmed by the gateway$/, () => 'الدفع اتأكد من بوابة الدفع'],
  [/^Cancelled by the patient$/, () => 'الطلب اتلغى بواسطة المريض'],
  [/^Confirmed by (.+)$/, (m) => `تم التأكيد من ${m[1]}`],
  [/^Rejected by (.+?): (.+)$/, (m) => `مرفوض من ${m[1]}: ${m[2]}`],
  [/^Status set by (.+)$/, (m) => `تحديث الحالة من ${m[1]}`],
];

export function translateOrderNote(note: string | null | undefined, locale: Locale): string | null {
  if (!note) return null;
  if (locale !== 'ar') return note;
  for (const [pattern, build] of AR) {
    const match = note.match(pattern);
    if (match) return build(match);
  }
  return note;
}
