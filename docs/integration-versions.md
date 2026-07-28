# Integration Versions

Pin and record the venue SDK / API versions tested (README 38).

| Integration | Package / API | Version tested | Notes |
|-------------|---------------|----------------|-------|
| Polymarket Gamma | REST | market-data (M2) | `/markets`, `/markets/:id`. Field shapes pinned against live docs; mappers defensive. |
| Polymarket CLOB | REST + WS | market-data (M2) | `/book?token_id=`; WS market channel. Order submission SDK pinned before M6. |
| Polymarket Builder | Builders Program | config wired (M2) | Platform-owned attribution; applied at order prep (M5–6). |
| Discord | discord.js | ^14.16.3 | Slash commands, ephemeral replies. |
| Telegram | grammY | ^1.31.3 | Long-polling (webhook mode later). |
| Wallet | viem | ^2.21.55 | Message signing + signature verification (EOA + ERC-1271). |
| Prisma | prisma / @prisma/client | ^6.1.0 | — |
| Next.js | next | 14.2.18 | App Router. |
| Fastify | fastify | ^5.1.0 | — |

Update this table whenever an integration version changes.
