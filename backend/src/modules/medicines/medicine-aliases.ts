/**
 * Arabic brand names people actually type, mapped onto the Latin names the
 * catalogue holds. Nothing here invents a medicine: every entry points at a
 * brand that exists as its own row. A brand the catalogue does not carry is
 * deliberately absent, so a search for it returns an honest empty result
 * instead of a look-alike from another manufacturer - this product does not
 * offer substitutes.
 *
 * The key is what a patient types (normalised, see `normaliseArabic`); the
 * values are the catalogue's own brand names.
 */
const ARABIC_BRAND_ALIASES: Record<string, string[]> = {
  // paracetamol
  'بنادول': ['Panadol'],
  'بندول': ['Panadol'],
  'بانادول': ['Panadol'],
  'بنادل': ['Panadol'],
  'سيتال': ['Cetal'],
  'سيتال نقط': ['Cetal Drops'],
  'سيتال شراب': ['Cetal Suspension'],
  'سيتال للاطفال': ['Cetal Infantile'],
  // ibuprofen
  'بروفين': ['Brufen'],
  'برفين': ['Brufen'],
  'بروفن': ['Brufen'],
  // antibiotics
  'اوجمنتين': ['Augmentin'],
  'أوجمنتين': ['Augmentin'],
  'اوجمنتين شراب': ['Augmentin'],
  'زيثروماكس': ['Zithromax'],
  'زتروماكس': ['Zithromax'],
  'فلاجيل': ['Flagyl'],
  // pain and inflammation
  'كتافلام': ['Cataflam'],
  'كتافلم': ['Cataflam'],
  'كاتافلام': ['Cataflam'],
  'فولتارين': ['Voltaren'],
  'فولتارن': ['Voltaren'],
  'فولتارين ايمولجيل': ['Voltaren'],
  // cold and flu
  'كونجستال': ['Congestal'],
  'كنجستال': ['Congestal'],
  'كونجستل': ['Congestal'],
  // stomach
  'زنتاك': ['Zantac'],
  'زانتاك': ['Zantac'],
  'زنتك': ['Zantac'],
  'لوسك': ['Losec'],
  'لوزك': ['Losec'],
  'لوسيك': ['Losec'],
  'نيكسيوم': ['Nexium'],
  'نيكسوم': ['Nexium'],
  // allergy
  'زيرتك': ['Zyrtec'],
  'زيرتيك': ['Zyrtec'],
  'تيلفاست': ['Telfast'],
  'تلفاست': ['Telfast'],
  // chest and throat
  'فينتولين': ['Ventolin'],
  'فنتولين': ['Ventolin'],
  'ستربسلز': ['Strepsils'],
  'ستربسيلز': ['Strepsils'],
  // heart, diabetes, pain
  'كونكور': ['Concor'],
  'كونكور بلص': ['Concor'],
  'امريل': ['Amaryl'],
  'أمريل': ['Amaryl'],
  'ابيجيسيك': ['Epigesic'],
  'إبيجيسيك': ['Epigesic'],
};

/** Letters that Arabic speakers write interchangeably, folded to one form. */
const LETTER_FOLDING: Array<[RegExp, string]> = [
  [/[\u064B-\u0652\u0670\u0640]/g, ''], // tashkeel, dagger alef, tatweel
  [/[أإآٱ]/g, 'ا'],
  [/ى/g, 'ي'],
  [/ؤ/g, 'و'],
  [/ئ/g, 'ي'],
  [/ة/g, 'ه'],
  [/[^\p{L}\p{N} ]/gu, ' '],
];

export function normaliseArabic(value: string): string {
  return LETTER_FOLDING.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), value)
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * The catalogue brand names a typed term could mean. Matches on prefix in both
 * directions so "بنادو" finds Panadol while someone is still typing, and a term
 * longer than the alias ("بنادول ادفانس") still finds it.
 */
export function brandNamesForTerm(term: string): string[] {
  const typed = normaliseArabic(term);
  if (typed.length < 2) return [];
  const brands = new Set<string>();
  for (const [alias, names] of Object.entries(ARABIC_BRAND_ALIASES)) {
    const key = normaliseArabic(alias);
    if (key === typed || key.startsWith(typed) || typed.startsWith(key)) {
      names.forEach((name) => brands.add(name));
    }
  }
  return [...brands];
}
