import { z } from "zod";
import type {
  LiveDataMeta,
  LiveMarketDetail,
  LiveMarketSummary,
  LiveOrderBook,
  LivePortfolio,
  LivePosition,
  MarketOutcome,
  MarketStatus,
  OrderBookLevel,
} from "@app/domain";
import { add, compare, isValidDecimalString } from "@app/domain";

/**
 * Response mappers for Polymarket Gamma (market catalog) and CLOB (order book).
 * Field shapes are pinned at integration time (README 38); parsing is defensive
 * because Gamma encodes several array fields as JSON strings.
 */

/** Gamma encodes outcomes/prices/clobTokenIds as JSON-encoded strings. */
function parseStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v));
  if (typeof value === "string" && value.trim().startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
    } catch {
      return [];
    }
  }
  return [];
}

const stringOrNumber = z.union([z.string(), z.number()]).transform((v) => String(v));

export const gammaMarketSchema = z
  .object({
    id: stringOrNumber,
    question: z.string().optional(),
    title: z.string().optional(),
    conditionId: z.string().optional(),
    slug: z.string().optional(),
    description: z.string().optional(),
    outcomes: z.unknown().optional(),
    outcomePrices: z.unknown().optional(),
    clobTokenIds: z.unknown().optional(),
    volume: stringOrNumber.optional(),
    liquidity: stringOrNumber.optional(),
    endDate: z.string().optional(),
    active: z.boolean().optional(),
    closed: z.boolean().optional(),
    archived: z.boolean().optional(),
    category: z.string().optional(),
    events: z
      .array(z.object({ id: stringOrNumber.optional(), title: z.string().optional() }))
      .optional(),
  })
  .passthrough();

export type GammaMarket = z.infer<typeof gammaMarketSchema>;

function gammaStatus(m: GammaMarket): MarketStatus {
  if (m.closed || m.archived) return "CLOSED";
  if (m.active) return "OPEN";
  return "UNKNOWN";
}

function buildOutcomes(m: GammaMarket): MarketOutcome[] {
  const labels = parseStringArray(m.outcomes);
  const prices = parseStringArray(m.outcomePrices);
  const tokenIds = parseStringArray(m.clobTokenIds);
  return labels.map((label, i) => {
    const price = prices[i];
    const outcome: MarketOutcome = {
      outcomeId: tokenIds[i] ?? String(i),
      label,
    };
    if (price !== undefined && isValidDecimalString(price)) outcome.price = price;
    return outcome;
  });
}

export function makeMeta(nowIso: string, sourceTimestamp?: string): LiveDataMeta {
  return {
    sourceVenue: "POLYMARKET",
    ...(sourceTimestamp ? { sourceTimestamp } : {}),
    receivedAt: nowIso,
    cacheAgeMs: 0,
  };
}

export function mapGammaSummary(m: GammaMarket, nowIso: string): LiveMarketSummary {
  const outcomes = buildOutcomes(m);
  const title = m.question ?? m.title ?? m.slug ?? `Market ${m.id}`;
  const summary: LiveMarketSummary = {
    venue: "POLYMARKET",
    externalMarketId: m.id,
    instrumentType: outcomes.length > 2 ? "PREDICTION_MULTI_OUTCOME" : "PREDICTION_BINARY",
    title,
    status: gammaStatus(m),
    outcomes,
    meta: makeMeta(nowIso),
  };
  const eventId = m.events?.[0]?.id;
  if (eventId) summary.externalEventId = eventId;
  const eventTitle = m.events?.[0]?.title;
  if (eventTitle) summary.externalEventTitle = eventTitle;
  if (m.category) summary.category = m.category;
  if (m.volume !== undefined && isValidDecimalString(m.volume)) summary.volume = m.volume;
  if (m.liquidity !== undefined && isValidDecimalString(m.liquidity)) summary.liquidity = m.liquidity;
  if (m.endDate) summary.endDate = m.endDate;
  if (m.slug) summary.canonicalUrl = `https://polymarket.com/market/${m.slug}`;
  return summary;
}

