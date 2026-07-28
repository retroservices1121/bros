import { prisma } from "@app/database";
import type { MarketReferenceInput, WatchlistDetail, WatchlistStore } from "./store";

/** Prisma-backed WatchlistStore. Stable, user-owned data only — no live prices. */
export function createPrismaWatchlistStore(): WatchlistStore {
  return {
    async listWatchlists(userId) {
      const rows = await prisma.watchlist.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
      });
      return rows.map((w) => ({ id: w.id, name: w.name, createdAt: w.createdAt.toISOString() }));
    },

    async createWatchlist(userId, name) {
      const w = await prisma.watchlist.create({ data: { userId, name } });
      return { id: w.id, name: w.name, createdAt: w.createdAt.toISOString() };
    },

    async getWatchlist(userId, watchlistId): Promise<WatchlistDetail | null> {
      const w = await prisma.watchlist.findFirst({
        where: { id: watchlistId, userId },
        include: { items: { include: { marketReference: true } } },
      });
      if (!w) return null;
      return {
        id: w.id,
        name: w.name,
        createdAt: w.createdAt.toISOString(),
        items: w.items.map((it) => ({
          id: it.id,
          ...(it.note ? { note: it.note } : {}),
          marketReference: {
            id: it.marketReference.id,
            venue: it.marketReference.venue,
            externalMarketId: it.marketReference.externalMarketId,
            ...(it.marketReference.externalOutcomeId
              ? { externalOutcomeId: it.marketReference.externalOutcomeId }
              : {}),
            displayTitleSnapshot: it.marketReference.displayTitleSnapshot,
            ...(it.marketReference.outcomeLabelSnapshot
              ? { outcomeLabelSnapshot: it.marketReference.outcomeLabelSnapshot }
              : {}),
            ...(it.marketReference.canonicalUrl
              ? { canonicalUrl: it.marketReference.canonicalUrl }
              : {}),
          },
        })),
      };
    },

    async deleteWatchlist(userId, watchlistId) {
      const result = await prisma.watchlist.deleteMany({ where: { id: watchlistId, userId } });
      return result.count > 0;
    },

    async addItem(userId, watchlistId, ref: MarketReferenceInput, note) {
      const owned = await prisma.watchlist.findFirst({
        where: { id: watchlistId, userId },
        select: { id: true },
      });
      if (!owned) return null;

      // Find-or-create the market reference (compound-unique with nullable outcome).
      const existingRef = await prisma.marketReference.findFirst({
        where: {
          venue: ref.venue,
          externalMarketId: ref.externalMarketId,
          externalOutcomeId: ref.externalOutcomeId ?? null,
        },
        select: { id: true },
      });
      const marketReferenceId =
        existingRef?.id ??
        (
          await prisma.marketReference.create({
            data: {
              venue: ref.venue,
              externalMarketId: ref.externalMarketId,
              externalOutcomeId: ref.externalOutcomeId ?? null,
              displayTitleSnapshot: ref.displayTitleSnapshot,
              outcomeLabelSnapshot: ref.outcomeLabelSnapshot ?? null,
              canonicalUrl: ref.canonicalUrl ?? null,
            },
            select: { id: true },
          })
        ).id;

      const item = await prisma.watchlistItem.upsert({
        where: { watchlistId_marketReferenceId: { watchlistId, marketReferenceId } },
        create: { watchlistId, marketReferenceId, note: note ?? null },
        update: {},
        select: { id: true },
      });
      return { itemId: item.id };
    },

    async removeItem(userId, watchlistId, itemId) {
      const owned = await prisma.watchlist.findFirst({
        where: { id: watchlistId, userId },
        select: { id: true },
      });
      if (!owned) return false;
      const result = await prisma.watchlistItem.deleteMany({ where: { id: itemId, watchlistId } });
      return result.count > 0;
    },
  };
}
