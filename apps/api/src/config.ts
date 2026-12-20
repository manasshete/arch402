import { fileURLToPath } from "node:url";
import { config as dotenv } from "dotenv";
import { StrKey } from "@stellar/stellar-sdk";
import { z } from "zod";

const optionalValue = z.preprocess(
  (value) => (typeof value === "string" && !value.trim() ? undefined : value),
  z.string().trim().min(1).optional(),
);

const positiveUsdcAmount = optionalValue.refine(
  (value) => value === undefined ||
    (/^\d+(\.\d{1,7})?$/.test(value) && Number.isFinite(Number(value)) && Number(value) > 0),
  "Use a positive USDC amount with up to seven decimal places",
);

const schema = z.object({
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  STELLAR_NETWORK: z.literal("testnet").default("testnet"),
  MONGODB_URI: optionalValue.refine(
    (value) => value === undefined || /^mongodb(\+srv)?:\/\/[^/\s]/.test(value),
    "Use a MongoDB connection URI",
  ),
  HORIZON_URL: optionalValue.refine(
    (value) => value === undefined || z.url({ protocol: /^https?$/ }).safeParse(value).success,
    "Use an HTTP or HTTPS URL",
  ),
  FYSTACK_API_KEY: optionalValue,
  FYSTACK_API_SECRET: optionalValue,
  FYSTACK_WORKSPACE_ID: optionalValue,
  FYSTACK_WALLET_ID: optionalValue,
  TRUSTLESS_WORK_API_KEY: optionalValue,
  GAIAN_API_KEY: optionalValue,
  REFLECTOR_CONTRACT_ID: optionalValue.refine(
    (value) => value === undefined || StrKey.isValidContract(value),
  ),
  REFLECTOR_USDC_CONTRACT_ID: optionalValue.refine(
    (value) => value === undefined || StrKey.isValidContract(value),
  ),
  MAX_PAYMENT_USDC: positiveUsdcAmount,
  DAILY_CAP_USDC: positiveUsdcAmount,
  APPROVAL_THRESHOLD_USDC: positiveUsdcAmount,
  SIMULATE_GAIAN: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
});

export function loadConfig() {
  const { error } = process.env.VERCEL ? {} : dotenv({
    path: fileURLToPath(new URL("../../../.env", import.meta.url)),
    quiet: true,
  });
  if (error && (error as NodeJS.ErrnoException).code !== "ENOENT") {
    throw new Error("Could not read the workspace .env file");
  }

  const result = schema.safeParse({
    ...process.env,
    API_PORT: process.env.API_PORT?.trim() || undefined,
  });
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
    throw new Error(`Invalid environment variables: ${fields.join(", ")}. See .env.example.`);
  }
  return result.data;
}
