# AGENT.md — Arch402

You are the coding agent building **Arch402** for the *Build Your Bridge* hackathon (Stellar Chile / Stellar Türkiye / Rise In). Read this whole file before writing any code. Follow it over your own assumptions.

## 1. Mission

Arch402 lets an AI agent (via MCP) or a user pay real-world merchants and freelancers in USDC on Stellar, with milestone escrow, MPC-secured wallets, live FX rates and local payouts. **The agent never sees or holds a private key.**

Tagline: *Arch402: agents pay across the bridge, with escrow.*

Hard deadline: the whole thing must be demo-ready and submitted within ~18 hours of the start. Working end-to-end beats feature-complete. A thin vertical slice that works is the goal.

## 2. Ecosystem tools (the bonus requires 2+ working)

| Tool | Role in Arch402 | Priority |
|---|---|---|
| **Reflector** | Oracle: USDC/INR rate for quotes and slippage checks | P0 (easiest, do first) |
| **Trustless Work** | Milestone escrow: fund, submit, approve, release | P0 |
| **Fystack** | MPC wallet and custody: signs transactions, no raw keys | P0 |
| **Gaian** | Pays out to a local QR code or bank account | P1 |
| **Passkey Kit** | Passkey approval for payments above a threshold | P2 (only if everything else is done) |

**Do not guess any API.** You have no verified knowledge of these SDKs' endpoints, parameters or auth. For each integration: find the official docs or SDK package, read the quickstart, then make one hello-world call before writing wrapper code. If docs are unreachable or the sandbox access is missing, stop and report it (see section 11). Never invent endpoints.

## 3. Stack

- TypeScript everywhere. Node 20+, pnpm workspaces.
- API: Express. Validation with zod.
- DB: MongoDB (mongoose). Redis/BullMQ only if a job queue is truly needed; default is no.
- Web: React + Vite, plain CSS or Tailwind. Keep the design simple.
- MCP: official `@modelcontextprotocol/sdk` (stdio transport, works with Claude Desktop).
- Stellar: `@stellar/stellar-sdk`, **testnet only**.

## 4. Repo layout

```
arch402/
├── AGENT.md
├── README.md
├── .env.example
├── pnpm-workspace.yaml
├── apps/
│   ├── api/
│   │   └── src/
│   │       ├── index.ts
│   │       ├── config.ts            # env parsing (zod); fail fast on missing vars
│   │       ├── integrations/
│   │       │   ├── reflector.ts
│   │       │   ├── fystack.ts
│   │       │   ├── trustless.ts
│   │       │   └── gaian.ts
│   │       ├── services/
│   │       │   ├── paymentFlow.ts   # orchestration
│   │       │   ├── stateMachine.ts
│   │       │   └── policy.ts        # spend caps, approval thresholds
│   │       ├── routes/              # quote, payments, milestones
│   │       └── models/              # Payment, Milestone, Event
│   ├── mcp/                         # MCP server, thin wrapper over the API
│   └── web/                         # dashboard
├── scripts/
│   └── e2e.ts                       # runs the full flow without any UI
└── docs/
    └── architecture.md
```

## 5. Core design rules

1. **No private keys in the agent path.** Signing happens in Fystack. The MCP server and the API only request signatures. Never log, store or return key material.
2. **Real integrations over mocks.** Every integration must call the real sandbox/testnet. If something must be simulated, it goes behind an explicit flag (`SIMULATE_GAIAN=true`), is logged as `SIMULATED`, shows a visible badge in the dashboard, and is listed in the README "real vs simulated" table. Never silently fake a result.
3. **Every state change is persisted** with timestamp, actor, and the Stellar transaction hash where one exists.
4. **Idempotency:** payment creation and payout accept an idempotency key. A retried call must not double-spend.
5. **Policy first:** `policy.ts` is checked before any funds move. Blocked payments return a clear reason and are recorded.
6. **MCP is a thin layer.** All logic lives in the API. MCP tools call the API.
7. Keep functions small and typed. No `any` without a comment. No dead code or commented-out blocks.

## 6. Payment state machine

```
QUOTED → ESCROW_FUNDED → MILESTONE_SUBMITTED → APPROVED → RELEASED → PAID_OUT
                  ↘ FAILED          ↘ REFUNDED
```

- Only forward transitions listed above are legal. `stateMachine.ts` rejects the rest.
- A payment has 1–5 milestones; each milestone moves through SUBMITTED → APPROVED → RELEASED independently. The payment is PAID_OUT when the payout for the final released milestone completes.
- Store an append-only `Event` log: `{paymentId, from, to, txHash?, actor, at, meta}`.

## 7. API surface

| Route | Purpose |
|---|---|
| `POST /quote` | Input: amount in INR (or USDC), currency. Output: Reflector rate, USDC amount, quote id, expiry |
| `POST /payments` | Input: quote id, payee, milestones[], idempotency key. Creates and funds escrow from the Fystack wallet |
| `GET /payments/:id` | Full state, milestones, events, tx links |
| `POST /milestones/:id/submit` | Payee submits proof or evidence (text or URL) |
| `POST /milestones/:id/approve` | Approver approves; triggers escrow release |
| `POST /payments/:id/payout` | Gaian payout to QR or bank destination |
| `GET /health` | Liveness and which integrations are live vs simulated |

