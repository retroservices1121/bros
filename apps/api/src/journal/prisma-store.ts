import { prisma } from "@app/database";
import type { Venue } from "@app/domain";
import type { JournalEntryInput, JournalStore, JournalUpdateInput, JournalEntryView } from "./store";

interface Row {
  id: string;
  venueAccountId: string;
  side: string;
  quantity: string;
  entryPrice: string;
  exitPrice: string | null;
  realizedPnl: string | null;
  fee: string | null;
  openedAt: Date;
  closedAt: Date | null;
  strategyTag: string | null;
  userNotes: string | null;
  source: string;
  createdAt: Date;
  marketReference?: {
    venue: Venue;
    externalMarketId: string;
    displayTitleSnapshot: string;
  } | null;
}

function toView(r: Row): JournalEntryView {
  return {
    id: r.id,
    venueAccountId: r.venueAccountId,
    ...(r.marketReference ? { venue: r.marketReference.venue } : {}),
    ...(r.marketReference ? { externalMarketId: r.marketReference.externalMarketId } : {}),
    ...(r.marketReference ? { marketTitle: r.marketReference.displayTitleSnapshot } : {}),
    side: r.side,
    quantity: r.quantity,
    entryPrice: r.entryPrice,
    ...(r.exitPrice ? { exitPrice: r.exitPrice } : {}),
    ...(r.realizedPnl !== null ? { realizedPnl: r.realizedPnl } : {}),
    ...(r.fee !== null ? { fee: r.fee } : {}),
    openedAt: r.openedAt.toISOString(),
    ...(r.closedAt ? { closedAt: r.closedAt.toISOString() } : {}),
    ...(r.strategyTag ? { strategyTag: r.strategyTag } : {}),
    ...(r.userNotes ? { userNotes: r.userNotes } : {}),
    source: r.source,
    createdAt: r.createdAt.toISOString(),
  };
}

const INCLUDE = {
  marketReference: {
    select: { venue: true, externalMarketId: true, displayTitleSnapshot: true },
  },
} as const;

export function createPrismaJournalStore(): JournalStore {
  return {
    async list(userId, opts) {
      const rows = await prisma.tradeJournal.findMany({
        where: { userId },
        include: INCLUDE,
        orderBy: { createdAt: "desc" },
        take: opts?.limit ?? 100,
      });
      return rows.map((r) => toView(r as Row));
    },
    async get(userId, id) {
      const row = await prisma.tradeJournal.findFirst({ where: { id, userId }, include: INCLUDE });
      return row ? toView(row as Row) : null;
    },
    async create(userId, input: JournalEntryInput) {
      const row = await prisma.tradeJournal.create({
        data: {
          userId,
          venueAccountId: input.venueAccountId,
          marketReferenceId: input.marketReferenceId ?? null,
          externalTradeId: input.externalTradeId,
          externalOrderId: input.externalOrderId ?? null,
          side: input.side,
          quantity: input.quantity,
          entryPrice: input.entryPrice,
          exitPrice: input.exitPrice ?? null,
          realizedPnl: input.realizedPnl ?? null,
          fee: input.fee ?? null,
          openedAt: new Date(input.openedAt),
          closedAt: input.closedAt ? new Date(input.closedAt) : null,
          strategyTag: input.strategyTag ?? null,
          userNotes: input.userNotes ?? null,
          source: input.source,
        },
        include: INCLUDE,
      });
      return toView(row as Row);
    },
    async update(userId, id, patch: JournalUpdateInput) {
      const owned = await prisma.tradeJournal.findFirst({ where: { id, userId }, select: { id: true } });
      if (!owned) return null;
      const row = await prisma.tradeJournal.update({
        where: { id },
        data: {
          ...(patch.strategyTag !== undefined ? { strategyTag: patch.strategyTag } : {}),
          ...(patch.userNotes !== undefined ? { userNotes: patch.userNotes } : {}),
        },
        include: INCLUDE,
      });
      return toView(row as Row);
    },
  };
}
