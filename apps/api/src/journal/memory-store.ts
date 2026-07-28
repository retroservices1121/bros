import type { JournalEntryInput, JournalStore, JournalUpdateInput, JournalEntryView } from "./store";

interface Row extends JournalEntryView {
  userId: string;
}

export function createInMemoryJournalStore(now: () => Date = () => new Date()): JournalStore {
  const rows = new Map<string, Row>();
  let seq = 0;
  const toView = (r: Row): JournalEntryView => {
    const { userId: _u, ...view } = r;
    return { ...view };
  };
  return {
    async list(userId, opts) {
      let out = [...rows.values()].filter((r) => r.userId === userId);
      out = out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (opts?.limit) out = out.slice(0, opts.limit);
      return out.map(toView);
    },
    async get(userId, id) {
      const r = rows.get(id);
      return r && r.userId === userId ? toView(r) : null;
    },
    async create(userId, input: JournalEntryInput) {
      const id = `tj_${++seq}`;
      const row: Row = {
        id,
        userId,
        venueAccountId: input.venueAccountId,
        ...(input.venue ? { venue: input.venue } : {}),
        ...(input.externalMarketId ? { externalMarketId: input.externalMarketId } : {}),
        ...(input.marketTitle ? { marketTitle: input.marketTitle } : {}),
        side: input.side,
        quantity: input.quantity,
        entryPrice: input.entryPrice,
        ...(input.exitPrice ? { exitPrice: input.exitPrice } : {}),
        ...(input.realizedPnl !== undefined ? { realizedPnl: input.realizedPnl } : {}),
        ...(input.fee !== undefined ? { fee: input.fee } : {}),
        openedAt: input.openedAt,
        ...(input.closedAt ? { closedAt: input.closedAt } : {}),
        ...(input.strategyTag ? { strategyTag: input.strategyTag } : {}),
        ...(input.userNotes ? { userNotes: input.userNotes } : {}),
        source: input.source,
        createdAt: now().toISOString(),
      };
      rows.set(id, row);
      return toView(row);
    },
    async update(userId, id, patch: JournalUpdateInput) {
      const r = rows.get(id);
      if (!r || r.userId !== userId) return null;
      if (patch.strategyTag !== undefined) {
        if (patch.strategyTag === null) delete r.strategyTag;
        else r.strategyTag = patch.strategyTag;
      }
      if (patch.userNotes !== undefined) {
        if (patch.userNotes === null) delete r.userNotes;
        else r.userNotes = patch.userNotes;
      }
      return toView(r);
    },
  };
}
