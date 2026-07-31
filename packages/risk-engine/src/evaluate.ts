import { abs, add, gt, isPositive, lte, mul, div, type DecimalString } from "@app/domain";
import type {
  RiskCheckResult,
  RiskContext,
  RiskDecision,
  UserRiskPolicy,
} from "./types";

const DEFAULT_SPREAD_WARN = "0.05";
const DEFAULT_LIQUIDITY_WARN = "500";

/**
 * Deterministic pre-trade risk evaluation (README 18). No AI. Hard-limit
 * violations produce FAIL checks; whether that BLOCKs or only WARNs is governed
 * by `policy.blockOnViolation`. Soft signals (spread/liquidity) always WARN.
 * The returned decision is authoritative for execution.
 */
export function evaluateRisk(
  policy: UserRiskPolicy,
  context: RiskContext,
  now: string = new Date().toISOString(),
): RiskDecision {
  const checks: RiskCheckResult[] = [];
  const { order, account } = context;
  const isPerp = order.instrumentType === "PERPETUAL";

  // Max order size.
  if (policy.maxOrderUsd !== undefined) {
    checks.push(
      limitCheck("max_order_usd", order.amountUsd, policy.maxOrderUsd, "Order size"),
    );
  }

  // Portfolio allocation as a percentage of available balance.
  if (policy.maxPortfolioAllocationPercent !== undefined && account.availableBalanceUsd) {
    if (isPositive(account.availableBalanceUsd)) {
      const pct = mul(div(order.amountUsd, account.availableBalanceUsd), "100");
      checks.push(
        limitCheck("max_allocation_percent", pct, policy.maxPortfolioAllocationPercent, "Allocation %"),
      );
    }
  }

  // Market exposure (existing + this order).
  if (policy.maxMarketExposureUsd !== undefined && account.marketExposureUsd !== undefined) {
    const projected = add(account.marketExposureUsd, order.amountUsd);
    checks.push(
      limitCheck("max_market_exposure_usd", projected, policy.maxMarketExposureUsd, "Market exposure"),
    );
  }

  // Category exposure.
  if (policy.maxCategoryExposureUsd !== undefined && account.categoryExposureUsd !== undefined) {
    const projected = add(account.categoryExposureUsd, order.amountUsd);
    checks.push(
      limitCheck(
        "max_category_exposure_usd",
        projected,
        policy.maxCategoryExposureUsd,
        "Category exposure",
      ),
    );
  }

  // Perp-specific checks.
  if (isPerp) {
    if (policy.maxLeverage !== undefined && order.leverage !== undefined) {
      checks.push(limitCheck("max_leverage", order.leverage, policy.maxLeverage, "Leverage"));
    }
    if (policy.requireStopLossForPerps && !order.hasStopLoss) {
      checks.push({
        name: "require_stop_loss",
        status: "FAIL",
        detail: "A stop-loss is required for perpetual orders",
      });
    }
  }

  // Daily loss guardrails (based on realized P&L so far today).
  if (policy.maxDailyLossUsd !== undefined && account.dailyRealizedPnlUsd !== undefined) {
    const lossToday = negativeMagnitude(account.dailyRealizedPnlUsd);
    checks.push(limitCheck("max_daily_loss_usd", lossToday, policy.maxDailyLossUsd, "Daily loss"));
  }
  if (
    policy.maxDailyLossPercent !== undefined &&
    account.dailyRealizedPnlUsd !== undefined &&
    account.equityUsd &&
    isPositive(account.equityUsd)
  ) {
    const lossToday = negativeMagnitude(account.dailyRealizedPnlUsd);
    const pct = mul(div(lossToday, account.equityUsd), "100");
    checks.push(limitCheck("max_daily_loss_percent", pct, policy.maxDailyLossPercent, "Daily loss %"));
  }

  // Soft warnings.
  const spreadWarn = context.warnThresholds?.spread ?? DEFAULT_SPREAD_WARN;
  if (order.spread !== undefined && gt(order.spread, spreadWarn)) {
    checks.push({
      name: "wide_spread",
      status: "WARN",
      detail: "Spread is wide; expect worse fills",
      observed: order.spread,
      limit: spreadWarn,
    });
  }
  const liquidityWarn = context.warnThresholds?.liquidity ?? DEFAULT_LIQUIDITY_WARN;
  if (order.liquidity !== undefined && lte(order.liquidity, liquidityWarn)) {
    checks.push({
      name: "low_liquidity",
      status: "WARN",
      detail: "Low liquidity; expect slippage",
      observed: order.liquidity,
      limit: liquidityWarn,
    });
  }

  return {
    decision: decide(checks, policy.blockOnViolation),
    checks,
    evaluatedAt: now,
    liveDataTimestamp: context.liveDataTimestamp,
  };
}

/** FAIL when observed strictly exceeds the limit; PASS at or under (boundary = PASS). */
function limitCheck(
  name: string,
  observed: DecimalString,
  limit: DecimalString,
  label: string,
): RiskCheckResult {
  const over = gt(observed, limit);
  return {
    name,
    status: over ? "FAIL" : "PASS",
    detail: over ? `${label} exceeds limit` : `${label} within limit`,
    observed,
    limit,
  };
}

function decide(checks: RiskCheckResult[], blockOnViolation: boolean): RiskDecision["decision"] {
  const hasFail = checks.some((c) => c.status === "FAIL");
  if (hasFail) return blockOnViolation ? "BLOCK" : "WARN";
  const hasWarn = checks.some((c) => c.status === "WARN");
  return hasWarn ? "WARN" : "ALLOW";
}

/** Magnitude of a negative value (loss); 0 if non-negative. */
function negativeMagnitude(value: DecimalString): DecimalString {
  return isPositive(value) || value === "0" ? "0" : abs(value);
}
