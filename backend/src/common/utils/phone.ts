/**
 * Egyptian mobile numbers: 010/011/012/015 + 8 digits.
 * Accepts 01xxxxxxxxx, +201xxxxxxxxx and 00201xxxxxxxxx, and always stores
 * the E.164 form (+20...) so unique constraints behave.
 */
export const EGYPT_PHONE_REGEX = /^(?:\+20|0020|0)1[0125]\d{8}$/;

export function normalizeEgyptianPhone(input: string): string {
  const digits = input.replace(/[\s()-]/g, '');
  if (!EGYPT_PHONE_REGEX.test(digits)) {
    throw new Error('Phone number must be a valid Egyptian mobile number (e.g. 01012345678 or +201012345678)');
  }
  const local = digits.replace(/^\+20|^0020|^0/, '');
  return `+20${local}`;
}

export function isEgyptianPhone(input: string): boolean {
  try {
    normalizeEgyptianPhone(input);
    return true;
  } catch {
    return false;
  }
}
