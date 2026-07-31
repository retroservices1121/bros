import type { UserRiskPolicy } from "@app/risk-engine";

export interface RiskPolicyStore {
  get(userId: string): Promise<UserRiskPolicy | null>;
  upsert(userId: string, policy: UserRiskPolicy): Promise<UserRiskPolicy>;
}

/** Default policy when a user has not set one: block on violation, no limits. */
export const DEFAULT_RISK_POLICY: UserRiskPolicy = { blockOnViolation: true };

export function createInMemoryRiskPolicyStore(): RiskPolicyStore {
  const map = new Map<string, UserRiskPolicy>();
  return {
    async get(userId) {
      return map.get(userId) ?? null;
    },
    async upsert(userId, policy) {
      map.set(userId, policy);
      return policy;
    },
  };
}
