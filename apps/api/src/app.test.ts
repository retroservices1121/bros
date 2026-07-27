import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { loadEnv } from "@app/config";
import { buildApp } from "./app";

describe("api app", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    const env = loadEnv({
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/trading_terminal",
    } as NodeJS.ProcessEnv);
    // Inject a fake DB probe so tests do not require a live database.
    app = await buildApp({ env, databaseProbe: async () => true });
  });

  afterAll(async () => {
    await app.close();
  });

  it("responds to /health/live", async () => {
    const res = await app.inject({ method: "GET", url: "/health/live" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: "ok", service: "api" });
  });

  it("reports ready when the database probe passes", async () => {
    const res = await app.inject({ method: "GET", url: "/health/ready" });
    expect(res.statusCode).toBe(200);
    expect(res.json().checks.databaseReachable).toBe(true);
  });

  it("exposes resolved feature flags", async () => {
    const res = await app.inject({ method: "GET", url: "/api/v1/meta/feature-flags" });
    expect(res.statusCode).toBe(200);
    expect(res.json().flags).toHaveProperty("polymarketMarkets");
    expect(res.json().liveTradingEnabled).toBe(false);
  });
});

describe("api readiness degradation", () => {
  it("returns 503 when the database is unreachable", async () => {
    const env = loadEnv({
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/trading_terminal",
    } as NodeJS.ProcessEnv);
    const app = await buildApp({ env, databaseProbe: async () => false });
    const res = await app.inject({ method: "GET", url: "/health/ready" });
    expect(res.statusCode).toBe(503);
    expect(res.json().status).toBe("degraded");
    await app.close();
  });
});
