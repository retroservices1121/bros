import { z } from "zod";

/** README 8.1 */
export const instrumentTypeSchema = z.enum([
  "PREDICTION_BINARY",
  "PREDICTION_MULTI_OUTCOME",
  "PERPETUAL",
]);
export type InstrumentType = z.infer<typeof instrumentTypeSchema>;

/** README 8.2 */
export const venueSchema = z.enum([
  "POLYMARKET",
  "POLYMARKET_PERPS",
  "FUNDING_PREDICTS",
  "FUNDING_PERPETUALS",
]);
export type Venue = z.infer<typeof venueSchema>;

export const VENUES: readonly Venue[] = venueSchema.options;

export function isPerpetualVenue(venue: Venue): boolean {
  return venue === "POLYMARKET_PERPS" || venue === "FUNDING_PERPETUALS";
}

export function isPredictionVenue(venue: Venue): boolean {
  return venue === "POLYMARKET" || venue === "FUNDING_PREDICTS";
}
