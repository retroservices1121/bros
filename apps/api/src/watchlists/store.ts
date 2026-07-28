import type { Venue } from "@app/domain";

/**
 * Watchlist persistence port. Watchlists and market references are STABLE,
 * user-owned records (README 9.5, 16) — no live prices. `displayTitleSnapshot`
 * is captured at add time and is explicitly a snapshot, not a live value.
 */
export interface MarketReferenceInput {
  venue: Venue;
  externalMarketId: string;
  externalOutcomeId?: string;
  displayTitleSnapshot: string;
  outcomeLabelSnapshot?: string;
  canonicalUrl?: string;
}

export interface WatchlistSummary {
  id: string;
  name: string;
  createdAt: string;
}

export interface WatchlistItemView {
  id: string;
  note?: string;
  marketReference: {
    id: string;
    venue: Venue;
    externalMarketId: string;
    externalOutcomeId?: string;
    displayTitleSnapshot: string;
    outcomeLabelSnapshot?: string;
    canonicalUrl?: string;
  };
}

export interface WatchlistDetail extends WatchlistSummary {
  items: WatchlistItemView[];
}

export interface WatchlistStore {
  listWatchlists(userId: string): Promise<WatchlistSummary[]>;
  createWatchlist(userId: string, name: string): Promise<WatchlistSummary>;
  getWatchlist(userId: string, watchlistId: string): Promise<WatchlistDetail | null>;
  deleteWatchlist(userId: string, watchlistId: string): Promise<boolean>;
  /**
   * Add an item. Upserts the market reference, then links it to the watchlist.
   * Returns the item id, or null if the watchlist is not owned by the user.
   */
  addItem(
    userId: string,
    watchlistId: string,
    ref: MarketReferenceInput,
    note?: string,
  ): Promise<{ itemId: string } | null>;
  removeItem(userId: string, watchlistId: string, itemId: string): Promise<boolean>;
}
