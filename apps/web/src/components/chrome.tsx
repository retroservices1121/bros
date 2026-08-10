import Link from "next/link";

/**
 * Page chrome from the handoff: masthead nav, oversized wordmark, mono issue
 * bar, and the ink footer. Fluid rather than fixed-1440 so it works on a phone.
 */

const NAV = [
  { href: "/", label: "Story" },
  { href: "/markets", label: "Terminal" },
  { href: "/account", label: "Account" },
];

export function Masthead({ issue }: { issue?: string }): React.ReactElement {
  return (
    <header>
      <div className="gutter flex flex-wrap items-center justify-between gap-3 border-b border-cream/20 py-4">
        <div className="label-mono flex gap-4 text-[11px] sm:gap-7 sm:text-xs">
          <span>Vol. 1</span>
          <span className="hidden sm:inline">{issue ?? "Live edition"}</span>
        </div>
        <nav className="label-mono flex items-center gap-4 text-[11px] sm:gap-7 sm:text-xs">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="hover:opacity-70">
              {item.label}
            </Link>
          ))}
          <Link
            href="/login"
            className="border border-cream px-3 py-2 hover:bg-cream hover:text-ink"
          >
            Connect wallet
          </Link>
        </nav>
      </div>

      <div className="gutter flex flex-wrap items-end justify-between gap-4 border-b-[3px] border-cream pb-6 pt-10 sm:pt-12">
        <h1 className="font-display text-wordmark font-bold italic">bros.</h1>
        <p className="label-mono max-w-[280px] text-[11px] leading-relaxed opacity-75 sm:text-right sm:text-[13px]">
          Non-custodial prediction &amp; perpetual markets. You hold the keys.
        </p>
      </div>
    </header>
  );
}

export function IssueBar({
  left,
  right,
}: {
  left: string;
  right: string;
}): React.ReactElement {
  return (
    <div className="gutter label-mono flex flex-wrap justify-between gap-2 border-b border-cream/20 py-3 text-[10px] sm:text-[11px]">
      <span>{left}</span>
      <span className="opacity-70">{right}</span>
    </div>
  );
}

export function Footer(): React.ReactElement {
  return (
    <footer className="bg-ink text-cream">
      <div className="gutter py-14 sm:py-20">
        <p className="font-display text-section font-bold italic">Read the tape.</p>

        <div className="mt-12 grid gap-8 border-t border-cream/15 pt-8 sm:grid-cols-3">
          <div>
            <div className="label-mono text-[11px] opacity-60">Brand</div>
            <p className="mt-2 text-sm">bros. — multi-venue trading terminal</p>
          </div>
          <div>
            <div className="label-mono text-[11px] opacity-60">Disclaimer</div>
            <p className="mt-2 text-sm opacity-80">
              Prediction markets carry risk. Nothing here is financial advice. We never custody
              funds and never hold your private keys or seed phrase.
            </p>
          </div>
          <div>
            <div className="label-mono text-[11px] opacity-60">Data</div>
            <p className="mt-2 text-sm opacity-80">
              Live market data from venue APIs. Prices are never warehoused.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
