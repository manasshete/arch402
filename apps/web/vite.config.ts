import { defineConfig, loadEnv } from "vite";

const port = loadEnv("development", "../..", "API_PORT").API_PORT?.trim() || "3000";
if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
  throw new Error("Invalid API_PORT");
}
export default defineConfig({
  server: {
    proxy: {
      "^/api/(escrow|quote|health)(/|\\?|$)": {
        target: `http://127.0.0.1:${port}`,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
});
