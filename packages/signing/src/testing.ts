import type {
  AccountResolver,
  AuditSink,
  DraftStore,
  IdempotencyStore,
  LiveMarketPort,
  ReceiptStore,
  SecureTokenRecord,
  SecureTokenStore,
} from "./ports";
import type { DraftRecord } from "./types";
import type { LinkedVenueAccount, Venue } from "@app/domain";

export function createInMemoryDraftStore(): DraftStore {
  const map = new Map<string, DraftRecord>();
  return {
    async create(record) {
      map.set(record.id, structuredClone(record));
    },
    async get(id) {
      const r = map.get(id);
      return r ? structuredClone(r) : null;
    },
    async update(record) {
      map.set(record.id, structuredClone(record));
    },
  };
}

export function createInMemorySecureTokenStore(): SecureTokenStore & {
  byHash: Map<string, SecureTokenRecord & { tokenHash: string }>;
} {
  const byHash = new Map<string, SecureTokenRecord & { tokenHash: string }>();
  return {
    byHash,
    async create(input) {
      byHash.set(input.tokenHash, {
        tokenHash: input.tokenHash,
        draftId: input.draftId,
        userId: input.userId,
        source: input.source,
        ...(input.sourceUserId ? { sourceUserId: input.sourceUserId } : {}),
        expiresAt: input.expiresAt,
        consumedAt: null,
      });
    },
    async findByHash(tokenHash) {
      const r = byHash.get(tokenHash);
      return r ? { ...r } : null;
    },
    async consume(tokenHash, at) {
      const r = byHash.get(tokenHash);
      if (r) r.consumedAt = at;
    },
    async invalidateForDraft(draftId, at) {
      for (const r of byHash.values()) {
        if (r.draftId === draftId && !r.consumedAt) r.consumedAt = at;
      }
    },
  };
}

export function createInMemoryIdempotencyStore(): IdempotencyStore {
  const map = new Map<string, { requestHash: string; receiptJson: unknown }>();
  const k = (userId: string, key: string): string => `${userId}:${key}`;
  return {
    async get(userId, key) {
      return map.get(k(userId, key)) ?? null;
    },
    async put(input) {
      map.set(k(input.userId, input.key), { requestHash: input.requestHash, receiptJson: input.receiptJson });
    },
  };
}

export function createInMemoryReceiptStore(): ReceiptStore & { records: unknown[] } {
  const records: unknown[] = [];
  return {
    records,
    async record(input) {
      records.push(input);
    },
  };
}

export function createInMemoryAuditSink(): AuditSink & { entries: { action: string }[] } {
  const entries: { action: string }[] = [];
  return {
    entries,
    async record(entry) {
      entries.push({ action: entry.action });
    },
  };
}

export function createStaticAccountResolver(account: LinkedVenueAccount): AccountResolver {
  return {
    async get(userId, venueAccountId) {
      if (account.id !== venueAccountId) return null;
      return { ...account, userId };
    },
  };
}

export function createStaticLiveMarket(priceByOutcome: (outcomeId?: string) => string | undefined): LiveMarketPort {
  return {
    async getPrice(_venue: Venue, _marketId: string, outcomeId?: string) {
      return priceByOutcome(outcomeId);
    },
  };
}
