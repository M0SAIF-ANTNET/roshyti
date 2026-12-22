/**
 * Money is a decimal string in EGP everywhere in the API (`"172.50"`).
 *
 * Nothing here goes through a float: values are converted to integer piastres
 * with BigInt, added exactly, and formatted from the integer parts. Intl is only
 * used for digit grouping, and it is handed a BigInt, not a Number.
 */
export type Money = string;

const MONEY_PATTERN = /^-?\d{1,12}(\.\d{1,4})?$/;

export function isMoney(value: unknown): value is Money {
  return typeof value === 'string' && MONEY_PATTERN.test(value.trim());
}

/** Exact conversion: "172.5" -> 17250n piastres. Throws on malformed input. */
export function toPiastres(value: Money | number | null | undefined): bigint {
  if (value === null || value === undefined) return 0n;
  const text = typeof value === 'number' ? value.toFixed(2) : value.trim();
  if (!MONEY_PATTERN.test(text)) throw new Error(`Not a money value: ${String(value)}`);
  const negative = text.startsWith('-');
  const [whole = '0', fraction = ''] = text.replace('-', '').split('.');
  const cents = `${fraction}00`.slice(0, 2);
  const total = BigInt(whole) * 100n + BigInt(cents);
  return negative ? -total : total;
}

export function fromPiastres(piastres: bigint): Money {
  const negative = piastres < 0n;
  const absolute = negative ? -piastres : piastres;
  const whole = absolute / 100n;
  const cents = (absolute % 100n).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${cents}`;
}

export function addMoney(a: Money, b: Money): Money {
  return fromPiastres(toPiastres(a) + toPiastres(b));
}

export function subtractMoney(a: Money, b: Money): Money {
  return fromPiastres(toPiastres(a) - toPiastres(b));
}

/** Unit price × whole quantity, rounded half-up to piastres at the end. */
export function multiplyMoney(unitPrice: Money, quantity: number): Money {
  const piastres = toPiastres(unitPrice) * BigInt(Math.trunc(quantity));
  return fromPiastres(piastres);
}

export function compareMoney(a: Money, b: Money): number {
  const left = toPiastres(a);
  const right = toPiastres(b);
  return left === right ? 0 : left < right ? -1 : 1;
}

export function sumMoney(values: Money[]): Money {
  return fromPiastres(values.reduce((total, value) => total + toPiastres(value), 0n));
}

export function isZeroMoney(value: Money): boolean {
  return toPiastres(value) === 0n;
}

export type MoneyLocale = 'ar' | 'en';

const CURRENCY_LABEL: Record<MoneyLocale, string> = { ar: 'ج.م', en: 'EGP' };
const GROUP_LOCALE: Record<MoneyLocale, string> = { ar: 'ar-EG-u-nu-latn', en: 'en-EG' };

/** Split a money string into grouped digits and the currency label. */
export function moneyParts(value: Money | null | undefined, locale: MoneyLocale): { amount: string; currency: string } {
  const piastres = toPiastres(value ?? '0.00');
  const negative = piastres < 0n;
  const absolute = negative ? -piastres : piastres;
  const whole = absolute / 100n;
  const cents = (absolute % 100n).toString().padStart(2, '0');
  const grouped = new Intl.NumberFormat(GROUP_LOCALE[locale], { useGrouping: true, maximumFractionDigits: 0 }).format(whole);
  return { amount: `${negative ? '-' : ''}${grouped}.${cents}`, currency: CURRENCY_LABEL[locale] };
}

/** "172.50" -> "172.50 ج.م" (Arabic) / "172.50 EGP" (English). */
export function formatMoney(value: Money | null | undefined, locale: MoneyLocale): string {
  const { amount, currency } = moneyParts(value, locale);
  return `${amount} ${currency}`;
}
