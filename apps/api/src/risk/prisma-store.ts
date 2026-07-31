import { prisma } from "@app/database";
import type { UserRiskPolicy } from "@app/risk-engine";
import type { RiskPolicyStore } from "./store";

interface Row {
  maxOrderUsd: string | null;
  maxMarketExposureUsd: string | null;
  maxCategoryExposureUsd: string | null;
  maxPortfolioAllocationPercent: string | null;
  maxLeverage: string | null;
  requireStopLossForPerps: boolean;
  maxDailyLossUsd: string | null;
  maxDailyLossPercent: string | null;
  blockOnViolation: boolean;
}

function toPolicy(r: Row): UserRiskPolicy {
  return {
    ...(r.maxOrderUsd ? { maxOrderUsd: r.maxOrderUsd } : {}),
    ...(r.maxMarketExposureUsd ? { maxMarketExposureUsd: r.maxMarketExposureUsd } : {}),
    ...(r.maxCategoryExposureUsd ? { maxCategoryExposureUsd: r.maxCategoryExposureUsd } : {}),
    ...(r.maxPortfolioAllocationPercent
      ? { maxPortfolioAllocationPercent: r.maxPortfolioAllocationPercent }
      : {}),
    ...(r.maxLeverage ? { maxLeverage: r.maxLeverage } : {}),
    requireStopLossForPerps: r.requireStopLossForPerps,
    ...(r.maxDailyLossUsd ? { maxDailyLossUsd: r.maxDailyLossUsd } : {}),
    ...(r.maxDailyLossPercent ? { maxDailyLossPercent: r.maxDailyLossPercent } : {}),
    blockOnViolation: r.blockOnViolation,
  };
}

export function createPrismaRiskPolicyStore(): RiskPolicyStore {
  return {
    async get(userId) {
      const row = await prisma.userRiskPolicy.findUnique({ where: { userId } });
      return row ? toPolicy(row as Row) : null;
    },
    async upsert(userId, policy) {
      const data = {
        maxOrderUsd: policy.maxOrderUsd ?? null,
        maxMarketExposureUsd: policy.maxMarketExposureUsd ?? null,
        maxCategoryExposureUsd: policy.maxCategoryExposureUsd ?? null,
        maxPortfolioAllocationPercent: policy.maxPortfolioAllocationPercent ?? null,
        maxLeverage: policy.maxLeverage ?? null,
        requireStopLossForPerps: policy.requireStopLossForPerps ?? false,
        maxDailyLossUsd: policy.maxDailyLossUsd ?? null,
        maxDailyLossPercent: policy.maxDailyLossPercent ?? null,
        blockOnViolation: policy.blockOnViolation,
      };
      await prisma.userRiskPolicy.upsert({
        where: { userId },
        create: { userId, ...data },
        update: data,
      });
      return policy;
    },
  };
}
