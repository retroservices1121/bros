import {
  VenueError,
  add,
  max as decMax,
  roundTo,
  sub,
  type CancelOrderRequest,
  type EphemeralVenueAuth,
  type LinkedVenueAccount,
  type LiveMarketDetail,
  type LiveMarketEvent,
  type LiveMarketSummary,
  type LiveOrderBook,
  type LivePortfolio,
  type MarketSearchQuery,
  type MarketSubscription,
  type PreparedOrder,
  type RequestContext,
  type UnifiedOrderIntent,
  type Unsubscribe,
  type UserVenueEvent,
  type Venue,
  type VenueAdapter,
  type VenueCapabilities,
  type VenueOrderReceipt,
  type VenueOrderStatus,
  type VerifiedSignedOrder,
} from "@app/domain";

export interface MockAdapterOptions {
  venue?: Venue;
  capabilities?: Partial<VenueCapabilities>;
  /** Fixed clock for deterministic tests. */
  now?: () => Date;
}

const DEFAULT_CAPABILITIES: VenueCapabilities = {
  marketDiscovery: true,
  portfolioRead: true,
  orderBook: true,
  limitOrders: true,
  marketOrders: true,
  cancelOrders: true,
  walletSignatureRequired: true,
  delegatedSessionSupported: false,
  perpetuals: false,
  leverage: false,
  takeProfit: false,
  stopLoss: false,
  challengeRules: false,
};

interface MockMarket {
  externalMarketId: string;
  title: string;
  category: string;
  outcomes: { outcomeId: string; label: string; price: string }[];
}

const MOCK_MARKETS: MockMarket[] = [
  {
    externalMarketId: "mock-election-2028",
    title: "Will Candidate A win the 2028 election?",
    category: "politics",
    outcomes: [
      { outcomeId: "yes", label: "Yes", price: "0.52" },
      { outcomeId: "no", label: "No", price: "0.48" },
    ],
  },
  {
    externalMarketId: "mock-btc-100k",
    title: "Will BTC close above $100k this year?",
    category: "crypto",
    outcomes: [
      { outcomeId: "yes", label: "Yes", price: "0.63" },
      { outcomeId: "no", label: "No", price: "0.37" },
    ],
  },
  {
    externalMarketId: "mock-superbowl",
    title: "Will Team X win the Super Bowl?",
    category: "sports",
    outcomes: [
      { outcomeId: "yes", label: "Yes", price: "0.21" },
      { outcomeId: "no", label: "No", price: "0.79" },
    ],
  },
];

/**
 * Deterministic, non-networked mock adapter used for tests, local development,
 * and the pre-live vertical slice (README 27, 33). It performs NO custody and
 * signs NOTHING with a server key — it only verifies presence of a client
 * signature stub.
 */
export class MockVenueAdapter implements VenueAdapter {
  readonly venue: Venue;
  private readonly capabilities: VenueCapabilities;
  private readonly now: () => Date;

  constructor(options: MockAdapterOptions = {}) {
    this.venue = options.venue ?? "POLYMARKET";
    this.capabilities = { ...DEFAULT_CAPABILITIES, ...options.capabilities };
    this.now = options.now ?? (() => new Date());
  }

  getCapabilities(): VenueCapabilities {
    return this.capabilities;
  }

  async searchMarkets(
    query: MarketSearchQuery,
    _context?: RequestContext,
  ): Promise<LiveMarketSummary[]> {
    const q = query.query?.toLowerCase();
    return MOCK_MARKETS.filter((market) => {
      if (query.category && market.category !== query.category) return false;
      if (q && !market.title.toLowerCase().includes(q)) return false;
      return true;
    }).map((market) => this.toSummary(market));
  }

