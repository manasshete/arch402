import { StrKey } from "@stellar/stellar-sdk";
import { z } from "zod";

const classicAddress = z.string().refine(StrKey.isValidEd25519PublicKey);
const transactionHash = z.string().regex(/^[a-f0-9]{64}$/i).transform((hash) => hash.toLowerCase());

// Internal evidence shape. A future Fystack adapter will normalize SDK results.
const sandboxWallet = z.object({
  walletId: z.string().trim().min(1),
  environment: z.literal("sandbox"),
  network: z.literal("testnet"),
  custody: z.literal("mpc"),
  address: classicAddress,
});

const horizonTransaction = z.object({
  hash: transactionHash,
  successful: z.literal(true),
  source_account: classicAddress,
  ledger: z.number().int().positive(),
});

export function walletConfigurationStatus(config: {
  FYSTACK_API_KEY?: string;
  FYSTACK_API_SECRET?: string;
  FYSTACK_WORKSPACE_ID?: string;
  FYSTACK_WALLET_ID?: string;
}) {
  const credentials = [
    config.FYSTACK_API_KEY,
    config.FYSTACK_API_SECRET,
    config.FYSTACK_WORKSPACE_ID,
    config.FYSTACK_WALLET_ID,
  ];
  if (credentials.every(Boolean)) return "unverified";
  return credentials.some(Boolean) ? "incomplete" : "inactive";
}

export async function verifyTestnetWalletTransaction(
  evidence: { expectedWalletId: string; wallet: unknown; hash: string },
  readTransaction: (url: URL) => Promise<unknown>,
) {
  const wallet = sandboxWallet.parse(evidence.wallet);
  if (wallet.walletId !== evidence.expectedWalletId) {
    throw new Error("The Sandbox wallet does not match the configured wallet");
  }
  const hash = transactionHash.parse(evidence.hash);
  const tx = horizonTransaction.parse(await readTransaction(
    new URL(`/transactions/${hash}`, "https://horizon-testnet.stellar.org"),
  ));
  if (tx.hash !== hash || tx.source_account !== wallet.address) {
    throw new Error("The testnet transaction does not match the wallet and hash");
  }
  return {
    walletId: wallet.walletId,
    hash,
    ledger: tx.ledger,
    explorerUrl: `https://stellar.expert/explorer/testnet/tx/${hash}`,
  };
}
