import { readFile } from "node:fs/promises";
import { StrKey } from "@stellar/stellar-sdk";
import { z } from "zod";
import { loadConfig } from "./config.js";
import { createSandboxClient, lookupStellarTestnetAsset } from "./integrations/fystack.js";
import { verifyTestnetWalletTransaction } from "./services/walletEvidence.js";

const address = z.string().refine(StrKey.isValidEd25519PublicKey);
const checkAmount = /^0\.10*$/;
const recordSchema = z.object({
  network: z.literal("STELLAR_TESTNET"),
  amount: z.string().regex(checkAmount),
  source: address,
  destination: address,
  withdrawalId: z.uuid(),
});
const recordFile = new URL("../../../.arch402/phase3-withdrawal.json", import.meta.url);

async function readHorizon(url: URL): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(8_000) });
  if (!response.ok) throw new Error(`Stellar testnet receipt lookup returned HTTP ${response.status}`);
  return response.json();
}

try {
  const {
    FYSTACK_API_KEY: apiKey,
    FYSTACK_API_SECRET: apiSecret,
    FYSTACK_WORKSPACE_ID: workspaceId,
    FYSTACK_WALLET_ID: walletId,
  } = loadConfig();
  if (!apiKey || !apiSecret || !workspaceId || !walletId) {
    throw new Error("Fystack Sandbox wallet credentials are incomplete");
  }
  const record = recordSchema.parse(JSON.parse(await readFile(recordFile, "utf8")));
  const client = createSandboxClient({ apiKey, apiSecret, workspaceId, walletId });
  const withdrawal = await client.getWithdrawalStatus(walletId, record.withdrawalId).catch(() => {
    throw new Error("Fystack Sandbox withdrawal status lookup failed");
  });

  if (withdrawal.status !== "SUCCESS") {
    console.log(JSON.stringify({ withdrawalId: record.withdrawalId, status: withdrawal.status }));
    process.exitCode = 1;
  } else {
    const asset = await lookupStellarTestnetAsset(client, walletId);
    if (asset.address !== record.source || withdrawal.wallet_id !== walletId ||
        withdrawal.id !== record.withdrawalId || withdrawal.asset_id !== asset.assetId ||
        withdrawal.recipient_address !== record.destination || !checkAmount.test(withdrawal.amount)) {
      throw new Error("Sandbox withdrawal does not match the recorded test payment");
    }

    const evidence = await verifyTestnetWalletTransaction({
      expectedWalletId: walletId,
      wallet: { walletId, address: asset.address, environment: "sandbox", network: "testnet", custody: "mpc" },
      hash: withdrawal.transaction?.tx_hash ?? "",
    }, readHorizon);
    const operations = await readHorizon(new URL(
      `/transactions/${evidence.hash}/operations`,
      "https://horizon-testnet.stellar.org",
    )) as { _embedded: { records: Array<Record<string, unknown>> } };
    const [payment] = operations._embedded.records;
    if (operations._embedded.records.length !== 1 || payment.type !== "payment" ||
        payment.asset_type !== "native" || payment.from !== record.source ||
        payment.to !== record.destination || typeof payment.amount !== "string" ||
        !checkAmount.test(payment.amount)) {
      throw new Error("Stellar testnet payment operation does not match the recorded transfer");
    }
    console.log(JSON.stringify({ hash: evidence.hash, ledger: evidence.ledger, explorerUrl: evidence.explorerUrl }));
  }
} catch (error) {
  console.error(error instanceof z.ZodError ? "Invalid wallet transaction evidence" :
    error instanceof Error ? error.message : "Fystack Sandbox withdrawal check failed");
  process.exitCode = 1;
}
