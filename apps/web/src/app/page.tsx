const PILLARS = [
  { title: "TRADE", body: "Discover markets, prepare orders, sign securely, and manage positions." },
  { title: "ANALYZE", body: "Understand performance, exposure, and risk without a paid AI layer." },
  { title: "ALERTS", body: "Receive personal market, portfolio, and challenge notifications." },
  { title: "CHALLENGES", body: "Track Funding Predicts and Funding Perpetuals rules when connected." },
  { title: "COMMUNITY", body: "Discuss markets and share user-approved performance cards in Discord." },
];

export default function HomePage(): React.ReactElement {
  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <header className="mb-12">
        <p className="text-sm uppercase tracking-widest text-emerald-400">Non-custodial</p>
        <h1 className="mt-2 text-4xl font-bold sm:text-5xl">
          Multi-Venue Trading Terminal
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-neutral-300">
          A non-custodial multi-venue trading terminal for prediction markets and perpetuals,
          accessible through the web, Discord, and Telegram.
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2">
        {PILLARS.map((pillar) => (
          <div
            key={pillar.title}
            className="rounded-lg border border-neutral-800 bg-neutral-900/50 p-5"
          >
            <h2 className="text-sm font-semibold tracking-widest text-emerald-400">
              {pillar.title}
            </h2>
            <p className="mt-2 text-sm text-neutral-300">{pillar.body}</p>
          </div>
        ))}
      </section>

      <section className="mt-12 rounded-lg border border-amber-900/50 bg-amber-950/20 p-5">
        <h2 className="text-sm font-semibold text-amber-300">Security</h2>
        <p className="mt-2 text-sm text-neutral-300">
          This platform does not custody user funds and does not store wallet private keys or seed
          phrases. Wallet signatures are approved by the user. Discord and Telegram can prepare
          orders and display alerts, but wallet-authorized orders require secure confirmation and
          signing.
        </p>
      </section>

      <footer className="mt-16 text-xs text-neutral-500">
        Live trading is disabled until venue integration, security review, and policy review are
        complete.
      </footer>
    </main>
  );
}
