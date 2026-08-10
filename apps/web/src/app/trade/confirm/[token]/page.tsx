"use client";

import { useEffect, useState } from "react";
import { Footer, Masthead } from "@/components/chrome";
import { ActionButton, Kicker } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { getInjectedProvider } from "@/lib/eip1193";

interface ReviewSummary {
  marketTitle: string;
  outcomeLabel?: string;
  side: string;
  orderType: string;
  price: string;
  amountUsd: string;
  estimatedShares: string;
  maxLoss: string;
  potentialPayout: string;
  potentialProfit: string;
  estimatedFees: string;
}
interface ConfirmationView {
  draftId: string;
  status: string;
  review: ReviewSummary;
  signingPayload: unknown;
  livePrice?: string;
  requiresReview: boolean;
  expiresAt: string;
}

type Status = "loading" | "ready" | "signing" | "submitting" | "done" | "error";

export default function ConfirmPage({ params }: { params: { token: string } }): React.ReactElement {
  const { token } = params;
  const [status, setStatus] = useState<Status>("loading");
  const [view, setView] = useState<ConfirmationView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const data = await apiFetch<{ data: ConfirmationView }>(
          `/api/v1/order-drafts/by-token/${token}`,
        );
        setView(data.data);
        setStatus("ready");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load this order.");
        setStatus("error");
      }
    })();
  }, [token]);

  async function signAndSubmit(): Promise<void> {
    if (!view) return;
    setError(null);
    const provider = getInjectedProvider();
    if (!provider) {
      setError("No browser wallet detected.");
      setStatus("error");
      return;
    }
    try {
      const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
      const address = accounts[0]!;
      const chainHex = (await provider.request({ method: "eth_chainId" })) as string;
      const chainId = Number.parseInt(chainHex, 16);

      // The wallet signs the exact prepared payload. The private key never leaves it.
      setStatus("signing");
      const message = JSON.stringify(view.signingPayload);
      const signature = (await provider.request({
        method: "personal_sign",
        params: [message, address],
      })) as string;

      setStatus("submitting");
      const idempotencyKey =
        globalThis.crypto?.randomUUID?.() ?? `${view.draftId}-${Date.now()}`;
      const result = await apiFetch<{ data: { externalOrderId: string } }>(
        `/api/v1/order-drafts/${view.draftId}/submit-signed`,
        {
          method: "POST",
          body: JSON.stringify({
            token,
            signedPayload: { signature, signerAddress: address, chainId },
            idempotencyKey,
          }),
        },
      );
      setOrderId(result.data.externalOrderId);
      setStatus("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed.");
      setStatus("error");
    }
  }

  if (status === "loading") {
    return (
      <main className="mx-auto max-w-page">
        <Masthead />
        <section className="gutter py-20 text-cream opacity-70">Loading order…</section>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-page">
      <Masthead />

      <section className="gutter border-b-[3px] border-cream py-12">
        <Kicker>Secure signing</Kicker>
        <h2 className="mt-5 font-display text-hero font-bold text-balance">
          Review <span className="font-normal italic">&amp; sign.</span>
        </h2>
        <p className="mt-6 max-w-[520px] text-deck opacity-85">
          Signing is a wallet signature, not a transaction. We never hold your keys.
        </p>
      </section>

      <section className="gutter bg-paper py-12 text-ink sm:py-16">
        <div className="max-w-xl">
          {view && (
            <div className="border-2 border-ink bg-cream">
              <Row label="Market" value={view.review.marketTitle} />
              {view.review.outcomeLabel && (
                <Row label="Outcome" value={view.review.outcomeLabel} />
              )}
              <Row label="Side" value={view.review.side} />
              <Row label="Order type" value={view.review.orderType} />
              <Row label="Price" value={view.review.price} />
              <Row label="Amount (USD)" value={`$${view.review.amountUsd}`} />
              <Row label="Estimated shares" value={view.review.estimatedShares} />
              <Row label="Max loss" value={`$${view.review.maxLoss}`} />
              <Row label="Potential payout" value={`$${view.review.potentialPayout}`} />
              <Row label="Estimated fees" value={`$${view.review.estimatedFees}`} />
              {view.livePrice && <Row label="Live price" value={view.livePrice} />}
            </div>
          )}

          {view?.requiresReview && (
            <p className="mt-5 border-2 border-ink bg-ink/5 p-4 text-sm text-ink">
              The price moved since this order was prepared. Please re-create the order to
              continue.
            </p>
          )}

          <ActionButton
            tone="ink"
            className="mt-6 w-full"
            onClick={() => void signAndSubmit()}
            disabled={status !== "ready" || Boolean(view?.requiresReview)}
          >
            {status === "ready" && "Sign & submit →"}
            {status === "signing" && "Check your wallet…"}
            {status === "submitting" && "Submitting…"}
            {status === "done" && "Submitted ✓"}
            {status === "error" && "Try again"}
          </ActionButton>

          {status === "done" && orderId && (
            <p className="mt-6 border-2 border-pos/40 bg-pos/5 p-4 text-sm text-ink">
              Order submitted. Receipt id: <span className="font-mono text-xs">{orderId}</span>
            </p>
          )}
          {error && (
            <p className="mt-6 border-2 border-neg/40 bg-neg/5 p-4 text-sm text-neg">{error}</p>
          )}
        </div>
      </section>

      <Footer />
    </main>
  );
}

function Row({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div className="flex justify-between gap-4 border-b border-ink/15 p-4 text-sm last:border-b-0">
      <span className="label-mono text-[10px] text-mute">{label}</span>
      <span className="font-mono font-medium">{value}</span>
    </div>
  );
}
