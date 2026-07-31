import { evaluateRisk, type RiskContext } from "@app/risk-engine";
import type { DraftRecord, PreTradeValidator } from "@app/signing";
import { DEFAULT_RISK_POLICY, type RiskPolicyStore } from "../risk/store";

/**
 * Adapts the deterministic risk engine to the order flow's PreTradeValidator
 * port (README 18 — run at draft/review/submit; the result controls execution).
 * Account-level exposure inputs are best-effort; order-level limits (max order
 * size, max loss) always apply.
 */
export function createRiskValidator(store: RiskPolicyStore): PreTradeValidator {
  return {
    async validate(draft: DraftRecord) {
      const policy = (await store.get(draft.userId)) ?? DEFAULT_RISK_POLICY;
      const amountUsd = draft.reviewSummary?.maxLoss ?? draft.amount;

      const context: RiskContext = {
        order: {
          instrumentType: draft.instrumentType,
          side: draft.side,
          amountUsd,
          marketId: draft.externalMarketId,
          ...(draft.reviewSummary?.potentialPayout
            ? { potentialPayout: draft.reviewSummary.potentialPayout }
            : {}),
          ...(draft.leverage ? { leverage: draft.leverage } : {}),
          hasStopLoss: Boolean(draft.stopLoss),
        },
        account: {},
        liveDataTimestamp: new Date().toISOString(),
      };

      const decision = evaluateRisk(policy, context);
      const reasons = decision.checks
        .filter((c) => c.status !== "PASS")
        .map((c) => c.detail);
      return { decision: decision.decision, reasons };
    },
  };
}
