import type { DecimalString } from "./money";
import type { InstrumentType, Venue } from "./instruments";

/**
 * Live market data types. These are NEVER persisted to PostgreSQL as live
 * values (README 3.2). They flow from venue APIs/streams through short-TTL
 * caches to clients.
 */

export interface LiveDataMeta {
  /** The venue that produced this data. */
  sourceVenue: Venue;
  /** Venue-reported timestamp (ISO 8601), if available. */
  sourceTimestamp?: string;
  /** When our system received it (ISO 8601). */
  receivedAt: string;
  /** Age of the cached value in milliseconds (0 if freshly fetched). */
  cacheAgeMs: number;
}

export interface MarketOutcome {
  outcomeId: string;
  label: string;
  /** Current price as a probability 0..1 (prediction) — live only. */
  price?: DecimalString;
}

export interface LiveMarketSummary {
  venue: Venue;
  externalMarketId: string;
  externalEventId?: string;
  /**
   * Human-readable title of the parent event, when the venue groups markets.
   * Polymarket lists each candidate of a multi-outcome race as its own binary
   * market sharing one event; this is what lets a client present them as a
   * single race rather than N unrelated questions.
   */
  externalEventTitle?: string;
  instrumentType: InstrumentType;
  title: string;
  category?: string;
  status: MarketStatus;
  outcomes: MarketOutcome[];
  volume?: DecimalString;
  liquidity?: DecimalString;
  endDate?: string;
  canonicalUrl?: string;
  meta: LiveDataMeta;
}

export type MarketStatus = "OPEN" | "CLOSED" | "RESOLVED" | "PAUSED" | "UNKNOWN";

export interface LiveMarketDetail extends LiveMarketSummary {
  rules?: string;
  resolutionSource?: string;
  bestBid?: DecimalString;
  bestAsk?: DecimalString;
  spread?: DecimalString;
  // Perpetual-only fields (live)
  markPrice?: DecimalString;
  indexPrice?: DecimalString;
  fundingRate?: DecimalString;
}

export interface OrderBookLevel {
  price: DecimalString;
  size: DecimalString;
}

export interface LiveOrderBook {
  venue: Venue;
  externalMarketId: string;
  outcomeId?: string;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  meta: LiveDataMeta;
}

export interface MarketSearchQuery {
  query?: string;
  category?: string;
  status?: MarketStatus;
  limit?: number;
  cursor?: string;
}

export interface MarketSubscription {
  externalMarketId: string;
  outcomeId?: string;
}

export type Unsubscribe = () => Promise<void>;

export type LiveMarketEvent =
  | { type: "PRICE"; venue: Venue; externalMarketId: string; outcomeId?: string; price: DecimalString; at: string }
  | { type: "BOOK"; venue: Venue; externalMarketId: string; outcomeId?: string; book: LiveOrderBook }
  | { type: "STATUS"; venue: Venue; externalMarketId: string; status: MarketStatus; at: string }
  | { type: "TRADE"; venue: Venue; externalMarketId: string; outcomeId?: string; price: DecimalString; size: DecimalString; at: string };
