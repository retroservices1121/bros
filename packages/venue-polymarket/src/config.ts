/**
 * Polymarket adapter configuration.
 *
 * BUILDER ATTRIBUTION (README 29, Builders Program): to earn a share of fees on
 * orders the platform routes, every order submitted to Polymarket must carry the
 * platform's builder attribution. These are PLATFORM-OWNED credentials, NOT user
 * wallet keys. They are stored here so the order-preparation path (Milestones
 * 5–6) can attach the builder code to each CLOB order. Market-data reads
 * (Milestone 2) do not require them.
 */
export interface PolymarketBuilderConfig {
  /** Builder attribution code / address registered with the Builders Program. */
  builderCode?: string;
  /** Builder API key (platform-owned, for attributed order submission). */
  apiKey?: string;
  /** Builder API secret. NEVER logged or persisted to PostgreSQL. */
  apiSecret?: string;
  /** Builder API passphrase. NEVER logged or persisted to PostgreSQL. */
  passphrase?: string;
}

export interface PolymarketConfig {
  /** CLOB REST base URL, e.g. https://clob.polymarket.com */
  clobUrl: string;
  /** Gamma REST base URL, e.g. https://gamma-api.polymarket.com */
  gammaUrl: string;
  /** Market WebSocket URL, e.g. wss://ws-subscriptions-clob.polymarket.com/ws */
  wsUrl: string;
  /** Public data API base for address-based positions, e.g. https://data-api.polymarket.com */
  dataApiUrl?: string;
  /** Platform-owned builder attribution (fee earning). */
  builder?: PolymarketBuilderConfig;
  /** Per-request timeout in ms (default 8000). */
  requestTimeoutMs?: number;
  /**
   * Live trading kill switch. Must be true (gated by FEATURE_POLYMARKET_TRADING
   * AND FEATURE_LIVE_TRADING) for prepare/verify/submit to operate; otherwise
   * those methods reject with UNSUPPORTED_OPERATION (README 24, 25).
   */
  tradingEnabled?: boolean;
}

/** True when builder attribution is configured well enough to earn fees. */
export function hasBuilderAttribution(config: PolymarketConfig): boolean {
  return Boolean(config.builder?.builderCode && config.builder?.apiKey);
}
