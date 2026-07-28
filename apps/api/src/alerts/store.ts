import type { AlertType } from "@app/alert-engine";
import type { Venue } from "@app/domain";

export interface AlertChannelsInput {
  web: boolean;
  discord: boolean;
  telegram: boolean;
}

export interface AlertCreateInput {
  venue: Venue;
  externalMarketId: string;
  externalOutcomeId?: string;
  type: AlertType;
  threshold: string;
  cooldownSeconds?: number;
  channels: AlertChannelsInput;
  marketTitle: string;
  isEnabled?: boolean;
}

export interface AlertUpdateInput {
  threshold?: string;
  cooldownSeconds?: number;
  isEnabled?: boolean;
  channels?: AlertChannelsInput;
}

export interface AlertView {
  id: string;
  venue: Venue;
  externalMarketId: string;
  externalOutcomeId?: string;
  type: AlertType;
  threshold: string;
  cooldownSeconds: number;
  isEnabled: boolean;
  channels: AlertChannelsInput;
  marketTitle?: string;
  lastTriggeredAt?: string;
  createdAt: string;
}

export interface AlertStore {
  list(userId: string): Promise<AlertView[]>;
  get(userId: string, id: string): Promise<AlertView | null>;
  create(userId: string, input: AlertCreateInput): Promise<AlertView>;
  update(userId: string, id: string, patch: AlertUpdateInput): Promise<AlertView | null>;
  delete(userId: string, id: string): Promise<boolean>;
}

/** Comparison operator derived from the alert type (persisted for auditing). */
export function operatorForType(type: AlertType): "GTE" | "LTE" | "EQ" {
  if (type.endsWith("_ABOVE")) return "GTE";
  if (type.endsWith("_BELOW")) return "LTE";
  return "EQ";
}
