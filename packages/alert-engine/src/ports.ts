import type { Venue } from "@app/domain";
import type { AlertChannel, AlertDefinition } from "./types";

export interface AlertQuery {
  /** Enabled alerts for a given market (used to build the per-market index). */
  findEnabledByMarket(venue: Venue, externalMarketId: string): Promise<AlertDefinition[]>;
  /** All markets that currently have at least one enabled alert. */
  listActiveMarkets(): Promise<{ venue: Venue; externalMarketId: string; externalOutcomeId?: string }[]>;
}

export interface RecordTriggerInput {
  alertId: string;
  dedupeKey: string;
  observedValue?: string;
  triggeredAt: Date;
}

export interface AlertStateStore {
  /**
   * Record a trigger idempotently. Returns true only if newly inserted; false
   * if the dedupeKey already exists (duplicate across restart/concurrency).
   */
  recordTrigger(input: RecordTriggerInput): Promise<{ inserted: boolean; triggerId?: string }>;
  /** Persist lastTriggeredAt so cooldown survives restarts. */
  markTriggered(alertId: string, at: Date): Promise<void>;
}

export interface DeliveryRequest {
  alert: AlertDefinition;
  triggerId?: string;
  channels: AlertChannel[];
  title: string;
  body: string;
  observedValue?: string;
  triggeredAt: string;
}

export interface Notifier {
  deliver(request: DeliveryRequest): Promise<void>;
}
