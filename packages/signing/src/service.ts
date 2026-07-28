import {
  abs,
  gt,
  isVenueError,
  sub,
  type PreparedOrder,
  type UnifiedOrderIntent,
} from "@app/domain";
import { buildPredictionReview } from "./calculator";
import { OrderFlowError } from "./errors";
import { generateToken as defaultGenerateToken, hashToken, requestHash } from "./tokens";
import { systemClock, type Clock, type OrderFlowConfig, type OrderFlowDeps } from "./ports";
import type {
  ConfirmationView,
  DraftInput,
  DraftRecord,
  ReviewSummary,
  SigningRequest,
  SubmitResult,
} from "./types";

const DEFAULT_TOKEN_TTL_MS = 5 * 60 * 1000;
const DEFAULT_PRICE_MOVE_THRESHOLD = "0.03";

// Editing is allowed until submission; editing while AWAITING_SIGNATURE
// invalidates the outstanding token and returns the draft to DRAFT (README 12.2).
const EDITABLE: ReadonlySet<DraftRecord["status"]> = new Set([
  "DRAFT",
  "AWAITING_REVIEW",
  "AWAITING_SIGNATURE",
]);

/**
 * Non-custodial order flow (README 3.3, 12). The server NEVER signs with a user
 * key: it prepares an order, hands the wallet a payload to sign in the browser,
 * verifies the returned signature, and submits. Bots may create drafts, but only
 * a website wallet signature authorizes submission.
 */
export class OrderFlowService {
  private readonly clock: Clock;
  private readonly tokenTtlMs: number;
  private readonly priceMoveThreshold: string;
  private readonly newToken: () => string;

  constructor(
    private readonly deps: OrderFlowDeps,
    private readonly config: OrderFlowConfig,
  ) {
    this.clock = deps.clock ?? systemClock;
    this.tokenTtlMs = config.tokenTtlMs ?? DEFAULT_TOKEN_TTL_MS;
    this.priceMoveThreshold = config.priceMoveThreshold ?? DEFAULT_PRICE_MOVE_THRESHOLD;
    this.newToken = deps.generateToken ?? (() => defaultGenerateToken(32));
  }

