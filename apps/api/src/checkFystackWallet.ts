import { loadConfig } from "./config.js";
import { createSandboxWalletLookup } from "./integrations/fystack.js";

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
  const lookup = createSandboxWalletLookup({ apiKey, apiSecret, workspaceId, walletId });
  await lookup();
  console.log("Configured MPC wallet found in Fystack Sandbox");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Fystack Sandbox check failed");
  process.exitCode = 1;
}
