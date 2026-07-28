import type { Venue } from "@app/domain";
import type { AlertQuery, AlertStateStore, DeliveryRequest, Notifier } from "./ports";
import { marketKey, type AlertDefinition } from "./types";

/** In-memory AlertQuery over a fixed set of definitions. */
export function createInMemoryAlertQuery(alerts: AlertDefinition[]): AlertQuery {
  return {
    async findEnabledByMarket(venue: Venue, externalMarketId: string) {
      const key = marketKey(venue, externalMarketId);
      return alerts.filter((a) => a.isEnabled && marketKey(a.venue, a.externalMarketId) === key);
    },
    async listActiveMarkets() {
      const seen = new Map<string, { venue: Venue; externalMarketId: string }>();
      for (const a of alerts) {
        if (a.isEnabled) seen.set(marketKey(a.venue, a.externalMarketId), {
          venue: a.venue,
          externalMarketId: a.externalMarketId,
        });
      }
      return [...seen.values()];
    },
  };
}

/** In-memory AlertStateStore whose dedupe set survives new engine instances. */
export function createInMemoryAlertState(): AlertStateStore & { dedupeKeys: Set<string> } {
  const dedupeKeys = new Set<string>();
  let seq = 0;
  return {
    dedupeKeys,
    async recordTrigger(input) {
      if (dedupeKeys.has(input.dedupeKey)) return { inserted: false };
      dedupeKeys.add(input.dedupeKey);
      return { inserted: true, triggerId: `trig_${++seq}` };
    },
    async markTriggered() {
      /* no-op for in-memory; cooldown asserted via lastTriggeredAt on the def */
    },
  };
}

/** Notifier that records every delivery for assertions. */
export function createRecordingNotifier(): Notifier & { deliveries: DeliveryRequest[] } {
  const deliveries: DeliveryRequest[] = [];
  return {
    deliveries,
    async deliver(request) {
      deliveries.push(request);
    },
  };
}
