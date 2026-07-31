import { createHmac } from "node:crypto";

/**
 * Polymarket CLOB L2 authentication headers (builder docs).
 *   message   = timestamp + METHOD + path + body
 *   signature = urlsafeBase64WithPadding( HMAC-SHA256(base64Decode(apiSecret), message) )
 *
 * These are per-account CLOB API credentials (NOT wallet keys). Under the
 * CLIENT_ONLY policy they are ephemeral and never persisted (README 11).
 */
export interface ClobApiCredentials {
  apiKey: string;
  apiSecret: string;
  passphrase: string;
}

export interface L2SignParams extends ClobApiCredentials {
  address: string;
  method: string;
  path: string;
  body: string;
  timestamp: number;
}

export function buildL2Headers(params: L2SignParams): Record<string, string> {
  const message = `${params.timestamp}${params.method}${params.path}${params.body}`;
  const signature = urlSafeBase64(
    createHmac("sha256", Buffer.from(params.apiSecret, "base64")).update(message).digest(),
  );
  return {
    POLY_ADDRESS: params.address,
    POLY_API_KEY: params.apiKey,
    POLY_PASSPHRASE: params.passphrase,
    POLY_SIGNATURE: signature,
    POLY_TIMESTAMP: String(params.timestamp),
  };
}

function urlSafeBase64(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_");
}
