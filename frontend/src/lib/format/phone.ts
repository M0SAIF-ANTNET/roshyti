/**
 * Egyptian mobile numbers, mirroring the backend rule:
 * 010/011/012/015 followed by 8 digits, accepted as 01xxxxxxxxx,
 * +201xxxxxxxxx or 00201xxxxxxxxx, stored as E.164 (+20...).
 */
export const EGYPT_PHONE_PATTERN = /^(?:\+20|0020|0)1[0125]\d{8}$/;
export const EGYPT_PHONE_HINT = '01xxxxxxxxx';

export function isValidEgyptianPhone(input: string): boolean {
  return EGYPT_PHONE_PATTERN.test(input.replace(/[\s()-]/g, ''));
}

/** Returns +20XXXXXXXXXX, or null when the number is not a valid Egyptian mobile. */
export function normalizeEgyptianPhone(input: string): string | null {
  const digits = input.replace(/[\s()-]/g, '');
  if (!EGYPT_PHONE_PATTERN.test(digits)) return null;
  const local = digits.replace(/^\+20/, '').replace(/^0020/, '').replace(/^0/, '');
  return `+20${local}`;
}

/** +201012345678 -> 0101 234 5678 (how a number is read out locally). */
export function formatEgyptianPhone(value: string | null | undefined): string {
  if (!value) return '';
  const digits = value.replace(/[^\d]/g, '').replace(/^0020/, '').replace(/^20/, '').replace(/^0/, '');
  if (digits.length !== 10) return value;
  return `0${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
}

/** Keeps the input readable while typing without fighting the user. */
export function maskPhoneInput(value: string): string {
  const cleaned = value.replace(/[^\d+]/g, '').slice(0, 15);
  return cleaned;
}
