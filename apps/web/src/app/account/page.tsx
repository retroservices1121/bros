"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Footer, Masthead } from "@/components/chrome";
import { ActionButton } from "@/components/ui";
import { apiFetch } from "@/lib/api";

interface VenueAccount {
  id: string;
  venue: string;
  displayName: string;
  walletAddress?: string;
  connectionStatus?: string;
}

interface Session {
  userId: string;
}

type Phase = "loading" | "anonymous" | "ready";

/**
 * Venue accounts are read-only references to a public address the user already
 * controls. No key material is ever collected here (README 3.1).
 */
export default function AccountPage(): React.ReactElement {
  const [phase, setPhase] = useState<Phase>("loading");
  const [accounts, setAccounts] = useState<VenueAccount[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [walletAddress, setWalletAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    try {
      await apiFetch<Session>("/api/v1/auth/session");
      const res = await apiFetch<{ data: VenueAccount[] }>("/api/v1/venue-accounts");
      setAccounts(res.data);
      setPhase("ready");
    } catch {
      setPhase("anonymous");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function addAccount(): Promise<void> {
    setError(null);
    setBusy(true);
    try {
      await apiFetch("/api/v1/venue-accounts", {
        method: "POST",
        body: JSON.stringify({
          venue: "POLYMARKET",
          displayName: displayName.trim(),
          walletAddress: walletAddress.trim(),
        }),
      });
      setDisplayName("");
      setWalletAddress("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-page">
      <Masthead />

      <section className="gutter border-b-[3px] border-cream py-12">
        <h2 className="font-display text-section font-bold italic">Your accounts.</h2>
        <p className="mt-4 max-w-[560px] text-deck opacity-85">
          Link the public address you trade from. We only store the address so we can read your
          positions — never a private key or seed phrase.
        </p>
      </section>

      <section className="gutter bg-paper py-12 text-ink sm:py-16">
        {phase === "loading" && <p className="text-sm text-mute">Loading…</p>}

        {phase === "anonymous" && (
          <div className="max-w-md border-2 border-ink bg-cream p-6">
            <p className="text-sm text-mute">Connect your wallet to manage venue accounts.</p>
            <Link
              href="/login"
              className="mt-5 inline-flex w-full items-center justify-center bg-ink px-6 py-3.5 text-sm font-bold tracking-[0.04em] text-cream hover:bg-ink/90"
            >
              Connect wallet →
            </Link>
          </div>
        )}

        {phase === "ready" && (
          <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <h3 className="label-mono text-[11px] text-mute">Linked accounts</h3>
              {accounts.length === 0 ? (
                <p className="mt-4 border border-ink/20 p-6 text-sm text-mute">
                  Nothing linked yet.
                </p>
              ) : (
                <ul className="mt-4 border-2 border-ink">
                  {accounts.map((a, i) => (
                    <li
                      key={a.id}
                      className={`flex flex-wrap items-center justify-between gap-3 p-5 ${
                        i > 0 ? "border-t border-ink/15" : ""
                      }`}
                    >
                      <span>
                        <span className="block font-display text-card font-bold">
                          {a.displayName}
                        </span>
                        <span className="label-mono mt-1 block text-[10px] text-mute">
                          {a.venue}
                          {a.walletAddress ? ` · ${a.walletAddress}` : ""}
                        </span>
                      </span>
                      {a.connectionStatus && (
                        <span className="label-mono border border-ink/25 px-2.5 py-1 text-[10px]">
                          {a.connectionStatus}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border-2 border-ink bg-cream p-6">
              <h3 className="font-display text-card font-bold">Link an account</h3>

              <label className="label-mono mt-5 block text-[10px] text-mute" htmlFor="name">
                Label
              </label>
              <input
                id="name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Main wallet"
                className="mt-2 w-full border-2 border-ink bg-transparent px-3 py-3 text-sm outline-none"
              />

              <label className="label-mono mt-5 block text-[10px] text-mute" htmlFor="addr">
                Public address
              </label>
              <input
                id="addr"
                value={walletAddress}
                onChange={(e) => setWalletAddress(e.target.value)}
                placeholder="0x…"
                className="mt-2 w-full border-2 border-ink bg-transparent px-3 py-3 font-mono text-sm outline-none"
              />

              <ActionButton
                tone="ink"
                className="mt-6 w-full"
                disabled={busy || !displayName.trim() || !walletAddress.trim()}
                onClick={() => void addAccount()}
              >
                {busy ? "Linking…" : "Link account →"}
              </ActionButton>

              {error && (
                <p className="mt-4 border border-neg/40 bg-neg/5 p-3 text-xs text-neg">{error}</p>
              )}
            </div>
          </div>
        )}
      </section>

      <Footer />
    </main>
  );
}
