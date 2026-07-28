import { mul, type DecimalString } from "@app/domain";
import type { TradeResult } from "@app/analytics";
import type { Venue } from "@app/domain";

export interface JournalEntryInput {
  venueAccountId: string;
  venue?: Venue;
  externalMarketId?: string;
  marketReferenceId?: string;
  externalTradeId: string;
  externalOrderId?: string;
  side: string;
  quantity: DecimalString;
  entryPrice: DecimalString;
  exitPrice?: DecimalString;
  realizedPnl?: DecimalString;
  fee?: DecimalString;
  openedAt: string;
  closedAt?: string;
  strategyTag?: string;
  userNotes?: string;
  source: string;
  marketTitle?: string;
}

export interface JournalEntryView {
  id: string;
  venueAccountId: string;
  venue?: Venue;
  externalMarketId?: string;
  marketTitle?: string;
  side: string;
  quantity: DecimalString;
  entryPrice: DecimalString;
  exitPrice?: DecimalString;
  realizedPnl?: DecimalString;
  fee?: DecimalString;
  openedAt: string;
  closedAt?: string;
  strategyTag?: string;
  userNotes?: string;
  source: string;
  createdAt: string;
}

export interface JournalUpdateInput {
  strategyTag?: string | null;
  userNotes?: string | null;
}

export interface JournalStore {
  list(userId: string, opts?: { limit?: number }): Promise<JournalEntryView[]>;
  get(userId: string, id: string): Promise<JournalEntryView | null>;
  create(userId: string, input: JournalEntryInput): Promise<JournalEntryView>;
  update(userId: string, id: string, patch: JournalUpdateInput): Promise<JournalEntryView | null>;
}

/** User-selectable strategy tags (README 20). */
export const STRATEGY_TAGS = [
  "News",
  "Statistical edge",
  "Live sports",
  "Momentum",
  "Hedge",
  "Arbitrage",
  "Event research",
  "Community signal",
  "Other",
] as const;

/** Convert closed journal entries into analytics inputs. */
export function toTradeResults(entries: JournalEntryView[]): TradeResult[] {
  return entries
    .filter((e) => e.closedAt && e.realizedPnl !== undefined)
    .map((e) => {
      const result: TradeResult = {
        id: e.id,
        realizedPnl: e.realizedPnl!,
        fee: e.fee ?? "0",
        entryPrice: e.entryPrice,
        deployed: mul(e.quantity, e.entryPrice),
        openedAt: e.openedAt,
        closedAt: e.closedAt!,
      };
      if (e.strategyTag) result.strategyTag = e.strategyTag;
      if (e.venue) result.venue = e.venue;
      return result;
    });
}
