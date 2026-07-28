import { describe, expect, it } from "vitest";
import { MockVenueAdapter } from "@app/venue-core";
import type { LinkedVenueAccount } from "@app/domain";
import { OrderFlowService } from "./service";
import type { Clock, OrderFlowDeps } from "./ports";
import type { DraftInput } from "./types";
import {
  createInMemoryAuditSink,
  createInMemoryDraftStore,
  createInMemoryIdempotencyStore,
  createInMemoryReceiptStore,
  createInMemorySecureTokenStore,
  createStaticAccountResolver,
  createStaticLiveMarket,
} from "./testing";

const ACCOUNT: LinkedVenueAccount = {
  id: "va1",
  userId: "u1",
  venue: "POLYMARKET",
  displayName: "Main",
  publicAccountIdentifier: "0xabc",
  walletAddress: "0xabc",
  connectionStatus: "CONNECTED",
};

const DRAFT_INPUT: DraftInput = {
  venueAccountId: "va1",
  venue: "POLYMARKET",
  instrumentType: "PREDICTION_BINARY",
  externalMarketId: "mock-election-2028",
  externalOutcomeId: "yes",
  side: "BUY",
  orderType: "LIMIT",
  amountType: "USD",
  amount: "40",
  limitPrice: "0.52",
  source: "WEB",
  marketTitle: "Will Candidate A win?",
  outcomeLabel: "Yes",
};

const SIGNED = { signature: "0xsignature", signerAddress: "0xabc", chainId: 137 };

function build(now: () => Date = () => new Date("2026-07-01T00:00:00.000Z")) {
  const adapter = new MockVenueAdapter({ venue: "POLYMARKET", now });
  const tokens = createInMemorySecureTokenStore();
  const receipts = createInMemoryReceiptStore();
  const audit = createInMemoryAuditSink();
  const deps: OrderFlowDeps = {
    drafts: createInMemoryDraftStore(),
    tokens,
    idempotency: createInMemoryIdempotencyStore(),
    receipts,
    audit,
    accounts: createStaticAccountResolver(ACCOUNT),
    liveMarket: createStaticLiveMarket(() => "0.52"),
    adapters: () => adapter,
    clock: { now } as Clock,
  };
  const service = new OrderFlowService(deps, {
    pepper: "test-pepper",
    appUrl: "http://localhost:3000",
  });
  return { service, tokens, receipts, audit };
}

describe("OrderFlowService", () => {
  it("runs draft -> signing-request -> submit and returns a receipt", async () => {
    const { service, receipts, audit } = build();
    const draft = await service.createDraft("u1", DRAFT_INPUT);
    expect(draft.status).toBe("DRAFT");
    expect(draft.reviewSummary?.estimatedShares).toBeDefined();

    const signing = await service.createSigningRequest("u1", draft.id);
    expect(signing.token).toBeTruthy();
    expect(signing.signingPayload).toBeDefined();

    const view = await service.loadByToken("u1", signing.token);
    expect(view.requiresReview).toBe(false);
    expect(view.status).toBe("AWAITING_SIGNATURE");

    const result = await service.submitSigned("u1", signing.token, SIGNED, "idem-1");
    expect(result.status).toBe("SUBMITTED");
    expect(result.idempotent).toBe(false);
    expect(result.externalOrderId).toContain("mock-order");
    expect(receipts.records).toHaveLength(1);
    expect(audit.entries.map((e) => e.action)).toContain("order.submitted");
  });

  it("submits once for duplicate clicks (same idempotency key)", async () => {
    const { service, receipts } = build();
    const draft = await service.createDraft("u1", DRAFT_INPUT);
    const signing = await service.createSigningRequest("u1", draft.id);

    const first = await service.submitSigned("u1", signing.token, SIGNED, "idem-dup");
    const second = await service.submitSigned("u1", signing.token, SIGNED, "idem-dup");

    expect(first.idempotent).toBe(false);
    expect(second.idempotent).toBe(true);
    expect(second.externalOrderId).toBe(first.externalOrderId);
    expect(receipts.records).toHaveLength(1); // submitted to venue only once
  });

  it("rejects the same idempotency key with different content", async () => {
    const { service } = build();
    const draft = await service.createDraft("u1", DRAFT_INPUT);
    const signing = await service.createSigningRequest("u1", draft.id);
    await service.submitSigned("u1", signing.token, SIGNED, "idem-x");
    await expect(
      service.submitSigned("u1", signing.token, { signature: "0xdifferent" }, "idem-x"),
    ).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
  });

  it("rejects an unsigned payload (verification fails)", async () => {
    const { service } = build();
    const draft = await service.createDraft("u1", DRAFT_INPUT);
    const signing = await service.createSigningRequest("u1", draft.id);
    await expect(
      service.submitSigned("u1", signing.token, { signature: "" }, "idem-2"),
    ).rejects.toMatchObject({ code: "SIGNATURE_INVALID" });
  });

  it("rejects an expired token", async () => {
    let current = new Date("2026-07-01T00:00:00.000Z");
    const { service } = build(() => current);
    const draft = await service.createDraft("u1", DRAFT_INPUT);
    const signing = await service.createSigningRequest("u1", draft.id);
    current = new Date(current.getTime() + 6 * 60 * 1000); // past 5-min TTL
    await expect(
      service.submitSigned("u1", signing.token, SIGNED, "idem-3"),
    ).rejects.toMatchObject({ code: "TOKEN_EXPIRED" });
  });

  it("rejects a token belonging to another user", async () => {
    const { service } = build();
    const draft = await service.createDraft("u1", DRAFT_INPUT);
    const signing = await service.createSigningRequest("u1", draft.id);
    await expect(
      service.submitSigned("u2", signing.token, SIGNED, "idem-4"),
    ).rejects.toMatchObject({ code: "TOKEN_MISMATCH" });
  });

  it("invalidates the signing token when the draft is edited", async () => {
    const { service } = build();
    const draft = await service.createDraft("u1", DRAFT_INPUT);
    const signing = await service.createSigningRequest("u1", draft.id);
    // Editing the amount must invalidate the outstanding token.
    await service.editDraft("u1", draft.id, { amount: "80" });
    await expect(
      service.submitSigned("u1", signing.token, SIGNED, "idem-5"),
    ).rejects.toMatchObject({ code: "TOKEN_CONSUMED" });
  });

  it("flags required re-review when the live price moved beyond threshold", async () => {
    const adapter = new MockVenueAdapter({ venue: "POLYMARKET" });
    let price = "0.52";
    const service = new OrderFlowService(
      {
        drafts: createInMemoryDraftStore(),
        tokens: createInMemorySecureTokenStore(),
        idempotency: createInMemoryIdempotencyStore(),
        receipts: createInMemoryReceiptStore(),
        audit: createInMemoryAuditSink(),
        accounts: createStaticAccountResolver(ACCOUNT),
        liveMarket: createStaticLiveMarket(() => price),
        adapters: () => adapter,
      },
      { pepper: "p", appUrl: "http://localhost:3000" },
    );
    const draft = await service.createDraft("u1", DRAFT_INPUT);
    const signing = await service.createSigningRequest("u1", draft.id);
    price = "0.60"; // moved 0.08 > 0.03 threshold
    const view = await service.loadByToken("u1", signing.token);
    expect(view.requiresReview).toBe(true);
  });
});
