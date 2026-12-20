import express from "express";
import { fileURLToPath } from "node:url";
import { loadConfig } from "./config.js";
import { createReflector } from "./integrations/reflector.js";
import { quoteRouter } from "./routes/quote.js";
import { escrowRouter } from "./routes/escrow.js";
import { walletConfigurationStatus } from "./services/walletEvidence.js";

function start() {
  const config = loadConfig();
  const app = express();
  app.disable("x-powered-by");
  const reflector = createReflector(config);
  app.use(["/quote", "/api/quote"], quoteRouter(reflector));
  app.use(["/escrow", "/api/escrow"], escrowRouter(config.TRUSTLESS_WORK_API_KEY));

  app.get(["/health", "/api/health"], (_request, response) => {
    response.set("Cache-Control", "no-store").json({
      status: "ok",
      network: config.STELLAR_NETWORK,
      integrations: {
        reflector: reflector.status(),
        fystack: walletConfigurationStatus(config),
        trustlessWork: config.TRUSTLESS_WORK_API_KEY ? "configured" : "inactive",
        gaian: "inactive",
        passkeyKit: "inactive",
      },
    });
  });

  app.use(express.static(fileURLToPath(new URL("../../web/dist/", import.meta.url))));
  const host = "127.0.0.1";
  app.listen(config.API_PORT, host, (error) => {
    if (error) {
      console.error(`Could not listen on ${host}:${config.API_PORT}: ${error.message}`);
      process.exitCode = 1;
      return;
    }
    console.log(`Arch402 API listening on http://${host}:${config.API_PORT}`);
  });
}

try {
  start();
} catch (error) {
  console.error(error instanceof Error ? error.message : "API startup failed");
  process.exitCode = 1;
}
