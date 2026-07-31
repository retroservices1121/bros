import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildL2Headers } from "./l2-auth";

describe("buildL2Headers", () => {
  const creds = {
    apiKey: "api-key-1",
    apiSecret: Buffer.from("super-secret").toString("base64"),
    passphrase: "pass-1",
  };

  it("produces the documented header set", () => {
    const headers = buildL2Headers({
      ...creds,
      address: "0xabc",
      method: "POST",
      path: "/order",
      body: '{"a":1}',
      timestamp: 1_700_000_000,
    });
    expect(Object.keys(headers).sort()).toEqual([
      "POLY_ADDRESS",
      "POLY_API_KEY",
      "POLY_PASSPHRASE",
      "POLY_SIGNATURE",
      "POLY_TIMESTAMP",
    ]);
    expect(headers.POLY_ADDRESS).toBe("0xabc");
    expect(headers.POLY_TIMESTAMP).toBe("1700000000");
  });

  it("signs HMAC-SHA256 over timestamp+METHOD+path+body with the decoded secret", () => {
    const ts = 1_700_000_000;
    const message = `${ts}POST/order{"a":1}`;
    const expected = createHmac("sha256", Buffer.from(creds.apiSecret, "base64"))
      .update(message)
      .digest("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");
    const headers = buildL2Headers({
      ...creds,
      address: "0xabc",
      method: "POST",
      path: "/order",
      body: '{"a":1}',
      timestamp: ts,
    });
    expect(headers.POLY_SIGNATURE).toBe(expected);
  });
});
