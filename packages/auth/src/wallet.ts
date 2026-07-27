import { getAddress, isAddress, verifyMessage, type Hex } from "viem";

/**
 * Wallet login message construction and signature verification (README 10.2).
 *
 * We NEVER receive or store a private key. The user signs a human-readable
 * message in their wallet; we verify the signature recovers to the claimed
 * public address. Verification supports EOAs and (via viem) ERC-1271 smart
 * accounts.
 */

export interface LoginMessageParams {
  domain: string;
  walletAddress: string;
  chainId: number;
  nonce: string;
  issuedAt: string; // ISO 8601
}

/** Build the exact human-readable message the wallet will sign. */
export function buildLoginMessage(params: LoginMessageParams): string {
  const address = normalizeAddress(params.walletAddress);
  return [
    `${params.domain} wants you to sign in with your Ethereum account:`,
    address,
    "",
    "Sign in to the Trading Terminal. This request will not trigger a blockchain transaction or cost any gas.",
    "",
    `URI: https://${params.domain}`,
    `Chain ID: ${params.chainId}`,
    `Nonce: ${params.nonce}`,
    `Issued At: ${params.issuedAt}`,
  ].join("\n");
}

/** Normalize to EIP-55 checksummed address; throws if invalid. */
export function normalizeAddress(address: string): `0x${string}` {
  if (!isAddress(address)) {
    throw new Error(`Invalid wallet address: ${address}`);
  }
  return getAddress(address);
}

/** Lowercased address for stable storage/indexing keys. */
export function canonicalAddressKey(address: string): string {
  return normalizeAddress(address).toLowerCase();
}

export interface VerifySignatureParams {
  walletAddress: string;
  message: string;
  signature: string;
}

/**
 * Verify a personal_sign signature over `message` recovers to `walletAddress`.
 * Returns true/false; never throws on a bad signature (only on bad address).
 */
export async function verifyWalletSignature(params: VerifySignatureParams): Promise<boolean> {
  const address = normalizeAddress(params.walletAddress);
  try {
    return await verifyMessage({
      address,
      message: params.message,
      signature: params.signature as Hex,
    });
  } catch {
    return false;
  }
}
