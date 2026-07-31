import type { ChallengeRuleSet } from "@app/challenge-engine";
import type {
  ChallengeStore,
  ChallengeView,
  CreateChallengeInput,
  DailyStat,
} from "./store";

interface Account {
  id: string;
  userId: string;
  provider: string;
  displayName: string;
  startingBalance: string;
  status: string;
  versions: (ChallengeRuleSet & { version: number })[];
  createdAt: string;
  dailyStats: Map<string, string>;
}

export function createInMemoryChallengeStore(now: () => Date = () => new Date()): ChallengeStore {
  const accounts = new Map<string, Account>();
  let seq = 0;

  const toView = (a: Account): ChallengeView => {
    const active = a.versions[a.versions.length - 1]!;
    return {
      id: a.id,
      provider: a.provider,
      displayName: a.displayName,
      startingBalance: a.startingBalance,
      status: a.status,
      rules: { ...active },
      createdAt: a.createdAt,
    };
  };

  return {
    async list(userId) {
      return [...accounts.values()].filter((a) => a.userId === userId).map(toView);
    },
    async get(userId, id) {
      const a = accounts.get(id);
      return a && a.userId === userId ? toView(a) : null;
    },
    async create(userId, input: CreateChallengeInput) {
      const id = `chal_${++seq}`;
      const a: Account = {
        id,
        userId,
        provider: input.provider,
        displayName: input.displayName,
        startingBalance: input.startingBalance,
        status: "IN_PROGRESS",
        versions: [{ ...input.rules, version: 1 }],
        createdAt: now().toISOString(),
        dailyStats: new Map(),
      };
      accounts.set(id, a);
      return toView(a);
    },
    async updateRules(userId, id, rules: ChallengeRuleSet) {
      const a = accounts.get(id);
      if (!a || a.userId !== userId) return null;
      const nextVersion = (a.versions[a.versions.length - 1]?.version ?? 0) + 1;
      a.versions.push({ ...rules, version: nextVersion });
      return toView(a);
    },
    async listDailyStats(userId, id): Promise<DailyStat[]> {
      const a = accounts.get(id);
      if (!a || a.userId !== userId) return [];
      return [...a.dailyStats.entries()].map(([day, realizedPnl]) => ({ day, realizedPnl }));
    },
    async addDailyStat(userId, id, day, realizedPnl) {
      const a = accounts.get(id);
      if (!a || a.userId !== userId) return;
      a.dailyStats.set(day, realizedPnl);
    },
  };
}
