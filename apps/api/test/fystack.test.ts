import assert from "node:assert/strict";
import { test } from "node:test";
import { StrKey } from "@stellar/stellar-sdk";
import { createSandboxWalletLookup, lookupStellarTestnetAsset } from "../src/integrations/fystack.js";

const config = {
  apiKey: "fixture-key",
  apiSecret: "fixture-secret",
  workspaceId: "fixture-workspace",
  walletId: "fixture-wallet",
};

test("pins the client to Sandbox and loads only the configured MPC wallet", async () => {
  const loadWallet = createSandboxWalletLookup(config, (options) => {
    assert.equal(options.environment, "sandbox");
    assert.equal(options.debug, false);
    assert.equal(options.workspaceId, config.workspaceId);
    return {
      getWallets: async () => [
        { id: "another-wallet", wallet_type: "mpc" },
        { id: config.walletId, wallet_type: "mpc", name: "private metadata" },
      ],
    };
  });
  assert.deepEqual(await loadWallet(), {
    walletId: config.walletId,
    environment: "sandbox",
    custody: "mpc",
  });
});

test("rejects malformed results, missing wallets, and other custody types", async () => {
  for (const [result, message] of [
    [{}, /Invalid Fystack Sandbox wallet list/],
    [[], /wallet is missing/],
    [[{ id: config.walletId, wallet_type: "hyper" }], /must use MPC/],
  ] as const) {
    const loadWallet = createSandboxWalletLookup(config, () => ({ getWallets: async () => result }));
    await assert.rejects(loadWallet(), message);
  }
});

test("does not propagate sensitive SDK error details", async () => {
  const loadWallet = createSandboxWalletLookup(config, () => ({
    getWallets: async () => { throw new Error(config.apiSecret); },
  }));
  await assert.rejects(loadWallet(), { message: "Fystack Sandbox wallet lookup failed" });
});

test("selects native XLM only from the configured wallet on Stellar testnet", async () => {
  const address = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 4));
  const assetId = "fe884999-f5c0-4e70-8bf4-14d7360ca32a";
  const asset = {
    wallet_id: config.walletId,
    asset_id: assetId,
    deposit_address: address,
    asset: {
      symbol: "XLM",
      is_native: true,
      network: { internal_code: "STELLAR_TESTNET", is_testnet: true },
    },
  };
  const productionAsset = {
    ...asset,
    asset: { ...asset.asset, network: { internal_code: "STELLAR_MAINNET", is_testnet: false } },
  };
  assert.deepEqual(await lookupStellarTestnetAsset(
    { getWalletAssets: async () => [productionAsset, asset] }, config.walletId,
  ), { assetId, address });
  await assert.rejects(lookupStellarTestnetAsset(
    { getWalletAssets: async () => [productionAsset, { ...asset, wallet_id: "other-wallet" }] },
    config.walletId,
  ), /does not expose native Stellar testnet XLM/);
});
