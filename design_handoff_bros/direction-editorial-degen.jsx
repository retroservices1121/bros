// Direction 3 — Editorial Degen
// Blue-dominant poster aesthetic, oversized editorial serif headlines paired
// with a utility sans. Card grid as a tabloid "front page" of trades.

const ed_blue = '#1E3AFF';
const ed_blueDeep = '#0A1FB8';
const ed_cream = '#F7F4EC';
const ed_paper = '#FBF8F2';
const ed_ink = '#0A0C22';
const ed_mute = '#4A4E6B';

const editorialDegenStyles = {
  root: {
    width: 1440,
    minHeight: 2300,
    background: ed_blue,
    color: ed_cream,
    fontFamily: '"Inter", "Helvetica Neue", sans-serif',
    overflow: 'hidden',
    position: 'relative'
  },
  masthead: {
    padding: '18px 40px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottom: `1px solid ${ed_cream}33`,
    fontSize: 12,
    letterSpacing: '0.16em',
    textTransform: 'uppercase'
  },
  mastL: { display: 'flex', gap: 28 },
  mastR: { display: 'flex', gap: 28, alignItems: 'center' },
  wordmark: {
    padding: '52px 40px 32px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    borderBottom: `3px solid ${ed_cream}`
  },
  wmL: {
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontSize: 168,
    fontWeight: 700,
    letterSpacing: '-0.06em',
    lineHeight: 0.82,
    fontStyle: 'italic'
  },
  wmSub: {
    fontSize: 13,
    letterSpacing: '0.16em',
    textTransform: 'uppercase',
    color: ed_cream,
    opacity: 0.75,
    maxWidth: 280,
    textAlign: 'right',
    lineHeight: 1.4
  },
  issueBar: {
    display: 'flex',
    padding: '10px 40px',
    justifyContent: 'space-between',
    borderBottom: `1px solid ${ed_cream}33`,
    fontSize: 11,
    letterSpacing: '0.14em',
    textTransform: 'uppercase',
    fontFamily: '"JetBrains Mono", monospace'
  },
  hero: {
    display: 'grid',
    gridTemplateColumns: '1.15fr 1fr',
    borderBottom: `3px solid ${ed_cream}`
  },
  heroL: {
    padding: '56px 40px 56px 40px',
    borderRight: `1px solid ${ed_cream}33`
  },
  kicker: {
    fontSize: 12,
    letterSpacing: '0.22em',
    textTransform: 'uppercase',
    color: ed_cream,
    opacity: 0.7,
    marginBottom: 24,
    fontFamily: '"JetBrains Mono", monospace'
  },
  heroH1: {
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontSize: 104,
    lineHeight: 0.92,
    letterSpacing: '-0.045em',
    fontWeight: 700,
    margin: 0,
    textWrap: 'balance'
  },
  heroH1it: { fontStyle: 'italic', fontWeight: 400 },
  heroDeck: {
    marginTop: 32,
    fontSize: 19,
    lineHeight: 1.5,
    maxWidth: 520,
    opacity: 0.85,
    borderTop: `1px solid ${ed_cream}33`,
    paddingTop: 24
  },
  byline: {
    marginTop: 32,
    display: 'flex',
    gap: 18,
    alignItems: 'center',
    fontSize: 12,
    letterSpacing: '0.14em',
    textTransform: 'uppercase',
    opacity: 0.8,
    fontFamily: '"JetBrains Mono", monospace'
  },
  heroBtns: { marginTop: 44, display: 'flex', gap: 10 },
  btnCream: {
    padding: '16px 26px',
    background: ed_cream,
    color: ed_ink,
    fontWeight: 700,
    fontSize: 14,
    letterSpacing: '0.04em',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 10
  },
  btnOutline: {
    padding: '16px 26px',
    border: `1px solid ${ed_cream}`,
    color: ed_cream,
    fontWeight: 500,
    fontSize: 14,
    letterSpacing: '0.04em'
  },
  heroR: {
    padding: 32,
    background: ed_cream,
    color: ed_ink,
    position: 'relative',
    display: 'flex', flexDirection: 'column'
  },
  feedLabel: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    fontFamily: '"JetBrains Mono", monospace',
    fontSize: 11,
    letterSpacing: '0.14em',
    textTransform: 'uppercase'
  },
  feedPill: {
    display: 'inline-flex',
    gap: 8,
    alignItems: 'center',
    padding: '5px 12px',
    borderRadius: 999,
    border: `1px solid ${ed_ink}33`,
    color: ed_ink
  },
  pulse: { width: 7, height: 7, borderRadius: 7, background: ed_blue, boxShadow: `0 0 10px ${ed_blue}` },
  feedItem: {
    borderTop: `1px solid ${ed_ink}1A`,
    padding: '16px 0',
    display: 'grid',
    gridTemplateColumns: '44px 1fr auto',
    gap: 14,
    alignItems: 'center'
  },
  feedItemLast: { borderBottom: `1px solid ${ed_ink}1A` },
  feedAvi: (c) => ({
    width: 44, height: 44, borderRadius: 44,
    background: c, color: '#fff',
    display: 'grid', placeItems: 'center',
    fontWeight: 700, fontSize: 15,
    border: `2px solid ${ed_ink}`
  }),
  feedMid: { display: 'flex', flexDirection: 'column', gap: 4 },
  feedHl: {
    fontFamily: 'Georgia, serif',
    fontSize: 17,
    fontWeight: 700,
    letterSpacing: '-0.015em',
    lineHeight: 1.2,
    color: ed_ink
  },
  feedMeta: {
    fontSize: 11,
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    opacity: 0.65,
    fontFamily: '"JetBrains Mono", monospace'
  },
  feedSide: (yes) => ({
    padding: '6px 12px',
    background: yes ? ed_ink : 'transparent',
    color: yes ? ed_cream : ed_ink,
    border: yes ? 'none' : `1px solid ${ed_ink}`,
    fontWeight: 700,
    fontSize: 12,
    letterSpacing: '0.1em',
    fontFamily: '"JetBrains Mono", monospace'
  }),

  bigStat: {
    background: ed_cream,
    color: ed_ink,
    padding: '32px 40px',
    display: 'grid',
    gridTemplateColumns: 'repeat(4, 1fr)',
    gap: 40,
    borderBottom: `3px solid ${ed_ink}`
  },
  bigStatCell: { display: 'flex', flexDirection: 'column', gap: 6, borderRight: `1px solid ${ed_ink}22`, paddingRight: 20 },
  bigStatLabel: {
    fontSize: 11,
    letterSpacing: '0.16em',
    textTransform: 'uppercase',
    color: ed_mute,
    fontFamily: '"JetBrains Mono", monospace'
  },
  bigStatVal: {
    fontFamily: 'Georgia, serif',
    fontSize: 44,
    fontWeight: 700,
    letterSpacing: '-0.03em',
    lineHeight: 1,
    fontStyle: 'italic'
  },
  pullQuoteSection: {
    background: ed_paper,
    color: ed_ink,
    padding: '56px 40px',
    borderBottom: `3px solid ${ed_ink}`
  },
  sectionHead: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end',
    marginBottom: 40,
    borderBottom: `2px solid ${ed_ink}`,
    paddingBottom: 16
  },
  sectionTitle: {
    fontFamily: 'Georgia, serif',
    fontSize: 56,
    fontWeight: 700,
    letterSpacing: '-0.035em',
    margin: 0,
    fontStyle: 'italic'
  },
  sectionMeta: {
    fontSize: 12,
    letterSpacing: '0.14em',
    textTransform: 'uppercase',
    fontFamily: '"JetBrains Mono", monospace',
    color: ed_mute
  },
  filterRow: {
    display: 'flex', gap: 6, marginBottom: 28, alignItems: 'center', flexWrap: 'wrap'
  },
  filterChip: (active) => ({
    padding: '8px 14px',
    border: `1.5px solid ${ed_ink}`,
    background: active ? ed_ink : 'transparent',
    color: active ? ed_cream : ed_ink,
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: '0.05em',
    textTransform: 'uppercase'
  }),
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: 20
  },
  card: {
    background: ed_cream,
    border: `2px solid ${ed_ink}`,
    padding: 22,
    display: 'flex', flexDirection: 'column', gap: 14,
    position: 'relative'
  },
  cardFirst: {
    gridColumn: 'span 2',
    gridRow: 'span 2',
    background: ed_blue,
    color: ed_cream,
    border: `2px solid ${ed_ink}`,
    padding: '32px'
  },
  cardHead: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  catTag: {
    fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase',
    padding: '4px 10px', border: `1.5px solid ${ed_ink}`, fontFamily: '"JetBrains Mono", monospace'
  },
  catTagBlue: {
    fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase',
    padding: '4px 10px', border: `1.5px solid ${ed_cream}`, fontFamily: '"JetBrains Mono", monospace'
  },
  cardUser: {
    fontSize: 11,
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    fontFamily: '"JetBrains Mono", monospace',
    opacity: 0.8
  },
  cardHeadline: {
    fontFamily: 'Georgia, serif',
    fontSize: 26,
    lineHeight: 1.1,
    letterSpacing: '-0.02em',
    fontWeight: 700
  },
  cardHeadlineHero: {
    fontFamily: 'Georgia, serif',
    fontSize: 60,
    lineHeight: 0.95,
    letterSpacing: '-0.035em',
    fontWeight: 700,
    fontStyle: 'italic'
  },
  cardQuote: {
    fontSize: 13, opacity: 0.85, fontStyle: 'italic',
    borderLeft: `2px solid currentColor`, paddingLeft: 10
  },
  dataRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    borderTop: `1px solid currentColor`,
    paddingTop: 10,
    fontSize: 12,
    fontFamily: '"JetBrains Mono", monospace',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    opacity: 0.9
  },
  bigNumber: {
    fontFamily: 'Georgia, serif',
    fontSize: 56,
    fontWeight: 700,
    letterSpacing: '-0.035em',
    lineHeight: 1,
    fontStyle: 'italic'
  },
  copyPill: {
    alignSelf: 'flex-start',
    padding: '10px 16px',
    background: ed_ink,
    color: ed_cream,
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    display: 'inline-flex', alignItems: 'center', gap: 8
  },
  copyPillInverse: {
    alignSelf: 'flex-start',
    padding: '12px 20px',
    background: ed_cream,
    color: ed_ink,
    fontSize: 13,
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    display: 'inline-flex', alignItems: 'center', gap: 8
  },
  footer: {
    background: ed_ink,
    color: ed_cream,
    padding: '48px 40px 36px'
  },
  footerTop: {
    fontFamily: 'Georgia, serif',
    fontSize: 72,
    fontStyle: 'italic',
    letterSpacing: '-0.04em',
    marginBottom: 24,
    fontWeight: 700
  },
  footerMeta: {
    display: 'flex', justifyContent: 'space-between',
    fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase',
    borderTop: `1px solid ${ed_cream}33`, paddingTop: 20,
    fontFamily: '"JetBrains Mono", monospace'
  }
};

