import type { DecimalString } from "@app/domain";

/**
 * A closed trade result — the unit of deterministic performance analytics
 * (README 17). Computed from user trade receipts and journal entries; never
 * reconstructed from a market ticker history.
 */
export interface TradeResult {
  id: string;
  /** Realized profit/loss for the trade (may be negative). */
  realizedPnl: DecimalString;
  /** Fees paid on the trade (non-negative). */
  fee: DecimalString;
  /** Entry price (historical execution value). */
  entryPrice: DecimalString;
  /** Capital deployed on entry (quantity * entryPrice), if known. */
  deployed?: DecimalString;
  openedAt: string;
  closedAt: string;
  category?: string;
  strategyTag?: string;
  venue?: string;
  orderType?: string;
}

export interface AnalyticsSummary {
  tradeCount: number;
  wins: number;
  losses: number;
  breakevens: number;
  realizedPnl: DecimalString;
  feesPaid: DecimalString;
  winRatePercent: DecimalString;
  averageWinner: DecimalString;
  averageLoser: DecimalString;
  profitFactor: DecimalString | null;
  largestWin: DecimalString;
  largestLoss: DecimalString;
  currentStreak: number;
  bestWinStreak: number;
  worstLossStreak: number;
  averageHoldingSeconds: number;
  medianHoldingSeconds: number;
  returnOnDeployedPercent: DecimalString | null;
  maxDrawdown: DecimalString;
}

export interface GroupSummary {
  key: string;
  summary: AnalyticsSummary;
}