  async getMarket(externalMarketId: string, _context?: RequestContext): Promise<LiveMarketDetail> {
    const market = this.requireMarket(externalMarketId);
    const summary = this.toSummary(market);
    const yes = market.outcomes[0];
    return {
      ...summary,
      rules: "Mock resolution rules for local development.",
      resolutionSource: "mock://resolution",
      bestBid: yes ? subtractCents(yes.price, "0.01") : undefined,
      bestAsk: yes ? addCents(yes.price, "0.01") : undefined,
      spread: "0.02",
    };
  }

  async getOrderBook(
    externalMarketId: string,
    outcomeId?: string,
    _context?: RequestContext,
  ): Promise<LiveOrderBook> {
    const market = this.requireMarket(externalMarketId);
    const outcome = outcomeId
      ? market.outcomes.find((o) => o.outcomeId === outcomeId)
      : market.outcomes[0];
    if (!outcome) {
      throw new VenueError("MARKET_NOT_FOUND", "Outcome not found", {
        venue: this.venue,
        detail: { externalMarketId, outcomeId },
      });
    }
    return {
      venue: this.venue,
      externalMarketId,
      outcomeId: outcome.outcomeId,
      bids: [
        { price: subtractCents(outcome.price, "0.01"), size: "1200" },
        { price: subtractCents(outcome.price, "0.02"), size: "3400" },
      ],
      asks: [
        { price: addCents(outcome.price, "0.01"), size: "900" },
        { price: addCents(outcome.price, "0.02"), size: "2600" },
      ],
      meta: this.meta(),
    };
  }

  async getPortfolio(
    account: LinkedVenueAccount,
    _context?: RequestContext,
  ): Promise<LivePortfolio> {
    return {
      venue: this.venue,
      accountRef: account.publicAccountIdentifier,
      equity: "1000",
      balances: [{ asset: "USDC", available: "1000", total: "1000" }],
      positions: [],
      openOrders: [],
      meta: this.meta(),
    };
  }

  async prepareOrder(
    _account: LinkedVenueAccount,
    intent: UnifiedOrderIntent,
    _context?: RequestContext,
  ): Promise<PreparedOrder> {
    this.requireMarket(intent.externalMarketId);
    const expiresAt = new Date(this.now().getTime() + 5 * 60 * 1000).toISOString();
    const fingerprint = fingerprintIntent(intent);
    return {
      intentId: intent.id,
      venue: this.venue,
      signingPayload: {
        kind: "MOCK_EIP712",
        fingerprint,
        market: intent.externalMarketId,
        side: intent.side,
        amount: intent.amount,
      },
      orderFingerprint: fingerprint,
      expiresAt,
      reviewSummary: {
        market: intent.externalMarketId,
        side: intent.side,
        amount: intent.amount,
        orderType: intent.orderType,
      },
    };
  }

  async verifySignedOrder(
    preparedOrder: PreparedOrder,
    signedPayload: unknown,
  ): Promise<VerifiedSignedOrder> {
    const payload = signedPayload as { signature?: string; signerAddress?: string; chainId?: number };
    if (!payload || typeof payload.signature !== "string" || payload.signature.length === 0) {
      throw new VenueError("INVALID_SIGNATURE", "Missing signature", { venue: this.venue });
    }
    return {
      intentId: preparedOrder.intentId,
      venue: this.venue,
      signerAddress: payload.signerAddress ?? "0xmockSigner",
      chainId: payload.chainId ?? 137,
      signedPayload,
      orderFingerprint: preparedOrder.orderFingerprint,
      verifiedAt: this.now().toISOString(),
    };
  }

  async submitSignedOrder(
    _account: LinkedVenueAccount,
    order: VerifiedSignedOrder,
    _context?: RequestContext,
  ): Promise<VenueOrderReceipt> {
    return {
      venue: this.venue,
      externalOrderId: `mock-order-${order.orderFingerprint.slice(0, 12)}`,
      status: "ACCEPTED",
      executionPrice: "0.52",
      filledSize: "0",
      fee: "0",
      submittedAt: this.now().toISOString(),
      raw: { mock: true, fingerprint: order.orderFingerprint },
    };
  }

