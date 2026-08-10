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
import { createHash, randomBytes } from "node:crypto";
import { verifyTypedData, type Hex } from "viem";
import { MemoryTtlCache, ReconnectingStream, type SocketFactory, type TtlCache } from "@app/venue-core";
import { div, isValidDecimalString, sub, type DecimalString } from "@app/domain";
import { hasBuilderAttribution, type PolymarketConfig } from "./config";
import { globalFetch, httpGetJson, type FetchLike } from "./http";
import { buildL2Headers, type ClobApiCredentials } from "./l2-auth";
import {
  buildOrder,
  orderMessage,
  orderTypedData,
  toBuilderBytes32,
  type PolymarketOrder,
} from "./order-builder";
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
  /** Fetch used for authenticated trading POSTs (defaults to `fetch`). */
  tradeFetch?: FetchLike;
  cache?: TtlCache;
  /** Clock for ISO meta timestamps (default real). */
  now?: () => Date;
  /** WebSocket socket factory (default: real `ws` at config.wsUrl). */
  socketFactory?: SocketFactory;
  /** Random uint256 salt generator (injectable for deterministic tests). */
  saltFn?: () => string;
  /** Resolve ephemeral CLOB L2 credentials for a linked account (README 11). */
  clobCredentials?: (account: LinkedVenueAccount) => ClobApiCredentials | undefined;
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
  private readonly tradeFetch: FetchLike;
  private readonly saltFn: () => string;
  private readonly clobCredentials?: (account: LinkedVenueAccount) => ClobApiCredentials | undefined;

  constructor(
    private readonly config: PolymarketConfig,
    deps: PolymarketAdapterDeps = {},
  ) {
    this.fetch = deps.fetch ?? globalFetch;
    this.tradeFetch = deps.tradeFetch ?? deps.fetch ?? globalFetch;
    this.cache = deps.cache ?? new MemoryTtlCache();
    this.now = deps.now ?? (() => new Date());
    this.socketFactory = deps.socketFactory ?? createWsSocketFactory(config.wsUrl);
    this.dataApiUrl = config.dataApiUrl ?? "https://data-api.polymarket.com";
    this.saltFn = deps.saltFn ?? (() => defaultSalt());
    if (deps.clobCredentials) this.clobCredentials = deps.clobCredentials;
  }

  private assertTradingEnabled(): void {
    if (!this.config.tradingEnabled) {
      throw new VenueError("UNSUPPORTED_OPERATION", "Polymarket trading is not enabled", {
        venue: "POLYMARKET",
        detail: { builderAttribution: this.hasBuilderAttribution() },
      });
    }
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
        // Unordered, Gamma returns markets in id order, which yields long
        // contiguous runs from a single event — 100 markets came back as only
        // 4 distinct races. Ordering by volume surfaces significant markets
        // and far more variety. Note the field is `volumeNum`: `volume` and
        // `volume24hr` are accepted but do not actually sort.
        order: "volumeNum",
        ascending: "false",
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

  /**
   * Build a CLOB order with Builders Program attribution embedded, and return
   * the EIP-712 typed data for the browser wallet to sign. The `builder` field
   * is set here (before signing) so attribution is serialized on-chain.
   */
  async prepareOrder(
    account: LinkedVenueAccount,
    intent: UnifiedOrderIntent,
    _context?: RequestContext,
  ): Promise<PreparedOrder> {
    this.assertTradingEnabled();
    const signer = account.walletAddress ?? account.publicAccountIdentifier;
    if (!signer) {
      throw new VenueError("ORDER_REJECTED", "Account has no wallet address", { venue: "POLYMARKET" });
    }
    if (!intent.externalOutcomeId) {
      throw new VenueError("ORDER_REJECTED", "Missing outcome token id", { venue: "POLYMARKET" });
    }
    if (intent.side !== "BUY" && intent.side !== "SELL") {
      throw new VenueError("UNSUPPORTED_OPERATION", "Prediction orders are BUY/SELL only", {
        venue: "POLYMARKET",
      });
    }
    const price = intent.limitPrice;
    if (!price) {
      throw new VenueError("ORDER_REJECTED", "A limit price is required", { venue: "POLYMARKET" });
    }
    const size: DecimalString =
      intent.amountType === "SHARES" ? intent.amount : div(intent.amount, price);

    const order = buildOrder({
      tokenId: intent.externalOutcomeId,
      side: intent.side,
      price,
      size,
      signer,
      ...(this.config.builder?.builderCode ? { builderCode: this.config.builder.builderCode } : {}),
      timestampSeconds: Math.floor(this.now().getTime() / 1000),
      salt: this.saltFn(),
    });
    const typed = orderTypedData(order);
    const expiresAt = new Date(this.now().getTime() + 5 * 60 * 1000).toISOString();

    return {
      intentId: intent.id,
      venue: "POLYMARKET",
      signingPayload: { typedData: typed, order },
      orderFingerprint: fingerprintOrder(order),
      expiresAt,
      reviewSummary: {
        market: intent.externalMarketId,
        side: intent.side,
        price,
        size,
        builderAttributed: String(this.hasBuilderAttribution()),
      },
    };
  }

  /**
   * Verify the wallet signature over the EXACT prepared order and confirm the
   * builder attribution field was not stripped/altered (fee protection).
   */
  async verifySignedOrder(
    preparedOrder: PreparedOrder,
    signedPayload: unknown,
  ): Promise<VerifiedSignedOrder> {
    this.assertTradingEnabled();
    const payload = signedPayload as { signature?: string };
    const order = (preparedOrder.signingPayload as { order?: PolymarketOrder }).order;
    if (!order || !payload?.signature) {
      throw new VenueError("INVALID_SIGNATURE", "Missing order or signature", { venue: "POLYMARKET" });
    }

    // Attribution guard: the signed order must still carry our builder code.
    const expectedBuilder = toBuilderBytes32(this.config.builder?.builderCode);
    if (order.builder.toLowerCase() !== expectedBuilder.toLowerCase()) {
      throw new VenueError("ORDER_REJECTED", "Builder attribution mismatch", { venue: "POLYMARKET" });
    }

    const typed = orderTypedData(order);
    let valid = false;
    try {
      valid = await verifyTypedData({
        address: order.signer as Hex,
        domain: typed.domain,
        types: typed.types,
        primaryType: "Order",
        message: orderMessage(order),
        signature: payload.signature as Hex,
      } as unknown as Parameters<typeof verifyTypedData>[0]);
    } catch {
      valid = false;
    }
    if (!valid) {
      throw new VenueError("INVALID_SIGNATURE", "Signature does not match signer", {
        venue: "POLYMARKET",
      });
    }

    return {
      intentId: preparedOrder.intentId,
      venue: "POLYMARKET",
      signerAddress: order.signer,
      chainId: 137,
      signedPayload: { order, signature: payload.signature },
      orderFingerprint: preparedOrder.orderFingerprint,
      verifiedAt: this.now().toISOString(),
    };
  }

  /** Submit the signed, builder-attributed order to the CLOB (`POST /order`). */
  async submitSignedOrder(
    account: LinkedVenueAccount,
    order: VerifiedSignedOrder,
    _context?: RequestContext,
  ): Promise<VenueOrderReceipt> {
    this.assertTradingEnabled();
    const creds = this.clobCredentials?.(account);
    if (!creds) {
      throw new VenueError("AUTH_EXPIRED", "No CLOB credentials for this session", {
        venue: "POLYMARKET",
      });
    }
    const signed = order.signedPayload as { order: PolymarketOrder; signature: string };
    const body = JSON.stringify({
      order: { ...signed.order, signature: signed.signature },
      owner: creds.apiKey,
      orderType: "GTC",
    });
    const path = "/order";
    const headers = {
      "content-type": "application/json",
      ...buildL2Headers({
        ...creds,
        address: order.signerAddress,
        method: "POST",
        path,
        body,
        timestamp: Math.floor(this.now().getTime() / 1000),
      }),
    };
    const res = await this.tradeFetch(`${trimSlash(this.config.clobUrl)}${path}`, { headers });
    const raw = (await res.json()) as { orderID?: string; orderId?: string; success?: boolean; status?: string };
    if (!res.ok || raw.success === false) {
      throw new VenueError("ORDER_REJECTED", "CLOB rejected the order", {
        venue: "POLYMARKET",
        httpStatus: res.status,
      });
    }
    return {
      venue: "POLYMARKET",
      externalOrderId: raw.orderID ?? raw.orderId ?? order.orderFingerprint,
      status: mapClobStatus(raw.status),
      submittedAt: this.now().toISOString(),
      raw,
    };
  }

  async cancelOrder(
    account: LinkedVenueAccount,
    request: CancelOrderRequest,
    _signedPayload?: unknown,
  ): Promise<VenueOrderReceipt> {
    this.assertTradingEnabled();
    const creds = this.clobCredentials?.(account);
    if (!creds) {
      throw new VenueError("AUTH_EXPIRED", "No CLOB credentials for this session", { venue: "POLYMARKET" });
    }
    const body = JSON.stringify({ orderID: request.externalOrderId });
    const path = "/order";
    const headers = {
      "content-type": "application/json",
      ...buildL2Headers({
        ...creds,
        address: account.walletAddress ?? account.publicAccountIdentifier,
        method: "DELETE",
        path,
        body,
        timestamp: Math.floor(this.now().getTime() / 1000),
      }),
    };
    const res = await this.tradeFetch(`${trimSlash(this.config.clobUrl)}${path}`, { headers });
    return {
      venue: "POLYMARKET",
      externalOrderId: request.externalOrderId,
      status: res.ok ? "CANCELLED" : "REJECTED",
      submittedAt: this.now().toISOString(),
      raw: await res.json().catch(() => ({})),
    };
  }

  async getOrderStatus(
    account: LinkedVenueAccount,
    externalOrderId: string,
  ): Promise<VenueOrderStatus> {
    this.assertTradingEnabled();
    const creds = this.clobCredentials?.(account);
    if (!creds) {
      throw new VenueError("AUTH_EXPIRED", "No CLOB credentials for this session", { venue: "POLYMARKET" });
    }
    const path = `/data/order/${encodeURIComponent(externalOrderId)}`;
    const headers = buildL2Headers({
      ...creds,
      address: account.walletAddress ?? account.publicAccountIdentifier,
      method: "GET",
      path,
      body: "",
      timestamp: Math.floor(this.now().getTime() / 1000),
    });
    const res = await this.tradeFetch(`${trimSlash(this.config.clobUrl)}${path}`, { headers });
    const raw = (await res.json().catch(() => ({}))) as {
      status?: string;
      size_matched?: string;
      original_size?: string;
    };
    const filled = raw.size_matched ?? "0";
    const total = raw.original_size ?? "0";
    return {
      venue: "POLYMARKET",
      externalOrderId,
      status: mapOrderStatus(raw.status),
      filledSize: filled,
      remainingSize: total && filled ? subSafe(total, filled) : "0",
      updatedAt: this.now().toISOString(),
    };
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

function defaultSalt(): string {
  return BigInt(`0x${randomBytes(32).toString("hex")}`).toString();
}

function fingerprintOrder(order: PolymarketOrder): string {
  const canonical = [
    order.tokenId,
    order.maker,
    order.signer,
    order.makerAmount,
    order.takerAmount,
    String(order.side),
    order.builder,
    order.salt,
  ].join("|");
  return `pmfp_${createHash("sha256").update(canonical).digest("hex").slice(0, 32)}`;
}

function subSafe(total: string, filled: string): string {
  if (!isValidDecimalString(total) || !isValidDecimalString(filled)) return "0";
  try {
    return sub(total, filled);
  } catch {
    return "0";
  }
}

function mapClobStatus(status?: string): VenueOrderReceipt["status"] {
  switch ((status ?? "").toLowerCase()) {
    case "matched":
    case "filled":
      return "FILLED";
    case "partially_filled":
      return "PARTIALLY_FILLED";
    case "cancelled":
    case "canceled":
      return "CANCELLED";
    case "rejected":
      return "REJECTED";
    default:
      return "ACCEPTED";
  }
}

function mapOrderStatus(status?: string): VenueOrderStatus["status"] {
  switch ((status ?? "").toLowerCase()) {
    case "filled":
    case "matched":
      return "FILLED";
    case "partially_filled":
      return "PARTIALLY_FILLED";
    case "cancelled":
    case "canceled":
      return "CANCELLED";
    case "rejected":
      return "REJECTED";
    case "expired":
      return "EXPIRED";
    default:
      return "OPEN";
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
