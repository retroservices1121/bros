import type { ChallengeRuleSet, ChallengeState } from "@app/challenge-engine";
import {
  add,
  compare,
  gt,
  max as decMax,
  sub,
  type DecimalString,
} from "@app/domain";

export interface ChallengeRuleSetView extends ChallengeRuleSet {
  version: number;
}

export interface ChallengeView {
  id: string;
  provider: string;
  displayName: string;
  startingBalance: DecimalString;
  status: string;
  rules: ChallengeRuleSetView;
  createdAt: string;
}

export interface DailyStat {
  day: string;
  realizedPnl: DecimalString;
}

export interface CreateChallengeInput {
  provider: string;
  displayName: string;
  startingBalance: DecimalString;
  rules: ChallengeRuleSet;
}

export interface ChallengeStore {
  list(userId: string): Promise<ChallengeView[]>;
  get(userId: string, id: string): Promise<ChallengeView | null>;
  create(userId: string, input: CreateChallengeInput): Promise<ChallengeView>;
  /** Create a NEW rule-set version and make it active (rule changes are versioned). */
  updateRules(userId: string, id: string, rules: ChallengeRuleSet): Promise<ChallengeView | null>;
  listDailyStats(userId: string, id: string): Promise<DailyStat[]>;
  addDailyStat(userId: string, id: string, day: string, realizedPnl: DecimalString): Promise<void>;
}

/** Derive challenge state from ordered daily P&L stats (README 19). */
export function deriveState(stats: DailyStat[]): ChallengeState {
  const ordered = [...stats].sort((a, b) => a.day.localeCompare(b.day));
  let currentProfit = "0";
  let totalPositiveProfit = "0";
  let bestProfitableDay = "0";
  let equity = "0";
  let peak = "0";
  let maxDrawdown = "0";

  for (const s of ordered) {
    currentProfit = add(currentProfit, s.realizedPnl);
    if (compare(s.realizedPnl, "0") > 0) {
      totalPositiveProfit = add(totalPositiveProfit, s.realizedPnl);
      bestProfitableDay = decMax(bestProfitableDay, s.realizedPnl);
    }
    equity = add(equity, s.realizedPnl);
    if (gt(equity, peak)) peak = equity;
    const dd = sub(peak, equity);
    if (gt(dd, maxDrawdown)) maxDrawdown = dd;
  }

  const last = ordered[ordered.length - 1];
  return {
    currentProfit,
    bestProfitableDay,
    totalPositiveProfit,
    currentDayPnl: last?.realizedPnl ?? "0",
    currentDrawdown: maxDrawdown,
    tradingDaysCompleted: ordered.length,
    calendarDaysElapsed: ordered.length,
  };
}