function EDFeedItem({ t, last }) {
  const yes = t.side === 'YES';
  return (
    <div style={{ ...editorialDegenStyles.feedItem, ...(last ? editorialDegenStyles.feedItemLast : {}) }}>
      <div style={editorialDegenStyles.feedAvi(t.avatar)}>{t.user[0].toUpperCase()}</div>
      <div style={editorialDegenStyles.feedMid}>
        <div style={editorialDegenStyles.feedHl}>{t.market}</div>
        <div style={editorialDegenStyles.feedMeta}>@{t.user} · {window.fmtMoney(t.amount)} · {t.time}</div>
      </div>
      <div style={editorialDegenStyles.feedSide(yes)}>{t.side} {(t.price * 100).toFixed(0)}¢</div>
    </div>);

}

function EDCard({ t, hero, onCopy }) {
  const yes = t.side === 'YES';
  const pos = t.roi.startsWith('+');
  if (hero) {
    return (
      <div style={editorialDegenStyles.cardFirst}>
        <div style={editorialDegenStyles.cardHead}>
          <span style={editorialDegenStyles.catTagBlue}>{t.category} · Lead story</span>
          <span style={editorialDegenStyles.cardUser}>@{t.user}</span>
        </div>
        <div style={{ ...editorialDegenStyles.cardHeadlineHero, marginTop: 20 }}>
          "{t.market}"
        </div>
        {t.note &&
        <div style={{ ...editorialDegenStyles.cardQuote, marginTop: 18, fontSize: 16 }}>
            {t.note}
          </div>
        }
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 24, marginTop: 28, borderTop: `1px solid ${ed_cream}55`, paddingTop: 20 }}>
          <div>
            <div style={{ ...editorialDegenStyles.bigStatLabel, color: `${ed_cream}aa` }}>Position</div>
            <div style={editorialDegenStyles.bigNumber}>{t.side}</div>
            <div style={{ fontFamily: '"JetBrains Mono", monospace', fontSize: 13, opacity: 0.8, marginTop: 4 }}>@ {(t.price * 100).toFixed(0)}¢</div>
          </div>
          <div>
            <div style={{ ...editorialDegenStyles.bigStatLabel, color: `${ed_cream}aa` }}>Size</div>
            <div style={editorialDegenStyles.bigNumber}>{window.fmtMoney(t.amount)}</div>
            <div style={{ fontFamily: '"JetBrains Mono", monospace', fontSize: 13, opacity: 0.8, marginTop: 4 }}>{(t.shares / 1000).toFixed(1)}k shares</div>
          </div>
          <div>
            <div style={{ ...editorialDegenStyles.bigStatLabel, color: `${ed_cream}aa` }}>P&amp;L</div>
            <div style={editorialDegenStyles.bigNumber}>{t.roi}</div>
            <div style={{ fontFamily: '"JetBrains Mono", monospace', fontSize: 13, opacity: 0.8, marginTop: 4 }}>{t.time}</div>
          </div>
        </div>
        <div style={{ marginTop: 28 }}>
          <button style={editorialDegenStyles.copyPillInverse} onClick={onCopy}>
            Mirror this trade →
          </button>
        </div>
      </div>);

  }
  return (
    <div style={editorialDegenStyles.card}>
      <div style={editorialDegenStyles.cardHead}>
        <span style={editorialDegenStyles.catTag}>{t.category}</span>
        <span style={{ ...editorialDegenStyles.cardUser, opacity: 0.7 }}>@{t.user}</span>
      </div>
      <div style={editorialDegenStyles.cardHeadline}>"{t.market}"</div>
      <div style={{ display: 'flex', gap: 16, alignItems: 'baseline' }}>
        <div style={editorialDegenStyles.bigNumber}>{t.side}</div>
        <div style={{ fontFamily: '"JetBrains Mono", monospace', fontSize: 13, color: ed_mute }}>
          @ {(t.price * 100).toFixed(0)}¢ · {window.fmtMoney(t.amount)}
        </div>
      </div>
      <div style={editorialDegenStyles.dataRow}>
        <span>{t.time}</span>
        <span style={{ color: pos ? '#0B8A3F' : '#C23241', fontWeight: 700 }}>{t.roi}</span>
      </div>
      <button style={editorialDegenStyles.copyPill} onClick={onCopy}>
        Copy trade →
      </button>
    </div>);

}

