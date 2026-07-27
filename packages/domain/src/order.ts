import { z } from "zod";
import { instrumentTypeSchema, venueSchema } from "./instruments";
import { isValidDecimalString } from "./money";

/** Decimal string refinement for financial values crossing API boundaries. */
export const decimalStringSchema = z
  .string()
  .refine((v) => isValidDecimalString(v), { message: "Must be a valid decimal string" });

export const orderSideSchema = z.enum(["BUY", "SELL", "LONG", "SHORT"]);
export type OrderSide = z.infer<typeof orderSideSchema>;

export const orderTypeSchema = z.enum(["MARKET", "LIMIT", "GTC", "GTD", "FOK", "FAK"]);
export type OrderType = z.infer<typeof orderTypeSchema>;

export const amountTypeSchema = z.enum([
  "USD",
  "SHARES",
  "COLLATERAL",
  "POSITION_NOTIONAL",
]);
export type AmountType = z.infer<typeof amountTypeSchema>;

export const orderSourceSchema = z.enum(["WEB", "DISCORD", "TELEGRAM"]);
export type OrderSource = z.infer<typeof orderSourceSchema>;

/** README 8.3 — Unified order intent. */
export const unifiedOrderIntentSchema = z.object({
  id: z.string(),
  userId: z.string(),
  venue: venueSchema,
  venueAccountId: z.string(),
  instrumentType: instrumentTypeSchema,
  externalMarketId: z.string(),
  externalOutcomeId: z.string().optional(),
  side: orderSideSchema,
  orderType: orderTypeSchema,
  amountType: amountTypeSchema,
  amount: decimalStringSchema,
  limitPrice: decimalStringSchema.optional(),
  leverage: decimalStringSchema.optional(),
  reduceOnly: z.boolean().optional(),
  takeProfit: decimalStringSchema.optional(),
  stopLoss: decimalStringSchema.optional(),
  expiresAt: z.string().datetime(),
  source: orderSourceSchema,
  sourceContextId: z.string().optional(),
  idempotencyKey: z.string().min(1),
});

export type UnifiedOrderIntent = z.infer<typeof unifiedOrderIntentSchema>;

/** README 12.1 — Order draft lifecycle statuses. */
export const orderStatusSchema = z.enum([
  "DRAFT",
  "AWAITING_REVIEW",
  "AWAITING_SIGNATURE",
  "SIGNED",
  "SUBMITTING",
  "SUBMITTED",
  "REJECTED",
  "EXPIRED",
  "CANCELLED",
]);
export type OrderStatus = z.infer<typeof orderStatusSchema>;
