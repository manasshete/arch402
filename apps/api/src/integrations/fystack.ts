import { Environment, FystackSDK } from "@fystack/sdk";
import { StrKey } from "@stellar/stellar-sdk";
import { z } from "zod";

type SandboxConfig = { apiKey: string; apiSecret: string; workspaceId: string; walletId: string };
type WalletReader = { getWallets(): Promise<unknown> };

const walletSchema = z.object({ id: z.string(), wallet_type: z.string() });

export function createSandboxClient(config: SandboxConfig) {
  return new FystackSDK({
    credentials: { apiKey: config.apiKey, apiSecret: config.apiSecret },
    workspaceId: config.workspaceId,
    environment: Environment.Sandbox,
    debug: false,
  });
}

export function createSandboxWalletLookup(
  config: SandboxConfig,
  createReader: (options: {
    credentials: { apiKey: string; apiSecret: string };
    workspaceId: string;
    environment: Environment.Sandbox;
    debug: false;
  }) => WalletReader = (options) => new FystackSDK(options),
) {
  const reader = createReader({
    credentials: { apiKey: config.apiKey, apiSecret: config.apiSecret },
    workspaceId: config.workspaceId,
    environment: Environment.Sandbox,
    debug: false,
  });

  return async function loadWallet() {
    let response: unknown;
    try {
      response = await reader.getWallets();
    } catch {
      // SDK errors can carry request headers. Keep those out of application logs.
      throw new Error("Fystack Sandbox wallet lookup failed");
    }
    const wallets = z.array(walletSchema).safeParse(response);
    if (!wallets.success) throw new Error("Invalid Fystack Sandbox wallet list");
    const wallet = wallets.data.find((item) => item.id === config.walletId);
    if (!wallet) throw new Error("Configured wallet is missing from the Fystack Sandbox workspace");
    if (wallet.wallet_type !== "mpc") throw new Error("Configured Fystack wallet must use MPC custody");

    return { walletId: wallet.id, environment: "sandbox", custody: "mpc" } as const;
  };
}

const stellarAsset = z.object({
  wallet_id: z.string(),
  asset_id: z.uuid(),
  deposit_address: z.string().refine(StrKey.isValidEd25519PublicKey),
  asset: z.object({
    symbol: z.literal("XLM"),
    is_native: z.literal(true),
    network: z.object({
      internal_code: z.literal("STELLAR_TESTNET"),
      is_testnet: z.literal(true),
    }),
  }),
});

export async function lookupStellarTestnetAsset(
  client: { getWalletAssets(walletId: string): Promise<unknown> },
  walletId: string,
) {
  const assets = await client.getWalletAssets(walletId).catch(() => {
    throw new Error("Fystack Sandbox wallet assets lookup failed");
  });
  for (const asset of z.array(z.unknown()).parse(assets)) {
    const result = stellarAsset.safeParse(asset);
    if (result.success && result.data.wallet_id === walletId) {
      return { assetId: result.data.asset_id, address: result.data.deposit_address };
    }
  }
  throw new Error("Configured MPC wallet does not expose native Stellar testnet XLM");
}
