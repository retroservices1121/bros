import {
  VenueError,
  type CancelOrderRequest,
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
  type Venue,
  type VenueAdapter,
  type VenueCapabilities,
  type VenueOrderReceipt,
  type VenueOrderStatus,
  type VerifiedSignedOrder,
} from "@app/domain";
import { MemoryTtlCache, ReconnectingStream, type SocketFactory, type TtlCache } from "@app/venue-core";
import { hasBuilderAttribution, type PolymarketConfig } from "./config";
import { globalFetch, httpGetJson, type FetchLike } from "./http";
import {
  clobBookSchema,
  dataPositionSchema,
  gammaMarketSchema,
  mapClobBook,
  mapDataPosition,
  mapGammaDetail,
  mapGammaSummary,
  mapPortfolio,
  sumEquity,
  type DataPosition,
} from "./mappers";
import { buildSubscribeFrame, parseMarketMessage } from "./market-stream";
import { createWsSocketFactory } from "./ws-factory";

export interface PolymarketAdapterDeps {
  fetch?: FetchLike;
  cache?: TtlCache;
  /** Clock for ISO meta timestamps (default real). */
  now?: () => Date;
  /** WebSocket socket factory (default: real `ws` at config.wsUrl). */
  socketFactory?: SocketFactory;
}

const TTL = {
  search: 15_000,
  market: 5_000,
  book: 1_000,
} as const;

