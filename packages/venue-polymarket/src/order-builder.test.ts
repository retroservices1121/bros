import { describe, expect, it } from "vitest";
import {
  CTF_EXCHANGE,
  buildOrder,
  computeAmounts,
  orderTypedData,
  toBuilderBytes32,
} from "./order-builder";

describe("order-builder", () => {
  it("computes BUY amounts in 6-decimal base units", () => {
    const { makerAmount, takerAmount } = computeAmounts("BUY", "0.5", "100");
    expect(makerAmount).toBe("50000000"); // 50 USDC
    expect(takerAmount).toBe("100000000"); // 100 shares
  });

  it("computes SELL amounts (shares in, USDC out)", () => {
    const { makerAmount, takerAmount } = computeAmounts("SELL", "0.5", "100");
    expect(makerAmount).toBe("100000000");
    expect(takerAmount).toBe("50000000");
  });

  it("embeds the builder code as a bytes32 field", () => {
    const order = buildOrder({
      tokenId: "111",
      side: "BUY",
      price: "0.5",
      size: "100",
      signer: "0x1111111111111111111111111111111111111111",
      builderCode: "0xabcdef",
      timestampSeconds: 1_700_000_000,
      salt: "12345",
    });
    expect(order.builder).toBe(`0x${"abcdef".padStart(64, "0")}`);
    expect(order.side).toBe(0);
    expect(order.maker).toBe(order.signer);
  });

  it("defaults builder to zero when no code is configured (no attribution)", () => {
    const order = buildOrder({
      tokenId: "1",
      side: "BUY",
      price: "0.5",
      size: "1",
      signer: "0x1111111111111111111111111111111111111111",
      timestampSeconds: 1,
      salt: "1",
    });
    expect(order.builder).toBe(`0x${"0".repeat(64)}`);
  });

  it("serializes an address builder code left-padded and a string code right-padded", () => {
    expect(toBuilderBytes32("0x00000000000000000000000000000000000000ff")).toBe(
      `0x${"00000000000000000000000000000000000000ff".padStart(64, "0")}`,
    );
    const strCode = toBuilderBytes32("acme");
    expect(strCode.startsWith(`0x${Buffer.from("acme", "utf8").toString("hex")}`)).toBe(true);
    expect(strCode).toHaveLength(66);
  });

  it("builds EIP-712 typed data with the Polymarket domain and Order type", () => {
    const order = buildOrder({
      tokenId: "1",
      side: "BUY",
      price: "0.5",
      size: "1",
      signer: "0x1111111111111111111111111111111111111111",
      timestampSeconds: 1,
      salt: "1",
    });
    const typed = orderTypedData(order);
    expect(typed.domain.chainId).toBe(137);
    expect(typed.domain.verifyingContract).toBe(CTF_EXCHANGE.standard);
    expect(typed.types.Order.some((f) => f.name === "builder" && f.type === "bytes32")).toBe(true);
    expect(typed.primaryType).toBe("Order");
  });
});
