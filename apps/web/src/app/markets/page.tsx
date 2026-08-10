import { Footer, IssueBar, Masthead } from "@/components/chrome";
import { MarketGrid } from "@/components/market-grid";
import { fmtFreshness, fmtMoney, sumMoney } from "@/lib/format";
import { fetchMarkets } from "@/lib/markets";

export const dynamic = "force-dynamic";

export default async function MarketsPage(): Promise<React.ReactElement> {
  const { markets, meta, error } = await fetchMarkets(60);
  const totalVolume = fmtMoney(sumMoney(markets.map((m) => m.volume)));

  return (
    <main className="mx-auto max-w-page">
      <Masthead />
      <IssueBar
        left={error ? "Market feed unavailable" : `${markets.length} open markets · ${totalVolume} volume`}
        right={meta ? `${meta.sourceVenue} · ${fmtFreshness(meta.cacheAgeMs)}` : "Polymarket"}
      />

      <section className="gutter border-b-[3px] border-cream py-12">
        <h2 className="font-display text-section font-bold italic">Every open market.</h2>
        <p className="mt-4 max-w-[560px] text-deck opacity-85">
          Live from the venue on every request. Pick a market to size an order — you sign it in
          your own wallet, we never take custody.
        </p>
      </section>

      <section className="gutter bg-paper py-12 text-ink sm:py-16">
        {error ? (
          <p className="border border-ink/20 p-6 text-sm text-mute">{error}</p>
        ) : (
          <MarketGrid markets={markets} />
        )}
      </section>

      <Footer />
    </main>
  );
}
