import {
  add,
  compare,
  div,
  gt,
  lt,
  mul,
  roundTo,
  sub,
  type DecimalString,
} from "@app/domain";
import type { AnalyticsSummary, GroupSummary, TradeResult } from "./types";

const ZERO = "0";

/** Deterministic performance summary over a set of closed trades (README 17). */
export function summarize(trades: TradeResult[]): AnalyticsSummary {
  const ordered = [...trades].sort((a, b) => a.closedAt.localeCompare(b.closedAt));

  let realizedPnl = ZERO;
  let feesPaid = ZERO;
  let grossProfit = ZERO;
  let grossLoss = ZERO; // positive magnitude of losses
  let deployedTotal = ZERO;
  let wins = 0;
  let losses = 0;
  let breakevens = 0;
  let largestWin = ZERO;
  let largestLoss = ZERO; // most negative
  const holdingSeconds: number[] = [];

  for (const t of ordered) {
    realizedPnl = add(realizedPnl, t.realizedPnl);
    feesPaid = add(feesPaid, t.fee);
    if (t.deployed) deployedTotal = add(deployedTotal, t.deployed);

    const sign = compare(t.realizedPnl, ZERO);
    if (sign > 0) {
      wins += 1;
      grossProfit = add(grossProfit, t.realizedPnl);
      if (gt(t.realizedPnl, largestWin)) largestWin = t.realizedPnl;
    } else if (sign < 0) {
      losses += 1;
      grossLoss = add(grossLoss, absOf(t.realizedPnl));
      if (lt(t.realizedPnl, largestLoss)) largestLoss = t.realizedPnl;
    } else {
      breakevens += 1;
    }

    holdingSeconds.push(holdingSecondsFor(t));
  }

  const count = ordered.length;
  const winRatePercent =
    count > 0 ? roundTo(mul(div(String(wins), String(count)), "100"), 4) : ZERO;
  const averageWinner = wins > 0 ? roundTo(div(grossProfit, String(wins)), 8) : ZERO;
  const averageLoser = losses > 0 ? roundTo(div(grossLoss, String(losses)), 8) : ZERO;
  const profitFactor = compare(grossLoss, ZERO) > 0 ? roundTo(div(grossProfit, grossLoss), 6) : null;
  const returnOnDeployedPercent =
    compare(deployedTotal, ZERO) > 0
      ? roundTo(mul(div(realizedPnl, deployedTotal), "100"), 4)
      : null;

  const { current, bestWin, worstLoss } = streaks(ordered);

  return {
    tradeCount: count,
    wins,
    losses,
    breakevens,
    realizedPnl: roundTo(realizedPnl, 8),
    feesPaid: roundTo(feesPaid, 8),
    winRatePercent,
    averageWinner,
    averageLoser,
    profitFactor,
    largestWin: roundTo(largestWin, 8),
    largestLoss: roundTo(largestLoss, 8),
    currentStreak: current,
    bestWinStreak: bestWin,
    worstLossStreak: worstLoss,
    averageHoldingSeconds: average(holdingSeconds),
    medianHoldingSeconds: median(holdingSeconds),
    returnOnDeployedPercent,
    maxDrawdown: roundTo(computeMaxDrawdown(ordered), 8),
  };
}

/** Group trades by a key and summarize each group. */
export function summarizeBy(
  trades: TradeResult[],
  keyFn: (t: TradeResult) => string | undefined,
): GroupSummary[] {
  const groups = new Map<string, TradeResult[]>();
  for (const t of trades) {
    const key = keyFn(t) ?? "(none)";
    const list = groups.get(key) ?? [];
    list.push(t);
    groups.set(key, list);
  }
  return [...groups.entries()]
    .map(([key, list]) => ({ key, summary: summarize(list) }))
    .sort((a, b) => a.key.localeCompare(b.key));
}

/** Bucket an entry price into 0.1-wide ranges for by-entry-range analytics. */
export function entryPriceBucket(entryPrice: DecimalString): string {
  const edges = ["0.1", "0.2", "0.3", "0.4", "0.5", "0.6", "0.7", "0.8", "0.9", "1"];
  let lower = "0";
  for (const edge of edges) {
    if (compare(entryPrice, edge) <= 0) return `${lower}-${edge}`;
    lower = edge;
  }
  return "1+";
}

function absOf(value: DecimalString): DecimalString {
  return value.startsWith("-") ? value.slice(1) : value;
}

function holdingSecondsFor(t: TradeResult): number {
  const open = Date.parse(t.openedAt);
  const close = Date.parse(t.closedAt);
  if (Number.isNaN(open) || Number.isNaN(close)) return 0;
  return Math.max(0, Math.round((close - open) / 1000));
}

function streaks(ordered: TradeResult[]): { current: number; bestWin: number; worstLoss: number } {
  let bestWin = 0;
  let worstLoss = 0;
  let runWin = 0;
  let runLoss = 0;
  let current = 0;
  for (const t of ordered) {
    const sign = compare(t.realizedPnl, ZERO);
    if (sign > 0) {
      runWin += 1;
      runLoss = 0;
      if (runWin > bestWin) bestWin = runWin;
      current = runWin;
    } else if (sign < 0) {
      runLoss += 1;
      runWin = 0;
      if (runLoss > worstLoss) worstLoss = runLoss;
      current = -runLoss;
    } else {
      runWin = 0;
      runLoss = 0;
      current = 0;
    }
  }
  return { current, bestWin, worstLoss };
}

function computeMaxDrawdown(ordered: TradeResult[]): DecimalString {
  let equity = ZERO;
  let peak = ZERO;
  let maxDd = ZERO;
  for (const t of ordered) {
    equity = add(equity, t.realizedPnl);
    if (gt(equity, peak)) peak = equity;
    const dd = sub(peak, equity); // >= 0
    if (gt(dd, maxDd)) maxDd = dd;
  }
  return maxDd;
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return Math.round(values.reduce((acc, v) => acc + v, 0) / values.length);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}
