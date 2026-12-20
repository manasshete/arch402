import express from "express";
import { loadConfig } from "./config.js";

function start() {
  const config = loadConfig();
  const app = express();
  app.disable("x-powered-by");

  app.get("/health", (_request, response) => {
    response.set("Cache-Control", "no-store").json({
      status: "ok",
      network: config.STELLAR_NETWORK,
      integrations: {
        reflector: "inactive",
        fystack: "inactive",
        trustlessWork: "inactive",
        gaian: "inactive",
        passkeyKit: "inactive",
      },
    });
  });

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