## 8. MCP tools

Expose exactly these, with zod-described inputs and short, clear descriptions: `get_quote`, `create_payment`, `submit_milestone`, `approve_milestone`, `payout`, `get_status`. Return compact JSON plus Stellar explorer links. Include a `claude_desktop_config.json` snippet in the README.

## 9. Policy layer

Configurable by env:
- `MAX_PAYMENT_USDC` per payment
- `DAILY_CAP_USDC` total per day
- `APPROVAL_THRESHOLD_USDC`: above this, the payment waits for human approval (Passkey Kit if implemented, otherwise a dashboard approval button)

Blocked or pending-approval payments must appear in the dashboard timeline with the reason. This is part of the demo.

## 10. Dashboard (keep it small)

Three views only:
1. **Create payment:** amount, payee, milestones, shows the live quote.
2. **Payment timeline:** state, milestone statuses, event log, tx hashes as Stellar explorer links, and `SIMULATED` badges where applicable.
3. **Approvals:** pending items with approve/reject.

Prioritize a clear, readable timeline over visual polish.

## 11. Build order and checkpoints

Work in this order. Commit after each checkpoint with a message like `feat(reflector): fetch USDC/INR rate`. Make the first commit immediately (project scaffold); commit history should show steady progress.

1. **Scaffold:** workspace, config with env validation, `.env.example`, health route. *Checkpoint: `pnpm dev` runs.*
2. **Reflector:** `getRate()`; `POST /quote` works. *Checkpoint: curl returns a real rate.*
3. **Fystack:** create or load a wallet, sign and submit a testnet transaction. *Checkpoint: tx hash visible on testnet explorer.*
4. **Trustless Work:** deploy escrow with 2 milestones, fund it from the Fystack wallet, release a milestone. *Checkpoint: release tx on explorer.*
5. **Orchestration + state machine + policy + persistence.** *Checkpoint: `scripts/e2e.ts` runs quote → fund → submit → approve → release.*
6. **Gaian payout** (or flagged simulation). *Checkpoint: payout step recorded.*
7. **MCP server.** *Checkpoint: all six tools work from Claude Desktop.*
8. **Dashboard.** *Checkpoint: the demo flow works from the UI.*
9. **README, architecture diagram, demo script.** Run the demo 3 times; fix what breaks.

### Cut rules — decide by the end of step 4

If an integration is blocked for more than ~45 minutes, **stop and report to the human** with: what you tried, the exact error, and the proposed fallback. Do not silently work around it. Approved fallbacks, in order of preference:

- **Gaian blocked / no INR corridor:** simulate the payout behind `SIMULATE_GAIAN`, labelled clearly.
- **Fystack blocked:** server-side Stellar keypair for the demo, clearly labelled as a stand-in, since it weakens the "no keys" claim. Ask the human first.
- **Trustless Work blocked:** minimal Soroban escrow contract. Expensive, so ask the human first.
- The bonus needs 2+ ecosystem tools actually working. Reflector plus one other is the minimum.
- Skip Passkey Kit unless all P0/P1 work is done and stable.

## 12. Environment variables (`.env.example`)

Create it with placeholders only and never commit real values:

```
MONGODB_URI=
STELLAR_NETWORK=testnet
HORIZON_URL=
FYSTACK_API_KEY=
FYSTACK_WALLET_ID=
TRUSTLESS_WORK_API_KEY=
GAIAN_API_KEY=
REFLECTOR_CONTRACT_ID=
MAX_PAYMENT_USDC=
DAILY_CAP_USDC=
APPROVAL_THRESHOLD_USDC=
SIMULATE_GAIAN=false
```

Add `.env` to `.gitignore` in the first commit. Never print secrets in logs or the README.

## 13. Definition of done

- [ ] `scripts/e2e.ts` runs the full flow on testnet with real tx hashes
- [ ] Claude Desktop can run the demo through the six MCP tools
- [ ] Dashboard shows the live timeline with explorer links
- [ ] An over-cap payment is blocked and shown with its reason
- [ ] At least two ecosystem tools are genuinely integrated
- [ ] README includes: problem, architecture diagram, setup, demo script, tools used, and an honest **real vs simulated** table
- [ ] No secrets in the repo; `.env.example` is complete

## 14. Demo flow (build toward this)

1. In Claude Desktop: "Pay Riya ₹5,000 for the logo in two milestones."
2. Quote is shown (Reflector rate to USDC).
3. Escrow is funded from the Fystack wallet; the dashboard timeline updates.
4. Milestone 1 is submitted and approved; the release tx appears on the explorer; payout runs.
5. A payment over the cap is attempted and blocked by policy.

## 15. Things you must not do

- Do not hardcode secrets, API keys or wallet material.
- Do not use mainnet.
- Do not fake results without the `SIMULATED` label.
- Do not add features outside this file (no auth system, no multi-tenant, no extra chains) unless the human asks.
- Do not copy code from any previous project into this repo. Everything here is new work, and the README should say so.
- Do not spend time on visual polish before the e2e flow works.

## 16. Reporting

After each checkpoint, post a 2–3 line status: what works, what's next, and any blocker. If you are about to spend more than ~45 minutes on one problem, stop and ask.
