import { Prisma } from '@prisma/client';

export type Money = Prisma.Decimal;
export type MoneyInput = Prisma.Decimal | number | string;

export const ZERO: Money = new Prisma.Decimal(0);

export function dec(value: MoneyInput): Money {
  if (value instanceof Prisma.Decimal) return value;
  return new Prisma.Decimal(value);
}

/** Rounds to 2 decimal places with half-up rounding (EGP piastres). */
export function round2(value: MoneyInput): Money {
  return dec(value).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export function sumMoney(values: MoneyInput[]): Money {
  return values.reduce<Money>((acc, value) => acc.plus(dec(value)), ZERO);
}

export function multiply(a: MoneyInput, b: MoneyInput): Money {
  return round2(dec(a).times(dec(b)));
}

/** Serialises money for JSON output as a fixed 2-decimal string. */
export function moneyToString(value: MoneyInput): string {
  return round2(value).toFixed(2);
}

export function maxMoney(a: MoneyInput, b: MoneyInput): Money {
  return dec(a).greaterThanOrEqualTo(dec(b)) ? dec(a) : dec(b);
}

export function minMoney(a: MoneyInput, b: MoneyInput): Money {
  return dec(a).lessThanOrEqualTo(dec(b)) ? dec(a) : dec(b);
}
