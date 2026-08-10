import Link from "next/link";
import { Footer, IssueBar, Masthead } from "@/components/chrome";
import { ActionLink, Kicker } from "@/components/ui";
import { DISCORD_INVITE_URL } from "@/lib/discord";
import { fetchMarkets } from "@/lib/markets";

export const dynamic = "force-dynamic";

const STEPS = [
  {
    n: "01",
    title: "Link once",
    body: "Run /link in Discord with the code from your account page. Your Discord identity is bound to your terminal account — nothing else is shared.",
  },
  {
    n: "02",
    title: "Call the trade in Discord",
    body: "/buy picks the market, outcome, size and limit price. The bot prepares the order and replies privately — never in the public channel.",
  },
  {
    n: "03",
    title: "Sign in your own wallet",
    body: "The bot hands you a single-use link to a secure signing page. You review the real numbers and sign. The key never leaves your wallet.",
  },
];

const CAPABILITIES = [
  {
    title: "Non-custodial by construction",
    body: "No deposits, no withdrawals, no key or seed storage anywhere in the system. Every order is signed by you. Bots can prepare, they can never execute.",
  },
  {
    title: "Live multi-venue data",
    body: "Prices come from venue APIs on every request and are never warehoused in our database. Each response carries how fresh it is.",
  },
  {
    title: "Deterministic alerts",
    body: "Price, portfolio and challenge alerts evaluated by a rules engine with cooldowns and cross-restart de-duplication. No paid AI in the loop.",
  },
  {
    title: "Portfolio & journal",
    body: "Positions read from your public address, plus a trade journal with decimal-safe P&L, win rate, profit factor, drawdown and streaks.",
  },
  {
    title: "Pre-trade risk engine",
    body: "Every order runs through deterministic checks before it can be signed — allow, warn, or block — against limits you set yourself.",
  },
  {
    title: "Challenge mode",
    body: "Consistency rules and a safe-size calculator for funded-account style challenges, versioned so a rule change never rewrites your history.",
  },
];

export default async function HomePage(): Promise<React.ReactElement> {
  // A single honest liveness signal for the issue bar — this page is the story,
  // not the terminal.
  const { markets, meta, error } = await fetchMarkets(1);

  return (
    <main className="mx-auto max-w-page">
      <Masthead issue={`Edition ${new Date().toISOString().slice(0, 10)}`} />
      <IssueBar
        left={error ? "Venue feed reconnecting" : "Live venue data · Polymarket connected"}
        right={meta?.sourceVenue ?? (markets.length > 0 ? "Polymarket" : "Non-custodial")}
      />

      {/* Hero — the pitch, not a market grid. */}
      <section className="grid border-b-[3px] border-cream lg:grid-cols-[1.15fr_1fr]">
        <div className="gutter border-cream/20 py-14 lg:border-r lg:py-20">
          <Kicker>Lead story · discord-first trading</Kicker>

          <h2 className="mt-6 font-display text-hero font-bold text-balance">
            Call the trade{" "}
            <span className="font-normal italic">where you already talk.</span>
          </h2>

          <p className="mt-8 max-w-[540px] border-t border-cream/20 pt-6 text-deck opacity-85">
            bros. is a non-custodial trading terminal for prediction markets that lives in
            Discord. Size an order in a slash command, review the real numbers, and sign it in
            your own wallet. We never hold your funds and never see your keys.
          </p>

          <div className="mt-10 flex flex-wrap gap-2.5">
            {DISCORD_INVITE_URL ? (
              <a
                href={DISCORD_INVITE_URL}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-2.5 bg-cream px-6 py-4 text-sm font-bold tracking-[0.04em] text-ink transition-colors hover:bg-white"
              >
                Add the bot to Discord →
              </a>
            ) : (
              <ActionLink href="/login" tone="cream">
                Get started →
              </ActionLink>
            )}
            <ActionLink href="/markets" tone="outlineCream">
              Open the terminal
            </ActionLink>
          </div>

          <p className="label-mono mt-8 text-[11px] opacity-70">
            Live trading is gated behind a feature flag until venue and security review complete.
          </p>
        </div>

        {/* The commands, as the product's actual surface. */}
        <div className="gutter bg-cream py-12 text-ink">
          <div className="label-mono mb-6 text-[11px]">The commands</div>

          <div className="border-2 border-ink">
            <CommandRow
              cmd="/link CODE"
              desc="Bind your Discord account to the terminal. One time."
            />
            <CommandRow
              cmd="/buy market outcome amount price"
              desc="Prepare an order. Replies privately with a secure signing link."
            />
          </div>

          <div className="mt-8 border-l-2 border-ink pl-5">
            <p className="font-display text-card font-bold italic">
              &ldquo;The bot prepares. You sign. Nothing in between.&rdquo;
            </p>
            <p className="label-mono mt-3 text-[10px] text-mute">
              Every personal reply is ephemeral — your positions never post to a public channel.
            </p>
          </div>
        </div>
      </section>

      {/* How it works. */}
      <section className="gutter border-b-[3px] border-ink bg-cream py-14 text-ink sm:py-20">
        <h2 className="font-display text-section font-bold italic">How it works.</h2>

        <div className="mt-10 grid gap-8 sm:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.n} className="border-t-2 border-ink pt-5">
              <div className="font-display text-stat font-bold italic">{s.n}</div>
              <h3 className="mt-3 font-display text-card font-bold">{s.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-mute">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Custody statement — the load-bearing promise. */}
      <section className="gutter border-b-[3px] border-cream py-14 sm:py-20">
        <Kicker>The rule we do not bend</Kicker>
        <p className="mt-6 max-w-[900px] font-display text-feature font-bold italic text-balance">
          We never take custody, never store a private key, and never place an order you did not
          sign.
        </p>
        <p className="mt-8 max-w-[560px] text-deck opacity-85">
          Discord and Telegram can prepare orders and deliver alerts. Anything that moves money
          requires a wallet signature on a secure page, from a single-use link that expires.
        </p>
      </section>

      {/* What we built. */}
      <section className="gutter bg-paper py-14 text-ink sm:py-20">
        <h2 className="font-display text-section font-bold italic">What we built.</h2>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((c) => (
            <article key={c.title} className="border-2 border-ink bg-cream p-6">
              <h3 className="font-display text-card font-bold">{c.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-mute">{c.body}</p>
            </article>
          ))}
        </div>

        <div className="mt-12 flex flex-wrap items-center gap-4 border-t-2 border-ink pt-8">
          <p className="font-display text-card font-bold italic">
            Prefer a screen? The terminal is right here.
          </p>
          <Link
            href="/markets"
            className="inline-flex items-center gap-2 bg-ink px-6 py-3.5 text-sm font-bold tracking-[0.04em] text-cream hover:bg-ink/90"
          >
            Open the terminal →
          </Link>
        </div>
      </section>

      <Footer />
    </main>
  );
}

function CommandRow({ cmd, desc }: { cmd: string; desc: string }): React.ReactElement {
  return (
    <div className="border-b border-ink/15 p-5 last:border-b-0">
      <code className="font-mono text-sm font-semibold tracking-data text-blue">{cmd}</code>
      <p className="mt-2 text-sm text-mute">{desc}</p>
    </div>
  );
}