function EditorialDegen({ onCopy }) {
  const [cat, setCat] = React.useState('All');
  const cats = ['All', 'Macro', 'Crypto', 'Sports', 'Tech', 'Culture', 'Science'];
  const trades = cat === 'All' ? window.TRADES : window.TRADES.filter((t) => t.category === cat);
  return (
    <div style={editorialDegenStyles.root}>
      <div style={editorialDegenStyles.masthead}>
        <div style={editorialDegenStyles.mastL}>
          <span>Vol. IV</span><span>No. 27</span><span>April 24, 2026</span>
        </div>
        <div style={editorialDegenStyles.mastR}>
          <span>Live feed</span><span>Markets</span><span>Whales</span><span>Docs</span>
          <span style={{ padding: '6px 14px', background: ed_cream, color: ed_ink }}>Connect wallet</span>
        </div>
      </div>

      <div style={editorialDegenStyles.wordmark}>
        <div style={editorialDegenStyles.wmL}>bros.</div>
        <div style={editorialDegenStyles.wmSub}>
          The daily tape of prediction-market whales — read what size is betting, then bet alongside.
        </div>
      </div>

      <div style={editorialDegenStyles.issueBar}>
        <span>⟶ Today's tape: $4.82M in tracked size across 1,284 positions</span>
        <span>Powered by Polymarket on-chain data</span>
      </div>

      {/* Hero */}
      <div style={editorialDegenStyles.hero}>
        <div style={editorialDegenStyles.heroL}>
          <div style={editorialDegenStyles.kicker}>Lead story · whale watch</div>
          <h1 style={editorialDegenStyles.heroH1}>
            Big money<br />
            <span style={editorialDegenStyles.heroH1it}>talks loudest</span><br />
            on the tape.
          </h1>
          <p style={editorialDegenStyles.heroDeck}>
            Every prediction-market trade above five figures, indexed in real time. The bros read the tape — now you can too, and mirror any position in a single click before the market catches on.
          </p>
          <div style={editorialDegenStyles.byline}>
            <span>Updated every 30s</span><span>·</span><span>327 whales tracked</span>
          </div>
          <div style={editorialDegenStyles.heroBtns}>
            <button style={editorialDegenStyles.btnCream}>Read today's feed →</button>
            <button style={editorialDegenStyles.btnOutline}>How it works</button>
          </div>
        </div>
        <div style={{ ...editorialDegenStyles.heroR, background: "rgb(255, 255, 255)" }}>
          <div style={editorialDegenStyles.feedLabel}>
            <span>Wire · live whale feed</span>
            <span style={editorialDegenStyles.feedPill}>
              <span style={editorialDegenStyles.pulse} /> LIVE
            </span>
          </div>
          {window.TRADES.map((t, i) =>
          <EDFeedItem key={t.id} t={t} last={i === window.TRADES.length - 1} />
          )}
        </div>
      </div>

      {/* Big stat bar (cream page-break) */}
      <div style={editorialDegenStyles.bigStat}>
        {[
        ['Volume today', '$4.82M'],
        ['Whale trades', '1,284'],
        ['Largest position', '$248.5k'],
        ['Active whales', '327']].
        map(([l, v], i) =>
        <div key={i} style={{ ...editorialDegenStyles.bigStatCell, borderRight: i === 3 ? 'none' : editorialDegenStyles.bigStatCell.borderRight }}>
            <div style={editorialDegenStyles.bigStatLabel}>{l}</div>
            <div style={editorialDegenStyles.bigStatVal}>{v}</div>
          </div>
        )}
      </div>

      {/* Main grid — tabloid front page */}
      <div style={editorialDegenStyles.pullQuoteSection}>
        <div style={editorialDegenStyles.sectionHead}>
          <h2 style={editorialDegenStyles.sectionTitle}>Today's front page.</h2>
          <div style={editorialDegenStyles.sectionMeta}>Biggest positions · sorted by size</div>
        </div>
        <div style={editorialDegenStyles.filterRow}>
          {cats.map((c) =>
          <button key={c} style={editorialDegenStyles.filterChip(cat === c)} onClick={() => setCat(c)}>{c}</button>
          )}
          <div style={{ flex: 1 }} />
          <span style={{ fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: ed_mute, fontFamily: '"JetBrains Mono", monospace' }}>
            {trades.length} positions
          </span>
        </div>
        <div style={editorialDegenStyles.grid}>
          {trades.map((t, i) =>
          <EDCard key={t.id} t={t} hero={i === 0} onCopy={() => onCopy(t)} />
          )}
        </div>
      </div>

      <div style={editorialDegenStyles.footer}>
        <div style={editorialDegenStyles.footerTop}>Read the tape.</div>
        <div style={editorialDegenStyles.footerMeta}>
          <span>bros · brosonpm.trade</span>
          <span>Not financial advice · DYOR</span>
          <span>Vol. IV · No. 27</span>
        </div>
      </div>
    </div>);

}

window.EditorialDegen = EditorialDegen;