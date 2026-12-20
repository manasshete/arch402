import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import {
  Address, Asset, BASE_FEE, Contract, Horizon, Keypair, Networks,
  Operation, TransactionBuilder, rpc, scValToNative,
} from "@stellar/stellar-sdk";

// Run against a local Arch402 API configured with a Trustless Work testnet key.
// Test wallets sign in this separate process. Their keys are never serialized.
const api = new URL(process.env.ARCH402_LIVE_API ?? "http://127.0.0.1:3000");
assert.equal(api.hostname, "127.0.0.1");
const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");
const stellar = new rpc.Server("https://soroban-testnet.stellar.org", { timeout: 12000 });
const usdc = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
const token = new Contract(usdc.contractId(Networks.TESTNET));
const wallets = { payer: Keypair.random(), provider: Keypair.random(), releaser: Keypair.random() };
const { payer, provider, releaser } = wallets;
const terms = [
  { description: "First milestone", amount: "1" },
  { description: "Second milestone", amount: "2" },
];
const amounts = [10000000n, 20000000n];

async function request(path, body, status = 200, attempts = body ? 1 : 4) {
  const response = await fetch(new URL("/api/escrow/" + path, api), {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(45000),
  });
  const result = await response.json();
  if (!body && response.status === 503 && attempts > 1) {
    await delay(1500);
    return request(path, body, status, attempts - 1);
  }
  assert.equal(response.status, status, path + ": " + (result.error ?? "unexpected response"));
  return result;
}

async function submit(label, preview, wallet) {
  const tx = TransactionBuilder.fromXDR(preview.unsignedXdr, Networks.TESTNET);
  assert.equal(tx.source, wallet.publicKey());
  tx.sign(wallet);
  const { txHash } = await request("submit", {
    transactionId: preview.transactionId, signedXdr: tx.toXDR(),
  }, 202);
  assert.equal(txHash, preview.txHash);
  console.log(label, txHash);
  for (let attempt = 0; attempt < 25; attempt++) {
    const receipt = await request("status/" + txHash);
    if (receipt.status === "SUCCESS") {
      console.log("Confirmed", label, receipt.ledger, receipt.syncPending ? "indexing pending" : "");
      return { ...receipt, txHash };
    }
    assert.equal(receipt.status, "NOT_FOUND", label + " " + txHash);
    await delay(2200);
  }
  throw new Error("No confirmation for " + txHash);
}

async function read(operation) {
  const account = await stellar.getAccount(payer.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(operation).setTimeout(60).build();
  const result = await stellar.simulateTransaction(tx);
  assert.ok(rpc.Api.isSimulationSuccess(result) && result.result, "Contract state read failed");
  return scValToNative(result.result.retval);
}

function balance(address) {
  return read(token.call("balance", new Address(address).toScVal()));
}

await Promise.all(Object.entries(wallets).map(async ([name, wallet]) => {
  const signer = wallet.publicKey();
  console.log(name, signer);
  const faucet = await fetch("https://friendbot.stellar.org/?addr=" + signer, { signal: AbortSignal.timeout(20000) });
  assert.ok(faucet.ok, "Friendbot HTTP " + faucet.status);
  await submit(name + " trustline", await request("trustline", { signer }), wallet);
}));

// Acquire genuine Circle testnet USDC through the live Stellar order book.
const account = await horizon.loadAccount(payer.publicKey());
const paths = await horizon.strictReceivePaths([Asset.native()], usdc, "3").call();
const path = paths.records.find((record) => record.path.length === 0 && Number(record.source_amount) < 10);
assert.ok(path, "No direct testnet XLM/USDC path within the 10 XLM test budget");
const swap = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
  .addOperation(Operation.pathPaymentStrictReceive({
    sendAsset: Asset.native(), sendMax: "10", destination: payer.publicKey(),
    destAsset: usdc, destAmount: "3", path: [],
  })).setTimeout(60).build();
swap.sign(payer);
const acquired = await horizon.submitTransaction(swap);
console.log("Acquired 3 test USDC", acquired.hash);

const deployment = await submit("deploy", await request("deploy", {
  signer: payer.publicKey(), receiver: provider.publicKey(), releaseSigner: releaser.publicKey(),
  title: "Arch402 escrow verification " + Date.now(), milestones: terms,
}), payer);
assert.ok(deployment.contractId);
const escrow = new Contract(deployment.contractId);
const getEscrow = () => read(escrow.call("get_escrow"));
const initial = await getEscrow();
assert.equal(initial.roles.approver, payer.publicKey());
assert.equal(initial.roles.service_provider, provider.publicKey());
assert.equal(initial.roles.release_signer, releaser.publicKey());

function next(wallet, evidence = "", status = 200) {
  return request("next", { signer: wallet.publicKey(), deploymentHash: deployment.txHash, evidence }, status);
}

async function step(action, wallet, index, evidence = "") {
  for (const wrong of Object.values(wallets).filter((candidate) => candidate !== wallet)) {
    const denied = await next(wrong, evidence, 409);
    assert.ok(denied.error.startsWith("Connect the " + action + " role wallet"));
    assert.ok(denied.error.includes(wallet.publicKey()));
    console.log("Wrong role denied", action, index + 1, wrong.publicKey());
  }
  const preview = await next(wallet, evidence);
  assert.equal(preview.details.action, action);
  assert.equal(preview.details.milestone, index + 1);
  // A different wallet must also be rejected at submission of the correct preview.
  const tx = TransactionBuilder.fromXDR(preview.unsignedXdr, Networks.TESTNET);
  tx.sign(Object.values(wallets).find((candidate) => candidate !== wallet));
  const denied = await request("submit", { transactionId: preview.transactionId, signedXdr: tx.toXDR() }, 400);
  assert.match(denied.error, /signature must match/);
  return submit(action + " " + (index + 1), preview, wallet);
}

await step("fund", payer, 0);
assert.equal(await balance(escrow.contractId()), 30000000n);
const startingRecipientBalance = await balance(provider.publicKey());
let paid = 0n;
const releases = [];
for (const [index, amount] of amounts.entries()) {
  const evidence = "Verified delivery " + (index + 1);
  await step("submit", provider, index, evidence);
  const submitted = (await getEscrow()).milestones[index];
  assert.equal(submitted.status, "completed");
  assert.equal(submitted.evidence, evidence);
  await step("approve", payer, index);
  assert.equal((await getEscrow()).milestones[index].flags.approved, true);
  releases.push(await step("release", releaser, index));
  const milestones = (await getEscrow()).milestones;
  assert.equal(milestones[index].flags.released, true);
  if (index === 0) assert.equal(milestones[1].flags.released, false);
  paid += amount - amount * 3n / 1000n;
  assert.equal(await balance(provider.publicKey()) - startingRecipientBalance, paid);
  assert.equal(await balance(escrow.contractId()), index === 0 ? amounts[1] : 0n);
}
assert.match((await next(payer, "", 409)).error, /All milestones have been released/);
console.log(JSON.stringify({ deployment, releases, totalReceived: "2.9910000", escrowBalance: "0" }));
