import type { Env, FeatureFlagService } from "@app/config";
import { prisma } from "@app/database";
import type { LiveMarketEvent, MarketSubscription, Unsubscribe } from "@app/domain";
import {
  AlertEngine,
  createPrismaAlertQuery,
  createPrismaAlertState,
  createPrismaNotifier,
} from "@app/alert-engine";
import { PolymarketAdapter } from "@app/venue-polymarket";

const REFRESH_MS = 30_000;

function log(msg: string, extra: Record<string, unknown> = {}): void {
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ level: "info", service: "worker", component: "alerts", msg, ...extra }));
}

/**
 * Alert runtime (README 16): subscribe to venue market streams for markets that
 * have active alerts, and evaluate each live event through the deterministic
 * engine. Cooldowns and cross-restart deduplication are enforced by the engine
 * against persisted state. Subscriptions refresh periodically as alerts change.
 */
export function createAlertRuntime(env: Env, flags: FeatureFlagService) {
  const query = createPrismaAlertQuery(prisma);
  const engine = new AlertEngine({
    query,
    state: createPrismaAlertState(prisma),
    notifier: createPrismaNotifier(prisma),
  });

  const adapter = new PolymarketAdapter({
    clobUrl: env.POLYMARKET_CLOB_URL,
    gammaUrl: env.POLYMARKET_GAMMA_URL,
    wsUrl: env.POLYMARKET_WS_URL,
  });

  let unsubscribe: Unsubscribe | undefined;
  let lastKey = "";
  let refreshTimer: ReturnType<typeof setInterval> | undefined;
  let stopped = false;

  const onEvent = async (event: LiveMarketEvent): Promise<void> => {
    try {
      await engine.processEvent(event);
    } catch (error) {
      log("event processing failed", { error: String(error) });
    }
  };

  const refresh = async (): Promise<void> => {
    if (stopped) return;
    const markets = await query.listActiveMarkets();
    const subs: MarketSubscription[] = markets
      .filter((m) => m.venue === "POLYMARKET" && m.externalOutcomeId)
      .map((m) => ({ externalMarketId: m.externalMarketId, outcomeId: m.externalOutcomeId! }));

    const key = subs.map((s) => s.outcomeId).sort().join(",");
    if (key === lastKey) return; // no change
    lastKey = key;

    if (unsubscribe) {
      await unsubscribe();
      unsubscribe = undefined;
    }
    if (subs.length === 0) {
      log("no active alert subscriptions");
      return;
    }
    unsubscribe = await adapter.streamPublicMarket(subs, onEvent);
    log("subscribed to alert markets", { count: subs.length });
  };

  return {
    async start(): Promise<void> {
      if (!flags.isEnabled("alerts")) {
        log("alerts feature disabled — runtime idle");
        return;
      }
      await refresh().catch((error) => log("initial refresh failed", { error: String(error) }));
      refreshTimer = setInterval(() => {
        void refresh().catch((error) => log("refresh failed", { error: String(error) }));
      }, REFRESH_MS);
    },
    async stop(): Promise<void> {
      stopped = true;
      if (refreshTimer) clearInterval(refreshTimer);
      if (unsubscribe) await unsubscribe();
    },
  };
}
