import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { loadEnv } from "@app/config";
import { MockVenueAdapter, VenueAdapterRegistry } from "@app/venue-core";
import { buildApp } from "./app";

describe("market data routes", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    const env = loadEnv({
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/trading_terminal",
    } as NodeJS.ProcessEnv);
    const venues = new VenueAdapterRegistry();
    venues.register(new MockVenueAdapter({ venue: "POLYMARKET", now: () => new Date("2026-07-01T00:00:00Z") }));
    app = await buildApp({ env, databaseProbe: async () => true, venues });
  });

  afterAll(async () => {
    await app.close();
  });

  it("lists markets with the freshness envelope", async () => {
    const res = await app.inject({ method: "GET", url: "/api/v1/markets?venue=POLYMARKET" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data.length).toBeGreaterThan(0);
    expect(body.meta.sourceVenue).toBe("POLYMARKET");
    expect(body.meta).toHaveProperty("receivedAt");
    expect(body.meta).toHaveProperty("cacheAgeMs");
  });

  it("returns a single market with meta", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/v1/markets/POLYMARKET/mock-election-2028",
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.externalMarketId).toBe("mock-election-2028");
    expect(res.json().meta.sourceVenue).toBe("POLYMARKET");
  });

  it("returns an order book", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/v1/markets/POLYMARKET/mock-election-2028/order-book?outcomeId=yes",
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.bids.length).toBeGreaterThan(0);
  });

  it("404s an unknown market", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/v1/markets/POLYMARKET/does-not-exist",
    });
    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe("MARKET_NOT_FOUND");
  });

  it("rejects an unknown venue", async () => {
    const res = await app.inject({ method: "GET", url: "/api/v1/markets/NOPE/x" });
    expect(res.statusCode).toBe(400);
  });
});
