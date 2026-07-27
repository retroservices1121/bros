import { describe, expect, it } from "vitest";
import * as m from "./money";

describe("money — decimal-safe arithmetic", () => {
  it("adds without floating point error", () => {
    // 0.1 + 0.2 === 0.3 (float would give 0.30000000000000004)
    expect(m.add("0.1", "0.2")).toBe("0.3");
  });

  it("multiplies share math precisely", () => {
    expect(m.mul("0.53", "1000")).toBe("530");
  });

  it("computes payout: shares * (1 - price) style maths", () => {
    // 100 shares bought at 0.4 -> max payout 100, cost 40, max profit 60
    const shares = "100";
    const price = "0.4";
    const cost = m.mul(shares, price);
    expect(cost).toBe("40");
    const maxProfit = m.sub(shares, cost);
    expect(maxProfit).toBe("60");
  });

  it("throws on division by zero", () => {
    expect(() => m.div("1", "0")).toThrow(/Division by zero/);
  });

  it("rejects non-finite numbers", () => {
    expect(() => m.toDecimal(Number.POSITIVE_INFINITY)).toThrow(m.MoneyError);
    expect(() => m.toDecimal(Number.NaN)).toThrow(m.MoneyError);
  });

  it("compares correctly", () => {
    expect(m.gt("1.00001", "1")).toBe(true);
    expect(m.lt("1", "1.00001")).toBe(true);
    expect(m.compare("2", "2")).toBe(0);
  });

  it("computes percentOf and guards zero total", () => {
    expect(m.percentOf("25", "200")).toBe("12.5");
    expect(m.percentOf("5", "0")).toBe("0");
  });

  it("clamps within bounds", () => {
    expect(m.clamp("5", "0", "10")).toBe("5");
    expect(m.clamp("-1", "0", "10")).toBe("0");
    expect(m.clamp("11", "0", "10")).toBe("10");
  });

  it("validates decimal strings", () => {
    expect(m.isValidDecimalString("123.45")).toBe(true);
    expect(m.isValidDecimalString("not-a-number")).toBe(false);
    expect(m.isValidDecimalString("")).toBe(false);
  });

  it("min/max across many values", () => {
    expect(m.min("3", "1", "2")).toBe("1");
    expect(m.max("3", "1", "2")).toBe("3");
  });
});
