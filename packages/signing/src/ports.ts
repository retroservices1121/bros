import type { LinkedVenueAccount, Venue, VenueAdapter } from "@app/domain";
import type { DraftRecord } from "./types";

export interface Clock {
  now(): Date;
}
export const systemClock: Clock = { now: () => new Date() };

export interface DraftStore {
  create(record: DraftRecord): Promise<void>;
  get(id: string): Promise<DraftRecord | null>;
  update(record: DraftRecord): Promise<void>;
}

export interface SecureTokenRecord {
  draftId: string;
  userId: string;
  source: string;
  sourceUserId?: string;
  expiresAt: Date;
  consumedAt: Date | null;
}

export interface SecureTokenStore {
  create(input: {
    tokenHash: string;
    draftId: string;
    userId: string;
    source: string;
    sourceUserId?: string;
    expiresAt: Date;
  }): Promise<void>;
  findByHash(tokenHash: string): Promise<SecureTokenRecord | null>;
  consume(tokenHash: string, at: Date): Promise<void>;
  /** Invalidate all outstanding tokens for a draft (on edit — README 12.2). */
  invalidateForDraft(draftId: string, at: Date): Promise<void>;
}

export interface IdempotencyRecord {
  requestHash: string;
  receiptJson: unknown;
}

export interface IdempotencyStore {
  get(userId: string, key: string): Promise<IdempotencyRecord | null>;
  put(input: { userId: string; key: string; requestHash: string; receiptJson: unknown }): Promise<void>;
}

export interface ReceiptStore {
  record(input: {
    userId: string;
    draftId: string;
    venue: Venue;
    externalOrderId: string;
    executionPrice?: string;
    receiptJson: unknown;
  }): Promise<void>;
}

export type RiskDecisionKind = "ALLOW" | "WARN" | "BLOCK";
export interface PreTradeValidator {
  validate(draft: DraftRecord): Promise<{ decision: RiskDecisionKind; reasons?: string[] }>;
}

export interface AuditSink {
  record(entry: { userId?: string; action: string; correlationId?: string; detail?: Record<string, unknown> }): Promise<void>;
}

export interface AccountResolver {
  get(userId: string, venueAccountId: string): Promise<LinkedVenueAccount | null>;
}

export interface LiveMarketPort {
  getPrice(venue: Venue, externalMarketId: string, outcomeId?: string): Promise<string | undefined>;
}

export interface OrderFlowConfig {
  pepper: string;
  appUrl: string;
  tokenTtlMs?: number;
  /** Absolute price move (probability) that forces re-review (default 0.03). */
  priceMoveThreshold?: string;
}

export interface OrderFlowDeps {
  drafts: DraftStore;
  tokens: SecureTokenStore;
  idempotency: IdempotencyStore;
  receipts: ReceiptStore;
  audit: AuditSink;
  accounts: AccountResolver;
  liveMarket: LiveMarketPort;
  /** Resolve the adapter for a venue (throws if unavailable). */
  adapters: (venue: Venue) => VenueAdapter;
  validator?: PreTradeValidator;
  clock?: Clock;
  generateToken?: () => string;
}
