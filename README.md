<img src="presentation/sitting_genie.png" alt="Genie mascot" width="140">

# Genie

**A money assistant that lives inside World App.** You chat with it to send USDC, track debts with friends and see where your money went. Money you aren't using earns yield in the meantime.

🥈 [2nd place, Best use of MiniKit 2.0 (World), ETHGlobal Cannes 2026](https://ethglobal.com/showcase/genie-4nmue)

## What you can ask

- "Send $5 to Alice"
- "Alice owes me $30 for dinner"
- "How much did I spend this week?"
- "What's my balance?"

World ID can limit sending to verified people, so there is always a real person behind the agent. That check is switched off in the current code (`require-verified.ts`) and needs to be turned back on before real use.

## How it works

1. You deposit USDC once into `GenieVault` on World Chain. The vault puts it into an ERC-4626 yield vault.
2. The agent picks the right tool for your message: balance, contacts, debts, spending or sending.
3. For a transfer, the agent only prepares it. Nothing is sent until you tap confirm, and the contract enforces a spending limit for every user.
4. You can withdraw your own balance at any time, without the agent.

| Folder | What's inside |
| --- | --- |
| `apps/web` | Next.js mini app, API routes and the agent (Vercel AI SDK) |
| `apps/contracts` | `GenieVault` in Solidity, with Foundry tests |
| `apps/db` | Postgres schema with Drizzle |
| `presentation` | Slides from the hackathon |

There is a full diagram in [docs/deployment-architecture.md](docs/deployment-architecture.md).

## Run it

```bash
pnpm install
cp .env.example apps/web/.env.local   # then fill in the values
cd apps/web && pnpm dev
```

To open it in World App on your phone, follow [docs/local-worldapp-testing.md](docs/local-worldapp-testing.md).

> [!WARNING]
> This is hackathon code and the contracts are not audited. Don't use it with money you can't lose.

## Team

Built by [Kerem Eskici](https://github.com/keremeskici) and [Srini Jagannath](https://github.com/lordofsnakes). MIT license.
