# Arch402 implementation plan

Build a Stellar testnet demo in 18 hours, starting from the first development session. The repository currently contains the brief only. Provider access, rates, signing support and payout corridors remain unverified.

**Demo target** — Ask Claude Desktop to pay Riya €50 for a logo in two milestones. Show the live quote, funded escrow, proof, approval, first release and payout on the dashboard. Attempt an over-cap payment and show why it was blocked. Finish both milestones in the automated test to verify final settlement.

## Build schedule

Times are elapsed hours from kickoff. Commit each working checkpoint separately and post a 2–3 line update covering what works, what comes next and any blocker. Keep the last hour for submission.

| Hours | Checkpoint | Work and exit test |
|---|---|---|
| 0–1 | 1. Scaffold | Set up Node 20+, TypeScript and pnpm workspaces for the Express API, stdio MCP server and React/Vite dashboard. Add Zod configuration, testnet validation, all placeholders from AGENT.md §12, and ignore .env. Run pnpm dev and check GET /health. Commit immediately. |
| 1–2.5 | 2. Reflector | Verify testnet feed availability, price direction, precision and freshness. Implement getRate() and POST /quote for EUR and USDC. Persist rate, amounts and expiry. Use curl to obtain a live €50 quote and check the conversion. |
| 2.5–4.5 | 3. Fystack | Load or create a testnet wallet. Verify test USDC availability, trustline requirements and support for signing the transactions escrow needs. Submit a test transaction with a policy check and confirm its hash on the testnet explorer. |
| 4.5–7 | 4. Trustless Work | Confirm payer, payee, approver and release roles. Deploy and fund a two-milestone escrow with user-approved Freighter signatures on Stellar testnet. Submit evidence, then approve and release the first milestone. Verify the release hash and that the second allocation remains in escrow. Review scope here. |
| 7–10 | 5. Payment flow | Implement Mongoose persistence, state validation, policy enforcement, retry handling and the payment and milestone routes in §7. Run scripts/e2e.ts from quote through release with real transaction hashes before building UI. |
| 10–11 | 6. Gaian | Verify INR corridor and supported destination. Implement POST /payments/:id/payout for released funds only. Record the result and replay the request to prove it pays once. Extend the script through final settlement. |
| 11–12.5 | 7. MCP | Use the official MCP SDK over stdio. Expose exactly get_quote, create_payment, submit_milestone, approve_milestone, payout and get_status. Validate inputs with Zod and return compact JSON with explorer links. Exercise all six from Claude Desktop. |
| 12.5–15 | 8. Dashboard | Build only Create payment, Payment timeline and Approvals. Refresh status from the API. Show milestone evidence, event history, explorer links, block reasons, pending decisions and simulation badges. Verify the demo from the UI. |
| 15–17 | 9. Rehearsal | Write README.md and docs/architecture.md with problem, diagram, setup, Claude configuration, demo script, original-work statement, tools and real vs simulated table. Rehearse three times using fresh payments, fix failures and save evidence. |
| 17–18 | Submission | Check the final revision for secrets, verify setup and evidence links, confirm the submission requirements and submit before the deadline. |

## Integration decisions

The demo uses EUR because Reflector's published testnet forex contracts omit INR. Phase 2 reads EUR/USD and USDC/USD from the [Reflector testnet deployments](https://orchestrator-testnet.reflector.network/config) and returns EUR per USDC. To request a quote, send `{"currency":"EUR","amount":"50.00"}` to `POST /quote` as JSON. Quotes expire after at most two minutes and are stored in the ignored `.arch402/quotes/` directory until Phase 5 adds MongoDB persistence.

The approved escrow signer is Freighter on Stellar testnet. The API prepares unsigned Trustless Work transactions and the designated role wallet approves each signature in Freighter. Fystack's Sandbox XLM withdrawal is a separate custody check. Fystack's [published signing API](https://docs.fystack.io/web3-sign) does not expose Stellar Soroban signing. Before writing the Trustless Work adapter, confirm the configured sandbox credential works against the [testnet API](https://docs.trustlesswork.com/trustless-work/api-rest/introduction).

The two-milestone deployment succeeded in Stellar testnet ledger 6348557. [Deployment receipt](https://stellar.expert/explorer/testnet/tx/3612df57d2c879d82b5d325a1f00afb09b1c1ec4ee8d7370d2474f9eeccd173e). The funding wallet has an active USDC trustline and held zero test USDC when the deployment was verified. Funding and milestone release remain open.

Before writing each wrapper, read the official quickstart or SDK, run a minimal sandbox call and record the working method and sanitized result. Never guess provider endpoints. At kickoff, check availability of MongoDB, Claude Desktop, testnet accounts and provider access without printing credentials.

- Stop the affected integration and report missing docs or access immediately. For any other unresolved issue, stop by 45 minutes. Include attempts, exact error with secrets removed, impact and proposed fallback.
- By hour 7, confirm Reflector plus at least one other genuine ecosystem integration. If the rate cannot be verified, report the gap. No simulated quote is approved.
- Fystack replacement requires explicit approval for a server-side demo keypair and disclosure of the custody change. Trustless Work replacement requires approval for a minimal Soroban contract.
- If Gaian is blocked, report it and use the approved SIMULATE_GAIAN=true path only. Mark simulated results in logs, events, API responses, health, dashboard and README. Exclude simulations from the integration count.
- Defer Passkey Kit unless all P0 and P1 work is stable and rehearsal time is protected. Keep the dashboard approval button as the default. Omit Redis and BullMQ unless a concrete queue requirement emerges.

## Decisions to resolve before checkpoint 5

The brief leaves these API and state details open. The following are proposed defaults.

1. **Human approval before funding.** Track policy decisions separately from payment state. Keep pending or blocked attempts at QUOTED with a recorded reason. The listed routes lack a pending list and a payment-level decision action. Add minimal API support for the Approvals view, separate from milestone approval. Recheck expiry and caps before funding. Rejection never moves funds.
2. **Multiple milestones.** Validate 1–5 positive allocations that sum exactly to the quoted USDC amount using fixed-precision arithmetic. Track submission, approval, release and payout per milestone. Advance the parent through each milestone stage only when all milestones have reached or passed it. Show individual progress immediately. Mark PAID_OUT only after every payout succeeds. Restrict FAILED and REFUNDED to legal transitions in §6.
3. **Retries and limits.** Bind creation and payout keys to request contents with unique database constraints. Identify the released milestone in each payout request. Return the original result for identical retries and reject conflicting reuse. Reserve daily capacity atomically before funding, using UTC days by default. Reconcile uncertain submissions against provider records before retrying. Never count the same funds twice.
4. **Audit trail.** Keep payment logic in the API. Persist each transition and append its event together, including actor, timestamp, previous and next state, milestone reference where applicable and real transaction hash when available. Record policy decisions even when state stays unchanged. Keep signing in Fystack and key material out of the API, MCP, logs and repository.

## Release checks

- [ ] Run scripts/e2e.ts through two payouts. Verify the first payout leaves the parent open and the second completes it. Confirm real testnet hashes on the explorer.
- [ ] Reject stale quotes, unacceptable rate changes, invalid allocations, illegal transitions and payout before release. Confirm the quote lifetime and rate tolerance before testing.
- [ ] Exercise payment and daily caps, concurrent requests, threshold approval and rejection. Verify blocked attempts show reasons and cause no transfer.
- [ ] Replay creation, approval and payout after a timeout. Verify a single funding, release and payout for each intended operation.
- [ ] Complete three rehearsals with Claude Desktop and the dashboard. Verify at least two live ecosystem tools, honest simulation labels, complete environment placeholders and no committed secrets.
