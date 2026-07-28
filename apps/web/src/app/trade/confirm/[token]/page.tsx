"use client";

import { useEffect, useState } from "react";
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
    return <main className="mx-auto max-w-md px-6 py-20 text-neutral-400">Loading order…</main>;
  }

  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <h1 className="text-2xl font-bold">Review &amp; sign</h1>
      <p className="mt-2 text-sm text-neutral-400">
        Signing is a wallet signature, not a transaction. We never hold your keys.
      </p>

      {view && (
        <div className="mt-6 space-y-2 rounded-lg border border-neutral-800 bg-neutral-900/50 p-5 text-sm">
          <Row label="Market" value={view.review.marketTitle} />
          {view.review.outcomeLabel && <Row label="Outcome" value={view.review.outcomeLabel} />}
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
        <p className="mt-4 rounded-md border border-amber-900/50 bg-amber-950/20 p-3 text-sm text-amber-300">
          The price moved since this order was prepared. Please re-create the order to continue.
        </p>
      )}

      <button
        type="button"
        onClick={() => void signAndSubmit()}
        disabled={status !== "ready" || Boolean(view?.requiresReview)}
        className="mt-6 w-full rounded-md bg-emerald-500 px-4 py-3 font-semibold text-neutral-950 transition hover:bg-emerald-400 disabled:opacity-60"
      >
        {status === "ready" && "Sign & submit"}
        {status === "signing" && "Check your wallet…"}
        {status === "submitting" && "Submitting…"}
        {status === "done" && "Submitted ✓"}
        {status === "error" && "Try again"}
      </button>

      {status === "done" && orderId && (
        <p className="mt-6 rounded-md border border-emerald-900/50 bg-emerald-950/20 p-4 text-sm text-emerald-300">
          Order submitted. Receipt id: <span className="font-mono">{orderId}</span>
        </p>
      )}
      {error && (
        <p className="mt-6 rounded-md border border-red-900/50 bg-red-950/20 p-4 text-sm text-red-300">
          {error}
        </p>
      )}
    </main>
  );
}

function Row({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-neutral-400">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
