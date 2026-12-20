import {
  Account,
  Contract,
  nativeToScVal,
  Networks,
  rpc,
  scValToNative,
  StrKey,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import { z } from "zod";

// Published in Reflector's testnet configuration. Both contracts use USD as base.
const forexContract = "CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W";
const exchangesContract = "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63";
const rpcServer = new rpc.Server("https://soroban-testnet.stellar.org", { timeout: 7_000 });
const readOnlySource = StrKey.encodeEd25519PublicKey(Buffer.alloc(32));
const maxAgeSeconds = 600;
const maxTimestampSkewSeconds = 300;

const observation = z.object({
  price: z.bigint().positive(),
  timestamp: z.bigint().positive().max(BigInt(Number.MAX_SAFE_INTEGER)),
});
const precision = z.number().int().min(0).max(38);
const usdBase = z.tuple([z.literal("Other"), z.literal("USD")]);

async function read(contract: Contract, method: string, ...args: xdr.ScVal[]): Promise<unknown> {
  // RPC executes the read against live testnet state. No signing or submission.
  const transaction = new TransactionBuilder(new Account(readOnlySource, "0"), {
    networkPassphrase: Networks.TESTNET,
    fee: "100",
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build();
  const result = await rpcServer.simulateTransaction(transaction);
  if (!rpc.Api.isSimulationSuccess(result) || !result.result) {
    throw new Error(`Reflector ${method} read failed`);
  }
  return scValToNative(result.result.retval);
}

function createFeed(address: string, symbol: "EUR" | "USDC") {
  const contract = new Contract(address);
  const asset = xdr.ScVal.scvVec(
    ["Other", symbol].map((part) => nativeToScVal(part, { type: "symbol" })),
  );
  let decimals: Promise<number> | undefined;
  return async () => {
    decimals ??= Promise.all([read(contract, "base"), read(contract, "decimals")])
      .then(([base, value]) => {
        usdBase.parse(base);
        return precision.parse(value);
      })
      .catch((error: unknown) => {
        decimals = undefined;
        throw error;
      });
    const [places, raw] = await Promise.all([decimals, read(contract, "lastprice", asset)]);
    const { price, timestamp } = observation.parse(raw);
    return { price, scale: 10n ** BigInt(places), timestamp: Number(timestamp) };
  };
}

export function createReflector(config: {
  REFLECTOR_CONTRACT_ID?: string;
  REFLECTOR_USDC_CONTRACT_ID?: string;
}) {
  const eur = createFeed(config.REFLECTOR_CONTRACT_ID ?? forexContract, "EUR");
  const usdc = createFeed(config.REFLECTOR_USDC_CONTRACT_ID ?? exchangesContract, "USDC");
  let validUntil = 0;

  return {
    status: () => Date.now() < validUntil ? "live" : "unverified",
    async getRate() {
      try {
        const [eurUsd, usdcUsd] = await Promise.all([eur(), usdc()]);
        const now = Math.floor(Date.now() / 1000);
        const oldest = Math.min(eurUsd.timestamp, usdcUsd.timestamp);
        const newest = Math.max(eurUsd.timestamp, usdcUsd.timestamp);
        if (now - oldest >= maxAgeSeconds ||
            newest > now + 30 ||
            newest - oldest > maxTimestampSkewSeconds) {
          throw new Error("Reflector observations are stale or misaligned");
        }
        validUntil = (oldest + maxAgeSeconds) * 1000;
        return {
          // USD/USDC divided by USD/EUR gives EUR per USDC.
          numerator: usdcUsd.price * eurUsd.scale,
          denominator: eurUsd.price * usdcUsd.scale,
          observedAt: oldest * 1000,
          validUntil,
        };
      } catch (error) {
        validUntil = 0;
        throw error;
      }
    },
  };
}
