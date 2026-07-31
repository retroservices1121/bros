import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { Env } from "@app/config";
import type { AuthContext } from "../auth-context";
import { DEFAULT_RISK_POLICY, type RiskPolicyStore } from "../risk/store";
import { verifyOrigin } from "./auth";
import { requireUser } from "./guard";

export interface RiskRouteDeps {
  env: Env;
  ctx: AuthContext;
  store: RiskPolicyStore;
}

const decimal = z.string().min(1);

const policyBody = z.object({
  maxOrderUsd: decimal.optional(),
  maxMarketExposureUsd: decimal.optional(),
  maxCategoryExposureUsd: decimal.optional(),
  maxPortfolioAllocationPercent: decimal.optional(),
  maxLeverage: decimal.optional(),
  requireStopLossForPerps: z.boolean().optional(),
  maxDailyLossUsd: decimal.optional(),
  maxDailyLossPercent: decimal.optional(),
  blockOnViolation: z.boolean(),
});

export async function registerRiskRoutes(app: FastifyInstance, deps: RiskRouteDeps): Promise<void> {
  const { env, ctx, store } = deps;

  app.get("/api/v1/risk/policy", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const policy = (await store.get(userId)) ?? DEFAULT_RISK_POLICY;
    return reply.send({ data: policy });
  });

  app.put("/api/v1/risk/policy", async (request, reply) => {
    if (!verifyOrigin(request, env)) return reply.code(403).send({ error: "invalid_origin" });
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const parsed = policyBody.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: "invalid_request" });
    return reply.send({ data: await store.upsert(userId, parsed.data) });
  });
}
