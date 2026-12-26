/** Egyptian governorates, in the order people usually scan them. */
export const GOVERNORATES = [
  'القاهرة',
  'الجيزة',
  'الإسكندرية',
  'القليوبية',
  'الشرقية',
  'الدقهلية',
  'المنوفية',
  'الغربية',
  'البحيرة',
  'كفر الشيخ',
  'دمياط',
  'بورسعيد',
  'الإسماعيلية',
  'السويس',
  'شمال سيناء',
  'جنوب سيناء',
  'الفيوم',
  'بني سويف',
  'المنيا',
  'أسيوط',
  'سوهاج',
  'قنا',
  'الأقصر',
  'أسوان',
  'البحر الأحمر',
  'الوادي الجديد',
  'مطروح',
] as const;

export const DOSAGE_FORMS = [
  'TABLET',
  'CAPSULE',
  'SYRUP',
  'SUSPENSION',
  'INJECTION',
  'CREAM',
  'OINTMENT',
  'DROPS',
  'SUPPOSITORY',
  'INHALER',
  'SPRAY',
  'PATCH',
  'POWDER',
  'SACHET',
  'OTHER',
] as const;

export const IDENTIFIER_TYPES = ['NATIONAL_CODE', 'BARCODE', 'MANUFACTURER_CODE'] as const;

export const ORDER_STATUSES = [
  'PENDING_CONFIRMATION',
  'PHARMACY_CONFIRMATION',
  'RESERVED',
  'PAYMENT_PENDING',
  'PROCESSING',
  'READY_FOR_PICKUP',
  'OUT_FOR_DELIVERY',
  'COMPLETED',
  'CANCELLED',
  'PARTIALLY_FULFILLED',
] as const;

export const ALLOCATION_STATUSES = [
  'PENDING_CONFIRMATION',
  'CONFIRMED',
  'READY',
  'FULFILLED',
  'REJECTED',
  'CANCELLED',
] as const;

export const PRESCRIPTION_STATUSES = [
  'DRAFT',
  'CONFIRMED',
  'OPTIMIZING',
  'OPTIMIZED',
  'ORDERED',
  'FULFILLED',
  'CANCELLED',
] as const;

export const PAYMENT_METHODS = ['CASH_ON_DELIVERY', 'MOCK_CARD', 'MOCK_WALLET'] as const;

/** Cairo city centre - only used as the map's initial view, never as data. */
export const CAIRO_CENTER = { lat: 30.0444, lng: 31.2357 };

export const PAGE_SIZE = 12;

/** Radix Select cannot hold an empty-string value, so "any" uses this sentinel. */
export const ANY_VALUE = '__any__';
