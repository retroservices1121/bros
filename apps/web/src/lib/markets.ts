import { API_BASE } from "./api";

/** Mirrors @app/domain LiveMarketSummary over the wire. */
export interface MarketOutcome {
  outcomeId: string;
  label: string;
  price?: string;
}

export interface LiveDataMeta {
  sourceVenue: string;
  sourceTimestamp?: string;
  receivedAt: string;
  cacheAgeMs: number;
}

export interface MarketSummary {
  venue: string;
  externalMarketId: string;
  externalEventId?: string;
  instrumentType: string;
  title: string;
  category?: string;
  status: "OPEN" | "CLOSED" | "RESOLVED" | "PAUSED" | "UNKNOWN";
  outcomes: MarketOutcome[];
  volume?: string;
  liquidity?: string;
  endDate?: string;
  canonicalUrl?: string;
  meta: LiveDataMeta;
}

export interface MarketsResponse {
  data: MarketSummary[];
  meta: LiveDataMeta;
}

export interface MarketsResult {
  markets: MarketSummary[];
  meta?: LiveDataMeta;
  /** Set when the venue could not be reached; the page degrades rather than 500s. */
  error?: string;
}

/**
 * Server-side fetch of live markets.
 *
 * `no-store` is deliberate: market data is live and must never be served from a
 * build-time snapshot (README 3.2 — no warehoused prices).
 */
export async function fetchMarkets(limit = 24): Promise<MarketsResult> {
  try {
    const res = await fetch(
      `${API_BASE}/api/v1/markets?venue=POLYMARKET&status=OPEN&limit=${limit}`,
      { cache: "no-store" },
    );
    if (!res.ok) {
      return { markets: [], error: `The market feed returned ${res.status}.` };
    }
    const body = (await res.json()) as MarketsResponse;
    return { markets: body.data ?? [], meta: body.meta };
  } catch {
    return { markets: [], error: "The market feed is unreachable right now." };
  }
}

export async function fetchMarket(
  venue: string,
  marketId: string,
): Promise<{ market?: MarketSummary; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/api/v1/markets/${venue}/${marketId}`, {
      cache: "no-store",
    });
    if (!res.ok) {
      return { error: res.status === 404 ? "not_found" : `Market feed returned ${res.status}.` };
    }
    const body = (await res.json()) as { data: MarketSummary };
    return { market: body.data };
  } catch {
    return { error: "The market feed is unreachable right now." };
  }
}

/** The outcome with the highest price — the side the market currently favours. */
export function leadingOutcome(market: MarketSummary): MarketOutcome | undefined {
  return market.outcomes.reduce<MarketOutcome | undefined>((best, o) => {
    if (o.price === undefined) return best;
    if (!best || Number(o.price) > Number(best.price ?? 0)) return o;
    return best;
  }, undefined);
}

export type SortKey = "volume" | "liquidity" | "closing";

export const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: "volume", label: "Top volume" },
  { key: "liquidity", label: "Deepest book" },
  { key: "closing", label: "Closing soon" },
];

export function sortMarkets(markets: MarketSummary[], key: SortKey): MarketSummary[] {
  const copy = [...markets];
  if (key === "closing") {
    return copy.sort((a, b) => {
      const at = a.endDate ? new Date(a.endDate).getTime() : Number.POSITIVE_INFINITY;
      const bt = b.endDate ? new Date(b.endDate).getTime() : Number.POSITIVE_INFINITY;
      return at - bt;
    });
  }
  return copy.sort((a, b) => Number(b[key] ?? 0) - Number(a[key] ?? 0));
}

/** Categories actually present in the payload (Polymarket often omits them). */
export function presentCategories(markets: MarketSummary[]): string[] {
  const seen = new Set<string>();
  for (const m of markets) if (m.category) seen.add(m.category);
  return [...seen].sort();
}
