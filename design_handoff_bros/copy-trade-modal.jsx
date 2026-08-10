// Copy-trade modal — shared across all three directions, styled neutrally.
// Opens on "Copy trade" click and takes over the artboard.

const modalStyles = {
  backdrop: {
    position: 'absolute',
    inset: 0,
    background: 'rgba(5, 10, 25, 0.55)',
    backdropFilter: 'blur(4px)',
    zIndex: 50,
    display: 'grid',
    placeItems: 'center',
    padding: 40,
  },
  sheet: {
    width: 520,
    background: '#fff',
    color: '#0A0E1A',
    borderRadius: 18,
    boxShadow: '0 24px 80px rgba(0,0,0,0.35)',
    overflow: 'hidden',
    fontFamily: 'Inter, system-ui, sans-serif',
  },
  header: {
    padding: '22px 26px',
    borderBottom: '1px solid #EEF0F6',
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
  },
  title: { fontSize: 17, fontWeight: 600, letterSpacing: '-0.01em' },
  close: { fontSize: 22, color: '#8A8F9E', cursor: 'pointer', width: 28, height: 28, display: 'grid', placeItems: 'center' },
  body: { padding: 26 },
  marketBox: {
    padding: 18,
    borderRadius: 12,
    background: '#F6F7FB',
    fontSize: 15,
    fontWeight: 500,
    letterSpacing: '-0.01em',
    lineHeight: 1.3,
  },
  row: {
    display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12,
    margin: '20px 0',
  },
  cell: {
    padding: 14,
    border: '1px solid #EEF0F6',
    borderRadius: 10,
  },
  cellLabel: {
    fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase',
    color: '#6B7180', marginBottom: 6,
    fontFamily: '"JetBrains Mono", monospace',
  },
  cellVal: { fontSize: 16, fontWeight: 600, letterSpacing: '-0.01em' },
  amountRow: { marginTop: 8 },
  amountLabel: {
    fontSize: 13, fontWeight: 500, marginBottom: 10, color: '#0A0E1A',
  },
  amountInput: {
    display: 'flex',
    alignItems: 'center',
    border: '1px solid #EEF0F6',
    borderRadius: 12,
    padding: '4px 4px 4px 16px',
  },
  dollar: { color: '#6B7180', marginRight: 6, fontSize: 18 },
  input: {
    flex: 1, border: 'none', outline: 'none',
    fontSize: 22, fontWeight: 600, letterSpacing: '-0.015em',
    padding: '12px 0',
    background: 'transparent',
    color: '#0A0E1A',
    fontFamily: 'inherit',
  },
  quick: { display: 'flex', gap: 6, padding: 4 },
  quickBtn: {
    padding: '7px 12px',
    fontSize: 12,
    background: '#F6F7FB',
    color: '#0A0E1A',
    borderRadius: 8,
    fontWeight: 500,
    cursor: 'pointer',
  },
  summary: {
    marginTop: 16,
    padding: '14px 16px',
    background: '#F6F7FB',
    borderRadius: 10,
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: 13,
  },
  summaryRow: { display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: 13 },
  footer: {
    padding: '18px 26px',
    borderTop: '1px solid #EEF0F6',
    display: 'flex',
    gap: 10,
    justifyContent: 'flex-end',
    background: '#FBFBFD',
  },
  cancel: {
    padding: '12px 18px',
    color: '#0A0E1A',
    fontWeight: 500,
    fontSize: 14,
    cursor: 'pointer',
  },
  confirm: (color) => ({
    padding: '12px 20px',
    background: color,
    color: '#fff',
    borderRadius: 10,
    fontWeight: 600,
    fontSize: 14,
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
  }),
};

function CopyTradeModal({ trade, accent, onClose }) {
  const [amount, setAmount] = React.useState(Math.round(trade.amount / 100));
  if (!trade) return null;
  const yes = trade.side === 'YES';
  const shares = Math.round(amount / trade.price);
  return (
    <div style={modalStyles.backdrop} onClick={onClose}>
      <div style={modalStyles.sheet} onClick={(e) => e.stopPropagation()}>
        <div style={modalStyles.header}>
          <div style={modalStyles.title}>Mirror trade from @{trade.user}</div>
          <div style={modalStyles.close} onClick={onClose}>×</div>
        </div>
        <div style={modalStyles.body}>
          <div style={modalStyles.marketBox}>"{trade.market}"</div>
          <div style={modalStyles.row}>
            <div style={modalStyles.cell}>
              <div style={modalStyles.cellLabel}>Position</div>
              <div style={{ ...modalStyles.cellVal, color: accent }}>{trade.side}</div>
            </div>
            <div style={modalStyles.cell}>
              <div style={modalStyles.cellLabel}>Entry price</div>
              <div style={modalStyles.cellVal}>{(trade.price * 100).toFixed(0)}¢</div>
            </div>
            <div style={modalStyles.cell}>
              <div style={modalStyles.cellLabel}>Their size</div>
              <div style={modalStyles.cellVal}>{window.fmtMoney(trade.amount)}</div>
            </div>
          </div>
          <div style={modalStyles.amountRow}>
            <div style={modalStyles.amountLabel}>Your size</div>
            <div style={modalStyles.amountInput}>
              <span style={modalStyles.dollar}>$</span>
              <input
                style={modalStyles.input}
                type="number"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value) || 0)}
              />
              <div style={modalStyles.quick}>
                {[500, 1000, 5000].map((v) => (
                  <div key={v} style={modalStyles.quickBtn} onClick={() => setAmount(v)}>${v}</div>
                ))}
              </div>
            </div>
          </div>
          <div style={{ marginTop: 18, padding: 14, border: '1px solid #EEF0F6', borderRadius: 10 }}>
            <div style={modalStyles.summaryRow}>
              <span style={{ color: '#6B7180' }}>Shares received</span>
              <span style={{ fontWeight: 600, fontFamily: '"JetBrains Mono", monospace' }}>{shares.toLocaleString()}</span>
            </div>
            <div style={modalStyles.summaryRow}>
              <span style={{ color: '#6B7180' }}>Max payout if {trade.side} hits</span>
              <span style={{ fontWeight: 600, fontFamily: '"JetBrains Mono", monospace' }}>${shares.toLocaleString()}</span>
            </div>
            <div style={modalStyles.summaryRow}>
              <span style={{ color: '#6B7180' }}>Fees (est.)</span>
              <span style={{ fontWeight: 600, fontFamily: '"JetBrains Mono", monospace' }}>${(amount * 0.002).toFixed(2)}</span>
            </div>
          </div>
        </div>
        <div style={modalStyles.footer}>
          <div style={modalStyles.cancel} onClick={onClose}>Cancel</div>
          <div style={modalStyles.confirm(accent)} onClick={onClose}>Confirm & open →</div>
        </div>
      </div>
    </div>
  );
}

window.CopyTradeModal = CopyTradeModal;
