import Link from "next/link";
import { notFound } from "next/navigation";
import { Footer, IssueBar, Masthead } from "@/components/chrome";
import { TradePanel } from "@/components/trade-panel";
import { Kicker } from "@/components/ui";
import { API_BASE } from "@/lib/api";
import { fmtCents, fmtCloses, fmtFreshness, fmtMoney, fmtProbability } from "@/lib/format";
import { fetchMarket, leadingOutcome } from "@/lib/markets";

export const dynamic = "force-dynamic";

async function fetchLiveTradingEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/api/v1/meta/feature-flags`, { cache: "no-store" });
    if (!res.ok) return false;
    const body = (await res.json()) as { liveTradingEnabled?: boolean };
    return Boolean(body.liveTradingEnabled);
  } catch {
    return false;
  }
}

export default async function MarketPage({
  params,
}: {
  params: { venue: string; marketId: string };
}): Promise<React.ReactElement> {
  const [{ market, error }, liveTradingEnabled] = await Promise.all([
    fetchMarket(params.venue, decodeURIComponent(params.marketId)),
    fetchLiveTradingEnabled(),
  ]);

  if (error === "not_found") notFound();

  if (!market) {
    return (
      <main className="mx-auto max-w-page">
        <Masthead />
        <section className="gutter py-20">
          <h2 className="font-display text-section font-bold italic">Market unavailable.</h2>
          <p className="mt-4 max-w-[520px] text-deck opacity-85">
            {error ?? "The venue did not return this market."}
          </p>
          <Link href="/markets" className="label-mono mt-8 inline-block text-xs underline">
            ← Back to markets
          </Link>
        </section>
        <Footer />
      </main>
    );
  }

  const lead = leadingOutcome(market);

  return (
    <main className="mx-auto max-w-page">
      <Masthead />
      <IssueBar
        left={`${market.venue} · ${market.status}`}
        right={`${market.meta.sourceVenue} · ${fmtFreshness(market.meta.cacheAgeMs)}`}
      />

      <section className="gutter border-b-[3px] border-cream py-12">
        <Kicker>
          {market.externalEventTitle ?? market.category ?? "Prediction market"}
        </Kicker>
        <h2 className="mt-5 max-w-[900px] font-display text-hero font-bold text-balance">
          &ldquo;{market.title}&rdquo;
        </h2>
        {market.externalEventTitle && (
          <p className="label-mono mt-6 text-[11px] opacity-70">
            One contender in a multi-outcome race — this order targets this market only.
          </p>
        )}

        <div className="mt-10 grid grid-cols-2 gap-6 border-t border-cream/20 pt-8 sm:grid-cols-4">
          <Figure label="Leading" value={lead?.label ?? "—"} />
          <Figure label="Implied" value={fmtProbability(lead?.price)} />
          <Figure label="Volume" value={fmtMoney(market.volume)} />
          <Figure label="Liquidity" value={fmtMoney(market.liquidity)} />
        </div>
      </section>

      <section className="gutter grid gap-10 bg-paper py-12 text-ink lg:grid-cols-[1.4fr_1fr] sm:py-16">
        <div>
          <h3 className="font-display text-section font-bold italic">The book.</h3>

          <div className="mt-6 border-2 border-ink">
            {market.outcomes.map((o, i) => (
              <div
                key={o.outcomeId}
                className={`flex items-center justify-between gap-4 p-5 ${
                  i > 0 ? "border-t border-ink/15" : ""
                }`}
              >
                <span className="font-display text-card font-bold">{o.label}</span>
                <span className="flex items-baseline gap-4">
                  <span className="font-mono text-sm text-mute">{fmtProbability(o.price)}</span>
                  <span className="font-display text-statsm font-bold italic">
                    {fmtCents(o.price)}
                  </span>
                </span>
              </div>
            ))}
          </div>

          <dl className="mt-8 grid gap-4 sm:grid-cols-2">
            <Meta label="Closes" value={fmtCloses(market.endDate)} />
            <Meta label="Status" value={market.status} />
            <Meta label="Instrument" value={market.instrumentType} />
            <Meta label="Market id" value={market.externalMarketId} mono />
          </dl>

          {market.canonicalUrl && (
            <a
              href={market.canonicalUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="label-mono mt-8 inline-block text-[11px] underline"
            >
              View on {market.venue.toLowerCase()} ↗
            </a>
          )}
        </div>

        <TradePanel market={market} liveTradingEnabled={liveTradingEnabled} />
      </section>

      <Footer />
    </main>
  );
}

function Figure({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div>
      <div className="label-mono text-[10px] opacity-60">{label}</div>
      <div className="mt-2 font-display text-statsm font-bold italic">{value}</div>
    </div>
  );
}

function Meta({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}): React.ReactElement {
  return (
    <div className="border-t border-ink/15 pt-3">
      <dt className="label-mono text-[10px] text-mute">{label}</dt>
      <dd className={`mt-1 text-sm ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}
