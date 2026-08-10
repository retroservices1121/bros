/**
 * Display formatting only.
 *
 * IMPORTANT: none of these perform money arithmetic that affects an order.
 * Order sizing (shares, max loss, fees) is computed server-side with decimal.js
 * and rendered verbatim — the UI must never re-derive those with JS floats
 * (README 3.x, decimal-safe money rule).
 */

/** Abbreviate a venue-provided decimal string for display: "$11.98M". */
export function fmtMoney(value: string | undefined): string {
  if (!value) return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}k`;
  return `$${n.toFixed(0)}`;
}

/** A prediction price (0..1 probability) as cents: "67¢". */
export function fmtCents(price: string | undefined): string {
  if (!price) return "—";
  const n = Number(price);
  if (!Number.isFinite(n)) return "—";
  return `${Math.round(n * 100)}¢`;
}

/** Implied probability as a whole percentage: "67%". */
export function fmtProbability(price: string | undefined): string {
  if (!price) return "—";
  const n = Number(price);
  if (!Number.isFinite(n)) return "—";
  return `${Math.round(n * 100)}%`;
}

/** Coarse "closes in" label from an ISO end date. */
export function fmtCloses(endDate: string | undefined, now: Date = new Date()): string {
  if (!endDate) return "No close date";
  const end = new Date(endDate);
  if (Number.isNaN(end.getTime())) return "No close date";
  const ms = end.getTime() - now.getTime();
  if (ms <= 0) return "Closed";
  const days = Math.floor(ms / 86_400_000);
  if (days >= 365) return `Closes in ${Math.floor(days / 365)}y`;
  if (days >= 30) return `Closes in ${Math.floor(days / 30)}mo`;
  if (days >= 1) return `Closes in ${days}d`;
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 1) return `Closes in ${hours}h`;
  return "Closes within the hour";
}

/** Freshness label from the live-data envelope. */
export function fmtFreshness(cacheAgeMs: number): string {
  if (cacheAgeMs <= 0) return "live";
  const seconds = Math.round(cacheAgeMs / 1000);
  if (seconds < 60) return `${seconds}s old`;
  return `${Math.round(seconds / 60)}m old`;
}

/** Sum a list of decimal strings for a headline figure. Display only. */
export function sumMoney(values: Array<string | undefined>): string {
  const total = values.reduce<number>((acc, v) => {
    const n = Number(v ?? 0);
    return acc + (Number.isFinite(n) ? n : 0);
  }, 0);
  return String(total);
}
