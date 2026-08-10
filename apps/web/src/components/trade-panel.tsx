"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { fmtCents } from "@/lib/format";
import type { MarketSummary } from "@/lib/markets";
import { ActionButton } from "./ui";

/**
 * Replaces the handoff's copy-trade modal.
 *
 * The design's modal computed shares client-side and had a "Confirm & open"
 * button that implied execution. Neither is allowed here:
 *   * order sizing is computed server-side with decimal.js — the UI never does
 *     money arithmetic with JS floats;
 *   * the platform is non-custodial, so this only ever *prepares* a draft and
 *     hands off to the secure signing page, where the user signs in their own
 *     wallet (README 3.1, Milestone 5).
 */

interface VenueAccount {
  id: string;
  venue: string;
  displayName: string;
  walletAddress?: string;
}

interface DraftResponse {
  data: { id: string };
}

interface ReviewResponse {
  data: { confirmUrl: string };
}

type Phase = "loading" | "anonymous" | "ready" | "submitting" | "error";

const QUICK_AMOUNTS = [25, 100, 500];

export function TradePanel({
  market,
  liveTradingEnabled,
}: {
  market: MarketSummary;
  liveTradingEnabled: boolean;
}): React.ReactElement {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("loading");
  const [accounts, setAccounts] = useState<VenueAccount[]>([]);
  const [accountId, setAccountId] = useState<string>("");
  const [outcomeId, setOutcomeId] = useState<string>(market.outcomes[0]?.outcomeId ?? "");
  const [amount, setAmount] = useState<string>("100");
  const [error, setError] = useState<string | null>(null);

  const outcome = market.outcomes.find((o) => o.outcomeId === outcomeId);
  const [limitPrice, setLimitPrice] = useState<string>(market.outcomes[0]?.price ?? "0.5");

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiFetch<{ data: VenueAccount[] }>("/api/v1/venue-accounts");
        const forVenue = res.data.filter((a) => a.venue === market.venue);
        setAccounts(forVenue);
        setAccountId(forVenue[0]?.id ?? "");
        setPhase("ready");
      } catch {
        // requireUser returns 401 when there is no session cookie.
        setPhase("anonymous");
      }
    })();
  }, [market.venue]);

  function selectOutcome(id: string): void {
    setOutcomeId(id);
    const next = market.outcomes.find((o) => o.outcomeId === id);
    if (next?.price) setLimitPrice(next.price);
  }

  async function prepare(): Promise<void> {
    setError(null);
    setPhase("submitting");
    try {
      const draft = await apiFetch<DraftResponse>("/api/v1/order-drafts", {
        method: "POST",
        body: JSON.stringify({
          venue: market.venue,
          venueAccountId: accountId,
          instrumentType: market.instrumentType,
          externalMarketId: market.externalMarketId,
          externalOutcomeId: outcomeId,
          side: "BUY",
          orderType: "LIMIT",
          amountType: "USD",
          amount,
          limitPrice,
          marketTitle: market.title,
          outcomeLabel: outcome?.label,
        }),
      });

      // The review step re-fetches live price server-side and mints a
      // single-use, short-lived token for the signing page.
      const review = await apiFetch<ReviewResponse>(
        `/api/v1/order-drafts/${draft.data.id}/review`,
        { method: "POST", body: JSON.stringify({}) },
      );

      const url = new URL(review.data.confirmUrl);
      router.push(`${url.pathname}${url.search}`);
    } catch (err) {
      setError(readableError(err));
      setPhase("error");
    }
  }

  if (phase === "loading") {
    return <PanelShell><p className="text-sm text-mute">Checking your session…</p></PanelShell>;
  }

  if (phase === "anonymous") {
    return (
      <PanelShell>
        <p className="text-sm text-mute">
          Connect your wallet to size an order. Signing in costs no gas and never exposes your
          private key.
        </p>
        <Link
          href="/login"
          className="mt-5 inline-flex w-full items-center justify-center bg-ink px-6 py-3.5 text-sm font-bold tracking-[0.04em] text-cream hover:bg-ink/90"
        >
          Connect wallet →
        </Link>
      </PanelShell>
    );
  }

  if (accounts.length === 0) {
    return (
      <PanelShell>
        <p className="text-sm text-mute">
          You have no {market.venue} account linked yet. Add one to prepare orders against this
          market.
        </p>
        <Link
          href="/account"
          className="mt-5 inline-flex w-full items-center justify-center bg-ink px-6 py-3.5 text-sm font-bold tracking-[0.04em] text-cream hover:bg-ink/90"
        >
          Link a venue account →
        </Link>
      </PanelShell>
    );
  }

  return (
    <PanelShell>
      {!liveTradingEnabled && (
        <p className="mb-5 border border-ink/25 bg-ink/5 p-3 text-xs text-mute">
          Live trading is currently disabled. You can prepare and review an order, but submission
          stays blocked until it is enabled.
        </p>
      )}

      <div className="label-mono text-[10px] text-mute">Outcome</div>
      <div className="mt-2 flex flex-wrap gap-2">
        {market.outcomes.map((o) => (
          <button
            key={o.outcomeId}
            type="button"
            onClick={() => selectOutcome(o.outcomeId)}
            aria-pressed={o.outcomeId === outcomeId}
            className={`label-mono px-4 py-2.5 text-[11px] ${
              o.outcomeId === outcomeId
                ? "bg-ink text-cream"
                : "border border-ink/30 text-ink hover:border-ink"
            }`}
          >
            {o.label} {fmtCents(o.price)}
          </button>
        ))}
      </div>

      <label className="label-mono mt-6 block text-[10px] text-mute" htmlFor="amount">
        Your size (USD)
      </label>
      <div className="mt-2 flex items-center border-2 border-ink">
        <span className="px-3 font-mono text-ink">$</span>
        <input
          id="amount"
          type="number"
          min="1"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-full bg-transparent py-3 font-mono text-ink outline-none"
        />
        <div className="flex shrink-0 gap-1 pr-1">
          {QUICK_AMOUNTS.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setAmount(String(v))}
              className="label-mono border border-ink/25 px-2.5 py-1.5 text-[10px] text-ink hover:border-ink"
            >
              ${v}
            </button>
          ))}
        </div>
      </div>

      <label className="label-mono mt-5 block text-[10px] text-mute" htmlFor="limit">
        Limit price (0–1)
      </label>
      <input
        id="limit"
        type="number"
        step="0.01"
        min="0"
        max="1"
        value={limitPrice}
        onChange={(e) => setLimitPrice(e.target.value)}
        className="mt-2 w-full border-2 border-ink bg-transparent px-3 py-3 font-mono text-ink outline-none"
      />

      {accounts.length > 1 && (
        <>
          <label className="label-mono mt-5 block text-[10px] text-mute" htmlFor="account">
            Venue account
          </label>
          <select
            id="account"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="mt-2 w-full border-2 border-ink bg-transparent px-3 py-3 text-sm text-ink outline-none"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.displayName}
              </option>
            ))}
          </select>
        </>
      )}

      <p className="mt-5 border-t border-ink/15 pt-4 text-xs text-mute">
        Shares, fees and max loss are calculated on the server at review time and shown on the
        signing page, so the figures you approve are the ones that get signed.
      </p>

      <ActionButton
        tone="ink"
        onClick={() => void prepare()}
        disabled={phase === "submitting" || !accountId || Number(amount) <= 0}
        className="mt-5 w-full"
      >
        {phase === "submitting" ? "Preparing…" : "Review & sign →"}
      </ActionButton>

      {error && <p className="mt-4 border border-neg/40 bg-neg/5 p-3 text-xs text-neg">{error}</p>}
    </PanelShell>
  );
}

function PanelShell({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <aside className="border-2 border-ink bg-cream p-6 text-ink">
      <h3 className="font-display text-card font-bold">Size an order</h3>
      <div className="mt-4">{children}</div>
    </aside>
  );
}

function readableError(err: unknown): string {
  const code = err instanceof Error ? err.message : "";
  switch (code) {
    case "BLOCKED_BY_RISK":
      return "Your risk policy blocked this order. Adjust the size or your limits.";
    case "PRICE_MOVED":
      return "The price moved while preparing. Try again at the current price.";
    case "VALIDATION_ERROR":
      return "That order failed validation. Check the size and limit price.";
    case "invalid_origin":
      return "Request origin rejected. Reload the page and try again.";
    default:
      return code || "Could not prepare that order.";
  }
}
