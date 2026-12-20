import { Environment, FystackSDK } from "@fystack/sdk";
import { z } from "zod";

type WalletReader = { getWallets(): Promise<unknown> };

const walletSchema = z.object({ id: z.string(), wallet_type: z.string() });

export function createSandboxWalletLookup(
  config: { apiKey: string; apiSecret: string; workspaceId: string; walletId: string },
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
