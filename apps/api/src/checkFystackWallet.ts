import { loadConfig } from "./config.js";
import {
  createSandboxClient,
  createSandboxWalletLookup,
  lookupStellarTestnetAsset,
} from "./integrations/fystack.js";

try {
  const {
    FYSTACK_API_KEY: apiKey,
    FYSTACK_API_SECRET: apiSecret,
    FYSTACK_WORKSPACE_ID: workspaceId,
    FYSTACK_WALLET_ID: walletId,
  } = loadConfig();
  if (!apiKey || !apiSecret || !workspaceId || !walletId) {
    throw new Error("Fystack Sandbox wallet credentials are incomplete. See .env.example.");
  }
  const credentials = { apiKey, apiSecret, workspaceId, walletId };
  const client = createSandboxClient(credentials);
  const lookup = createSandboxWalletLookup(credentials, () => client);
  await lookup();
  const { address } = await lookupStellarTestnetAsset(client, walletId);
  const response = await fetch(`https://horizon-testnet.stellar.org/accounts/${address}`, {
    signal: AbortSignal.timeout(8_000),
  });
  if (response.status === 404) {
    console.log(JSON.stringify({ address, network: "testnet", activated: false }));
  } else {
    if (!response.ok) throw new Error(`Stellar testnet account lookup failed with HTTP ${response.status}`);
    const { balances } = await response.json() as {
      balances: { asset_type: string; asset_code?: string; balance: string }[];
    };
    console.log(JSON.stringify({
      address,
      network: "testnet",
      xlm: balances.find((balance) => balance.asset_type === "native")?.balance,
      usdcTrustlines: balances.filter((balance) => balance.asset_code === "USDC").length,
    }));
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "Fystack Sandbox check failed");
  process.exitCode = 1;
}
