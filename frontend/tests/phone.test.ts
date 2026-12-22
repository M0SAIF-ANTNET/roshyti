import { describe, expect, it } from 'vitest';
import { formatEgyptianPhone, isValidEgyptianPhone, normalizeEgyptianPhone } from '@/lib/format/phone';
import { clockToMinutes, minutesToClock } from '@/lib/format/date';

describe('Egyptian phone numbers', () => {
  it('accepts the three written forms the API accepts', () => {
    expect(isValidEgyptianPhone('01012345678')).toBe(true);
    expect(isValidEgyptianPhone('+201012345678')).toBe(true);
    expect(isValidEgyptianPhone('00201012345678')).toBe(true);
    expect(isValidEgyptianPhone('0101 234 5678')).toBe(true);
  });

  it('rejects wrong prefixes and lengths', () => {
    expect(isValidEgyptianPhone('01312345678')).toBe(false);
    expect(isValidEgyptianPhone('0101234567')).toBe(false);
    expect(isValidEgyptianPhone('010123456789')).toBe(false);
    expect(isValidEgyptianPhone('not a phone')).toBe(false);
  });

  it('normalises to E.164', () => {
    expect(normalizeEgyptianPhone('01012345678')).toBe('+201012345678');
    expect(normalizeEgyptianPhone('+201012345678')).toBe('+201012345678');
    expect(normalizeEgyptianPhone('00201012345678')).toBe('+201012345678');
    expect(normalizeEgyptianPhone('01312345678')).toBeNull();
  });

  it('formats for display', () => {
    expect(formatEgyptianPhone('+201012345678')).toBe('0101 234 5678');
    expect(formatEgyptianPhone(null)).toBe('');
  });
});

describe('operating-hour helpers', () => {
  it('converts between clock text and minutes from midnight', () => {
    expect(minutesToClock(540)).toBe('09:00');
    expect(minutesToClock(1380)).toBe('23:00');
    expect(clockToMinutes('09:30')).toBe(570);
    expect(clockToMinutes('24:00')).toBeNull();
    expect(clockToMinutes('9:3')).toBeNull();
  });
});
