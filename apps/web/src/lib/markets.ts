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
  externalEventTitle?: string;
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

/**
 * A race: one or more markets the venue groups under a single event.
 *
 * Polymarket lists every candidate in a multi-outcome race as its own binary
 * Yes/No market, so an election arrives as N separate questions sharing one
 * externalEventId. Grouping is done here, at presentation, rather than in the
 * adapter — each candidate really is a distinct CLOB market with its own token
 * ids, and that is what an order must target.
 */
export interface EventGroup {
  key: string;
  title: string;
  /** True when the venue split a single race across multiple markets. */
  isRace: boolean;
  markets: MarketSummary[];
  /** Per-candidate "Yes" side, sorted by probability descending. */
  contenders: Array<{ market: MarketSummary; label: string; price?: string }>;
  volume: string;
  liquidity: string;
  endDate?: string;
}

/** The affirmative outcome of a binary market — the side you buy to back it. */
export function yesOutcome(market: MarketSummary): MarketOutcome | undefined {
  return (
    market.outcomes.find((o) => o.label.toLowerCase() === "yes") ?? market.outcomes[0]
  );
}

/**
 * Strip the shared event phrasing from a candidate's question so the card can
 * list "Gavin Newsom" rather than repeating the full question per row.
 */
export function contenderLabel(market: MarketSummary, eventTitle: string): string {
  const title = market.title.trim();
  const cleaned = title
    .replace(/^will\s+/i, "")
    .replace(/\?$/, "")
    .trim();

  // "Gavin Newsom win the 2028 Democratic presidential nomination"
  //  -> "Gavin Newsom"
  const winIndex = cleaned.search(/\s+win(s)?\b/i);
  if (winIndex > 0) return cleaned.slice(0, winIndex).trim();

  // Fall back to removing the event title if it appears verbatim.
  const withoutEvent = cleaned.replace(eventTitle, "").trim();
  return withoutEvent.length > 0 ? withoutEvent : cleaned;
}

export function groupByEvent(markets: MarketSummary[]): EventGroup[] {
  const buckets = new Map<string, MarketSummary[]>();

  for (const m of markets) {
    // Markets with no event id stand alone — key on their own id so they never
    // collide with each other.
    const key = m.externalEventId ?? `market:${m.externalMarketId}`;
    const list = buckets.get(key);
    if (list) list.push(m);
    else buckets.set(key, [m]);
  }

  const groups: EventGroup[] = [];

  for (const [key, group] of buckets) {
    const first = group[0];
    if (!first) continue;
    const isRace = group.length > 1;
    const title = isRace ? (first.externalEventTitle ?? first.title) : first.title;

    const contenders = group
      .map((m) => {
        const yes = yesOutcome(m);
        return {
          market: m,
          label: isRace ? contenderLabel(m, title) : (yes?.label ?? m.title),
          ...(yes?.price !== undefined ? { price: yes.price } : {}),
        };
      })
      .sort((a, b) => Number(b.price ?? 0) - Number(a.price ?? 0));

    groups.push({
      key,
      title,
      isRace,
      markets: group,
      contenders,
      volume: String(group.reduce((acc, m) => acc + Number(m.volume ?? 0), 0)),
      liquidity: String(group.reduce((acc, m) => acc + Number(m.liquidity ?? 0), 0)),
      ...(first.endDate ? { endDate: first.endDate } : {}),
    });
  }

  return groups;
}

export function sortGroups(groups: EventGroup[], key: SortKey): EventGroup[] {
  const copy = [...groups];
  if (key === "closing") {
    return copy.sort((a, b) => {
      const at = a.endDate ? new Date(a.endDate).getTime() : Number.POSITIVE_INFINITY;
      const bt = b.endDate ? new Date(b.endDate).getTime() : Number.POSITIVE_INFINITY;
      return at - bt;
    });
  }
  return copy.sort((a, b) => Number(b[key]) - Number(a[key]));
}

/** Categories actually present in the payload (Polymarket often omits them). */
export function presentCategories(markets: MarketSummary[]): string[] {
  const seen = new Set<string>();
  for (const m of markets) if (m.category) seen.add(m.category);
  return [...seen].sort();
}
