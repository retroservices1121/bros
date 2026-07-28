import type { FastifyInstance } from "fastify";
import { add, isVenueError, type LivePortfolio, type LivePosition } from "@app/domain";
import type { VenueAdapterRegistry } from "@app/venue-core";
import type { AuthContext } from "../auth-context";
import type { VenueAccountStore } from "../venue-accounts/store";
import { toLinkedAccount, type VenueAccountView } from "../venue-accounts/store";
import { requireUser } from "./guard";

export interface PortfolioRouteDeps {
  ctx: AuthContext;
  venues: VenueAdapterRegistry;
  accounts: VenueAccountStore;
}

interface AccountPortfolio {
  account: VenueAccountView;
  portfolio?: LivePortfolio;
  error?: string;
}

/**
 * Aggregated portfolio across a user's venue accounts. All values are fetched
 * LIVE from venue adapters — nothing here is read from a PostgreSQL price store
 * (README 15). Per-account failures are isolated, not fatal.
 */
export async function registerPortfolioRoutes(
  app: FastifyInstance,
  deps: PortfolioRouteDeps,
): Promise<void> {
  const { ctx, venues, accounts } = deps;

  async function loadPortfolios(userId: string): Promise<AccountPortfolio[]> {
    const list = await accounts.list(userId);
    const out: AccountPortfolio[] = [];
    for (const account of list) {
      if (!venues.has(account.venue)) {
        out.push({ account, error: "venue_unavailable" });
        continue;
      }
      try {
        const portfolio = await venues.get(account.venue).getPortfolio(toLinkedAccount(userId, account));
        out.push({ account, portfolio });
      } catch (error) {
        out.push({ account, error: isVenueError(error) ? error.code : "upstream_error" });
      }
    }
    return out;
  }

  app.get("/api/v1/portfolio", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const portfolios = await loadPortfolios(userId);
    let totalEquity = "0";
    for (const p of portfolios) {
      if (p.portfolio?.equity) totalEquity = add(totalEquity, p.portfolio.equity);
    }
    return reply.send({ data: portfolios, totalEquity });
  });

  app.get("/api/v1/positions", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const portfolios = await loadPortfolios(userId);
    const positions: LivePosition[] = portfolios.flatMap((p) => p.portfolio?.positions ?? []);
    return reply.send({ data: positions });
  });

  app.get("/api/v1/orders", async (request, reply) => {
    const userId = await requireUser(request, reply, ctx);
    if (!userId) return reply;
    const portfolios = await loadPortfolios(userId);
    const orders = portfolios.flatMap((p) => p.portfolio?.openOrders ?? []);
    return reply.send({ data: orders });
  });
}
