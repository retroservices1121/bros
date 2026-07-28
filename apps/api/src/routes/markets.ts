import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import {
  isVenueError,
  venueSchema,
  type LiveDataMeta,
  type MarketStatus,
  type VenueAdapter,
} from "@app/domain";
import type { VenueAdapterRegistry } from "@app/venue-core";

export interface MarketRouteDeps {
  venues: VenueAdapterRegistry;
}

const searchQuery = z.object({
  venue: venueSchema.default("POLYMARKET"),
  query: z.string().optional(),
  category: z.string().optional(),
  status: z.enum(["OPEN", "CLOSED", "RESOLVED", "PAUSED", "UNKNOWN"]).optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});

/**
 * Live market-data endpoints (README 22). Every response carries the freshness
 * envelope (sourceVenue, sourceTimestamp, receivedAt, cacheAgeMs). Data is live
 * from venue APIs — never read from a PostgreSQL price store.
 */
export async function registerMarketRoutes(
  app: FastifyInstance,
  deps: MarketRouteDeps,
): Promise<void> {
  app.get("/api/v1/markets", async (request, reply) => {
    const parsed = searchQuery.safeParse(request.query);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
    const adapter = resolveAdapter(deps.venues, parsed.data.venue, reply);
    if (!adapter) return reply;

    return runVenue(reply, async () => {
      const markets = await adapter.searchMarkets({
        ...(parsed.data.query ? { query: parsed.data.query } : {}),
        ...(parsed.data.category ? { category: parsed.data.category } : {}),
        ...(parsed.data.status ? { status: parsed.data.status as MarketStatus } : {}),
        ...(parsed.data.limit ? { limit: parsed.data.limit } : {}),
      });
      return { data: markets, meta: batchMeta(markets.map((m) => m.meta)) };
    });
  });

  app.get<{ Params: { venue: string; marketId: string } }>(
    "/api/v1/markets/:venue/:marketId",
    async (request, reply) => {
      const venue = venueSchema.safeParse(request.params.venue);
      if (!venue.success) return reply.code(400).send({ error: "invalid_venue" });
      const adapter = resolveAdapter(deps.venues, venue.data, reply);
      if (!adapter) return reply;

      return runVenue(reply, async () => {
        const market = await adapter.getMarket(request.params.marketId);
        return { data: market, meta: market.meta };
      });
    },
  );

  app.get<{ Params: { venue: string; marketId: string }; Querystring: { outcomeId?: string } }>(
    "/api/v1/markets/:venue/:marketId/order-book",
    async (request, reply) => {
      const venue = venueSchema.safeParse(request.params.venue);
      if (!venue.success) return reply.code(400).send({ error: "invalid_venue" });
      const adapter = resolveAdapter(deps.venues, venue.data, reply);
      if (!adapter) return reply;

      return runVenue(reply, async () => {
        const book = await adapter.getOrderBook(
          request.params.marketId,
          request.query.outcomeId,
        );
        return { data: book, meta: book.meta };
      });
    },
  );
}

function resolveAdapter(
  registry: VenueAdapterRegistry,
  venue: string,
  reply: FastifyReply,
): VenueAdapter | undefined {
  const parsed = venueSchema.safeParse(venue);
  if (!parsed.success || !registry.has(parsed.data)) {
    void reply.code(404).send({ error: "venue_unavailable" });
    return undefined;
  }
  return registry.get(parsed.data);
}

async function runVenue<T>(reply: FastifyReply, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch (error) {
    if (isVenueError(error)) {
      const status = venueErrorStatus(error.code);
      await reply.code(status).send({ error: "venue_error", code: error.code, message: error.toUserMessage() });
      return undefined;
    }
    reply.log.error(error);
    await reply.code(502).send({ error: "upstream_error" });
    return undefined;
  }
}

function venueErrorStatus(code: string): number {
  switch (code) {
    case "MARKET_NOT_FOUND":
      return 404;
    case "RATE_LIMITED":
      return 429;
    case "VENUE_UNAVAILABLE":
      return 503;
    case "UNSUPPORTED_OPERATION":
      return 501;
    case "GEOGRAPHIC_RESTRICTION":
      return 451;
    default:
      return 502;
  }
}

/** Combine per-item meta into a single batch envelope. */
function batchMeta(metas: LiveDataMeta[]): LiveDataMeta {
  const first = metas[0];
  const maxAge = metas.reduce((acc, m) => Math.max(acc, m.cacheAgeMs), 0);
  return {
    sourceVenue: first?.sourceVenue ?? "POLYMARKET",
    receivedAt: first?.receivedAt ?? new Date().toISOString(),
    cacheAgeMs: maxAge,
    ...(first?.sourceTimestamp ? { sourceTimestamp: first.sourceTimestamp } : {}),
  };
}