export function mapGammaDetail(m: GammaMarket, nowIso: string): LiveMarketDetail {
  const detail: LiveMarketDetail = { ...mapGammaSummary(m, nowIso) };
  if (m.description) detail.rules = m.description;
  return detail;
}

const clobLevelSchema = z.object({
  price: z.string(),
  size: z.string(),
});

export const clobBookSchema = z
  .object({
    market: z.string().optional(),
    asset_id: z.string().optional(),
    timestamp: z.union([z.string(), z.number()]).optional(),
    hash: z.string().optional(),
    bids: z.array(clobLevelSchema).optional(),
    asks: z.array(clobLevelSchema).optional(),
  })
  .passthrough();

export type ClobBook = z.infer<typeof clobBookSchema>;

function toLevels(raw: { price: string; size: string }[] | undefined): OrderBookLevel[] {
  return (raw ?? [])
    .filter((l) => isValidDecimalString(l.price) && isValidDecimalString(l.size))
    .map((l) => ({ price: l.price, size: l.size }));
}

/** Polymarket Data API position (address-based; README 11). */
export const dataPositionSchema = z
  .object({
    asset: z.string().optional(),
    conditionId: z.string().optional(),
    size: stringOrNumber.optional(),
    avgPrice: stringOrNumber.optional(),
    curPrice: stringOrNumber.optional(),
    currentValue: stringOrNumber.optional(),
    cashPnl: stringOrNumber.optional(),
    title: z.string().optional(),
    outcome: z.string().optional(),
  })
  .passthrough();

export type DataPosition = z.infer<typeof dataPositionSchema>;

export function mapDataPosition(p: DataPosition): LivePosition | null {
  if (!p.conditionId || p.size === undefined || p.avgPrice === undefined) return null;
  const pos: LivePosition = {
    venue: "POLYMARKET",
    externalMarketId: p.conditionId,
    instrumentType: "PREDICTION_BINARY",
    marketTitle: p.title ?? p.outcome ?? p.conditionId,
    side: "BUY",
    quantity: p.size,
    averageEntryPrice: p.avgPrice,
  };
  if (p.asset) pos.externalOutcomeId = p.asset;
  if (p.curPrice !== undefined && isValidDecimalString(p.curPrice)) pos.currentPrice = p.curPrice;
  if (p.cashPnl !== undefined && isValidDecimalString(p.cashPnl)) pos.unrealizedPnl = p.cashPnl;
  return pos;
}

export function mapPortfolio(
  positions: LivePosition[],
  accountRef: string,
  equity: string,
  nowIso: string,
): LivePortfolio {
  return {
    venue: "POLYMARKET",
    accountRef,
    equity,
    balances: [],
    positions,
    openOrders: [],
    meta: makeMeta(nowIso),
  };
}

/** Sum position current values into an equity figure (decimal-safe). */
export function sumEquity(rawPositions: DataPosition[]): string {
  let total = "0";
  for (const p of rawPositions) {
    if (p.currentValue !== undefined && isValidDecimalString(p.currentValue)) {
      total = add(total, p.currentValue);
    }
  }
  return total;
}

export function mapClobBook(
  raw: ClobBook,
  nowIso: string,
  fallbackMarketId: string,
  fallbackOutcomeId?: string,
): LiveOrderBook {
  const bids = toLevels(raw.bids).sort((a, b) => -compare(a.price, b.price)); // desc
  const asks = toLevels(raw.asks).sort((a, b) => compare(a.price, b.price)); // asc
  const sourceTimestamp = raw.timestamp !== undefined ? String(raw.timestamp) : undefined;
  const book: LiveOrderBook = {
    venue: "POLYMARKET",
    externalMarketId: raw.market ?? fallbackMarketId,
    bids,
    asks,
    meta: makeMeta(nowIso, sourceTimestamp),
  };
  const outcomeId = raw.asset_id ?? fallbackOutcomeId;
  if (outcomeId) book.outcomeId = outcomeId;
  return book;
}
