import { describe, expect, it } from "vitest";
import { privateKeyToAccount } from "viem/accounts";
import type { LinkedVenueAccount, UnifiedOrderIntent } from "@app/domain";
import type { FetchLike, HttpResponse } from "./http";
import { PolymarketAdapter } from "./polymarket-adapter";
import { orderMessage, orderTypedData, toBuilderBytes32, type PolymarketOrder } from "./order-builder";

const signer = privateKeyToAccount(
  "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
);
const BUILDER_CODE = "0x00000000000000000000000000000000000000ab";

const CONFIG = {
  clobUrl: "https://clob.test",
  gammaUrl: "https://gamma.test",
  wsUrl: "wss://ws.test/ws",
  tradingEnabled: true,
  builder: { builderCode: BUILDER_CODE, apiKey: "k" },
};

const account: LinkedVenueAccount = {
  id: "va1",
  userId: "u1",
  venue: "POLYMARKET",
  displayName: "Main",
  publicAccountIdentifier: signer.address,
  walletAddress: signer.address,
  connectionStatus: "CONNECTED",
};

const intent: UnifiedOrderIntent = {
  id: "intent-1",
  userId: "u1",
  venue: "POLYMARKET",
  venueAccountId: "va1",
  instrumentType: "PREDICTION_BINARY",
  externalMarketId: "cond1",
  externalOutcomeId: "111",
  side: "BUY",
  orderType: "LIMIT",
  amountType: "USD",
  amount: "40",
  limitPrice: "0.5",
  expiresAt: "2030-01-01T00:00:00.000Z",
  source: "WEB",
  idempotencyKey: "k1",
};

function jsonResponse(payload: unknown, ok = true, status = 200): HttpResponse {
  return { ok, status, json: async () => payload, text: async () => JSON.stringify(payload) };
}

function makeAdapter(overrides: Partial<ConstructorParameters<typeof PolymarketAdapter>[0]> = {}) {
  const posted: { url: string; headers?: Record<string, string> }[] = [];
  const tradeFetch: FetchLike = async (url, init) => {
    posted.push({ url, ...(init?.headers ? { headers: init.headers } : {}) });
    return jsonResponse({ orderID: "0xorder123", status: "matched", success: true });
  };
  const adapter = new PolymarketAdapter(
    { ...CONFIG, ...overrides },
    {
      tradeFetch,
      saltFn: () => "12345",
      now: () => new Date("2026-07-01T00:00:00.000Z"),
      clobCredentials: () => ({ apiKey: "k", apiSecret: Buffer.from("s").toString("base64"), passphrase: "p" }),
      socketFactory: () => ({ send: () => {}, close: () => {} }),
    },
  );
  return { adapter, posted };
}

async function sign(order: PolymarketOrder): Promise<string> {
  const typed = orderTypedData(order);
  return signer.signTypedData({
    domain: typed.domain as never,
    types: typed.types as never,
    primaryType: "Order",
    message: orderMessage(order) as never,
  });
}

describe("PolymarketAdapter — live trading with builder attribution", () => {
  it("prepares an order with the builder code embedded", async () => {
    const { adapter } = makeAdapter();
    const prepared = await adapter.prepareOrder(account, intent);
    const order = (prepared.signingPayload as { order: PolymarketOrder }).order;
    expect(order.builder).toBe(toBuilderBytes32(BUILDER_CODE));
    expect(order.makerAmount).toBe("40000000"); // 40 USDC (80 shares @ 0.5)
    expect(prepared.orderFingerprint).toMatch(/^pmfp_/);
  });

  it("verifies a wallet signature over the exact prepared order", async () => {
    const { adapter } = makeAdapter();
    const prepared = await adapter.prepareOrder(account, intent);
    const order = (prepared.signingPayload as { order: PolymarketOrder }).order;
    const signature = await sign(order);
    const verified = await adapter.verifySignedOrder(prepared, { signature });
    expect(verified.signerAddress.toLowerCase()).toBe(signer.address.toLowerCase());
    expect((verified.signedPayload as { order: PolymarketOrder }).order.builder).toBe(
      toBuilderBytes32(BUILDER_CODE),
    );
  });

  it("rejects an order whose builder attribution was stripped", async () => {
    const { adapter } = makeAdapter();
    const prepared = await adapter.prepareOrder(account, intent);
    const order = (prepared.signingPayload as { order: PolymarketOrder }).order;
    order.builder = `0x${"0".repeat(64)}`; // strip attribution
    const signature = await sign(order);
    await expect(adapter.verifySignedOrder(prepared, { signature })).rejects.toMatchObject({
      code: "ORDER_REJECTED",
    });
  });

  it("rejects a signature from the wrong wallet", async () => {
    const { adapter } = makeAdapter();
    const prepared = await adapter.prepareOrder(account, intent);
    await expect(
      adapter.verifySignedOrder(prepared, { signature: "0xdeadbeef" }),
    ).rejects.toMatchObject({ code: "INVALID_SIGNATURE" });
  });

  it("submits the signed order to the CLOB with L2 auth headers", async () => {
    const { adapter, posted } = makeAdapter();
    const prepared = await adapter.prepareOrder(account, intent);
    const order = (prepared.signingPayload as { order: PolymarketOrder }).order;
    const verified = await adapter.verifySignedOrder(prepared, { signature: await sign(order) });
    const receipt = await adapter.submitSignedOrder(account, verified);
    expect(receipt.externalOrderId).toBe("0xorder123");
    expect(receipt.status).toBe("FILLED");
    expect(posted[0]!.url).toBe("https://clob.test/order");
    expect(posted[0]!.headers?.POLY_API_KEY).toBe("k");
    expect(posted[0]!.headers?.POLY_SIGNATURE).toBeTruthy();
  });

  it("gates all trading behind the trading flag", async () => {
    const { adapter } = makeAdapter({ tradingEnabled: false });
    await expect(adapter.prepareOrder(account, intent)).rejects.toMatchObject({
      code: "UNSUPPORTED_OPERATION",
    });
  });

  it("requires CLOB credentials to submit", async () => {
    const adapter = new PolymarketAdapter(CONFIG, {
      tradeFetch: async () => jsonResponse({}),
      saltFn: () => "1",
      now: () => new Date("2026-07-01T00:00:00Z"),
      socketFactory: () => ({ send: () => {}, close: () => {} }),
      // no clobCredentials
    });
    const prepared = await adapter.prepareOrder(account, intent);
    const order = (prepared.signingPayload as { order: PolymarketOrder }).order;
    const verified = await adapter.verifySignedOrder(prepared, { signature: await sign(order) });
    await expect(adapter.submitSignedOrder(account, verified)).rejects.toMatchObject({
      code: "AUTH_EXPIRED",
    });
  });
});
