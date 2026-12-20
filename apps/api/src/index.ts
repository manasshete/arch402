import app, { config } from "./app.js";

const host = "127.0.0.1";
app.listen(config.API_PORT, host, (error) => {
  if (error) {
    console.error(`Could not listen on ${host}:${config.API_PORT}: ${error.message}`);
    process.exitCode = 1;
    return;
  }
  console.log(`Arch402 API listening on http://${host}:${config.API_PORT}`);
});
