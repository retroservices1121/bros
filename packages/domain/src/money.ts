import { Decimal } from "decimal.js";

/**
 * Decimal-safe money utilities (README 8.3, 35.9).
 *
 * RULE: Never use JavaScript floating-point arithmetic for balances, shares,
 * prices, profit, margin, or fees. Financial decimal values cross API
 * boundaries as strings and are computed with decimal.js internally.
 */

// 28 significant digits is ample for on-chain token amounts and prices.
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

/** A decimal value represented as a string at API boundaries. */
export type DecimalString = string;

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoneyError";
  }
}

export function toDecimal(value: DecimalString | number | Decimal): Decimal {
  try {
    if (value instanceof Decimal) return value;
    if (typeof value === "number") {
      if (!Number.isFinite(value)) {
        throw new MoneyError(`Non-finite number cannot be a monetary value: ${value}`);
      }
      // Route through string to avoid binary float artifacts.
      return new Decimal(value.toString());
    }
    return new Decimal(value);
  } catch (error) {
    if (error instanceof MoneyError) throw error;
    throw new MoneyError(`Invalid decimal value: ${String(value)}`);
  }
}

export function add(a: DecimalString, b: DecimalString): DecimalString {
  return toDecimal(a).plus(toDecimal(b)).toString();
}

export function sub(a: DecimalString, b: DecimalString): DecimalString {
  return toDecimal(a).minus(toDecimal(b)).toString();
}

export function mul(a: DecimalString, b: DecimalString): DecimalString {
  return toDecimal(a).times(toDecimal(b)).toString();
}

export function div(a: DecimalString, b: DecimalString): DecimalString {
  const divisor = toDecimal(b);
  if (divisor.isZero()) {
    throw new MoneyError("Division by zero");
  }
  return toDecimal(a).dividedBy(divisor).toString();
}

export function abs(a: DecimalString): DecimalString {
  return toDecimal(a).abs().toString();
}

export function negate(a: DecimalString): DecimalString {
  return toDecimal(a).negated().toString();
}

/** Compare: returns -1, 0, or 1. */
export function compare(a: DecimalString, b: DecimalString): -1 | 0 | 1 {
  return toDecimal(a).comparedTo(toDecimal(b)) as -1 | 0 | 1;
}

export function gt(a: DecimalString, b: DecimalString): boolean {
  return compare(a, b) === 1;
}

export function gte(a: DecimalString, b: DecimalString): boolean {
  return compare(a, b) >= 0;
}

export function lt(a: DecimalString, b: DecimalString): boolean {
  return compare(a, b) === -1;
}

export function lte(a: DecimalString, b: DecimalString): boolean {
  return compare(a, b) <= 0;
}

export function isZero(a: DecimalString): boolean {
  return toDecimal(a).isZero();
}

export function isPositive(a: DecimalString): boolean {
  return toDecimal(a).greaterThan(0);
}

export function min(...values: DecimalString[]): DecimalString {
  if (values.length === 0) throw new MoneyError("min requires at least one value");
  return values.reduce((acc, v) => (lt(v, acc) ? v : acc));
}

export function max(...values: DecimalString[]): DecimalString {
  if (values.length === 0) throw new MoneyError("max requires at least one value");
  return values.reduce((acc, v) => (gt(v, acc) ? v : acc));
}

/** Round to a fixed number of decimal places, half-up. */
export function roundTo(a: DecimalString, decimalPlaces: number): DecimalString {
  return toDecimal(a).toDecimalPlaces(decimalPlaces, Decimal.ROUND_HALF_UP).toString();
}

/** Percentage of `total`, expressed 0..100. Returns "0" when total is zero. */
export function percentOf(part: DecimalString, total: DecimalString): DecimalString {
  if (isZero(total)) return "0";
  return toDecimal(part).dividedBy(toDecimal(total)).times(100).toString();
}

export function clamp(
  value: DecimalString,
  low: DecimalString,
  high: DecimalString,
): DecimalString {
  if (lt(value, low)) return low;
  if (gt(value, high)) return high;
  return value;
}

/** Validate a string is a well-formed finite decimal without mutating it. */
export function isValidDecimalString(value: string): boolean {
  try {
    const d = new Decimal(value);
    return d.isFinite();
  } catch {
    return false;
  }
}

export { Decimal };
