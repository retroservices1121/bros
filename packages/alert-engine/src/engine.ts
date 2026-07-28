import type { LiveMarketEvent } from "@app/domain";
import {
  dedupeKeyFor,
  enabledChannels,
  evaluateCondition,
  isInCooldown,
  observationFromEvent,
} from "./evaluate";
import type { AlertQuery, AlertStateStore, Notifier } from "./ports";
import { THRESHOLD_ALERT_TYPES, type AlertDefinition, type MarketObservation } from "./types";

export interface AlertEngineDeps {
  query: AlertQuery;
  state: AlertStateStore;
  notifier: Notifier;
  now?: () => Date;
}

export interface ProcessResult {
  evaluated: number;
  fired: number;
  deduped: number;
}

/**
 * Deterministic alert engine (README 16, 17 — no AI). Evaluates live
 * observations against active alerts, enforces cooldowns, deduplicates firings
 * (idempotent across restarts), and dispatches deliveries per channel.
 */
export class AlertEngine {
  private readonly now: () => Date;

  constructor(private readonly deps: AlertEngineDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  async processEvent(event: LiveMarketEvent): Promise<ProcessResult> {
    return this.processObservation(observationFromEvent(event));
  }

  async processObservation(obs: MarketObservation): Promise<ProcessResult> {
    const now = this.now();
    const alerts = await this.deps.query.findEnabledByMarket(obs.venue, obs.externalMarketId);
    const result: ProcessResult = { evaluated: 0, fired: 0, deduped: 0 };

    for (const alert of alerts) {
      if (!matchesOutcome(alert, obs)) continue;
      result.evaluated += 1;

      if (isInCooldown(alert, now)) continue;

      const { fires, observedValue } = evaluateCondition(alert.type, alert.threshold, obs);
      if (!fires) continue;

      const dedupeKey = dedupeKeyFor(alert, now);
      const recorded = await this.deps.state.recordTrigger({
        alertId: alert.id,
        dedupeKey,
        ...(observedValue !== undefined ? { observedValue: String(observedValue) } : {}),
        triggeredAt: now,
      });
      if (!recorded.inserted) {
        result.deduped += 1;
        continue;
      }

      await this.deps.state.markTriggered(alert.id, now);
      // Reflect the new cooldown locally in case the same batch re-observes.
      alert.lastTriggeredAt = now;

      await this.deps.notifier.deliver({
        alert,
        ...(recorded.triggerId ? { triggerId: recorded.triggerId } : {}),
        channels: enabledChannels(alert.channels),
        title: alertTitle(alert),
        body: alertBody(alert, observedValue),
        ...(observedValue !== undefined ? { observedValue: String(observedValue) } : {}),
        triggeredAt: now.toISOString(),
      });
      result.fired += 1;
    }

    return result;
  }
}

function matchesOutcome(alert: AlertDefinition, obs: MarketObservation): boolean {
  // A market-level alert (no outcome) matches any outcome observation.
  if (!alert.externalOutcomeId) return true;
  if (!obs.externalOutcomeId) return true;
  return alert.externalOutcomeId === obs.externalOutcomeId;
}

function alertTitle(alert: AlertDefinition): string {
  return alert.marketTitle ?? `Alert on ${alert.externalMarketId}`;
}

function alertBody(alert: AlertDefinition, observedValue?: string): string {
  const readable = HUMAN_TYPE[alert.type];
  if (THRESHOLD_ALERT_TYPES.has(alert.type)) {
    return `${readable} ${alert.threshold}${observedValue ? ` (now ${observedValue})` : ""}`;
  }
  return readable;
}

const HUMAN_TYPE: Record<AlertDefinition["type"], string> = {
  PRICE_ABOVE: "Price at or above",
  PRICE_BELOW: "Price at or below",
  SPREAD_ABOVE: "Spread at or above",
  SPREAD_BELOW: "Spread at or below",
  VOLUME_ABOVE: "Volume at or above",
  VOLUME_BELOW: "Volume at or below",
  LIQUIDITY_ABOVE: "Liquidity at or above",
  LIQUIDITY_BELOW: "Liquidity at or below",
  MARKET_RESOLVED: "Market resolved",
  MARKET_CLOSED: "Market closed",
};
