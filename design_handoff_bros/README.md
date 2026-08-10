# Handoff: Bros — Prediction Market Whale Tracker

## Overview
A redesign of brosonpm.trade — a prediction-market intelligence platform that tracks whale trades across markets and lets users mirror positions in one click. The design uses an "editorial tabloid" aesthetic: bold blue backgrounds, oversized italic serif headlines, and a newspaper-inspired layout.

## About the Design Files
The files in this bundle are **design references created in HTML** — prototypes showing intended look and behavior, not production code to copy directly. The task is to **recreate these designs in the target codebase's existing environment** (React, Next.js, etc.) using its established patterns and libraries. The inline Babel transpilation used here is for prototyping only.

## Fidelity
**High-fidelity.** Colors, typography, spacing, and interactions are final. Recreate pixel-perfectly.

---

## Design Tokens

### Colors
| Token | Hex | Usage |
|---|---|---|
| Blue (primary) | `#1E3AFF` | Hero bg, section bg, primary brand |
| Blue Deep | `#0A1FB8` | Secondary blue (used sparingly) |
| Cream | `#F7F4EC` | Text on blue, card bg on cream sections |
| Paper | `#FBF8F2` | Card grid section background |
| Ink | `#0A0C22` | Dark text, buttons, footer bg |
| Mute | `#4A4E6B` | Secondary text, labels |
| Green (P&L positive) | `#0B8A3F` | Positive ROI |
| Red (P&L negative) | `#C23241` | Negative ROI |

### Typography
| Role | Family | Size | Weight | Letter-spacing |
|---|---|---|---|---|
| Display / headlines | Georgia, "Times New Roman", serif | 56–168px | 700 | -0.035em to -0.06em |
| Hero headline | Georgia, serif | 104px | 700 | -0.045em |
| Card headline (hero) | Georgia, serif | 60px | 700, italic | -0.035em |
| Card headline (regular) | Georgia, serif | 26px | 700 | -0.02em |
| Body / UI | Inter, "Helvetica Neue", sans-serif | 13–19px | 400–700 | default |
| Mono / data | JetBrains Mono, monospace | 9–13px | 400–600 | 0.06em–0.16em |

### Spacing & Layout
- Page width: 1440px
- Horizontal padding: 40px
- Card grid: 3 columns, 20px gap
- Hero: 2-column grid (1.15fr / 1fr)
- Section dividers: 3px solid lines (cream or ink)

---

## Screens / Views

### 1. Masthead + Wordmark
- **Top bar**: Vol/issue/date left, nav links + "Connect wallet" button right. All-caps, 12px, 0.16em tracking, cream on blue.
- **Wordmark**: Giant italic serif "bros." (168px), right-aligned tagline (13px, uppercase). 3px cream bottom border.
- **Issue bar**: Mono, 11px, uppercase. Today's volume summary left, data source right. 1px cream border bottom.

### 2. Hero (split-screen)
- **Left column** (on blue bg):
  - Kicker: "LEAD STORY · WHALE WATCH" — mono, 12px, 0.22em tracking
  - Headline: "Big money / _talks loudest_ / on the tape." — 104px Georgia, italic on middle line
  - Deck: 19px Inter, cream, 0.85 opacity, border-top separator
  - Byline: mono, 12px, "Updated every 30s · 327 whales tracked"
  - CTAs: cream filled button + cream outline button
- **Right column** (cream/white bg):
  - Header: "Wire · live whale feed" + LIVE pill with pulse dot
  - Feed items: grid rows (avatar 44px circle, headline Georgia 17px bold, meta mono 11px, side pill)
  - YES pills: dark bg with cream text; NO pills: outline with ink text

### 3. Stats Strip (cream bg)
- 4 columns, Georgia italic 44px values, mono 11px labels
- Items: Volume today, Whale trades, Largest position, Active whales
- 3px ink bottom border

### 4. Card Grid Section (paper bg)
- Section title: "Today's front page." — Georgia italic 56px
- Filter row: category chips (ink fill when active, outline when not), 12px uppercase
- **Hero card** (first card): spans 2 columns + 2 rows, blue bg with cream text
  - 60px italic serif headline (the market question in quotes)
  - 3-column stats: Position (56px italic), Size (56px italic), P&L (56px italic)
  - Quote block if note exists (italic, left border)
  - CTA: cream filled "Mirror this trade →"
- **Regular cards**: cream bg, 2px ink border
  - Category tag (mono, outline) + user handle
  - Headline: 26px Georgia bold (market in quotes)
  - Big side display: 56px Georgia italic YES/NO + mono price/size
  - Data row: time left, P&L right (green/red)
  - CTA: ink filled "Copy trade →"

### 5. Copy Trade Modal
- Backdrop: semi-transparent dark with blur
- Sheet: 520px wide, white, 18px border-radius
- Header: title "Mirror trade from @user" + close ×
- Market name in gray box
- 3-column info row: Position, Entry price, Their size
- Amount input with $500/$1000/$5000 quick-pick buttons
- Summary: shares received, max payout, fees
- Footer: Cancel + "Confirm & open →" (blue accent)

### 6. Footer (ink bg)
- Giant italic serif "Read the tape." (72px)
- 3-column meta row: brand, disclaimer, volume/issue

---

## Interactions & Behavior
- **Category filters**: toggle active state, filter card grid immediately
- **Copy trade buttons**: open modal overlay with trade data pre-filled
- **Modal amount input**: type custom amount or click quick-pick ($500/$1k/$5k); shares/payout recalculate live
- **Modal close**: click backdrop, × button, or Cancel
- **Live feed**: should auto-refresh every 30s in production (mock is static)
- **Connect wallet**: wire to wallet connection flow

## State Management
- `cat` (string): active category filter, default "All"
- `modal` (object | null): currently open trade for copy-trade modal
- Trade data: fetched from API, shape: `{ id, user, handle, avatar, market, category, outcome, side, price, amount, shares, time, roi, note }`

## Files
| File | Description |
|---|---|
| `Bros Redesign.html` | Entry point — open in browser to see the prototype |
| `direction-editorial-degen.jsx` | Main page component (all sections) |
| `copy-trade-modal.jsx` | Copy-trade modal component |
| `trades-data.js` | Mock trade data + `fmtMoney` helper |
