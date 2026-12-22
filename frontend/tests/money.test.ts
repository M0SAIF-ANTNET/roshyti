import { describe, expect, it } from 'vitest';
import {
  addMoney,
  compareMoney,
  formatMoney,
  fromPiastres,
  isZeroMoney,
  moneyParts,
  multiplyMoney,
  subtractMoney,
  sumMoney,
  toPiastres,
} from '@/lib/format/money';

describe('money', () => {
  it('parses decimal strings into exact piastres', () => {
    expect(toPiastres('172.50')).toBe(17250n);
    expect(toPiastres('0.05')).toBe(5n);
    expect(toPiastres('0.1')).toBe(10n);
    expect(toPiastres('-3.99')).toBe(-399n);
  });

  it('adds values that a float would round badly', () => {
    // 0.1 + 0.2 === 0.30000000000000004 in IEEE754.
    expect(addMoney('0.10', '0.20')).toBe('0.30');
    expect(addMoney('172.50', '27.50')).toBe('200.00');
  });

  it('subtracts, multiplies and sums exactly', () => {
    expect(subtractMoney('100.00', '0.01')).toBe('99.99');
    expect(multiplyMoney('47.35', 3)).toBe('142.05');
    expect(sumMoney(['10.10', '20.20', '0.70'])).toBe('31.00');
    expect(fromPiastres(1n)).toBe('0.01');
  });

  it('compares by value, not by string', () => {
    expect(compareMoney('9.00', '10.00')).toBe(-1);
    expect(compareMoney('10.00', '10.00')).toBe(0);
    expect(compareMoney('100.00', '99.99')).toBe(1);
    expect(isZeroMoney('0.00')).toBe(true);
    expect(isZeroMoney('0.01')).toBe(false);
  });

  it('formats with grouping and the locale currency label', () => {
    expect(formatMoney('1234.50', 'ar')).toBe('1,234.50 ج.م');
    expect(formatMoney('1234.50', 'en')).toBe('1,234.50 EGP');
    expect(moneyParts('0.00', 'en')).toEqual({ amount: '0.00', currency: 'EGP' });
  });

  it('rejects values that are not money strings', () => {
    expect(() => toPiastres('12,50')).toThrow();
    expect(() => toPiastres('abc')).toThrow();
  });
});
