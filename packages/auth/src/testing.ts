import type {
  AuditEntry,
  AuditSink,
  IdentityProvider,
  LinkTokenRecord,
  LinkTokenStore,
  NonceStore,
  SessionRecord,
  SessionStore,
  UserStore,
  WalletLinkInput,
  WalletNonceRecord,
} from "./ports";

/**
 * In-memory implementations of the auth ports for unit/integration tests and
 * local development without a database. NOT for production use.
 */

export function createInMemoryNonceStore(): NonceStore {
  const byNonce = new Map<string, WalletNonceRecord>();
  return {
    async create(record) {
      byNonce.set(record.nonce, { ...record, consumedAt: null });
    },
    async findByNonce(nonce) {
      const r = byNonce.get(nonce);
      return r ? { ...r } : null;
    },
    async consume(nonce, at) {
      const r = byNonce.get(nonce);
      if (r) r.consumedAt = at;
    },
  };
}

export interface InMemoryUserState {
  wallets: Map<string, string>; // `${address}:${chainId}` -> userId
  identities: Map<string, string>; // `${provider}:${externalUserId}` -> userId
  users: Set<string>;
}

export function createInMemoryUserStore(state?: InMemoryUserState): UserStore & {
  state: InMemoryUserState;
} {
  const s: InMemoryUserState = state ?? {
    wallets: new Map(),
    identities: new Map(),
    users: new Set(),
  };
  let counter = 0;
  return {
    state: s,
    async findUserIdByWallet(walletAddress, chainId) {
      return s.wallets.get(`${walletAddress}:${chainId}`) ?? null;
    },
    async createUser() {
      const id = `user_${++counter}`;
      s.users.add(id);
      return id;
    },
    async linkWallet(input: WalletLinkInput) {
      s.wallets.set(`${input.walletAddress}:${input.chainId}`, input.userId);
    },
    async findUserIdByIdentity(provider: IdentityProvider, externalUserId) {
      return s.identities.get(`${provider}:${externalUserId}`) ?? null;
    },
    async linkIdentity(userId, provider: IdentityProvider, externalUserId) {
      s.identities.set(`${provider}:${externalUserId}`, userId);
    },
  };
}

export function createInMemorySessionStore(): SessionStore {
  const byHash = new Map<string, SessionRecord>();
  let counter = 0;
  return {
    async create(input) {
      const id = `sess_${++counter}`;
      byHash.set(input.tokenHash, {
        id,
        userId: input.userId,
        expiresAt: input.expiresAt,
        revokedAt: null,
      });
      return id;
    },
    async findByTokenHash(tokenHash) {
      const r = byHash.get(tokenHash);
      return r ? { ...r } : null;
    },
    async revoke(tokenHash, at) {
      const r = byHash.get(tokenHash);
      if (r && !r.revokedAt) r.revokedAt = at;
    },
  };
}

export function createInMemoryLinkTokenStore(): LinkTokenStore {
  const byHash = new Map<string, LinkTokenRecord>();
  return {
    async create(input) {
      byHash.set(input.tokenHash, {
        userId: input.userId,
        provider: input.provider,
        expiresAt: input.expiresAt,
        consumedAt: null,
      });
    },
    async findByTokenHash(tokenHash) {
      const r = byHash.get(tokenHash);
      return r ? { ...r } : null;
    },
    async consume(tokenHash, at) {
      const r = byHash.get(tokenHash);
      if (r) r.consumedAt = at;
    },
  };
}

export function createInMemoryAuditSink(): AuditSink & { entries: AuditEntry[] } {
  const entries: AuditEntry[] = [];
  return {
    entries,
    async record(entry) {
      entries.push(entry);
    },
  };
}
