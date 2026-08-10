"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { fmtCloses, fmtCents, fmtMoney, fmtProbability } from "@/lib/format";
import {
  SORTS,
  leadingOutcome,
  presentCategories,
  sortMarkets,
  type MarketSummary,
  type SortKey,
} from "@/lib/markets";
import { Delta, SidePill } from "./ui";

/**
 * The handoff's "front page" card grid, bound to live markets.
 *
 * The design's category chips assume a taxonomy Polymarket's Gamma API does not
 * return, so the filter row is built from fields that are actually populated
 * (volume, liquidity, close date). Category chips appear only when the payload
 * really carries categories.
 */
export function MarketGrid({ markets }: { markets: MarketSummary[] }): React.ReactElement {
  const [sort, setSort] = useState<SortKey>("volume");
  const [category, setCategory] = useState<string>("All");

  const categories = useMemo(() => presentCategories(markets), [markets]);

  const visible = useMemo(() => {
    const filtered =
      category === "All" ? markets : markets.filter((m) => m.category === category);
    return sortMarkets(filtered, sort);
  }, [markets, category, sort]);

  const [lead, ...rest] = visible;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {SORTS.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setSort(s.key)}
            aria-pressed={sort === s.key}
            className={`label-mono px-4 py-2.5 text-[11px] transition-colors ${
              sort === s.key
                ? "bg-ink text-cream"
                : "border border-ink/30 text-ink hover:border-ink"
            }`}
          >
            {s.label}
          </button>
        ))}

        {categories.length > 0 && (
          <span className="mx-1 hidden h-6 w-px bg-ink/20 sm:inline-block" aria-hidden />
        )}
        {categories.length > 0 &&
          ["All", ...categories].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              aria-pressed={category === c}
              className={`label-mono px-4 py-2.5 text-[11px] transition-colors ${
                category === c
                  ? "bg-ink text-cream"
                  : "border border-ink/30 text-ink hover:border-ink"
              }`}
            >
              {c}
            </button>
          ))}
      </div>

      {visible.length === 0 ? (
        <p className="mt-10 font-display text-card italic text-ink">
          No open markets came back from the venue.
        </p>
      ) : (
        <div className="mt-8 grid auto-rows-min gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {lead && <LeadCard market={lead} />}
          {rest.map((m) => (
            <MarketCard key={`${m.venue}:${m.externalMarketId}`} market={m} />
          ))}
        </div>
      )}
    </div>
  );
}

function marketHref(m: MarketSummary): string {
  return `/markets/${m.venue}/${encodeURIComponent(m.externalMarketId)}`;
}

/** Hero card — spans two columns and two rows on wide screens. */
function LeadCard({ market }: { market: MarketSummary }): React.ReactElement {
  const lead = leadingOutcome(market);
  return (
    <article className="flex flex-col justify-between bg-blue p-7 text-cream sm:col-span-2 sm:row-span-2 sm:p-9">
      <div>
        <div className="label-mono flex items-center gap-3 text-[11px] opacity-75">
          <span className="border border-cream/40 px-2 py-1">Lead story</span>
          <span>{market.venue}</span>
        </div>

        <h3 className="mt-6 font-display text-feature font-bold italic">
          &ldquo;{market.title}&rdquo;
        </h3>
      </div>

      <div className="mt-8 grid grid-cols-3 gap-4 border-t border-cream/25 pt-6">
        <div>
          <div className="label-mono text-[10px] opacity-60">Leading</div>
          <div className="font-display text-stat font-bold italic">{lead?.label ?? "—"}</div>
        </div>
        <div>
          <div className="label-mono text-[10px] opacity-60">Implied</div>
          <div className="font-display text-stat font-bold italic">
            {fmtProbability(lead?.price)}
          </div>
        </div>
        <div>
          <div className="label-mono text-[10px] opacity-60">Volume</div>
          <div className="font-display text-stat font-bold italic">{fmtMoney(market.volume)}</div>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <span className="label-mono text-[11px] opacity-70">{fmtCloses(market.endDate)}</span>
        <Link
          href={marketHref(market)}
          className="inline-flex items-center gap-2 bg-cream px-6 py-4 text-sm font-bold tracking-[0.04em] text-ink transition-colors hover:bg-white"
        >
          Prepare a trade →
        </Link>
      </div>
    </article>
  );
}

function MarketCard({ market }: { market: MarketSummary }): React.ReactElement {
  const lead = leadingOutcome(market);
  return (
    <article className="flex flex-col justify-between border-2 border-ink bg-cream p-6 text-ink">
      <div>
        <div className="label-mono flex items-center justify-between gap-3 text-[10px]">
          <span className="border border-ink/30 px-2 py-1">{market.category ?? market.venue}</span>
          <span className="opacity-60">{market.status}</span>
        </div>

        <h3 className="mt-5 font-display text-card font-bold">&ldquo;{market.title}&rdquo;</h3>
      </div>

      <div className="mt-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="font-display text-stat font-bold italic">{lead?.label ?? "—"}</div>
            <div className="label-mono mt-1 text-[11px] opacity-60">
              {fmtCents(lead?.price)} · {fmtMoney(market.volume)} vol
            </div>
          </div>
          {lead && <SidePill label={fmtProbability(lead.price)} filled />}
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-ink/15 pt-4">
          <span className="label-mono text-[10px] opacity-60">{fmtCloses(market.endDate)}</span>
          <span className="label-mono text-[10px] opacity-60">
            {fmtMoney(market.liquidity)} liq
          </span>
        </div>

        <Link
          href={marketHref(market)}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 bg-ink px-6 py-3.5 text-sm font-bold tracking-[0.04em] text-cream transition-colors hover:bg-ink/90"
        >
          Prepare a trade →
        </Link>
      </div>
    </article>
  );
}

/** Compact row used by the live wire feed in the hero. */
export function WireRow({ market }: { market: MarketSummary }): React.ReactElement {
  const lead = leadingOutcome(market);
  const initials = market.title.slice(0, 2).toUpperCase();
  return (
    <Link
      href={marketHref(market)}
      className="grid grid-cols-[44px_1fr_auto] items-center gap-3.5 border-t border-ink/10 py-4 first:border-t-0 hover:bg-ink/[0.03]"
    >
      <span
        className="grid h-11 w-11 place-items-center rounded-full border-2 border-ink font-bold text-white"
        style={{ background: "#1E3AFF" }}
        aria-hidden
      >
        <span className="text-[13px]">{initials}</span>
      </span>

      <span className="min-w-0">
        <span className="block truncate font-display text-[17px] font-bold text-ink">
          {market.title}
        </span>
        <span className="label-mono mt-1 block text-[11px] text-mute">
          {fmtMoney(market.volume)} vol · {fmtCloses(market.endDate)}
        </span>
      </span>

      <SidePill label={`${lead?.label ?? "—"} ${fmtCents(lead?.price)}`} filled={false} />
    </Link>
  );
}

export { Delta };
