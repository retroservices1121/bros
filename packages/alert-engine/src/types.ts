import { z } from "zod";
import { venueSchema, type DecimalString, type Venue } from "@app/domain";

/**
 * Alert types supported in Milestone 3 (prediction-market, market-data driven).
 * Position/order alerts (README 16) arrive with portfolio/order streams in M4+.
 */
export const alertTypeSchema = z.enum([
  "PRICE_ABOVE",
  "PRICE_BELOW",
  "SPREAD_ABOVE",
  "SPREAD_BELOW",
  "VOLUME_ABOVE",
  "VOLUME_BELOW",
  "LIQUIDITY_ABOVE",
  "LIQUIDITY_BELOW",
  "MARKET_RESOLVED",
  "MARKET_CLOSED",
]);
export type AlertType = z.infer<typeof alertTypeSchema>;

/** Alert types that read a numeric threshold (vs. status-only types). */
export const THRESHOLD_ALERT_TYPES: ReadonlySet<AlertType> = new Set([
  "PRICE_ABOVE",
  "PRICE_BELOW",
  "SPREAD_ABOVE",
  "SPREAD_BELOW",
  "VOLUME_ABOVE",
  "VOLUME_BELOW",
  "LIQUIDITY_ABOVE",
  "LIQUIDITY_BELOW",
]);

export const alertChannelSchema = z.enum(["WEB", "DISCORD", "TELEGRAM"]);
export type AlertChannel = z.infer<typeof alertChannelSchema>;

export interface AlertChannels {
  web: boolean;
  discord: boolean;
  telegram: boolean;
}

export interface AlertDefinition {
  id: string;
  userId: string;
  venue: Venue;
  externalMarketId: string;
  externalOutcomeId?: string;
  type: AlertType;
  threshold: DecimalString;
  cooldownSeconds: number;
  isEnabled: boolean;
  lastTriggeredAt?: Date;
  channels: AlertChannels;
  /** Human label for the market, captured at alert creation (snapshot). */
  marketTitle?: string;
}

/** A point-in-time observation of a market/outcome, derived from live events. */
export interface MarketObservation {
  venue: Venue;
  externalMarketId: string;
  externalOutcomeId?: string;
  price?: DecimalString;
  spread?: DecimalString;
  bestBid?: DecimalString;
  bestAsk?: DecimalString;
  volume?: DecimalString;
  liquidity?: DecimalString;
  status?: "OPEN" | "CLOSED" | "RESOLVED" | "PAUSED" | "UNKNOWN";
  at: string;
}

export function marketKey(venue: Venue, externalMarketId: string): string {
  return `${venue}:${externalMarketId}`;
}

export const venueForAlert = venueSchema;
