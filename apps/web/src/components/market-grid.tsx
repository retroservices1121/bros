"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { fmtCloses, fmtCents, fmtMoney, fmtProbability } from "@/lib/format";
import {
  SORTS,
  groupByEvent,
  presentCategories,
  sortGroups,
  type EventGroup,
  type MarketSummary,
  type SortKey,
} from "@/lib/markets";
import { SidePill } from "./ui";

/**
 * The "front page" grid, bound to live markets.
 *
 * Cards are one per *event*, not one per market: Polymarket splits a
 * multi-outcome race (an election, say) into a separate binary Yes/No market
 * per candidate, all sharing an externalEventId. Rendering those raw produced
 * a dozen near-identical cards for a single race.
 *
 * The design's category chips assume a taxonomy Gamma does not return, so the
 * filter row is built from populated fields; category chips appear only when
 * categories really exist.
 */
export function MarketGrid({ markets }: { markets: MarketSummary[] }): React.ReactElement {
  const [sort, setSort] = useState<SortKey>("volume");
  const [category, setCategory] = useState<string>("All");

  const categories = useMemo(() => presentCategories(markets), [markets]);

  const visible = useMemo(() => {
    const filtered =
      category === "All" ? markets : markets.filter((m) => m.category === category);
    return sortGroups(groupByEvent(filtered), sort);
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
          {lead && <LeadCard group={lead} />}
          {rest.map((g) => (
            <GroupCard key={g.key} group={g} />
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
function LeadCard({ group }: { group: EventGroup }): React.ReactElement {
  const top = group.contenders[0];
  return (
    <article className="flex flex-col justify-between bg-blue p-7 text-cream sm:col-span-2 sm:row-span-2 sm:p-9">
      <div>
        <div className="label-mono flex items-center gap-3 text-[11px] opacity-75">
          <span className="border border-cream/40 px-2 py-1">Lead story</span>
          <span>{group.isRace ? `${group.contenders.length} contenders` : "Binary market"}</span>
        </div>

        <h3 className="mt-6 font-display text-feature font-bold italic">
          &ldquo;{group.title}&rdquo;
        </h3>

        {group.isRace && (
          <ul className="mt-7 border-t border-cream/25">
            {group.contenders.slice(0, 5).map((c) => (
              <li key={c.market.externalMarketId}>
                <Link
                  href={marketHref(c.market)}
                  className="flex items-center justify-between gap-4 border-b border-cream/15 py-3 hover:opacity-75"
                >
                  <span className="truncate font-display text-[19px] font-bold">{c.label}</span>
                  <span className="label-mono shrink-0 text-[12px]">
                    {fmtProbability(c.price)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {!group.isRace && (
        <div className="mt-8 grid grid-cols-3 gap-4 border-t border-cream/25 pt-6">
          <Figure label="Leading" value={top?.label ?? "—"} />
          <Figure label="Implied" value={fmtProbability(top?.price)} />
          <Figure label="Volume" value={fmtMoney(group.volume)} />
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <span className="label-mono text-[11px] opacity-70">
          {fmtMoney(group.volume)} vol · {fmtCloses(group.endDate)}
        </span>
        {top && (
          <Link
            href={marketHref(top.market)}
            className="inline-flex items-center gap-2 bg-cream px-6 py-4 text-sm font-bold tracking-[0.04em] text-ink transition-colors hover:bg-white"
          >
            {group.isRace ? "Trade the favourite →" : "Prepare a trade →"}
          </Link>
        )}
      </div>
    </article>
  );
}

function GroupCard({ group }: { group: EventGroup }): React.ReactElement {
  const top = group.contenders[0];
  return (
    <article className="flex flex-col justify-between border-2 border-ink bg-cream p-6 text-ink">
      <div>
        <div className="label-mono flex items-center justify-between gap-3 text-[10px]">
          <span className="border border-ink/30 px-2 py-1">
            {group.isRace ? `${group.contenders.length}-way race` : "Binary"}
          </span>
          <span className="opacity-60">{fmtMoney(group.volume)} vol</span>
        </div>

        <h3 className="mt-5 font-display text-card font-bold">&ldquo;{group.title}&rdquo;</h3>
      </div>

      <div className="mt-6">
        {group.isRace ? (
          <ul className="border-t border-ink/15">
            {group.contenders.slice(0, 4).map((c) => (
              <li key={c.market.externalMarketId}>
                <Link
                  href={marketHref(c.market)}
                  className="flex items-center justify-between gap-3 border-b border-ink/10 py-2.5 hover:bg-ink/[0.04]"
                >
                  <span className="truncate text-sm font-semibold">{c.label}</span>
                  <span className="label-mono shrink-0 text-[11px]">{fmtCents(c.price)}</span>
                </Link>
              </li>
            ))}
            {group.contenders.length > 4 && (
              <li className="label-mono py-2.5 text-[10px] opacity-60">
                +{group.contenders.length - 4} more contenders
              </li>
            )}
          </ul>
        ) : (
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="font-display text-stat font-bold italic">{top?.label ?? "—"}</div>
              <div className="label-mono mt-1 text-[11px] opacity-60">
                {fmtCents(top?.price)} · {fmtMoney(group.liquidity)} liq
              </div>
            </div>
            {top && <SidePill label={fmtProbability(top.price)} filled />}
          </div>
        )}

        <div className="mt-5 flex items-center justify-between border-t border-ink/15 pt-4">
          <span className="label-mono text-[10px] opacity-60">{fmtCloses(group.endDate)}</span>
        </div>

        {top && (
          <Link
            href={marketHref(top.market)}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 bg-ink px-6 py-3.5 text-sm font-bold tracking-[0.04em] text-cream transition-colors hover:bg-ink/90"
          >
            {group.isRace ? "Trade the favourite →" : "Prepare a trade →"}
          </Link>
        )}
      </div>
    </article>
  );
}

function Figure({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div>
      <div className="label-mono text-[10px] opacity-60">{label}</div>
      <div className="font-display text-stat font-bold italic">{value}</div>
    </div>
  );
}

/** Compact row used by the live wire feed. */
export function WireRow({ market }: { market: MarketSummary }): React.ReactElement {
  const lead = market.outcomes[0];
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
          {market.externalEventTitle ?? market.title}
        </span>
        <span className="label-mono mt-1 block text-[11px] text-mute">
          {fmtMoney(market.volume)} vol · {fmtCloses(market.endDate)}
        </span>
      </span>

      <SidePill label={`${lead?.label ?? "—"} ${fmtCents(lead?.price)}`} filled={false} />
    </Link>
  );
}
