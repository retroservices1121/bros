import { describe, expect, it } from "vitest";
import { generateLinkCode, generateToken, hashToken, safeEqualHex } from "./tokens";

describe("tokens", () => {
  it("generates high-entropy unique tokens", () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThan(20);
  });

  it("link codes use an unambiguous alphabet and fixed length", () => {
    const code = generateLinkCode(8);
    expect(code).toHaveLength(8);
    expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]+$/);
  });

  it("hashing is deterministic per pepper and hides the raw token", () => {
    const raw = "secret-token";
    expect(hashToken(raw, "pepper")).toBe(hashToken(raw, "pepper"));
    expect(hashToken(raw, "pepper")).not.toBe(hashToken(raw, "other-pepper"));
    expect(hashToken(raw, "pepper")).not.toContain(raw);
  });

  it("safeEqualHex compares equal-length hex safely", () => {
    const h = hashToken("x", "p");
    expect(safeEqualHex(h, h)).toBe(true);
    expect(safeEqualHex(h, hashToken("y", "p"))).toBe(false);
    expect(safeEqualHex("abcd", "ab")).toBe(false);
  });
});
