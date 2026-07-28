import type { FastifyInstance } from "fastify";
import { entryPriceBucket, summarize, summarizeBy } from "@app/analytics";
import type { AuthContext } from "../auth-context";
import type { JournalStore } from "../journal/store";
import { toTradeResults } from "../journal/store";
import { requireUser } from "./guard";

export interface AnalyticsRouteDeps {
  ctx: AuthContext;
  store: JournalStore;
}

/**
 * Deterministic analytics (README 17) computed from user trade history — never
 * reconstructed from market ticker history. No AI.
 */
export async function registerAnalyticsRoutes(
  app: FastifyInstance,
  deps: AnalyticsRouteDeps,
): Promise<void> {
  const { ctx, store } = deps;

  async function results(userId: string) {
    const entries = await store.list(userId, { limit: 1000 });
    return toTradeResults(entries);
  }

  app.get("/api/v1/analytics/summary", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    return reply.send({ data: summarize(await results(userId)) });
  });

  app.get("/api/v1/analytics/by-tag", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    return reply.send({ data: summarizeBy(await results(userId), (t) => t.strategyTag) });
  });

  app.get("/api/v1/analytics/by-venue", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    return reply.send({ data: summarizeBy(await results(userId), (t) => t.venue) });
  });

  app.get("/api/v1/analytics/by-entry-range", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    return reply.send({
      data: summarizeBy(await results(userId), (t) => entryPriceBucket(t.entryPrice)),
    });
  });
}
