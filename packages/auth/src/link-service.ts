import { AuthError } from "./errors";
import { generateLinkCode, hashToken } from "./tokens";
import type { AuditSink, Clock, IdentityProvider, LinkTokenStore, UserStore } from "./ports";
import { systemClock } from "./ports";

export interface LinkServiceConfig {
  pepper: string;
  /** Link-code validity window in ms (default 10 min). */
  linkTtlMs?: number;
}

export interface LinkServiceDeps {
  linkTokens: LinkTokenStore;
  users: UserStore;
  audit: AuditSink;
  clock?: Clock;
  generateCode?: () => string;
}

export interface IssueLinkResult {
  code: string;
  expiresAt: string;
}

export interface CompleteLinkResult {
  userId: string;
  alreadyLinked: boolean;
}

const DEFAULT_LINK_TTL_MS = 10 * 60 * 1000;

/**
 * Bot account linking (README 10.3, 10.4). The website (authenticated) issues a
 * single-use code; the user presents it in Discord (`/link CODE`) or Telegram
 * (`/start TOKEN`). The bot forwards the code + its platform user id to the API,
 * which links the identity. Codes are single-use, short-lived, and stored only
 * as hashes.
 */
export class LinkService {
  private readonly clock: Clock;
  private readonly linkTtlMs: number;
  private readonly newCode: () => string;

  constructor(
    private readonly deps: LinkServiceDeps,
    private readonly config: LinkServiceConfig,
  ) {
    this.clock = deps.clock ?? systemClock;
    this.linkTtlMs = config.linkTtlMs ?? DEFAULT_LINK_TTL_MS;
    this.newCode = deps.generateCode ?? (() => generateLinkCode(8));
  }

  async issueLinkCode(userId: string, provider: IdentityProvider): Promise<IssueLinkResult> {
    const code = this.newCode();
    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + this.linkTtlMs);

    await this.deps.linkTokens.create({
      userId,
      provider,
      tokenHash: hashToken(code, this.config.pepper),
      expiresAt,
    });

    await this.deps.audit.record({
      userId,
      action: "integration.link_code_issued",
      detail: { provider },
    });

    return { code, expiresAt: expiresAt.toISOString() };
  }

  async completeLink(
    provider: IdentityProvider,
    code: string,
    externalUserId: string,
    correlationId?: string,
  ): Promise<CompleteLinkResult> {
    const now = this.clock.now();
    const tokenHash = hashToken(code.trim().toUpperCase(), this.config.pepper);
    const record = await this.deps.linkTokens.findByTokenHash(tokenHash);

    if (!record || record.provider !== provider) {
      throw new AuthError("LINK_TOKEN_NOT_FOUND", "Link code not found");
    }
    if (record.consumedAt) {
      throw new AuthError("LINK_TOKEN_CONSUMED", "Link code already used");
    }
    if (record.expiresAt.getTime() <= now.getTime()) {
      throw new AuthError("LINK_TOKEN_EXPIRED", "Link code expired");
    }

    // If this external identity is already linked to a different user, reject.
    const existingUserId = await this.deps.users.findUserIdByIdentity(provider, externalUserId);
    if (existingUserId && existingUserId !== record.userId) {
      throw new AuthError(
        "IDENTITY_ALREADY_LINKED",
        "This account is already linked to another user",
      );
    }

    await this.deps.linkTokens.consume(tokenHash, now);

    const alreadyLinked = existingUserId === record.userId;
    if (!alreadyLinked) {
      await this.deps.users.linkIdentity(record.userId, provider, externalUserId);
    }

    await this.deps.audit.record({
      userId: record.userId,
      action: "integration.linked",
      ...(correlationId !== undefined ? { correlationId } : {}),
      detail: { provider, alreadyLinked },
    });

    return { userId: record.userId, alreadyLinked };
  }
}
