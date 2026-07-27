import type { Venue } from "./instruments";
import type { UnifiedOrderIntent } from "./order";
import type {
  LiveMarketDetail,
  LiveMarketEvent,
  LiveMarketSummary,
  LiveOrderBook,
  MarketSearchQuery,
  MarketSubscription,
  Unsubscribe,
} from "./market";
import type { LivePortfolio } from "./portfolio";

/** README 8.5 — Capability declaration. UI derives controls from these. */
export interface VenueCapabilities {
  marketDiscovery: boolean;
  portfolioRead: boolean;
  orderBook: boolean;
  limitOrders: boolean;
  marketOrders: boolean;
  cancelOrders: boolean;
  walletSignatureRequired: boolean;
  delegatedSessionSupported: boolean;
  perpetuals: boolean;
  leverage: boolean;
  takeProfit: boolean;
  stopLoss: boolean;
  challengeRules: boolean;
}

/** Per-request context threaded through adapter calls. */
export interface RequestContext {
  correlationId?: string;
  userId?: string;
  /** Abort signal for cancellable network calls. */
  signal?: AbortSignal;
}

/**
 * Non-secret linked venue account (README 10.5). Contains NO private keys,
 * seed phrases, or wallet-export material.
 */
export interface LinkedVenueAccount {
  id: string;
  userId: string;
  venue: Venue;
  displayName: string;
  publicAccountIdentifier: string;
  walletAddress?: string;
  externalAccountId?: string;
  connectionStatus: "CONNECTED" | "DISCONNECTED" | "PENDING" | "ERROR";
}

/**
 * Ephemeral, in-memory-only venue auth material for user streams.
 * NEVER persisted (README 11).
 */
export interface EphemeralVenueAuth {
  readonly kind: "CLIENT_ONLY" | "EPHEMERAL_SERVER_MEMORY";
  /** Opaque, short-lived material. Redacted from all logs. */
  readonly material: Record<string, string>;
  readonly expiresAt: string;
}

/** Result of preparing an order for signing (README 8.4). */
export interface PreparedOrder {
  intentId: string;
  venue: Venue;
  /** EIP-712 typed data or transaction payload the wallet must sign. */
  signingPayload: unknown;
  /** A hash of the exact order fields under review, for tamper-checking. */
  orderFingerprint: string;
  expiresAt: string;
  /** Human-facing summary values captured for the review screen. */
  reviewSummary: Record<string, string>;
}

export interface VerifiedSignedOrder {
  intentId: string;
  venue: Venue;
  signerAddress: string;
  chainId: number;
  signedPayload: unknown;
  orderFingerprint: string;
  verifiedAt: string;
}

export interface VenueOrderReceipt {
  venue: Venue;
  externalOrderId: string;
  status: "ACCEPTED" | "PARTIALLY_FILLED" | "FILLED" | "REJECTED" | "CANCELLED";
  /** Immutable historical execution value — NOT a live/current price. */
  executionPrice?: string;
  filledSize?: string;
  fee?: string;
  submittedAt: string;
  raw: unknown;
}

export interface VenueOrderStatus {
  venue: Venue;
  externalOrderId: string;
  status: "OPEN" | "PARTIALLY_FILLED" | "FILLED" | "REJECTED" | "CANCELLED" | "EXPIRED";
  filledSize: string;
  remainingSize: string;
  updatedAt: string;
}

export interface CancelOrderRequest {
  externalMarketId: string;
  externalOrderId: string;
}

export type UserVenueEvent =
  | { type: "ORDER_UPDATE"; status: VenueOrderStatus }
  | { type: "FILL"; receipt: VenueOrderReceipt }
  | { type: "BALANCE"; asset: string; available: string; total: string; at: string };

/** README 8.4 — The venue adapter contract. */
export interface VenueAdapter {
  readonly venue: Venue;

  getCapabilities(): VenueCapabilities;

  searchMarkets(
    query: MarketSearchQuery,
    context?: RequestContext,
  ): Promise<LiveMarketSummary[]>;

  getMarket(
    externalMarketId: string,
    context?: RequestContext,
  ): Promise<LiveMarketDetail>;

  getOrderBook(
    externalMarketId: string,
    outcomeId?: string,
    context?: RequestContext,
  ): Promise<LiveOrderBook>;

  getPortfolio(
    account: LinkedVenueAccount,
    context?: RequestContext,
  ): Promise<LivePortfolio>;

  prepareOrder(
    account: LinkedVenueAccount,
    intent: UnifiedOrderIntent,
    context?: RequestContext,
  ): Promise<PreparedOrder>;

  verifySignedOrder(
    preparedOrder: PreparedOrder,
    signedPayload: unknown,
  ): Promise<VerifiedSignedOrder>;

  submitSignedOrder(
    account: LinkedVenueAccount,
    order: VerifiedSignedOrder,
    context?: RequestContext,
  ): Promise<VenueOrderReceipt>;

  cancelOrder?(
    account: LinkedVenueAccount,
    request: CancelOrderRequest,
    signedPayload?: unknown,
  ): Promise<VenueOrderReceipt>;

  getOrderStatus(
    account: LinkedVenueAccount,
    externalOrderId: string,
  ): Promise<VenueOrderStatus>;

  streamPublicMarket?(
    subscriptions: MarketSubscription[],
    onEvent: (event: LiveMarketEvent) => Promise<void>,
  ): Promise<Unsubscribe>;

  streamUserAccount?(
    account: LinkedVenueAccount,
    auth: EphemeralVenueAuth,
    onEvent: (event: UserVenueEvent) => Promise<void>,
  ): Promise<Unsubscribe>;
}
