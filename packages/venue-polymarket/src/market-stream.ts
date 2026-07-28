import type { LiveMarketEvent } from "@app/domain";
import { isValidDecimalString } from "@app/domain";
import { makeMeta } from "./mappers";

/**
 * Polymarket market-channel framing. The subscription frame lists the CLOB
 * asset (token) ids to watch. Message shapes are pinned at integration time
 * (README 38); parsing is defensive and ignores unknown frames.
 */
export function buildSubscribeFrame(assetIds: string[]): string {
  return JSON.stringify({ assets_ids: assetIds, type: "market" });
}

interface RawFrame {
  event_type?: string;
  asset_id?: string;
  market?: string;
  timestamp?: string | number;
  price?: string | number;
  bids?: { price: string; size: string }[];
  asks?: { price: string; size: string }[];
  changes?: { price?: string | number }[];
}

/** Parse one raw WS payload into zero or more normalized market events. */
export function parseMarketMessage(data: string, nowIso: string): LiveMarketEvent[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return [];
  }
  const frames: RawFrame[] = Array.isArray(parsed) ? (parsed as RawFrame[]) : [parsed as RawFrame];
  const events: LiveMarketEvent[] = [];

  for (const frame of frames) {
    if (!frame || typeof frame !== "object") continue;
    const marketId = frame.market ?? frame.asset_id ?? "";
    if (!marketId) continue;
    const at = frame.timestamp !== undefined ? String(frame.timestamp) : nowIso;

    switch (frame.event_type) {
      case "book": {
        events.push({
          type: "BOOK",
          venue: "POLYMARKET",
          externalMarketId: marketId,
          ...(frame.asset_id ? { outcomeId: frame.asset_id } : {}),
          book: {
            venue: "POLYMARKET",
            externalMarketId: marketId,
            ...(frame.asset_id ? { outcomeId: frame.asset_id } : {}),
            bids: normalizeLevels(frame.bids),
            asks: normalizeLevels(frame.asks),
            meta: makeMeta(nowIso, String(frame.timestamp ?? "")),
          },
        });
        break;
      }
      case "price_change": {
        const price = extractPrice(frame);
        if (price) {
          events.push({
            type: "PRICE",
            venue: "POLYMARKET",
            externalMarketId: marketId,
            ...(frame.asset_id ? { outcomeId: frame.asset_id } : {}),
            price,
            at,
          });
        }
        break;
      }
      default:
        break;
    }
  }
  return events;
}

function normalizeLevels(
  levels: { price: string; size: string }[] | undefined,
): { price: string; size: string }[] {
  return (levels ?? []).filter(
    (l) => isValidDecimalString(l.price) && isValidDecimalString(l.size),
  );
}

function extractPrice(frame: RawFrame): string | undefined {
  if (frame.price !== undefined && isValidDecimalString(String(frame.price))) {
    return String(frame.price);
  }
  const first = frame.changes?.[0]?.price;
  if (first !== undefined && isValidDecimalString(String(first))) return String(first);
  return undefined;
}
