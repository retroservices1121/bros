/**
 * Ports (interfaces) for the auth domain. The core services depend only on
 * these, so they are fully unit-testable with in-memory fakes and backed by
 * Prisma in production.
 *
 * NONE of these store private keys, seed phrases, or wallet-export material.
 */

export type IdentityProvider = "DISCORD" | "TELEGRAM";

export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

export interface WalletNonceRecord {
  walletAddress: string;
  nonce: string;
  domain: string;
  chainId: number;
  issuedAt: Date;
  expiresAt: Date;
  consumedAt: Date | null;
}

export interface NonceStore {
  create(record: Omit<WalletNonceRecord, "consumedAt">): Promise<void>;
  findByNonce(nonce: string): Promise<WalletNonceRecord | null>;
  consume(nonce: string, at: Date): Promise<void>;
}

export interface WalletLinkInput {
  userId: string;
  walletAddress: string;
  chainId: number;
  walletType?: string;
  verifiedAt: Date;
}

export interface UserStore {
  findUserIdByWallet(walletAddress: string, chainId: number): Promise<string | null>;
  createUser(): Promise<string>;
  linkWallet(input: WalletLinkInput): Promise<void>;
  findUserIdByIdentity(provider: IdentityProvider, externalUserId: string): Promise<string | null>;
  linkIdentity(userId: string, provider: IdentityProvider, externalUserId: string): Promise<void>;
}

export interface SessionRecord {
  id: string;
  userId: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface CreateSessionInput {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  userAgent?: string;
  ipHash?: string;
}

export interface SessionStore {
  create(input: CreateSessionInput): Promise<string>;
  findByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
  revoke(tokenHash: string, at: Date): Promise<void>;
}

export interface LinkTokenRecord {
  userId: string;
  provider: IdentityProvider;
  expiresAt: Date;
  consumedAt: Date | null;
}

export interface LinkTokenStore {
  create(input: {
    userId: string;
    provider: IdentityProvider;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<LinkTokenRecord | null>;
  consume(tokenHash: string, at: Date): Promise<void>;
}

export interface AuditEntry {
  userId?: string;
  action: string;
  correlationId?: string;
  detail?: Record<string, unknown>;
}

export interface AuditSink {
  record(entry: AuditEntry): Promise<void>;
}
