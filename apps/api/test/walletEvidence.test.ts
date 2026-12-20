import assert from "node:assert/strict";
import { test } from "node:test";
import { StrKey } from "@stellar/stellar-sdk";
import {
  verifyTestnetWalletTransaction,
  walletConfigurationStatus,
} from "../src/services/walletEvidence.js";

const address = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 1));
const otherAddress = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 2));
const hash = "ab".repeat(32);
const wallet = {
  walletId: "mock-wallet",
  environment: "sandbox",
  network: "testnet",
  custody: "mpc",
  address,
};
const evidence = { expectedWalletId: wallet.walletId, wallet, hash };
const receipt = { hash, successful: true, source_account: address, ledger: 123 };

test("validates a matching mocked testnet receipt and returns a testnet explorer URL", async () => {
  const result = await verifyTestnetWalletTransaction(evidence, async (url) => {
    assert.equal(url.href, `https://horizon-testnet.stellar.org/transactions/${hash}`);
    return receipt;
  });
  assert.deepEqual(result, {
    walletId: wallet.walletId,
    hash,
    ledger: 123,
    explorerUrl: `https://stellar.expert/explorer/testnet/tx/${hash}`,
  });
});

test("rejects invalid evidence before calling the receipt reader", async () => {
  const invalid = [
    { ...evidence, wallet: { ...wallet, environment: "production" } },
    { ...evidence, wallet: { ...wallet, network: "mainnet" } },
    { ...evidence, wallet: { ...wallet, custody: "standard" } },
    { ...evidence, expectedWalletId: "different-wallet" },
    { ...evidence, hash: "../../transactions" },
  ];
  let reads = 0;
  for (const input of invalid) {
    await assert.rejects(verifyTestnetWalletTransaction(input, async () => {
      reads++;
      return receipt;
    }));
  }
  assert.equal(reads, 0);
});

test("rejects a failed receipt, different transaction, or different wallet source", async () => {
  for (const invalid of [
    { ...receipt, successful: false },
    { ...receipt, hash: "cd".repeat(32) },
    { ...receipt, source_account: otherAddress },
  ]) {
    await assert.rejects(verifyTestnetWalletTransaction(evidence, async () => invalid));
  }
});

test("configuration readiness never claims the wallet is live", () => {
  assert.equal(walletConfigurationStatus({}), "inactive");
  assert.equal(walletConfigurationStatus({ FYSTACK_WALLET_ID: wallet.walletId }), "incomplete");
  assert.equal(walletConfigurationStatus({
    FYSTACK_API_KEY: "fixture",
    FYSTACK_API_SECRET: "fixture",
    FYSTACK_WORKSPACE_ID: "fixture",
    FYSTACK_WALLET_ID: wallet.walletId,
  }), "unverified");
});
