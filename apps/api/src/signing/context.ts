import { prisma } from "@app/database";
import { createPrismaAuditSink } from "@app/auth";
import type { Venue } from "@app/domain";
import type { VenueAdapterRegistry } from "@app/venue-core";
import {
  OrderFlowService,
  type AccountResolver,
  type LiveMarketPort,
  type OrderFlowConfig,
} from "@app/signing";
import type { Env } from "@app/config";
import { toLinkedAccount, type VenueAccountStore } from "../venue-accounts/store";
import {
  createPrismaDraftStore,
  createPrismaIdempotencyStore,
  createPrismaReceiptStore,
  createPrismaSecureTokenStore,
} from "./prisma-stores";
import { createRiskValidator } from "./risk-validator";
import type { RiskPolicyStore } from "../risk/store";

/** Adapter resolver over the venue registry. */
export function createAdapterResolver(registry: VenueAdapterRegistry) {
  return (venue: Venue) => registry.get(venue);
}

/** Live price lookup via the venue adapter's market detail (never from the DB). */
export function createLiveMarketPort(registry: VenueAdapterRegistry): LiveMarketPort {
  return {
    async getPrice(venue, externalMarketId, outcomeId) {
      if (!registry.has(venue)) return undefined;
      try {
        const market = await registry.get(venue).getMarket(externalMarketId);
        const outcome = outcomeId
          ? market.outcomes.find((o) => o.outcomeId === outcomeId)
          : market.outcomes[0];
        return outcome?.price ?? market.bestBid;
      } catch {
        return undefined;
      }
    },
  };
}

/** Account resolver over the venue-account store. */
export function createAccountResolver(store: VenueAccountStore): AccountResolver {
  return {
    async get(userId, venueAccountId) {
      const view = await store.get(userId, venueAccountId);
      return view ? toLinkedAccount(userId, view) : null;
    },
  };
}

/** Build the production OrderFlowService backed by Prisma + the venue registry. */
export function createOrderFlowService(
  env: Env,
  registry: VenueAdapterRegistry,
  accountStore: VenueAccountStore,
  riskPolicyStore: RiskPolicyStore,
): OrderFlowService {
  const config: OrderFlowConfig = { pepper: env.ACTION_TOKEN_PEPPER, appUrl: env.APP_URL };
  return new OrderFlowService(
    {
      drafts: createPrismaDraftStore(),
      tokens: createPrismaSecureTokenStore(),
      idempotency: createPrismaIdempotencyStore(),
      receipts: createPrismaReceiptStore(),
      audit: createPrismaAuditSink(prisma),
      accounts: createAccountResolver(accountStore),
      liveMarket: createLiveMarketPort(registry),
      adapters: createAdapterResolver(registry),
      // Deterministic risk engine runs at draft/review/submit (README 18).
      validator: createRiskValidator(riskPolicyStore),
    },
    config,
  );
}
