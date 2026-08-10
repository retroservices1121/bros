"use client";

import { useState } from "react";
import Link from "next/link";
import { Footer, Masthead } from "@/components/chrome";
import { ActionButton, Kicker } from "@/components/ui";
import { apiFetch } from "@/lib/api";
import { getInjectedProvider } from "@/lib/eip1193";

type Status = "idle" | "connecting" | "signing" | "verifying" | "done" | "error";

interface NonceResponse {
  message: string;
  nonce: string;
  expiresAt: string;
}
interface VerifyResponse {
  userId: string;
  isNewUser: boolean;
}

export default function LoginPage(): React.ReactElement {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  async function connectAndSignIn(): Promise<void> {
    setError(null);
    const provider = getInjectedProvider();
    if (!provider) {
      setError("No browser wallet detected. Install a wallet like MetaMask.");
      setStatus("error");
      return;
    }

    try {
      setStatus("connecting");
      const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
      const address = accounts[0];
      if (!address) throw new Error("No account returned by the wallet.");

      const chainHex = (await provider.request({ method: "eth_chainId" })) as string;
      const chainId = Number.parseInt(chainHex, 16);

      // 1. Ask the server for a nonce + human-readable message.
      const nonceRes = await apiFetch<NonceResponse>("/api/v1/auth/wallet/nonce", {
        method: "POST",
        body: JSON.stringify({ walletAddress: address, chainId }),
      });

      // 2. Sign the message in the wallet. The private key never leaves it.
      setStatus("signing");
      const signature = (await provider.request({
        method: "personal_sign",
        params: [nonceRes.message, address],
      })) as string;

      // 3. Verify server-side; the server sets an httpOnly session cookie.
      setStatus("verifying");
      const verifyRes = await apiFetch<VerifyResponse>("/api/v1/auth/wallet/verify", {
        method: "POST",
        body: JSON.stringify({ walletAddress: address, chainId, nonce: nonceRes.nonce, signature }),
      });

      setUserId(verifyRes.userId);
      setStatus("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
      setStatus("error");
    }
  }

  const busy = status === "connecting" || status === "signing" || status === "verifying";

  return (
    <main className="mx-auto max-w-page">
      <Masthead />

      <section className="gutter border-b-[3px] border-cream py-12">
        <Kicker>Account · wallet sign-in</Kicker>
        <h2 className="mt-5 max-w-[820px] font-display text-hero font-bold text-balance">
          Prove the wallet.{" "}
          <span className="font-normal italic">Keep the keys.</span>
        </h2>
      </section>

      <section className="gutter bg-paper py-12 text-ink sm:py-16">
        <div className="max-w-lg border-2 border-ink bg-cream p-7">
          <h3 className="font-display text-card font-bold">Sign in with your wallet</h3>
          <p className="mt-3 text-sm leading-relaxed text-mute">
            You sign a message to prove you control the wallet. This is not a transaction and
            costs no gas. We never receive your private key or seed phrase.
          </p>

          <ActionButton
            tone="ink"
            className="mt-7 w-full"
            onClick={() => void connectAndSignIn()}
            disabled={busy}
          >
            {status === "idle" && "Connect wallet & sign in →"}
            {status === "connecting" && "Connecting…"}
            {status === "signing" && "Check your wallet to sign…"}
            {status === "verifying" && "Verifying…"}
            {status === "done" && "Signed in ✓"}
            {status === "error" && "Try again"}
          </ActionButton>

          {status === "done" && userId && (
            <div className="mt-6 border-2 border-pos/40 bg-pos/5 p-4">
              <p className="text-sm text-ink">
                Signed in. Account id: <span className="font-mono text-xs">{userId}</span>
              </p>
              <Link href="/account" className="label-mono mt-3 inline-block text-[11px] underline">
                Go to your account →
              </Link>
            </div>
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
