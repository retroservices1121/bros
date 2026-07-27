# Integration Versions

Pin and record the venue SDK / API versions tested (README 38).

| Integration | Package / API | Version tested | Notes |
|-------------|---------------|----------------|-------|
| Polymarket CLOB | (TBD in M2) | — | Order submission SDK; pin before M6. |
| Polymarket Gamma | REST | — | Market discovery. |
| Discord | discord.js | ^14.16.3 | Slash commands, ephemeral replies. |
| Telegram | grammY | ^1.31.3 | Long-polling (webhook mode later). |
| Wallet | viem | ^2.21.55 | Message signing + signature verification (EOA + ERC-1271). |
| Prisma | prisma / @prisma/client | ^6.1.0 | — |
| Next.js | next | 14.2.18 | App Router. |
| Fastify | fastify | ^5.1.0 | — |

Update this table whenever an integration version changes.
