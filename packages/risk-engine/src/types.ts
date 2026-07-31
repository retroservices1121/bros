import type { DecimalString, InstrumentType, OrderSide } from "@app/domain";

/** README 18.3 — user-configurable risk policy. Decimals as strings. */
export interface UserRiskPolicy {
  maxOrderUsd?: DecimalString;
  maxMarketExposureUsd?: DecimalString;
  maxCategoryExposureUsd?: DecimalString;
  maxPortfolioAllocationPercent?: DecimalString;
  maxLeverage?: DecimalString;
  requireStopLossForPerps?: boolean;
  maxDailyLossUsd?: DecimalString;
  maxDailyLossPercent?: DecimalString;
  blockOnViolation: boolean;
}

export type CheckStatus = "PASS" | "WARN" | "FAIL";

export interface RiskCheckResult {
  name: string;
  status: CheckStatus;
  detail: string;
  observed?: DecimalString;
  limit?: DecimalString;
}

export type RiskDecisionKind = "ALLOW" | "WARN" | "BLOCK";

/** README 18 — the risk decision that controls execution. */
export interface RiskDecision {
  decision: RiskDecisionKind;
  checks: RiskCheckResult[];
  evaluatedAt: string;
  liveDataTimestamp: string;
}

export interface RiskOrderContext {
  instrumentType: InstrumentType;
  side: OrderSide;
  /** Cost / maximum loss of the order in USD. */
  amountUsd: DecimalString;
  potentialPayout?: DecimalString;
  leverage?: DecimalString;
  hasStopLoss?: boolean;
  marketId: string;
  category?: string;
  /** Live spread (probability) if known. */
  spread?: DecimalString;
  /** Live liquidity (USD) if known. */
  liquidity?: DecimalString;
}

export interface RiskAccountContext {
  availableBalanceUsd?: DecimalString;
  equityUsd?: DecimalString;
  /** Existing exposure to this market (USD). */
  marketExposureUsd?: DecimalString;
  /** Existing exposure to this category (USD). */
  categoryExposureUsd?: DecimalString;
  /** Realized P&L so far today (negative = loss). */
  dailyRealizedPnlUsd?: DecimalString;
}

export interface RiskContext {
  order: RiskOrderContext;
  account: RiskAccountContext;
  liveDataTimestamp: string;
  /** Thresholds for soft warnings (not policy limits). */
  warnThresholds?: {
    /** Spread at or above this warns (default 0.05). */
    spread?: DecimalString;
    /** Liquidity at or below this warns (default 500). */
    liquidity?: DecimalString;
  };
}
