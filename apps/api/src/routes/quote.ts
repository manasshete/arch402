import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import express from "express";
import { z } from "zod";
import type { createReflector } from "../integrations/reflector.js";

const quotesDirectory = new URL("../../../../.arch402/quotes/", import.meta.url);
const requestSchema = z.object({
  currency: z.enum(["EUR", "USDC"]),
  amount: z.union([z.string(), z.number()])
    .transform(String)
    .pipe(z.string().regex(/^\d{1,9}(\.\d{1,7})?$/))
    .refine((amount) => Number(amount) > 0),
}).strict().refine(({ currency, amount }) =>
  currency !== "EUR" || (amount.split(".")[1]?.length ?? 0) <= 2,
);

function toUnits(amount: string, decimals: number) {
  const [whole, fraction = ""] = amount.split(".");
  return BigInt(whole + fraction.padEnd(decimals, "0"));
}

function toDecimal(units: bigint, decimals: number) {
  const digits = units.toString().padStart(decimals + 1, "0");
  return digits.slice(0, -decimals) + "." + digits.slice(-decimals);
}

export function quoteRouter(reflector: ReturnType<typeof createReflector>) {
  const router = express.Router();
  router.post("/", express.json({ limit: "2kb" }), async (request, response) => {
    response.set("Cache-Control", "no-store");
    const input = requestSchema.safeParse(request.body);
    if (!input.success) {
      response.status(400).json({
        error: "Use a positive amount and currency EUR or USDC, with up to 2 or 7 decimal places respectively.",
      });
      return;
    }

    const rate = await reflector.getRate().catch(() => null);
    if (!rate) {
      response.status(503).json({ error: "A fresh Reflector EUR/USDC rate is unavailable." });
      return;
    }

    const { numerator, denominator } = rate;
    const numeratorWithUnits = numerator * 100n;
    const denominatorWithUnits = denominator * 10_000_000n;
    const { amount, currency } = input.data;
    let eurCents: bigint;
    let usdcUnits: bigint;
    if (currency === "EUR") {
      eurCents = toUnits(amount, 2);
      // Round USDC funding up so it covers the specified EUR amount.
      usdcUnits = (eurCents * denominatorWithUnits + numeratorWithUnits - 1n) /
        numeratorWithUnits;
    } else {
      usdcUnits = toUnits(amount, 7);
      eurCents = usdcUnits * numeratorWithUnits / denominatorWithUnits;
    }
    if (eurCents === 0n || usdcUnits > 9_223_372_036_854_775_807n) {
      response.status(422).json({ error: "The converted amount is outside the supported range." });
      return;
    }

    const quote = {
      quoteId: randomUUID(),
      currency,
      eurAmount: toDecimal(eurCents, 2),
      usdcAmount: toDecimal(usdcUnits, 7),
      rate: toDecimal(numerator * 10_000_000_000n / denominator, 10),
      rateUnit: "EUR_PER_USDC",
      source: "Reflector",
      network: "testnet",
      observedAt: new Date(rate.observedAt).toISOString(),
      expiresAt: new Date(Math.min(Date.now() + 120_000, rate.validUntil)).toISOString(),
    };
    try {
      await mkdir(quotesDirectory, { recursive: true });
      await writeFile(new URL(`${quote.quoteId}.json`, quotesDirectory), JSON.stringify({
        ...quote,
        exactRate: { numerator: numerator.toString(), denominator: denominator.toString() },
      }), { flag: "wx" });
    } catch {
      console.error("Could not persist a quote");
      response.status(503).json({ error: "Quote storage is unavailable." });
      return;
    }
    response.status(201).json(quote);
  });

  const handleError: express.ErrorRequestHandler = (error, _request, response, next) => {
    if (error.type === "entity.parse.failed" || error.type === "entity.too.large") {
      response.status(error.status).json({ error: "Send a valid JSON quote request within 2 KB." });
      return;
    }
    next(error);
  };
  router.use(handleError);
  return router;
}
