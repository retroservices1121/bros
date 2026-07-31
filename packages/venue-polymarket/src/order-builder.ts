import { Decimal } from "@app/domain";

/**
 * Polymarket CLOB order construction with Builders Program attribution.
 *
 * The builder code is embedded in the signed EIP-712 order as the `builder`
 * bytes32 field (README + Polymarket builder docs). Because it is part of the
 * signed struct, it is serialized on-chain and the trade volume is credited to
 * the platform's builder account — this is how the platform earns fees. The
 * field MUST be set before the wallet signs. See docs/venue-adapters.md.
 *
 * NOTE: exact amount decimals/rounding and the domain name/version are pinned
 * against the live venue + official SDK at integration time; the structure and
 * builder-attribution mechanics here follow the documented Order type.
 */

export const CTF_EXCHANGE = {
  standard: "0xE111180000d2663C0091e4f400237545B87B996B",
  negRisk: "0xe2222d279d744050d28e00520010520000310F59",
} as const;

export const POLYGON_CHAIN_ID = 137;
const USDC_DECIMALS = 6;
const ZERO_BYTES32 = `0x${"0".repeat(64)}`;

export type OrderSideCode = 0 | 1; // 0 = BUY, 1 = SELL

/** JSON-serializable signed-order fields (strings/hex/numbers). */
export interface PolymarketOrder {
  salt: string;
  maker: string;
  signer: string;
  tokenId: string;
  makerAmount: string;
  takerAmount: string;
  side: OrderSideCode;
  signatureType: number;
  timestamp: string;
  metadata: string; // bytes32
  builder: string; // bytes32 — the attribution field
}

export interface BuildOrderParams {
  tokenId: string;
  /** "BUY" or "SELL". */
  side: "BUY" | "SELL";
  /** Outcome probability price in (0,1]. */
  price: string;
  /** Size in shares. */
  size: string;
  /** Funding wallet (proxy) address. Defaults to signer. */
  maker?: string;
  /** EOA that signs. */
  signer: string;
  /** 0 EOA, 1 Proxy, 2 Safe, 3 Deposit. */
  signatureType?: number;
  /** Builder attribution code (from polymarket.com → Settings → Builders). */
  builderCode?: string;
  timestampSeconds: number;
  salt: string;
}

export function buildOrder(params: BuildOrderParams): PolymarketOrder {
  const side: OrderSideCode = params.side === "BUY" ? 0 : 1;
  const { makerAmount, takerAmount } = computeAmounts(params.side, params.price, params.size);
  return {
    salt: params.salt,
    maker: params.maker ?? params.signer,
    signer: params.signer,
    tokenId: params.tokenId,
    makerAmount,
    takerAmount,
    side,
    signatureType: params.signatureType ?? 0,
    timestamp: String(params.timestampSeconds),
    metadata: ZERO_BYTES32,
    builder: toBuilderBytes32(params.builderCode),
  };
}

/**
 * BUY: give USDC (makerAmount), receive shares (takerAmount).
 * SELL: give shares (makerAmount), receive USDC (takerAmount).
 * Amounts are integer base units (USDC 6 decimals; shares 6 decimals).
 */
export function computeAmounts(
  side: "BUY" | "SELL",
  price: string,
  size: string,
): { makerAmount: string; takerAmount: string } {
  const usdc = toBaseUnits(new Decimal(size).times(price));
  const shares = toBaseUnits(new Decimal(size));
  return side === "BUY"
    ? { makerAmount: usdc, takerAmount: shares }
    : { makerAmount: shares, takerAmount: usdc };
}

function toBaseUnits(amount: Decimal): string {
  return amount.times(new Decimal(10).pow(USDC_DECIMALS)).toDecimalPlaces(0, Decimal.ROUND_DOWN).toFixed(0);
}

/**
 * Serialize a builder code into the 32-byte attribution field. An address-like
 * code is left-padded (right-aligned) like an ABI-encoded address; any other
 * string is UTF-8 encoded and right-padded. Zero when absent (no attribution).
 */
export function toBuilderBytes32(code?: string): string {
  if (!code) return ZERO_BYTES32;
  if (/^0x[0-9a-fA-F]+$/.test(code)) {
    const hex = code.slice(2);
    if (hex.length > 64) throw new Error("Builder code hex exceeds 32 bytes");
    return `0x${hex.padStart(64, "0")}`;
  }
  const hex = Buffer.from(code, "utf8").toString("hex");
  if (hex.length > 64) throw new Error("Builder code exceeds 32 bytes");
  return `0x${hex.padEnd(64, "0")}`;
}

export interface OrderTypedData {
  domain: { name: string; version: string; chainId: number; verifyingContract: string };
  types: { Order: { name: string; type: string }[] };
  primaryType: "Order";
  message: Record<string, unknown>;
}

/** Build the EIP-712 typed data the wallet signs (viem-compatible). */
export function orderTypedData(order: PolymarketOrder, negRisk = false): OrderTypedData {
  return {
    domain: {
      name: "Polymarket CTF Exchange",
      version: "1",
      chainId: POLYGON_CHAIN_ID,
      verifyingContract: negRisk ? CTF_EXCHANGE.negRisk : CTF_EXCHANGE.standard,
    },
    types: {
      Order: [
        { name: "salt", type: "uint256" },
        { name: "maker", type: "address" },
        { name: "signer", type: "address" },
        { name: "tokenId", type: "uint256" },
        { name: "makerAmount", type: "uint256" },
        { name: "takerAmount", type: "uint256" },
        { name: "side", type: "uint8" },
        { name: "signatureType", type: "uint8" },
        { name: "timestamp", type: "uint256" },
        { name: "metadata", type: "bytes32" },
        { name: "builder", type: "bytes32" },
      ],
    },
    primaryType: "Order",
    // JSON-safe message (uint256 as strings) for transport to the browser
    // wallet's eth_signTypedData_v4. Use orderMessage() for viem verification.
    message: {
      salt: order.salt,
      maker: order.maker,
      signer: order.signer,
      tokenId: order.tokenId,
      makerAmount: order.makerAmount,
      takerAmount: order.takerAmount,
      side: order.side,
      signatureType: order.signatureType,
      timestamp: order.timestamp,
      metadata: order.metadata,
      builder: order.builder,
    },
  };
}

/** viem-compatible message with uint256 fields as bigint (for sign/verify). */
export function orderMessage(order: PolymarketOrder): Record<string, unknown> {
  return {
    salt: BigInt(order.salt),
    maker: order.maker,
    signer: order.signer,
    tokenId: BigInt(order.tokenId),
    makerAmount: BigInt(order.makerAmount),
    takerAmount: BigInt(order.takerAmount),
    side: order.side,
    signatureType: order.signatureType,
    timestamp: BigInt(order.timestamp),
    metadata: order.metadata,
    builder: order.builder,
  };
}
