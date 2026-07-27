"use client";

import { useState } from "react";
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

  return (
    <main className="mx-auto max-w-md px-6 py-20">
      <h1 className="text-2xl font-bold">Sign in with your wallet</h1>
      <p className="mt-3 text-sm text-neutral-400">
        You sign a message to prove you control the wallet. This is not a transaction and costs no
        gas. We never receive your private key or seed phrase.
      </p>

      <button
        type="button"
        onClick={() => void connectAndSignIn()}
        disabled={status === "connecting" || status === "signing" || status === "verifying"}
        className="mt-8 w-full rounded-md bg-emerald-500 px-4 py-3 font-semibold text-neutral-950 transition hover:bg-emerald-400 disabled:opacity-60"
      >
        {status === "idle" && "Connect wallet & sign in"}
        {status === "connecting" && "Connecting…"}
        {status === "signing" && "Check your wallet to sign…"}
        {status === "verifying" && "Verifying…"}
        {status === "done" && "Signed in ✓"}
        {status === "error" && "Try again"}
      </button>

      {status === "done" && userId && (
        <p className="mt-6 rounded-md border border-emerald-900/50 bg-emerald-950/20 p-4 text-sm text-emerald-300">
          Signed in. Account id: <span className="font-mono">{userId}</span>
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
