import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Opaque token utilities. We generate high-entropy random tokens, hand the RAW
 * token to the user/cookie, and persist only a peppered SHA-256 HASH. Lookups
 * are by hash, so a database leak never exposes usable tokens (README 12.2, 23).
 */

/** Generate a URL-safe random token with `bytes` of entropy (default 32). */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Generate a short, human-typable link code (uppercase, unambiguous chars). */
export function generateLinkCode(length = 8): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L
  const bytesBuf = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += alphabet[bytesBuf[i]! % alphabet.length];
  }
  return out;
}

/** Peppered SHA-256 hash of a raw token, hex-encoded. */
export function hashToken(rawToken: string, pepper: string): string {
  return createHash("sha256").update(pepper).update(":").update(rawToken).digest("hex");
}

/** Constant-time equality for two hex hashes of equal length. */
export function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}