  async createDraft(userId: string, input: DraftInput): Promise<DraftRecord> {
    const price = await this.resolvePrice(input);
    const review = buildPredictionReview(input, price);
    const nowIso = this.clock.now().toISOString();
    const draft: DraftRecord = {
      ...input,
      id: `draft_${this.newToken().slice(0, 16)}`,
      userId,
      status: "DRAFT",
      reviewSummary: review,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await this.deps.drafts.create(draft);
    await this.audit(userId, "order.draft_created", { draftId: draft.id, venue: input.venue });
    return draft;
  }

  async getDraft(userId: string, id: string): Promise<DraftRecord> {
    const draft = await this.deps.drafts.get(id);
    if (!draft || draft.userId !== userId) {
      throw new OrderFlowError("DRAFT_NOT_FOUND", "Order draft not found");
    }
    return draft;
  }

  async editDraft(userId: string, id: string, patch: Partial<DraftInput>): Promise<DraftRecord> {
    const draft = await this.getDraft(userId, id);
    if (!EDITABLE.has(draft.status)) {
      throw new OrderFlowError("INVALID_STATE", `Draft in state ${draft.status} is not editable`);
    }
    const merged: DraftRecord = { ...draft, ...patch, updatedAt: this.clock.now().toISOString() };
    const price = await this.resolvePrice(merged);
    merged.reviewSummary = buildPredictionReview(merged, price);
    merged.status = "DRAFT";
    // Any change invalidates prior signing tokens (README 12.2).
    merged.orderFingerprint = undefined as unknown as string | undefined;
    merged.signingPayload = undefined;
    await this.deps.tokens.invalidateForDraft(id, this.clock.now());
    await this.deps.drafts.update(merged);
    return merged;
  }

  async reviewDraft(userId: string, id: string): Promise<ReviewSummary> {
    const draft = await this.getDraft(userId, id);
    await this.assertNotBlocked(draft);
    draft.status = "AWAITING_REVIEW";
    draft.updatedAt = this.clock.now().toISOString();
    await this.deps.drafts.update(draft);
    return draft.reviewSummary ?? buildPredictionReview(draft, await this.resolvePrice(draft));
  }

  async createSigningRequest(
    userId: string,
    id: string,
    opts: { source?: string; sourceUserId?: string } = {},
  ): Promise<SigningRequest> {
    const draft = await this.getDraft(userId, id);
    if (draft.status !== "DRAFT" && draft.status !== "AWAITING_REVIEW") {
      throw new OrderFlowError("INVALID_STATE", `Cannot sign a draft in state ${draft.status}`);
    }
    await this.assertNotBlocked(draft);

    const account = await this.deps.accounts.get(userId, draft.venueAccountId);
    if (!account) throw new OrderFlowError("VALIDATION_ERROR", "Venue account not found");

    const adapter = this.deps.adapters(draft.venue);
    const now = this.clock.now();
    const intent = this.toIntent(draft, now);
    const prepared = await adapter.prepareOrder(account, intent);

    const review = draft.reviewSummary ?? buildPredictionReview(draft, await this.resolvePrice(draft));
    const rawToken = this.newToken();
    const tokenExpiry = new Date(
      Math.min(now.getTime() + this.tokenTtlMs, Date.parse(prepared.expiresAt) || Infinity),
    );

    await this.deps.tokens.create({
      tokenHash: hashToken(rawToken, this.config.pepper),
      draftId: draft.id,
      userId,
      source: opts.source ?? draft.source,
      ...(opts.sourceUserId ? { sourceUserId: opts.sourceUserId } : {}),
      expiresAt: tokenExpiry,
    });

    draft.status = "AWAITING_SIGNATURE";
    draft.orderFingerprint = prepared.orderFingerprint;
    draft.signingPayload = prepared.signingPayload;
    draft.signingExpiresAt = prepared.expiresAt;
    draft.priceSnapshot = review.price;
    draft.updatedAt = now.toISOString();
    await this.deps.drafts.update(draft);

    await this.audit(userId, "order.signing_request", {
      draftId: draft.id,
      source: opts.source ?? draft.source,
    });

    return {
      token: rawToken,
      draftId: draft.id,
      signingPayload: prepared.signingPayload,
      orderFingerprint: prepared.orderFingerprint,
      expiresAt: tokenExpiry.toISOString(),
      review,
    };
  }

  /** Load the confirmation view for a token, re-fetching live price (README 12.2). */
  async loadByToken(userId: string, rawToken: string): Promise<ConfirmationView> {
    const { draft } = await this.resolveToken(userId, rawToken);
    const livePrice = await this.deps.liveMarket.getPrice(
      draft.venue,
      draft.externalMarketId,
      draft.externalOutcomeId,
    );
    const requiresReview = this.priceMovedTooMuch(draft.priceSnapshot, livePrice);
    return {
      draftId: draft.id,
      status: draft.status,
      review: draft.reviewSummary ?? buildPredictionReview(draft, await this.resolvePrice(draft)),
      signingPayload: draft.signingPayload,
      ...(livePrice ? { livePrice } : {}),
      requiresReview,
      expiresAt: draft.signingExpiresAt ?? "",
    };
  }

  async submitSigned(
    userId: string,
    rawToken: string,
    signedPayload: unknown,
    idempotencyKey: string,
  ): Promise<SubmitResult> {
    // Idempotency (README 12.4) is checked FIRST — a repeated click after the
    // token was consumed by the first submit must still return the original.
    const reqHash = requestHash({ draftId: idempotencyKey, fingerprint: "", signedPayload });
    const existing = await this.deps.idempotency.get(userId, idempotencyKey);
    if (existing) {
      if (existing.requestHash !== reqHash) {
        throw new OrderFlowError("IDEMPOTENCY_CONFLICT", "Idempotency key reused with different order");
      }
      return { ...(existing.receiptJson as SubmitResult), idempotent: true };
    }

    const { record, hash, draft } = await this.resolveToken(userId, rawToken);
    if (draft.status !== "AWAITING_SIGNATURE") {
      throw new OrderFlowError("INVALID_STATE", `Draft not awaiting signature (${draft.status})`);
    }

    const account = await this.deps.accounts.get(userId, draft.venueAccountId);
    if (!account) throw new OrderFlowError("VALIDATION_ERROR", "Venue account not found");
    await this.assertNotBlocked(draft);

    const adapter = this.deps.adapters(draft.venue);
    const prepared = this.reconstructPrepared(draft);

    let verified;
    try {
      verified = await adapter.verifySignedOrder(prepared, signedPayload);
    } catch (error) {
      if (isVenueError(error) && error.code === "INVALID_SIGNATURE") {
        throw new OrderFlowError("SIGNATURE_INVALID", "Signature verification failed");
      }
      throw error;
    }

    draft.status = "SUBMITTING";
    await this.deps.drafts.update(draft);

    const receipt = await adapter.submitSignedOrder(account, verified);

    await this.deps.tokens.consume(hash, this.clock.now());
    await this.deps.receipts.record({
      userId,
      draftId: draft.id,
      venue: draft.venue,
      externalOrderId: receipt.externalOrderId,
      ...(receipt.executionPrice ? { executionPrice: receipt.executionPrice } : {}),
      receiptJson: receipt,
    });

    const result: SubmitResult = {
      status: "SUBMITTED",
      externalOrderId: receipt.externalOrderId,
      ...(receipt.executionPrice ? { executionPrice: receipt.executionPrice } : {}),
      receipt,
      idempotent: false,
    };
    await this.deps.idempotency.put({ userId, key: idempotencyKey, requestHash: reqHash, receiptJson: result });

    draft.status = "SUBMITTED";
    draft.updatedAt = this.clock.now().toISOString();
    await this.deps.drafts.update(draft);

    await this.audit(userId, "order.submitted", {
      draftId: draft.id,
      externalOrderId: receipt.externalOrderId,
      source: record.source,
    });

    return result;
  }

  async cancelDraft(userId: string, id: string): Promise<DraftRecord> {
    const draft = await this.getDraft(userId, id);
    if (draft.status === "SUBMITTED") {
      throw new OrderFlowError("INVALID_STATE", "Submitted orders cannot be cancelled as drafts");
    }
    draft.status = "CANCELLED";
    draft.updatedAt = this.clock.now().toISOString();
    await this.deps.tokens.invalidateForDraft(id, this.clock.now());
    await this.deps.drafts.update(draft);
    await this.audit(userId, "order.draft_cancelled", { draftId: id });
    return draft;
  }

  // --- helpers ---

  private async resolveToken(
    userId: string,
    rawToken: string,
  ): Promise<{ record: NonNullable<Awaited<ReturnType<OrderFlowDeps["tokens"]["findByHash"]>>>; hash: string; draft: DraftRecord }> {
    const hash = hashToken(rawToken, this.config.pepper);
    const record = await this.deps.tokens.findByHash(hash);
    if (!record) throw new OrderFlowError("TOKEN_NOT_FOUND", "Confirmation link not found");
    if (record.userId !== userId) throw new OrderFlowError("TOKEN_MISMATCH", "Confirmation link mismatch");
    if (record.consumedAt) throw new OrderFlowError("TOKEN_CONSUMED", "Confirmation link already used");
    if (record.expiresAt.getTime() <= this.clock.now().getTime()) {
      throw new OrderFlowError("TOKEN_EXPIRED", "Confirmation link expired");
    }
    const draft = await this.deps.drafts.get(record.draftId);
    if (!draft || draft.userId !== userId) throw new OrderFlowError("DRAFT_NOT_FOUND", "Order draft not found");
    return { record, hash, draft };
  }

  private reconstructPrepared(draft: DraftRecord): PreparedOrder {
    return {
      intentId: draft.id,
      venue: draft.venue,
      signingPayload: draft.signingPayload,
      orderFingerprint: draft.orderFingerprint ?? "",
      expiresAt: draft.signingExpiresAt ?? "",
      reviewSummary: {},
    };
  }

  private toIntent(draft: DraftRecord, now: Date): UnifiedOrderIntent {
    const intent: UnifiedOrderIntent = {
      id: draft.id,
      userId: draft.userId,
      venue: draft.venue,
      venueAccountId: draft.venueAccountId,
      instrumentType: draft.instrumentType,
      externalMarketId: draft.externalMarketId,
      side: draft.side,
      orderType: draft.orderType,
      amountType: draft.amountType,
      amount: draft.amount,
      expiresAt: new Date(now.getTime() + this.tokenTtlMs).toISOString(),
      source: draft.source,
      idempotencyKey: `draft:${draft.id}`,
    };
    if (draft.externalOutcomeId) intent.externalOutcomeId = draft.externalOutcomeId;
    if (draft.limitPrice) intent.limitPrice = draft.limitPrice;
    if (draft.leverage) intent.leverage = draft.leverage;
    if (draft.reduceOnly !== undefined) intent.reduceOnly = draft.reduceOnly;
    if (draft.takeProfit) intent.takeProfit = draft.takeProfit;
    if (draft.stopLoss) intent.stopLoss = draft.stopLoss;
    if (draft.sourceContextId) intent.sourceContextId = draft.sourceContextId;
    return intent;
  }

  private async resolvePrice(input: DraftInput): Promise<string> {
    if (input.limitPrice) return input.limitPrice;
    const live = await this.deps.liveMarket.getPrice(
      input.venue,
      input.externalMarketId,
      input.externalOutcomeId,
    );
    if (!live) throw new OrderFlowError("VALIDATION_ERROR", "No price available for market order");
    return live;
  }

  private priceMovedTooMuch(snapshot?: string, live?: string): boolean {
    if (!snapshot || !live) return false;
    try {
      return gt(abs(sub(live, snapshot)), this.priceMoveThreshold);
    } catch {
      return false;
    }
  }

  private async assertNotBlocked(draft: DraftRecord): Promise<void> {
    if (!this.deps.validator) return;
    const result = await this.deps.validator.validate(draft);
    if (result.decision === "BLOCK") {
      throw new OrderFlowError("BLOCKED_BY_RISK", (result.reasons ?? ["Blocked by risk policy"]).join("; "));
    }
  }

  private async audit(userId: string, action: string, detail: Record<string, unknown>): Promise<void> {
    await this.deps.audit.record({ userId, action, detail });
  }
}
