/** Pack sizes arrive from the catalogue as free text, usually "30 tablets" in English. */
const UNITS: Record<string, string> = {
  tablet: 'قرص',
  tablets: 'قرص',
  capsule: 'كبسولة',
  capsules: 'كبسولة',
  suppository: 'لبوسة',
  suppositories: 'لبوسة',
  sachet: 'كيس',
  sachets: 'كيس',
  ampoule: 'أمبول',
  ampoules: 'أمبول',
  vial: 'فيال',
  vials: 'فيال',
  bottle: 'زجاجة',
  bottles: 'زجاجة',
  tube: 'أنبوبة',
  tubes: 'أنبوبة',
  patch: 'لاصقة',
  patches: 'لاصقة',
  inhaler: 'بخاخة',
  inhalers: 'بخاخة',
  drop: 'نقطة',
  drops: 'نقطة',
  piece: 'قطعة',
  pieces: 'قطعة',
  ml: 'مل',
  mg: 'مجم',
  g: 'جم',
  iu: 'وحدة دولية',
};

/** "30 tablets" reads as "30 قرص" on the Arabic side, and is left alone in English. */
export function formatPackSize(packSize: string | null | undefined, locale: string): string {
  if (!packSize) return '';
  if (locale !== 'ar') return packSize;
  const match = /^(\d+(?:[.,]\d+)?)\s*([A-Za-z]+)$/.exec(packSize.trim());
  if (!match) return packSize;
  const unit = match[2] ? UNITS[match[2].toLowerCase()] : undefined;
  return unit ? `${match[1]} ${unit}` : packSize;
}
