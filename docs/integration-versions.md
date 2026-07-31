# Integration Versions

Pin and record the venue SDK / API versions tested (README 38).

| Integration | Package / API | Version tested | Notes |
|-------------|---------------|----------------|-------|
| Polymarket Gamma | REST | market-data (M2) | `/markets`, `/markets/:id`. Field shapes pinned against live docs; mappers defensive. |
| Polymarket CLOB | REST + WS | market-data (M2), order EIP-712 (M6) | `/book?token_id=`; WS market channel; `POST /order` (+`/orders`) with L2 HMAC auth; `GET /builder/trades`. |
| Polymarket Builder | Builders Program | attribution wired (M6) | `builder` bytes32 in the signed Order struct; verified intact on submit. Cross-check `@polymarket/client` before beta. |

## Polymarket order EIP-712 (M6, to confirm against `@polymarket/client`)

- Order type: `Order(uint256 salt,address maker,address signer,uint256 tokenId,uint256 makerAmount,uint256 takerAmount,uint8 side,uint8 signatureType,uint256 timestamp,bytes32 metadata,bytes32 builder)`
- Domain: name `Polymarket CTF Exchange`, version `1`, chainId `137`, verifyingContract standard `0xE111180000d2663C0091e4f400237545B87B996B` / neg-risk `0xe2222d279d744050d28e00520010520000310F59`
- side: 0 BUY / 1 SELL · signatureType: 0 EOA / 1 Proxy / 2 Safe / 3 Deposit
- **To pin against live/SDK:** amount base-unit decimals & rounding, neg-risk market detection, default `signatureType`, order body fields (`owner`, `orderType`, `postOnly`, `deferExec`).
| Discord | discord.js | ^14.16.3 | Slash commands, ephemeral replies. |
| Telegram | grammY | ^1.31.3 | Long-polling (webhook mode later). |
| Wallet | viem | ^2.21.55 | Message signing + signature verification (EOA + ERC-1271). |
| Prisma | prisma / @prisma/client | ^6.1.0 | — |
| Next.js | next | 14.2.18 | App Router. |
| Fastify | fastify | ^5.1.0 | — |

Update this table whenever an integration version changes.
