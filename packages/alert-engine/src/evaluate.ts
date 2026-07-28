import { gte, lte, sub, type DecimalString } from "@app/domain";
import type { LiveMarketEvent } from "@app/domain";
import type { AlertChannel, AlertChannels, AlertDefinition, AlertType, MarketObservation } from "./types";

export interface ConditionResult {
  fires: boolean;
  observedValue?: DecimalString | string;
}

/** Pure condition evaluation for a single alert against an observation. */
export function evaluateCondition(
  type: AlertType,
  threshold: DecimalString,
  obs: MarketObservation,
): ConditionResult {
  switch (type) {
    case "PRICE_ABOVE":
      return numeric(obs.price, (v) => gte(v, threshold));
    case "PRICE_BELOW":
      return numeric(obs.price, (v) => lte(v, threshold));
    case "SPREAD_ABOVE":
      return numeric(obs.spread, (v) => gte(v, threshold));
    case "SPREAD_BELOW":
      return numeric(obs.spread, (v) => lte(v, threshold));
    case "VOLUME_ABOVE":
      return numeric(obs.volume, (v) => gte(v, threshold));
    case "VOLUME_BELOW":
      return numeric(obs.volume, (v) => lte(v, threshold));
    case "LIQUIDITY_ABOVE":
      return numeric(obs.liquidity, (v) => gte(v, threshold));
    case "LIQUIDITY_BELOW":
      return numeric(obs.liquidity, (v) => lte(v, threshold));
    case "MARKET_RESOLVED":
      return { fires: obs.status === "RESOLVED", ...(obs.status ? { observedValue: obs.status } : {}) };
    case "MARKET_CLOSED":
      return { fires: obs.status === "CLOSED", ...(obs.status ? { observedValue: obs.status } : {}) };
    default:
      return { fires: false };
  }
}

function numeric(
  value: DecimalString | undefined,
  test: (v: DecimalString) => boolean,
): ConditionResult {
  if (value === undefined) return { fires: false };
  return { fires: test(value), observedValue: value };
}

/**
 * Cooldown check (README 16). An alert cannot fire again within its cooldown
 * window. lastTriggeredAt is persisted, so this holds across worker restarts.
 */
export function isInCooldown(alert: AlertDefinition, now: Date): boolean {
  if (!alert.lastTriggeredAt) return false;
  const elapsedMs = now.getTime() - alert.lastTriggeredAt.getTime();
  return elapsedMs < alert.cooldownSeconds * 1000;
}

export function enabledChannels(channels: AlertChannels): AlertChannel[] {
  const out: AlertChannel[] = [];
  if (channels.web) out.push("WEB");
  if (channels.discord) out.push("DISCORD");
  if (channels.telegram) out.push("TELEGRAM");
  return out;
}

/**
 * A stable dedupe key bucketed by the cooldown window. Two firings of the same
 * alert within one window collapse to one key, so a unique constraint on this
 * key makes recording idempotent across restarts and concurrent evaluators.
 */
export function dedupeKeyFor(alert: AlertDefinition, now: Date): string {
  const windowMs = Math.max(1, alert.cooldownSeconds) * 1000;
  const bucket = Math.floor(now.getTime() / windowMs);
  return `${alert.id}:${bucket}`;
}

/** Derive observation deltas from a live market event. */
export function observationFromEvent(event: LiveMarketEvent): MarketObservation {
  const base = {
    venue: event.venue,
    externalMarketId: event.externalMarketId,
    at: eventTime(event),
  } as MarketObservation;

  switch (event.type) {
    case "PRICE":
      return {
        ...base,
        ...(event.outcomeId ? { externalOutcomeId: event.outcomeId } : {}),
        price: event.price,
      };
    case "TRADE":
      return {
        ...base,
        ...(event.outcomeId ? { externalOutcomeId: event.outcomeId } : {}),
        price: event.price,
      };
    case "BOOK": {
      const bestBid = event.book.bids[0]?.price;
      const bestAsk = event.book.asks[0]?.price;
      const obs: MarketObservation = {
        ...base,
        ...(event.outcomeId ? { externalOutcomeId: event.outcomeId } : {}),
      };
      if (bestBid !== undefined) obs.bestBid = bestBid;
      if (bestAsk !== undefined) obs.bestAsk = bestAsk;
      if (bestBid !== undefined && bestAsk !== undefined) obs.spread = sub(bestAsk, bestBid);
      return obs;
    }
    case "STATUS":
      return { ...base, status: event.status };
    default:
      return base;
  }
}

function eventTime(event: LiveMarketEvent): string {
  if ("at" in event && typeof event.at === "string") return event.at;
  if (event.type === "BOOK") return event.book.meta.receivedAt;
  return new Date(0).toISOString();
}
