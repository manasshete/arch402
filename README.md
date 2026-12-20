<div align="center">

# Arch402

**Cross-border USDC payments with milestone escrow on Stellar**

Create an escrow, fund it once, and release payment as each milestone is approved.

[Quickstart](#quickstart) · [How it works](#how-it-works) · [On-chain proof](#on-chain-proof) · [API](#api-reference) · [Project status](#project-status)

**Stellar Testnet** · **Trustless Work** · **Reflector** · **TypeScript**

</div>

---

Freelancers and clients working across borders need a clear answer to two questions. Has the client set aside the money, and what needs to happen before it is released? Arch402 puts both on-chain. A client funds a USDC escrow, the service provider submits milestone evidence, and the designated wallet approves and releases each payment. The browser wallet signs transactions and Arch402 verifies their receipts through Stellar RPC.

Arch402 was built for the **Build Your Bridge** hackathon. The browser workflow uses real contracts and transactions on Stellar Testnet. Agent-driven payments are part of the project roadmap.

## What you can do

| Capability | What Arch402 does |
| --- | --- |
| **Quote EUR ↔ USDC** | Reads live Reflector feeds and returns a timestamped quote that expires within two minutes. The quote is informational. |
| **Deploy a milestone escrow** | Prepares a Trustless Work contract with a recipient, milestone descriptions, and USDC amounts. The UI supports two milestones and the API supports two to five. |
| **Fund and release independently** | Reads the contract state to determine the next step, from funding through evidence submission, approval, and release. |
| **Review in your wallet** | Shows a transaction preview with its maximum network fee and expiry. A Freighter-compatible wallet signs the transaction. |
| **Verify settlement** | Shows transaction hashes, ledger confirmations, contract IDs for deployments, and links to Stellar Expert. |

## Quickstart

**Requirements:** Node.js 22.12+ or Node.js 20.19.x, pnpm, and Git. For on-chain operations, use a Freighter-compatible browser wallet on **Stellar Testnet** and a Trustless Work testnet API key.

```bash
git clone https://github.com/manasshete/arch402.git
cd arch402
pnpm install --frozen-lockfile
cp .env.example .env
```

On PowerShell, use `Copy-Item .env.example .env` for the last command.

Keep `STELLAR_NETWORK=testnet` and set `TRUSTLESS_WORK_API_KEY` in the root `.env` to enable deployment and lifecycle actions. The default API port is `3000`. The API uses built-in Reflector testnet feed addresses unless you override them.

```bash
pnpm dev
```

Open the [escrow workspace](http://localhost:5173/#create). Use the [health endpoint](http://127.0.0.1:3000/api/health) to check the API and integration status. Vite forwards `/api` requests to the local API.

### Run a two-milestone escrow

1. **Prepare the wallets.** Connect a testnet wallet funded with test XLM for fees. The signer and recipient each need a test USDC trustline. Create the trustline in Arch402 and request test USDC for the funding wallet. [Circle Testnet Faucet](https://faucet.circle.com/)
2. **Deploy the contract.** Enter the escrow title, recipient address, and two milestone amounts. Prepare, review, and sign in your wallet. Save the confirmed deployment transaction hash.
3. **Fund the escrow.** Under **Fund and manage an existing escrow**, enter the deployment hash and choose **Prepare next escrow step**. Review the total, sign, and wait for the receipt.
4. **Submit, approve, and release.** Enter milestone evidence with the service-provider wallet. Prepare and sign each subsequent step with the appropriate role wallet. Repeat for milestone two.
5. **Verify both releases.** Check the release receipts in Stellar Expert. If Trustless Work indexing is pending, verify the latest transaction again before preparing the next step.

### Build and serve locally

```bash
pnpm build
pnpm start
```

Express serves the compiled dashboard and API on [127.0.0.1:3000](http://127.0.0.1:3000) by default. This build uses Stellar Testnet.

## How it works

```mermaid
flowchart LR
    Dashboard["React dashboard"] <-->|Review and sign| Wallet["Freighter-compatible wallet"]
    Dashboard <-->|Previews and receipts| API["Express API"]
    API -->|Prepare escrow transactions and sync receipts| TW["Trustless Work"]
    API -->|Read state, submit signed XDR, verify receipts| Stellar["Stellar Testnet"]
    API -->|Read live price feeds| Reflector["Reflector"]
    API -->|Write quotes and transaction records| Disk["Local storage on disk"]
```

The API checks the target contract and transaction arguments before returning unsigned Stellar XDR. On submission, it checks that the signed transaction matches the preview and validates the expected account signature. After Stellar confirms the transaction, receipt verification attempts to sync it with the Trustless Work indexer. Preview state lives in memory. Quotes, submission records, and locally tracked receipts live under `.arch402/`.

**Lifecycle** · Deploy → Fund → Submit evidence → Approve → Release → Repeat for the next milestone

## On-chain proof

A self-directed testnet escrow used one wallet for all roles. The workflow funded **2 test USDC** and completed both evidence, approval, and release sequences.

| Step | Stellar ledger | Receipt |
| --- | ---: | --- |
| Deploy two-milestone escrow | 6349184 | [Deployment](https://stellar.expert/explorer/testnet/tx/18fe9de911b72315abab215c9ac566cb884ca040d0e041ce2b5f01afdb4af04c) |
| Fund with 2 test USDC | 6349350 | [Funding](https://stellar.expert/explorer/testnet/tx/c25e1c10400beb37560460d8cd9138d0aa44c7d40e71dccbc7f84704f661e768) |
| Release milestone 1 | 6349369 | [First release](https://stellar.expert/explorer/testnet/tx/555e514f9ca569a32e95ac39da88253e1b793167ce0230f68ad80813c3e6d92d) |
| Release milestone 2 | 6349393 | [Second release](https://stellar.expert/explorer/testnet/tx/061b82f0e4fe4b80e83c80c1b83bc85cd7c6d051a11004378256ee3891e36573) |

The recipient received **1.994 test USDC** after **0.006 test USDC** in protocol fees. The final contract balance was **0 USDC**. Signing was verified with Varial through the Freighter API. [Escrow contract](https://stellar.expert/explorer/testnet/contract/CDVUI4J2NQOO5QQEAZSEG2VYGMVT2HWLSEUD2L45V7MKGE7R2TTZFJWQ)

## API reference

| Method | Endpoint | Request and result |
| --- | --- | --- |
| GET | `/api/health` | API liveness, configured network, and integration status. |
| POST | `/api/quote` | Send `currency` (`EUR` or `USDC`) and a positive `amount`. Returns both amounts, the rate, source, and expiry. |
| POST | `/api/escrow/trustline` | Send the public `signer` address to prepare a testnet USDC trustline transaction. |
| POST | `/api/escrow/deploy` | Send `signer`, `receiver`, `title`, and `milestones` with `description` and decimal-string `amount` fields. Returns a deployment preview. |
| POST | `/api/escrow/next` | Send `signer`, `deploymentHash`, and `evidence` for milestone submission. Returns the next eligible transaction preview. |
| POST | `/api/escrow/submit` | Send the preview’s `transactionId` and wallet-signed `signedXdr`. Returns the submitted transaction hash and explorer link. |
| GET | `/api/escrow/status/:hash` | Reads the on-chain status and ledger, returns the contract ID when available, and attempts to sync locally tracked receipts. |

Transaction previews include `unsignedXdr`, `txHash`, `feeStroops`, and `expiresAt`. Sign and submit before the preview expires.

**Try a live quote** with PowerShell.

```powershell
Invoke-RestMethod http://127.0.0.1:3000/api/quote -Method Post -ContentType 'application/json' -Body '{"currency":"EUR","amount":"50.00"}'
```

## Configuration

| Variable | Purpose |
| --- | --- |
| `STELLAR_NETWORK` | Defaults to `testnet`, the network supported by this checkout. |
| `API_PORT` | API port. Defaults to `3000`. |
| `TRUSTLESS_WORK_API_KEY` | Testnet credential for preparing escrow actions and syncing receipts. |
| `REFLECTOR_CONTRACT_ID`, `REFLECTOR_USDC_CONTRACT_ID` | Optional overrides for the EUR and USDC price feeds. |
| `FYSTACK_API_KEY`, `FYSTACK_API_SECRET`, `FYSTACK_WORKSPACE_ID`, `FYSTACK_WALLET_ID` | Optional credentials and identifiers for separate Fystack Sandbox checks. |

See [`.env.example`](.env.example) for the full configuration template. Keep credentials in the ignored `.env` file. MongoDB, Gaian, and spending-policy settings are placeholders for future integrations.

## Repository layout

| Path | Contents |
| --- | --- |
| [`apps/web`](apps/web) | React and Vite dashboard, wallet connection, and escrow controls |
| [`apps/api`](apps/api) | Express API, provider integrations, transaction validation, and tests |
| [`apps/mcp`](apps/mcp) | MCP server scaffold with stdio transport |
| [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md) | Original project plan and integration decisions |

Run the API suite with:

```bash
pnpm --filter @arch402/api test
```

The tests cover milestone sequencing, duplicate deployment detection, receipt parsing, API error responses, and Fystack wallet checks.

## Project status

| Integration or milestone | Status |
| --- | --- |
| **Stellar + Trustless Work** | Deployment, funding, evidence, approval, and both releases verified on testnet. |
| **Reflector** | Live testnet EUR/USDC quotes. |
| **Browser wallet** | Freighter API signing path verified with Varial. Testing with separate role wallets remains open. |
| **Fystack** | Separate sandbox wallet and receipt checks. Browser escrow uses wallet-extension signatures. |
| **MCP** | Stdio server scaffold. Agent payment tools remain open. |
| **Gaian and Passkey Kit** | Local bank or QR payouts and passkey approvals remain open. |
| **Production readiness** | Mainnet validation, spend limits, durable storage, and operational recovery remain open. |
