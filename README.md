<div align="center">

<h1>
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/arch402-banner.svg">
    <img src="docs/arch402-motion.gif" alt="Arch402 — cross-border USDC escrow on Stellar. Fund, submit evidence, approve, and release each milestone." width="100%">
  </picture>
</h1>

**[Open Arch402 ↗](https://arch402.vercel.app/#create)** · [Watch the video](#hackathon-video) · [On-chain proof](#on-chain-proof) · [Quickstart](#quickstart) · [Architecture](#architecture) · [API](#api-reference)

Stellar Testnet · Trustless Work · Reflector · Build Your Bridge
</div>

---

Freelancers and clients working across borders need a clear answer to two questions. Has the client set aside the money, and what needs to happen before it is released? Arch402 puts both on-chain. A client funds a USDC escrow, the service provider submits milestone evidence, and the designated wallet approves and releases each payment. The browser wallet signs transactions and Arch402 verifies their receipts through Stellar RPC.

## Hackathon video

<a href="https://arch402.vercel.app/Arch402-Live.mp4"><img src="docs/video-cover.svg" width="100%" alt="Watch the Arch402 hackathon video — one deposit, two verified releases on Stellar Testnet (2 minutes 23 seconds)"></a>

**[▶ Watch in 1080p](https://arch402.vercel.app/Arch402-Live.mp4)** · [Download MP4 · 21 MB](https://github.com/manasshete/arch402/raw/refs/heads/main/apps/web/public/Arch402-Live.mp4)

The walkthrough shows the live app, a Reflector quote, and both release receipts from the three-wallet API test. Skip to **1:43** for the on-screen ledger checks.

## From agreement to payout

| **Fund** | **Submit evidence** | **Approve** | **Release** |
| :--- | :--- | :--- | :--- |
| The client deposits USDC once for the whole project. | The service provider records evidence for the current milestone. | The client reviews and approves the milestone with their wallet. | The release signer sends that milestone’s share to the recipient. |

## On-chain proof

The [hosted API](https://arch402.vercel.app/api/health) completed a two-milestone escrow on Stellar Testnet with **three distinct wallets** for the client, service provider, and release signer.

| Funded | Milestone 1 payout | Milestone 2 payout | Final escrow balance |
| ---: | ---: | ---: | ---: |
| **3 test USDC** | **0.997 test USDC** | **1.994 test USDC** | **0 test USDC** |

| Step | Ledger | Stellar Expert |
| --- | ---: | --- |
| Deploy escrow | 6351373 | [Deployment receipt](https://stellar.expert/explorer/testnet/tx/205dfb58dcb386ddc3ba435ba76fc8ed46ee758bc33d8d132081b37cc41e5fd6) |
| Fund escrow | 6351375 | [Funding receipt](https://stellar.expert/explorer/testnet/tx/cf545bcecd3fb5bf51e77cbdfdfe4396924a6986dedd1774fbcb56ab48cd791e) |
| Release milestone 1 | 6351382 | [First release receipt](https://stellar.expert/explorer/testnet/tx/1a2caa5087c3ae5cffe63da222d47b6550fea07d0cfa9e35090a36ef452a2254) |
| Release milestone 2 | 6351389 | [Second release receipt](https://stellar.expert/explorer/testnet/tx/d341ef8d5bcdeedb9a95aa562a16d94230bf688bbf1617fa5031e904ecd19a6f) |

The recipient received **2.991 test USDC** after fees. The hosted API rejected requests and signatures from wallets outside the assigned role. The full three-wallet browser run is pending. [Escrow contract](https://stellar.expert/explorer/testnet/contract/CD6RRWFT7W4QGBLBUDILRKWZOL4CQZRLLEMEFKL2OYJHONYZE5R6MRNB)

> [!TIP]
> To verify either release in Arch402, copy its hash from Stellar Expert and paste it into **Transaction receipt** in the [live escrow workspace](https://arch402.vercel.app/#create). Then select **Verify on testnet**.

## What you can do

| Capability | What Arch402 does |
| --- | --- |
| **Quote EUR ↔ USDC** | Reads live Reflector feeds and returns a timestamped quote that expires within two minutes. The quote is informational. |
| **Deploy a milestone escrow** | Prepares a Trustless Work contract with a recipient, milestone descriptions, and USDC amounts. The UI supports two milestones and the API supports two to five. |
| **Fund and release independently** | Reads the contract state to determine the next step, from funding through evidence submission, approval, and release. |
| **Review in your wallet** | Shows a transaction preview with its maximum network fee and expiry. A Freighter-compatible wallet signs the transaction. |
| **Verify settlement** | Shows transaction hashes, ledger confirmations, contract IDs for deployments, and links to Stellar Expert. |

## Quickstart

**Requirements** · Node.js 22.12+ or Node.js 20.19.x, pnpm, and Git. For local on-chain operations, use Varial (formerly Freighter) or a compatible browser wallet on **Stellar Testnet** and a Trustless Work testnet API key.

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

1. **Prepare the wallets.** Give each testnet wallet test XLM for fees and create its test USDC trustline in Arch402. Request test USDC for the funding wallet. [Circle Testnet Faucet](https://faucet.circle.com/)
2. **Deploy the contract.** Enter the escrow title, recipient address, release signer address, and two milestone amounts. The release signer defaults to the connected wallet. Prepare, review, and sign in your wallet. Save the confirmed deployment transaction hash.
3. **Fund the escrow.** Under **Fund and manage an existing escrow**, enter the deployment hash and choose **Prepare next escrow step**. Review the total, sign, and wait for the receipt.
4. **Submit, approve, and release.** Enter milestone evidence with the service-provider wallet. Prepare and sign each subsequent step with the appropriate role wallet. Repeat for milestone two.
5. **Verify both releases.** Check the release receipts in Stellar Expert. If Trustless Work indexing is pending, verify the latest transaction again before preparing the next step.

### Build and serve locally

```bash
pnpm build
pnpm start
```

Express serves the compiled dashboard and API on [127.0.0.1:3000](http://127.0.0.1:3000) by default. This build uses Stellar Testnet.

## Architecture

```mermaid
flowchart TD
    Dashboard["React / Vite dashboard"] <-->|Review and sign| Wallet["Varial / Freighter API"]
    Dashboard <-->|Previews and receipts| API["Express API"]
    API -->|Prepare escrow transactions and sync receipts| TW["Trustless Work"]
    API -->|Read state, submit signed XDR, verify receipts| Stellar["Stellar Testnet"]
    API -->|Read live price feeds| Reflector["Reflector"]
    API -->|Store quotes and transaction records| Storage["Private Vercel Blob / local disk"]
    classDef app fill:#262e40,stroke:#8febcc,color:#f5f7ff
    classDef stellar fill:#303c3d,stroke:#bcf66c,color:#f5f7ff
    class Dashboard,Wallet,API,Storage app
    class TW,Stellar,Reflector stellar
```

The API checks the target contract and arguments before returning unsigned Stellar XDR. On submission, it checks that the signed transaction matches the preview and verifies the expected account signature. The wallet holds the signing keys. Once Stellar confirms the transaction, Arch402 verifies the receipt and attempts to sync it with the Trustless Work indexer.

On Vercel, authenticated previews work across function instances, and private Vercel Blob stores quotes, receipts, and duplicate-submission records. Local development stores records under `.arch402/`.

## API reference

| Method | Endpoint | Request and result |
| --- | --- | --- |
| GET | `/api/health` | API liveness, configured network, and integration status. |
| POST | `/api/quote` | Send `currency` (`EUR` or `USDC`) and a positive `amount`. Returns both amounts, the rate, source, and expiry. |
| POST | `/api/escrow/trustline` | Send the public `signer` address to prepare a testnet USDC trustline transaction. |
| POST | `/api/escrow/deploy` | Send `signer`, `receiver`, `title`, and `milestones` with `description` and decimal-string `amount` fields. Optional `releaseSigner` defaults to `signer`. Returns a deployment preview. |
| POST | `/api/escrow/next` | Send `signer`, `deploymentHash`, and `evidence` for milestone submission. Returns the next eligible transaction preview. |
| POST | `/api/escrow/submit` | Send the preview’s `transactionId` and wallet-signed `signedXdr`. Returns the submitted transaction hash and explorer link. |
| GET | `/api/escrow/status/:hash` | Reads the on-chain status and ledger, returns the contract ID when available, and attempts to sync locally tracked receipts. |

Transaction previews include `unsignedXdr`, `txHash`, `feeStroops`, and `expiresAt`. Sign and submit before the preview expires.

**Try a live quote** with PowerShell.

```powershell
Invoke-RestMethod https://arch402.vercel.app/api/quote -Method Post -ContentType 'application/json' -Body '{"currency":"EUR","amount":"50.00"}'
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
| [`api`](api) · [`vercel.json`](vercel.json) | Vercel function entry point and routing |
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
| **Vercel** | Public deployment connected to Stellar Testnet, with private storage for application records. |
| **Production readiness** | Mainnet validation, spend limits, and operational recovery remain open. |
