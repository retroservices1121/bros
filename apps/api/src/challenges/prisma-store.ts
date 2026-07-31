import { prisma } from "@app/database";
import type { ChallengeRuleSet } from "@app/challenge-engine";
import type { ChallengeStore, ChallengeView, CreateChallengeInput, DailyStat } from "./store";

interface RuleRow {
  version: number;
  profitTarget: string;
  maxDailyLoss: string | null;
  maxOverallDrawdown: string | null;
  consistencyLimitPercent: string | null;
  minimumTradingDays: number | null;
  maximumCalendarDays: number | null;
  drawdownMode: string | null;
  consistencyFormula: string | null;
}

interface AccountRow {
  id: string;
  provider: string;
  displayName: string;
  startingBalance: string;
  status: string;
  createdAt: Date;
  ruleSets: RuleRow[];
}

function ruleView(r: RuleRow): ChallengeView["rules"] {
  return {
    version: r.version,
    profitTarget: r.profitTarget,
    ...(r.maxDailyLoss ? { maxDailyLoss: r.maxDailyLoss } : {}),
    ...(r.maxOverallDrawdown ? { maxOverallDrawdown: r.maxOverallDrawdown } : {}),
    ...(r.consistencyLimitPercent ? { consistencyLimitPercent: r.consistencyLimitPercent } : {}),
    ...(r.minimumTradingDays !== null ? { minimumTradingDays: r.minimumTradingDays } : {}),
    ...(r.maximumCalendarDays !== null ? { maximumCalendarDays: r.maximumCalendarDays } : {}),
    ...(r.drawdownMode ? { drawdownMode: r.drawdownMode as "STATIC" | "TRAILING" } : {}),
    ...(r.consistencyFormula
      ? { consistencyFormula: r.consistencyFormula as "BEST_DAY_OVER_TOTAL_PROFIT" }
      : {}),
  };
}

function toView(a: AccountRow): ChallengeView {
  return {
    id: a.id,
    provider: a.provider,
    displayName: a.displayName,
    startingBalance: a.startingBalance,
    status: a.status,
    rules: ruleView(a.ruleSets[0]!),
    createdAt: a.createdAt.toISOString(),
  };
}

const ACTIVE_INCLUDE = {
  ruleSets: { orderBy: { version: "desc" as const }, take: 1 },
} as const;

function ruleData(rules: ChallengeRuleSet) {
  return {
    profitTarget: rules.profitTarget,
    maxDailyLoss: rules.maxDailyLoss ?? null,
    maxOverallDrawdown: rules.maxOverallDrawdown ?? null,
    consistencyLimitPercent: rules.consistencyLimitPercent ?? null,
    minimumTradingDays: rules.minimumTradingDays ?? null,
    maximumCalendarDays: rules.maximumCalendarDays ?? null,
    drawdownMode: rules.drawdownMode ?? null,
    consistencyFormula: rules.consistencyFormula ?? null,
  };
}

export function createPrismaChallengeStore(): ChallengeStore {
  return {
    async list(userId) {
      const rows = await prisma.challengeAccount.findMany({
        where: { userId },
        include: ACTIVE_INCLUDE,
        orderBy: { createdAt: "desc" },
      });
      return rows.map((r) => toView(r as AccountRow));
    },

    async get(userId, id) {
      const row = await prisma.challengeAccount.findFirst({
        where: { id, userId },
        include: ACTIVE_INCLUDE,
      });
      return row ? toView(row as AccountRow) : null;
    },

    async create(userId, input: CreateChallengeInput) {
      const account = await prisma.challengeAccount.create({
        data: {
          userId,
          provider: input.provider,
          displayName: input.displayName,
          startingBalance: input.startingBalance,
          ruleSets: { create: { version: 1, ...ruleData(input.rules) } },
        },
        include: ACTIVE_INCLUDE,
      });
      return toView(account as AccountRow);
    },

    async updateRules(userId, id, rules: ChallengeRuleSet) {
      const owned = await prisma.challengeAccount.findFirst({
        where: { id, userId },
        select: { id: true },
      });
      if (!owned) return null;
      const latest = await prisma.challengeRuleSet.findFirst({
        where: { challengeAccountId: id },
        orderBy: { version: "desc" },
        select: { version: true },
      });
      const version = (latest?.version ?? 0) + 1;
      await prisma.challengeRuleSet.create({
        data: { challengeAccountId: id, version, ...ruleData(rules) },
      });
      const row = await prisma.challengeAccount.findFirst({
        where: { id, userId },
        include: ACTIVE_INCLUDE,
      });
      return row ? toView(row as AccountRow) : null;
    },

    async listDailyStats(userId, id): Promise<DailyStat[]> {
      const owned = await prisma.challengeAccount.findFirst({
        where: { id, userId },
        select: { id: true },
      });
      if (!owned) return [];
      const rows = await prisma.challengeDailyStat.findMany({
        where: { challengeAccountId: id },
        orderBy: { day: "asc" },
      });
      return rows.map((r) => ({ day: r.day, realizedPnl: r.realizedPnl }));
    },

    async addDailyStat(userId, id, day, realizedPnl) {
      const owned = await prisma.challengeAccount.findFirst({
        where: { id, userId },
        select: { id: true },
      });
      if (!owned) return;
      await prisma.challengeDailyStat.upsert({
        where: { challengeAccountId_day: { challengeAccountId: id, day } },
        create: { challengeAccountId: id, day, realizedPnl },
        update: { realizedPnl },
      });
    },
  };
}
