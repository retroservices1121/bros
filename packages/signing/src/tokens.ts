import { createHash, randomBytes } from "node:crypto";

/** URL-safe random token with `bytes` of entropy (default 32). */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Peppered SHA-256 hash of a raw token, hex-encoded. Only hashes are stored. */
export function hashToken(rawToken: string, pepper: string): string {
  return createHash("sha256").update(pepper).update(":").update(rawToken).digest("hex");
}

/** Stable hash of the submission request for idempotency comparison. */
export function requestHash(parts: { draftId: string; fingerprint: string; signedPayload: unknown }): string {
  return createHash("sha256")
    .update(parts.draftId)
    .update("|")
    .update(parts.fingerprint)
    .update("|")
    .update(stableStringify(parts.signedPayload))
    .digest("hex");
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}