const CAPABILITIES: VenueCapabilities = {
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

/**
 * Polymarket prediction-market adapter (Milestone 2: live market data).
 *
 * Market data is fetched LIVE from Gamma (catalog) and CLOB (order book) and
 * held only in a short-TTL in-process cache — never persisted to PostgreSQL
 * (README 3.2, 9). Trading (prepare/verify/submit) arrives in Milestones 5–6;
 * those methods intentionally reject until then. Builder attribution
 * (Builders Program fee earning) is carried in {@link PolymarketConfig.builder}
 * and will be attached to each order at preparation time.
 */
export class PolymarketAdapter implements VenueAdapter {
  readonly venue: Venue = "POLYMARKET";
  private readonly fetch: FetchLike;
  private readonly cache: TtlCache;
  private readonly now: () => Date;
  private readonly socketFactory: SocketFactory;
  private readonly dataApiUrl: string;

  constructor(
    private readonly config: PolymarketConfig,
    deps: PolymarketAdapterDeps = {},
  ) {
    this.fetch = deps.fetch ?? globalFetch;
    this.cache = deps.cache ?? new MemoryTtlCache();
    this.now = deps.now ?? (() => new Date());
    this.socketFactory = deps.socketFactory ?? createWsSocketFactory(config.wsUrl);
    this.dataApiUrl = config.dataApiUrl ?? "https://data-api.polymarket.com";
  }

  getCapabilities(): VenueCapabilities {
    return CAPABILITIES;
  }

  /** True when the platform will earn Builders Program fees on orders. */
  hasBuilderAttribution(): boolean {
    return hasBuilderAttribution(this.config);
  }

  async searchMarkets(
    query: MarketSearchQuery,
    context?: RequestContext,
  ): Promise<LiveMarketSummary[]> {
    const limit = clampLimit(query.limit);
    const key = `pm:search:${limit}:${query.status ?? ""}:${query.category ?? ""}`;
    const { value, meta } = await this.cache.getOrLoad(key, TTL.search, async () => {
      const url = this.gammaUrl(`/markets`, {
        limit: String(limit),
        active: query.status === "CLOSED" ? "false" : "true",
        closed: query.status === "CLOSED" ? "true" : "false",
      });
      const payload = await httpGetJson(this.fetch, url, {
        endpointClass: "gamma.markets",
        ...(this.config.requestTimeoutMs ? { timeoutMs: this.config.requestTimeoutMs } : {}),
        ...(context?.signal ? {} : {}),
      });
      const nowIso = this.now().toISOString();
      return this.extractMarketArray(payload).map((m) => mapGammaSummary(m, nowIso));
    });

    let results = value.map((s) => this.restamp(s, meta.ageMs));
    const q = query.query?.trim().toLowerCase();
    if (q) results = results.filter((m) => m.title.toLowerCase().includes(q));
    if (query.category) results = results.filter((m) => m.category === query.category);
    return results;
  }

  async getMarket(externalMarketId: string, context?: RequestContext): Promise<LiveMarketDetail> {
    const key = `pm:market:${externalMarketId}`;
    const { value, meta } = await this.cache.getOrLoad(key, TTL.market, async () => {
      const url = `${trimSlash(this.config.gammaUrl)}/markets/${encodeURIComponent(externalMarketId)}`;
      const payload = await httpGetJson(this.fetch, url, {
        endpointClass: "gamma.market",
        ...(this.config.requestTimeoutMs ? { timeoutMs: this.config.requestTimeoutMs } : {}),
      });
      const raw = Array.isArray(payload) ? payload[0] : payload;
      const parsed = gammaMarketSchema.safeParse(raw);
      if (!parsed.success) {
        throw new VenueError("MARKET_NOT_FOUND", "Market not found", {
          venue: "POLYMARKET",
          detail: { externalMarketId },
        });
      }
      void context;
      return mapGammaDetail(parsed.data, this.now().toISOString());
    });
    return this.restamp(value, meta.ageMs);
  }

  async getOrderBook(
    externalMarketId: string,
    outcomeId?: string,
    context?: RequestContext,
  ): Promise<LiveOrderBook> {
    const tokenId = outcomeId ?? (await this.firstOutcomeId(externalMarketId, context));
    const key = `pm:book:${tokenId}`;
    const { value, meta } = await this.cache.getOrLoad(key, TTL.book, async () => {
      const url = this.clobUrl(`/book`, { token_id: tokenId });
      const payload = await httpGetJson(this.fetch, url, {
        endpointClass: "clob.book",
        ...(this.config.requestTimeoutMs ? { timeoutMs: this.config.requestTimeoutMs } : {}),
      });
      const parsed = clobBookSchema.safeParse(payload);
      if (!parsed.success) {
        throw new VenueError("MARKET_NOT_FOUND", "Order book unavailable", {
          venue: "POLYMARKET",
          detail: { externalMarketId, outcomeId: tokenId },
        });
      }
      return mapClobBook(parsed.data, this.now().toISOString(), externalMarketId, tokenId);
    });
    return this.restamp(value, meta.ageMs);
  }

  async getPortfolio(
    account: LinkedVenueAccount,
    _context?: RequestContext,
  ): Promise<LivePortfolio> {
    const address = account.walletAddress ?? account.publicAccountIdentifier;
    if (!address) {
      throw new VenueError("UNSUPPORTED_OPERATION", "No wallet address for account", {
        venue: "POLYMARKET",
      });
    }
    const key = `pm:positions:${address.toLowerCase()}`;
    const { value, meta } = await this.cache.getOrLoad(key, TTL.market, async () => {
      const url = `${trimSlash(this.dataApiUrl)}/positions?user=${encodeURIComponent(address)}`;
      const payload = await httpGetJson(this.fetch, url, {
        endpointClass: "data.positions",
        ...(this.config.requestTimeoutMs ? { timeoutMs: this.config.requestTimeoutMs } : {}),
      });
      const rawList: DataPosition[] = Array.isArray(payload)
        ? payload
            .map((p) => dataPositionSchema.safeParse(p))
            .filter((r): r is { success: true; data: DataPosition } => r.success)
            .map((r) => r.data)
        : [];
      const positions = rawList
        .map((p) => mapDataPosition(p))
        .filter((p): p is NonNullable<typeof p> => p !== null);
      return mapPortfolio(positions, address, sumEquity(rawList), this.now().toISOString());
    });
    return this.restamp(value, meta.ageMs);
  }

  async prepareOrder(
    _account: LinkedVenueAccount,
    _intent: UnifiedOrderIntent,
    _context?: RequestContext,
  ): Promise<PreparedOrder> {
    // Order preparation (with Builders Program attribution attached) lands in
    // Milestones 5–6 and stays behind FEATURE_POLYMARKET_TRADING.
    throw new VenueError("UNSUPPORTED_OPERATION", "Polymarket trading is not enabled yet", {
      venue: "POLYMARKET",
      detail: { builderAttribution: this.hasBuilderAttribution() },
    });
  }

  async verifySignedOrder(
    _preparedOrder: PreparedOrder,
    _signedPayload: unknown,
  ): Promise<VerifiedSignedOrder> {
    throw new VenueError("UNSUPPORTED_OPERATION", "Polymarket trading is not enabled yet", {
      venue: "POLYMARKET",
    });
  }

  async submitSignedOrder(
    _account: LinkedVenueAccount,
    _order: VerifiedSignedOrder,
    _context?: RequestContext,
  ): Promise<VenueOrderReceipt> {
    throw new VenueError("UNSUPPORTED_OPERATION", "Polymarket trading is not enabled yet", {
      venue: "POLYMARKET",
    });
  }

  async cancelOrder(
    _account: LinkedVenueAccount,
    _request: CancelOrderRequest,
    _signedPayload?: unknown,
  ): Promise<VenueOrderReceipt> {
    throw new VenueError("UNSUPPORTED_OPERATION", "Polymarket trading is not enabled yet", {
      venue: "POLYMARKET",
    });
  }

  async getOrderStatus(
    _account: LinkedVenueAccount,
    _externalOrderId: string,
  ): Promise<VenueOrderStatus> {
    throw new VenueError("UNSUPPORTED_OPERATION", "Polymarket trading is not enabled yet", {
      venue: "POLYMARKET",
    });
  }

  async streamPublicMarket(
    subscriptions: MarketSubscription[],
    onEvent: (event: LiveMarketEvent) => Promise<void>,
  ): Promise<Unsubscribe> {
    const assetIds = subscriptions
      .map((s) => s.outcomeId)
      .filter((id): id is string => Boolean(id));

    const stream = new ReconnectingStream({
      connect: this.socketFactory,
      resubscribe: (send) => {
        if (assetIds.length > 0) send(buildSubscribeFrame(assetIds));
      },
      onMessage: (data) => {
        const events = parseMarketMessage(data, this.now().toISOString());
        for (const event of events) void onEvent(event);
      },
      heartbeatMs: 10_000,
      heartbeatFrame: "PING",
    });
    stream.start();

    return async () => {
      stream.stop();
    };
  }

  // --- helpers ---

  private async firstOutcomeId(marketId: string, context?: RequestContext): Promise<string> {
    const market = await this.getMarket(marketId, context);
    const first = market.outcomes[0];
    if (!first) {
      throw new VenueError("MARKET_NOT_FOUND", "Market has no outcomes", {
        venue: "POLYMARKET",
        detail: { marketId },
      });
    }
    return first.outcomeId;
  }

  private extractMarketArray(payload: unknown): ReturnType<typeof gammaMarketSchema.parse>[] {
    const rawList = Array.isArray(payload)
      ? payload
      : payload && typeof payload === "object" && Array.isArray((payload as { data?: unknown }).data)
        ? ((payload as { data: unknown[] }).data)
        : [];
    const out: ReturnType<typeof gammaMarketSchema.parse>[] = [];
    for (const raw of rawList) {
      const parsed = gammaMarketSchema.safeParse(raw);
      if (parsed.success) out.push(parsed.data);
    }
    return out;
  }

  private restamp<T extends { meta: { cacheAgeMs: number; receivedAt: string } }>(
    value: T,
    ageMs: number,
  ): T {
    return { ...value, meta: { ...value.meta, cacheAgeMs: ageMs, receivedAt: this.now().toISOString() } };
  }

  private gammaUrl(path: string, params: Record<string, string>): string {
    return withQuery(`${trimSlash(this.config.gammaUrl)}${path}`, params);
  }

  private clobUrl(path: string, params: Record<string, string>): string {
    return withQuery(`${trimSlash(this.config.clobUrl)}${path}`, params);
  }
}

function clampLimit(limit?: number): number {
  if (!limit || limit < 1) return 20;
  return Math.min(limit, 100);
}

function trimSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function withQuery(base: string, params: Record<string, string>): string {
  const search = new URLSearchParams(params).toString();
  return search ? `${base}?${search}` : base;
}
