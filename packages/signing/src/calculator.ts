import { div, gt, mul, sub, type DecimalString } from "@app/domain";
import { OrderFlowError } from "./errors";
import type { DraftInput, ReviewSummary } from "./types";

/**
 * Deterministic pre-trade calculation for prediction markets (README 12.3, 15).
 * Decimal-safe throughout. `price` is the outcome probability in (0,1].
 *
 * BUY: cost = shares * price is the maximum loss; each share pays $1 on a win,
 * so potential payout = shares and potential profit = shares - cost.
 */
export function buildPredictionReview(input: DraftInput, price: DecimalString): ReviewSummary {
  if (!isProbability(price)) {
    throw new OrderFlowError("VALIDATION_ERROR", `Invalid price: ${price}`);
  }

  const { amountUsd, estimatedShares } = resolveSize(input, price);
  const cost = mul(estimatedShares, price);
  const potentialPayout = estimatedShares; // $1 per winning share
  const potentialProfit = sub(potentialPayout, cost);
  const estimatedFees = "0"; // mock venue; real fees attached at execution (M6)

  const review: ReviewSummary = {
    venue: input.venue,
    marketTitle: input.marketTitle ?? input.externalMarketId,
    side: input.side,
    orderType: input.orderType,
    price,
    amountUsd,
    estimatedShares,
    maxLoss: cost,
    potentialPayout,
    potentialProfit,
    estimatedFees,
  };
  if (input.outcomeLabel) review.outcomeLabel = input.outcomeLabel;
  return review;
}

function resolveSize(
  input: DraftInput,
  price: DecimalString,
): { amountUsd: DecimalString; estimatedShares: DecimalString } {
  if (input.amountType === "USD") {
    return { amountUsd: input.amount, estimatedShares: div(input.amount, price) };
  }
  if (input.amountType === "SHARES") {
    return { amountUsd: mul(input.amount, price), estimatedShares: input.amount };
  }
  throw new OrderFlowError(
    "VALIDATION_ERROR",
    `Unsupported amountType for prediction markets: ${input.amountType}`,
  );
}

function isProbability(price: DecimalString): boolean {
  try {
    return gt(price, "0") && !gt(price, "1");
  } catch {
    return false;
  }
}
