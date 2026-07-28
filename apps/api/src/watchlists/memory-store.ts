import type { Venue } from "@app/domain";
import type {
  MarketReferenceInput,
  WatchlistDetail,
  WatchlistStore,
  WatchlistSummary,
} from "./store";

interface Ref {
  id: string;
  venue: Venue;
  externalMarketId: string;
  externalOutcomeId?: string;
  displayTitleSnapshot: string;
  outcomeLabelSnapshot?: string;
  canonicalUrl?: string;
}
interface Item {
  id: string;
  refId: string;
  note?: string;
}
interface WL {
  id: string;
  userId: string;
  name: string;
  createdAt: string;
  items: Item[];
}

/** In-memory WatchlistStore for tests and DB-free local dev. */
export function createInMemoryWatchlistStore(now: () => Date = () => new Date()): WatchlistStore {
  const watchlists = new Map<string, WL>();
  const refs = new Map<string, Ref>();
  let seq = 0;
  const id = (p: string): string => `${p}_${++seq}`;
  const refKey = (r: MarketReferenceInput): string =>
    `${r.venue}:${r.externalMarketId}:${r.externalOutcomeId ?? ""}`;

  const toSummary = (w: WL): WatchlistSummary => ({
    id: w.id,
    name: w.name,
    createdAt: w.createdAt,
  });

  return {
    async listWatchlists(userId) {
      return [...watchlists.values()].filter((w) => w.userId === userId).map(toSummary);
    },
    async createWatchlist(userId, name) {
      const w: WL = { id: id("wl"), userId, name, createdAt: now().toISOString(), items: [] };
      watchlists.set(w.id, w);
      return toSummary(w);
    },
    async getWatchlist(userId, watchlistId): Promise<WatchlistDetail | null> {
      const w = watchlists.get(watchlistId);
      if (!w || w.userId !== userId) return null;
      return {
        ...toSummary(w),
        items: w.items.map((it) => {
          const r = refs.get(it.refId)!;
          return {
            id: it.id,
            ...(it.note !== undefined ? { note: it.note } : {}),
            marketReference: {
              id: r.id,
              venue: r.venue,
              externalMarketId: r.externalMarketId,
              ...(r.externalOutcomeId ? { externalOutcomeId: r.externalOutcomeId } : {}),
              displayTitleSnapshot: r.displayTitleSnapshot,
              ...(r.outcomeLabelSnapshot ? { outcomeLabelSnapshot: r.outcomeLabelSnapshot } : {}),
              ...(r.canonicalUrl ? { canonicalUrl: r.canonicalUrl } : {}),
            },
          };
        }),
      };
    },
    async deleteWatchlist(userId, watchlistId) {
      const w = watchlists.get(watchlistId);
      if (!w || w.userId !== userId) return false;
      watchlists.delete(watchlistId);
      return true;
    },
    async addItem(userId, watchlistId, ref, note) {
      const w = watchlists.get(watchlistId);
      if (!w || w.userId !== userId) return null;
      const key = refKey(ref);
      let stored = [...refs.values()].find((r) => refKey(r) === key);
      if (!stored) {
        stored = { id: id("ref"), ...ref };
        refs.set(stored.id, stored);
      }
      const existing = w.items.find((it) => it.refId === stored!.id);
      if (existing) return { itemId: existing.id };
      const item: Item = { id: id("item"), refId: stored.id, ...(note !== undefined ? { note } : {}) };
      w.items.push(item);
      return { itemId: item.id };
    },
    async removeItem(userId, watchlistId, itemId) {
      const w = watchlists.get(watchlistId);
      if (!w || w.userId !== userId) return false;
      const before = w.items.length;
      w.items = w.items.filter((it) => it.id !== itemId);
      return w.items.length < before;
    },
  };
}
