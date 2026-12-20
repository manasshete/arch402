import { useEffect, useRef, useState } from "react";
import { getAddress, getNetworkDetails, signTransaction } from "@stellar/freighter-api";
import { ArrowUpRight, ShieldCheck } from "lucide-react";

type Details = { contractId: string; action: string; amount: number; balance: number; milestone: number; description: string; receiver: string; evidence: string };
type Preview = { transactionId: string; unsignedXdr: string; expiresAt: string; txHash: string; feeStroops: string; signer: string; kind: "deploy" | "trustline" | "step"; details?: Details };
type Receipt = { txHash: string; explorerUrl: string };
const receiptKey = "arch402.testnetEscrow.lastDeployment";
const testnet = "Test SDF Network ; September 2015";

async function getTestnetSigner(expected: string) {
  if (!expected) throw new Error("Connect wallet first.");
  const network = await getNetworkDetails();
  if (network.error || network.networkPassphrase !== testnet) {
    throw new Error("Switch your wallet to Stellar Testnet.");
  }
  const account = await getAddress();
  if (account.error || !account.address) throw new Error("Connect wallet first.");
  if (account.address !== expected) throw new Error("The active account changed. Reconnect your wallet.");
  return account.address;
}

async function escrowRequest<T>(path: string, body: object): Promise<T> {
  const response = await fetch(`/api/escrow/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || (path === "submit"
    ? !/^[a-f0-9]{64}$/.test(result?.txHash)
    : !result?.transactionId || !result.unsignedXdr || !Number.isFinite(Date.parse(result.expiresAt)))) {
    const hash = typeof result?.txHash === "string" && /^[a-f0-9]{64}$/.test(result.txHash)
      ? ` Transaction hash: ${result.txHash}`
      : "";
    throw new Error((result?.error ?? "The testnet escrow API is unavailable.") + hash);
  }
  return result as T;
}

export function TestnetEscrow({ address }: { address: string }) {
  const [preview, setPreview] = useState<Preview>();
  const [receipt, setReceipt] = useState<Receipt | undefined>(() => {
    let hash;
    try {
      hash = sessionStorage.getItem(receiptKey);
    } catch {
      return undefined;
    }
    return hash && /^[0-9a-f]{64}$/.test(hash)
      ? { txHash: hash, explorerUrl: `https://stellar.expert/explorer/testnet/tx/${hash}` }
      : undefined;
  });
  const [ledger, setLedger] = useState("");
  const [lookup, setLookup] = useState(receipt?.txHash ?? "");
  const [deploymentHash, setDeploymentHash] = useState(() => {
    try { return sessionStorage.getItem("arch402.deployment") || lookup; } catch { return lookup; }
  });
  const [evidence, setEvidence] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef(address);
  useEffect(() => {
    active.current = address;
    return () => { active.current = ""; };
  }, [address]);
  useEffect(() => {
    if (!preview) return;
    if (preview.signer !== address) {
      setPreview(undefined);
      setMessage("Wallet changed. Prepare a new preview.");
      return;
    }
    const timer = window.setTimeout(() => {
      setPreview(undefined);
      setMessage("Preview expired. Prepare a new transaction.");
    }, Date.parse(preview.expiresAt) - Date.now());
    return () => clearTimeout(timer);
  }, [preview, address]);

  async function prepare(form: HTMLFormElement) {
    const data = new FormData(form);
    setBusy(true);
    setMessage("");
    try {
      const signer = await getTestnetSigner(address);
      const draft = await escrowRequest<Omit<Preview, "signer" | "kind">>("deploy", {
        signer,
        receiver: String(data.get("receiver")).trim(),
        releaseSigner: String(data.get("releaseSigner")).trim() || undefined,
        title: data.get("title"),
        milestones: [1, 2].map((i) => ({
          description: data.get(`milestone-${i}`),
          amount: data.get(`amount-${i}`),
        })),
      });
      setPreview({ ...draft, signer, kind: "deploy" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not prepare the escrow.");
    } finally {
      setBusy(false);
    }
  }

  async function prepareTrustline() {
    setBusy(true);
    setMessage("");
    try {
      const signer = await getTestnetSigner(address);
      const draft = await escrowRequest<Omit<Preview, "signer" | "kind">>("trustline", { signer });
      setPreview({ ...draft, signer, kind: "trustline" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not prepare the USDC trustline.");
    } finally {
      setBusy(false);
    }
  }

  async function prepareNext() {
    setBusy(true);
    setMessage("Reading the escrow on Stellar Testnet…");
    try {
      const signer = await getTestnetSigner(address);
      const draft = await escrowRequest<Preview>("next", { signer, deploymentHash, evidence });
      setMessage("");
      setPreview({ ...draft, signer, kind: "step" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not prepare the next step.");
    } finally {
      setBusy(false);
    }
  }

  async function approve(draft: Preview) {
    setBusy(true);
    setMessage("");
    try {
      if (await getTestnetSigner(address) !== draft.signer || active.current !== draft.signer) {
        throw new Error("Switch your wallet back to the account that prepared this transaction.");
      }
      const result = await signTransaction(draft.unsignedXdr, {
        address: draft.signer,
        networkPassphrase: testnet,
      });
      if (result.error || !result.signedTxXdr) throw new Error("Your wallet did not sign the transaction.");
      if (active.current !== draft.signer || Date.now() >= Date.parse(draft.expiresAt)) {
        throw new Error("Wallet changed or preview expired. Prepare a new transaction.");
      }
      setLookup(draft.txHash);
      setReceipt(undefined);
      setLedger("");
      const sent = await escrowRequest<Receipt>("submit", {
        transactionId: draft.transactionId,
        signedXdr: result.signedTxXdr,
      });
      setReceipt(sent);
      setMessage("Submitted to Stellar Testnet. Waiting for confirmation…");
      if (draft.kind === "deploy") setDeploymentHash(sent.txHash);
      if (draft.details?.action === "submit") setEvidence("");
      setLedger("");
      setPreview(undefined);
      try {
        sessionStorage.setItem(receiptKey, sent.txHash);
        if (draft.kind !== "trustline") sessionStorage.setItem("arch402.deployment", draft.kind === "deploy" ? sent.txHash : deploymentHash);
      } catch {
        setMessage("Submitted. Save the explorer link before leaving this page.");
      }
      await verify(sent, true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not submit the transaction.");
    } finally {
      setBusy(false);
    }
  }

  async function verify(receipt: Receipt, poll = false) {
    setBusy(true);
    setLedger("Checking Stellar testnet…");
    try {
      async function read() {
        const response = await fetch(`/api/escrow/status/${receipt.txHash}`, { signal: AbortSignal.timeout(30000) });
        if (poll && response.status === 503) return undefined;
        if (!response.ok) throw new Error("Stellar testnet receipt lookup is unavailable.");
        return response.json();
      }
      let result = await read();
      for (let attempt = 0; poll && (!result || result.status === "NOT_FOUND") && attempt < 8; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 1800));
        result = await read();
      }
      if (!result) throw new Error("Stellar testnet receipt lookup is unavailable.");
      setMessage(result.syncPending ? "Confirmed on Stellar. Verify again to retry Trustless Work indexing." : "");
      if (result.status === "SUCCESS") {
        setLedger(result.contractId
          ? `Confirmed in ledger ${result.ledger}. Contract ${result.contractId}`
          : `Confirmed in ledger ${result.ledger}.`);
      } else if (result.status === "FAILED") {
        setLedger("Stellar testnet recorded the transaction as failed.");
      } else {
        setLedger("No ledger receipt found yet. Check again before preparing another deployment.");
      }
    } catch {
      setMessage("Verify the transaction before retrying.");
      setLedger("Stellar testnet receipt lookup is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sheet testnet-escrow">
      <h2><ShieldCheck size={22} /> Deploy a testnet escrow</h2>
      <p>{!address && "Connect wallet above to enable transactions. "}Each wallet needs a test USDC trustline. The connected wallet funds the escrow, approves milestones, and resolves disputes. The recipient submits evidence.</p>
      <div className="row">
        <button type="button" className="tour" disabled={!address || busy || Boolean(preview)} onClick={() => void prepareTrustline()}>
          Prepare testnet USDC trustline
        </button>
        <a href="https://faucet.circle.com/" target="_blank" rel="noreferrer">
          Get test USDC <ArrowUpRight size={14} />
        </a>
      </div>
      <form onSubmit={(event) => {
        event.preventDefault();
        void prepare(event.currentTarget);
      }}>
        <fieldset disabled={busy || Boolean(preview)}>
          <label>Escrow title<input name="title" required maxLength={64} /></label>
          <label>Recipient Stellar address<input name="receiver" required pattern="G[A-Z2-7]{55}" /></label>
          <label>Release signer Stellar address<input name="releaseSigner" pattern="G[A-Z2-7]{55}" placeholder="Defaults to the connected wallet" /></label>
          {[1, 2].map((i) => (
            <div className="row" key={i}>
              <input name={`milestone-${i}`} required maxLength={120} aria-label={`Milestone ${i} description`} placeholder={`Milestone ${i}`} />
              <input name={`amount-${i}`} required type="number" min="0.0000001" max="999999.9999999" step="0.0000001" aria-label={`Milestone ${i} USDC amount`} placeholder="USDC" />
            </div>
          ))}
          <button type="submit" disabled={!address} className="pill">Prepare deployment</button>
        </fieldset>
      </form>
      <h3>Fund and manage an existing escrow</h3>
      <label>Deployment transaction hash
        <input disabled={busy || !!preview} value={deploymentHash} onChange={e => setDeploymentHash(e.target.value.trim())} />
      </label>
      <label>Milestone evidence (required for submission)
        <input disabled={busy || !!preview} value={evidence} maxLength={256} onChange={e => setEvidence(e.target.value)} />
      </label>
      <button type="button" className="pill" disabled={!address || busy || !!preview || !deploymentHash} onClick={() => void prepareNext()}>Prepare next escrow step</button>
      {preview?.details && <div role="status">
        <h3>{preview.details.action.toUpperCase()} · {preview.details.amount} test USDC</h3>
        <p>Contract {preview.details.contractId} · Balance {preview.details.balance} test USDC</p>
        {preview.details.action !== "fund" && <p>Milestone {preview.details.milestone} · {preview.details.description} · {preview.details.evidence}</p>}
        <p>Recipient {preview.details.receiver}</p>
      </div>}
      {preview && <div className="row">
        <p>Maximum fee {(Number(preview.feeStroops) / 1e7).toFixed(7)} test XLM · Preview expires at {new Date(preview.expiresAt).toLocaleTimeString()}</p>
        <button type="button" className="pill" disabled={busy} onClick={() => void approve(preview)}>
          {preview.kind === "trustline" ? "Approve USDC trustline in your wallet" : "Sign and submit with your wallet"}
        </button>
        <button type="button" disabled={busy} onClick={() => { setPreview(undefined); setMessage(""); }}>Cancel preview</button>
      </div>}
      {message && <p role="status">{message}</p>}
      <h3>Transaction receipt</h3>
      <form onSubmit={(event) => {
        event.preventDefault();
        const txHash = lookup.trim().toLowerCase();
        const target = { txHash, explorerUrl: `https://stellar.expert/explorer/testnet/tx/${txHash}` };
        setReceipt(target);
        void verify(target);
      }}>
        <label>Stellar testnet transaction hash
          <input required pattern="[a-fA-F0-9]{64}" value={lookup} disabled={busy}
            onChange={(event) => { setLookup(event.target.value.trim()); setReceipt(undefined); setLedger(""); }} />
        </label>
        <div className="row">
          <button className="tour" disabled={busy} type="submit">Verify on testnet</button>
          {receipt && <a href={receipt.explorerUrl} target="_blank" rel="noreferrer">Open explorer <ArrowUpRight size={16} /></a>}
        </div>
      </form>
      {ledger && <p role="status">{ledger}</p>}
    </section>
  );
}
