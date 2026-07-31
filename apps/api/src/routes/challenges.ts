import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { calculateSafeSize, challengeSummary } from "@app/challenge-engine";
import type { Env } from "@app/config";
import type { AuthContext } from "../auth-context";
import { deriveState, type ChallengeStore } from "../challenges/store";
import { verifyOrigin } from "./auth";
import { requireUser } from "./guard";

export interface ChallengeRouteDeps {
  env: Env;
  ctx: AuthContext;
  store: ChallengeStore;
}

const decimal = z.string().min(1);

const rulesSchema = z.object({
  profitTarget: decimal,
  maxDailyLoss: decimal.optional(),
  maxOverallDrawdown: decimal.optional(),
  consistencyLimitPercent: decimal.optional(),
  minimumTradingDays: z.number().int().min(0).optional(),
  maximumCalendarDays: z.number().int().min(0).optional(),
  drawdownMode: z.enum(["STATIC", "TRAILING"]).optional(),
  consistencyFormula: z.enum(["BEST_DAY_OVER_TOTAL_PROFIT"]).optional(),
});

const createSchema = z.object({
  provider: z.string().min(1).max(80),
  displayName: z.string().min(1).max(120),
  startingBalance: decimal,
  rules: rulesSchema,
});

const safeSizeSchema = z.object({
  currentChallengeProfit: decimal,
  bestProfitableDay: decimal,
  totalPositiveProfit: decimal,
  currentDayPnl: decimal,
  proposedStake: decimal,
  potentialProfit: decimal,
  potentialLoss: decimal,
  remainingDailyLoss: decimal,
  remainingDrawdown: decimal,
});

export async function registerChallengeRoutes(
  app: FastifyInstance,
  deps: ChallengeRouteDeps,
): Promise<void> {
  const { env, ctx, store } = deps;

  app.get("/api/v1/challenges", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    return reply.send({ data: await store.list(userId) });
  });

  app.post("/api/v1/challenges", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const parsed = createSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
    return reply.code(201).send({ data: await store.create(userId, parsed.data) });
  });

  app.get<{ Params: { id: string } }>("/api/v1/challenges/:id", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const challenge = await store.get(userId, request.params.id);
    if (!challenge) return reply.code(404).send({ error: "not_found" });
    return reply.send({ data: challenge });
  });

  // Rule changes create a new versioned rule set (README 34, M7).
  app.patch<{ Params: { id: string } }>("/api/v1/challenges/:id", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const parsed = rulesSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
    const updated = await store.updateRules(userId, request.params.id, parsed.data);
    if (!updated) return reply.code(404).send({ error: "not_found" });
    return reply.send({ data: updated });
  });

  app.post<{ Params: { id: string } }>(
    "/api/v1/challenges/:id/calculate-safe-size",
    async (request, reply) => {
      if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
      const userId = await requireUser(request, reply, ctx);
      if (!userId) return reply;
      const challenge = await store.get(userId, request.params.id);
      if (!challenge) return reply.code(404).send({ error: "not_found" });
      const parsed = safeSizeSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
      return reply.send({ data: calculateSafeSize(challenge.rules, parsed.data) });
    },
  );

  app.get<{ Params: { id: string } }>(
    "/api/v1/challenges/:id/summary",
    async (request, reply) => {
      const userId = await requireUser(request, reply, ctx);
      if (!userId) return reply;
      const challenge = await store.get(userId, request.params.id);
      if (!challenge) return reply.code(404).send({ error: "not_found" });
      const stats = await store.listDailyStats(userId, request.params.id);
      return reply.send({ data: challengeSummary(challenge.rules, deriveState(stats)) });
    },
  );
}