  async cancelOrder(
    _account: LinkedVenueAccount,
    request: CancelOrderRequest,
    _signedPayload?: unknown,
  ): Promise<VenueOrderReceipt> {
    return {
      venue: this.venue,
      externalOrderId: request.externalOrderId,
      status: "CANCELLED",
      submittedAt: this.now().toISOString(),
      raw: { mock: true },
    };
  }

  async getOrderStatus(
    _account: LinkedVenueAccount,
    externalOrderId: string,
  ): Promise<VenueOrderStatus> {
    return {
      venue: this.venue,
      externalOrderId,
      status: "OPEN",
      filledSize: "0",
      remainingSize: "0",
      updatedAt: this.now().toISOString(),
    };
  }

  async streamPublicMarket(
    subscriptions: MarketSubscription[],
    onEvent: (event: LiveMarketEvent) => Promise<void>,
  ): Promise<Unsubscribe> {
    // Emit one deterministic price event per subscription, then idle.
    for (const sub of subscriptions) {
      const market = MOCK_MARKETS.find((m) => m.externalMarketId === sub.externalMarketId);
      const outcome = market?.outcomes[0];
      if (outcome) {
        await onEvent({
          type: "PRICE",
          venue: this.venue,
          externalMarketId: sub.externalMarketId,
          outcomeId: outcome.outcomeId,
          price: outcome.price,
          at: this.now().toISOString(),
        });
      }
    }
    return async () => {
      /* no-op unsubscribe */
    };
  }

  async streamUserAccount(
    _account: LinkedVenueAccount,
    _auth: EphemeralVenueAuth,
    _onEvent: (event: UserVenueEvent) => Promise<void>,
  ): Promise<Unsubscribe> {
    return async () => {
      /* no-op unsubscribe */
    };
  }

  private requireMarket(externalMarketId: string): MockMarket {
    const market = MOCK_MARKETS.find((m) => m.externalMarketId === externalMarketId);
    if (!market) {
      throw new VenueError("MARKET_NOT_FOUND", `Unknown market ${externalMarketId}`, {
        venue: this.venue,
        detail: { externalMarketId },
      });
    }
    return market;
  }

  private toSummary(market: MockMarket): LiveMarketSummary {
    return {
      venue: this.venue,
      externalMarketId: market.externalMarketId,
      instrumentType: market.outcomes.length > 2 ? "PREDICTION_MULTI_OUTCOME" : "PREDICTION_BINARY",
      title: market.title,
      category: market.category,
      status: "OPEN",
      outcomes: market.outcomes.map((o) => ({
        outcomeId: o.outcomeId,
        label: o.label,
        price: o.price,
      })),
      volume: "50000",
      liquidity: "12000",
      canonicalUrl: `mock://market/${market.externalMarketId}`,
      meta: this.meta(),
    };
  }

  private meta() {
    const at = this.now().toISOString();
    return {
      sourceVenue: this.venue,
      sourceTimestamp: at,
      receivedAt: at,
      cacheAgeMs: 0,
    };
  }
}

/** Stable, non-cryptographic fingerprint of the order fields under review. */
export function fingerprintIntent(intent: UnifiedOrderIntent): string {
  const canonical = [
    intent.venue,
    intent.externalMarketId,
    intent.externalOutcomeId ?? "",
    intent.side,
    intent.orderType,
    intent.amountType,
    intent.amount,
    intent.limitPrice ?? "",
    intent.leverage ?? "",
    intent.idempotencyKey,
  ].join("|");
  let hash = 0;
  for (let i = 0; i < canonical.length; i++) {
    hash = (Math.imul(31, hash) + canonical.charCodeAt(i)) | 0;
  }
  return `fp_${(hash >>> 0).toString(16).padStart(8, "0")}_${canonical.length}`;
}

function addCents(price: string, cents: string): string {
  return roundTo(add(price, cents), 2);
}

function subtractCents(price: string, cents: string): string {
  return roundTo(decMax("0", sub(price, cents)), 2);
}
