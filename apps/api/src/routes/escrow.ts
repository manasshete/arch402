import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { Address } from "@stellar/stellar-sdk";
import { ActionError, actionInput, prepareStep } from "../services/escrowActions.js";
import { Asset, BASE_FEE, Keypair, Networks, Operation, StrKey, Transaction, TransactionBuilder, rpc, scValToNative } from "@stellar/stellar-sdk";
import express from "express";
import { z } from "zod";
import { createTrustlessWork, testnetUsdcIssuer, TrustlessWorkError } from "../integrations/trustless.js";
import { deleteRecord, readRecord, writeRecord } from "../services/records.js";

const address = z.string().refine(StrKey.isValidEd25519PublicKey);
const deployment = z.object({
  signer: address,
  receiver: address,
  releaseSigner: address.optional(),
  title: z.string().trim().min(1).max(64),
  milestones: z.array(z.object({
    description: z.string().trim().min(1).max(120),
    amount: z.string().regex(/^\d{1,6}(\.\d{1,7})?$/).refine((value) => Number(value) > 0),
  })).min(2).max(5),
}).strict();
const envelope = z.string().min(1).max(32768);
const submission = z.object({ transactionId: z.union([
  z.uuid(), z.string().max(768).regex(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/),
]), signedXdr: envelope }).strict();
const previewSchema = z.object({
  hash: z.string().regex(/^[a-f0-9]{64}$/), signer: address, expiresAt: z.number(),
  key: z.string().optional(),
});
type Prepared = z.infer<typeof previewSchema>;

export function deploymentKey(input: z.infer<typeof deployment>) {
  const terms = [input.signer, input.receiver, input.title,
    input.milestones.map(({ description, amount }) => [description, Number(amount)])];
  if (input.releaseSigner && input.releaseSigner !== input.signer) terms.push(input.releaseSigner);
  return createHash("sha256").update(JSON.stringify(terms)).digest("hex");
}

async function existingHash(key: string) {
  const hash = await readRecord("deployments/" + key);
  if (hash !== undefined && !/^[0-9a-f]{64}$/.test(hash)) throw new Error("Incomplete transaction record");
  return hash;
}

export function receiptContract(value: unknown) {
  const id = Array.isArray(value) ? value[0] : value;
  return typeof id === "string" && StrKey.isValidContract(id) ? id : undefined;
}

// Pin the testnet factory and code used by the confirmed deployment in ledger 6348557.
function validateDeployment(tx: Transaction, input: z.infer<typeof deployment>, id: string) {
  const op = tx.operations[0];
  if (op?.type !== "invokeHostFunction" || (op.source && op.source !== input.signer)) {
    throw new Error("Unexpected operation");
  }
  const call = op.func.invokeContract();
  const args = call.args();
  if (Address.fromScAddress(call.contractAddress()).toString() !== "CAZZOSFFNQQSDOLPPGN5BDITMNSLZITXW4S7V5ISM5EAB2THBD7F2AHR" ||
      call.functionName().toString() !== "tw_new_multi_release_escrow" || args.length !== 6 ||
      scValToNative(args[0]) !== input.signer ||
      args[1].bytes().toString("hex") !== "5618791548edfc44074e4b79e5d1b29f5712ff98eead12d22fb4d7f04d4edbf2" ||
      scValToNative(args[3]) !== "initialize_escrow" || args[5].vec()?.length !== 0) {
    throw new Error("Unexpected deployment target");
  }
  const signer = z.literal(input.signer);
  const [escrow] = z.tuple([z.object({
    title: z.literal(input.title),
    engagement_id: z.literal(id),
    platform_fee: z.literal(0),
    roles: z.object({
      approver: signer, dispute_resolver: signer, platform: signer,
      release_signer: z.literal(input.releaseSigner ?? input.signer), service_provider: z.literal(input.receiver),
    }).strict(),
    trustline: z.object({ address: z.literal(new Asset("USDC", testnetUsdcIssuer).contractId(Networks.TESTNET)) }),
    milestones: z.array(z.object({
      description: z.string(), receiver: z.literal(input.receiver), amount: z.bigint(),
      status: z.literal("pending"), flags: z.record(z.string(), z.literal(false)),
    })).length(input.milestones.length),
  })]).parse(scValToNative(args[4]));
  input.milestones.forEach(({ description, amount }, index) => {
    const [whole, fraction = ""] = amount.split(".");
    const actual = escrow.milestones[index];
    if (actual.description !== description || actual.amount !== BigInt(whole + fraction.padEnd(7, "0"))) {
      throw new Error("Milestone mismatch");
    }
  });
}

function parseTransaction(xdr: string) {
  const transaction = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
  if (!(transaction instanceof Transaction)) throw new Error("Expected a Stellar transaction envelope");
  return transaction;
}

export function escrowRouter(apiKey?: string) {
  const router = express.Router();
  const trustless = apiKey ? createTrustlessWork(apiKey) : undefined;
  const stellar = new rpc.Server("https://soroban-testnet.stellar.org", { timeout: 12_000 });
  const prepared = new Map<string, Prepared>();
  const secret = process.env.ESCROW_PREVIEW_SECRET;
  if (process.env.VERCEL && !secret) throw new Error("Missing escrow preview signing secret");
  const authenticate = (payload: string) => createHmac("sha256", secret!).update(payload).digest();

  function readPreview(id: string) {
    if (!secret) return prepared.get(id);
    const [payload, signature] = id.split(".");
    if (!signature || !timingSafeEqual(authenticate(payload), Buffer.from(signature, "base64url"))) return undefined;
    try {
      return previewSchema.parse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
    } catch {
      return undefined;
    }
  }
  router.use((_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });
  router.use(express.json({ limit: "40kb" }));
  const handleBodyError: express.ErrorRequestHandler = (error, _request, response, next) => {
    if (error.type === "entity.parse.failed" || error.type === "entity.too.large") {
      response.status(error.status).json({ error: "Send a valid JSON escrow request within 40 KB." });
      return;
    }
    next(error);
  };
  router.use(handleBodyError);

  function rememberTransaction(transactionId: string, transaction: Transaction, signer: string, key?: string) {
    const now = Date.now();
    for (const [id, item] of prepared) if (now > item.expiresAt) prepared.delete(id);
    if (prepared.size >= 100) throw new Error("Too many previews are open");
    const expiresAt = Number(transaction.timeBounds?.maxTime) * 1000;
    if (transaction.source !== signer || transaction.signatures.length !== 0 ||
        transaction.operations.length !== 1 ||
        !Number.isSafeInteger(expiresAt) || expiresAt <= now) {
      throw new Error("Unexpected unsigned transaction");
    }
    const item = { hash: transaction.hash().toString("hex"), signer, expiresAt, key };
    if (secret) {
      const payload = Buffer.from(JSON.stringify(item)).toString("base64url");
      transactionId = payload + "." + authenticate(payload).toString("base64url");
    } else {
      prepared.set(transactionId, item);
    }
    return {
      transactionId,
      unsignedXdr: transaction.toXDR(),
      txHash: transaction.hash().toString("hex"),
      feeStroops: transaction.fee,
      network: "testnet",
      expiresAt: new Date(expiresAt).toISOString(),
    };
  }

  router.post("/trustline", async (request, response) => {
    const input = z.object({ signer: address }).strict().safeParse(request.body);
    if (!input.success) {
      response.status(400).json({ error: "Enter a valid Stellar account." });
      return;
    }
    const { signer } = input.data;
    try {
      const account = await stellar.getAccount(signer);
      const transaction = new TransactionBuilder(account, {
        fee: BASE_FEE,
        networkPassphrase: Networks.TESTNET,
      }).addOperation(Operation.changeTrust({
        asset: new Asset("USDC", testnetUsdcIssuer),
      })).setTimeout(120).build();
      response.json(rememberTransaction(randomUUID(), transaction, signer));
    } catch {
      response.status(502).json({ error: "Could not prepare the USDC trustline. Confirm the wallet is funded on Stellar testnet." });
    }
  });

  router.post("/next", async (request, response) => {
    const input = actionInput.safeParse(request.body);
    if (!input.success || !address.safeParse(input.data.signer).success) {
      response.status(400).json({ error: "Enter a deployment hash, signer and evidence up to 256 characters." });
      return;
    }
    if (!trustless) {
      response.status(503).json({ error: "Trustless Work is not configured." });
      return;
    }
    try {
      const { tx, details } = await prepareStep(stellar, trustless, input.data);
      const key = details.action === "fund" ? "fund-" + details.contractId : undefined;
      response.json({ ...rememberTransaction(randomUUID(), tx, input.data.signer, key), details });
    } catch (error) {
      response.status(error instanceof ActionError ? 409 : 502).json({
        error: error instanceof ActionError ? error.message : error instanceof TrustlessWorkError
          ? "Trustless Work rejected this step. Check the last transaction receipt and indexer sync."
          : "Could not verify the testnet escrow. Check the deployment hash.",
      });
    }
  });

  const syncing = new Map<string, Promise<void>>();
  async function syncReceipt(hash: string, ledger: number) {
    if (!trustless) return;
    const file = "receipts/" + hash + ".json";
    const record = await readRecord(file);
    if (!record || JSON.parse(record).indexed) return;
    await trustless.sync(hash);
    await writeRecord(file, JSON.stringify({ ...JSON.parse(record), ledger, indexed: true }), true);
  }
  router.get("/status/:hash", async (request, response) => {
    const hash = z.string().regex(/^[0-9a-f]{64}$/).safeParse(request.params.hash);
    if (!hash.success) {
      response.status(400).json({ error: "Enter a valid Stellar transaction hash." });
      return;
    }
    try {
      const tx = await stellar.getTransaction(hash.data);
      if (tx.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
        response.json({ status: tx.status });
        return;
      }
      const contractId: unknown = tx.returnValue ? scValToNative(tx.returnValue) : undefined;
      const job = syncing.get(hash.data) ?? syncReceipt(hash.data, tx.ledger)
        .finally(() => syncing.delete(hash.data));
      syncing.set(hash.data, job);
      const syncPending = await job.then(() => false, () => true);
      response.json({
        syncPending,
        status: tx.status,
        ledger: tx.ledger,
        contractId: receiptContract(contractId),
      });
    } catch {
      response.status(503).json({ error: "Stellar testnet receipt lookup is unavailable." });
    }
  });

  router.post("/deploy", async (request, response) => {
    if (!trustless) {
      response.status(503).json({ error: "Trustless Work deployment is not configured on this server." });
      return;
    }
    const data = deployment.safeParse(request.body);
    if (!data.success) {
      response.status(400).json({ error: "Enter valid Stellar accounts and 2–5 positive USDC milestones." });
      return;
    }
    const now = Date.now();
    for (const [id, item] of prepared) if (now > item.expiresAt) prepared.delete(id);
    if (prepared.size >= 100) {
      response.status(429).json({ error: "Too many deployment previews are open." });
      return;
    }
    try {
      const key = deploymentKey(data.data);
      const previous = await existingHash(key);
      if (previous) {
        response.status(409).json({ txHash: previous, error: "These terms were already submitted. Verify the receipt. Use a distinct title for a separate escrow." });
        return;
      }
      const transactionId = randomUUID();
      const unsignedXdr = await trustless.prepareDeployment({
        ...data.data,
        engagementId: transactionId,
        milestones: data.data.milestones.map((milestone) => ({
          ...milestone,
          amount: Number(milestone.amount),
        })),
      });
      const transaction = parseTransaction(unsignedXdr);
      validateDeployment(transaction, data.data, transactionId);
      response.json(rememberTransaction(transactionId, transaction, data.data.signer, key));
    } catch (error) {
      if (!(error instanceof TrustlessWorkError)) {
        response.status(502).json({ error: "Could not obtain a verified testnet deployment from Trustless Work. No transaction was signed." });
        return;
      }
      const detail = ` (HTTP ${error.status})`;
      response.status(502).json({ error: `Could not prepare the Trustless Work deployment${detail}. Check each role wallet’s testnet USDC trustline.` });
    }
  });

  router.post("/submit", async (request, response) => {
    const input = submission.safeParse(request.body);
    const expected = input.success ? readPreview(input.data.transactionId) : undefined;
    if (!input.success || !expected) {
      response.status(400).json({ error: "No matching transaction preview exists." });
      return;
    }
    if (expected.expiresAt <= Date.now()) {
      response.status(410).json({ error: "The preview expired. Prepare a fresh transaction." });
      return;
    }
    let signed: Transaction;
    try {
      signed = parseTransaction(input.data.signedXdr);
      if (signed.hash().toString("hex") !== expected.hash ||
          !signed.signatures.some((sig) =>
            Keypair.fromPublicKey(expected.signer).verify(signed.hash(), sig.signature()),
          )) {
        throw new Error("Signature or transaction mismatch");
      }
    } catch {
      response.status(400).json({ error: "The signature must match this prepared testnet transaction." });
      return;
    }
    const result = {
      txHash: expected.hash,
      explorerUrl: `https://stellar.expert/explorer/testnet/tx/${expected.hash}`,
    };
    const operation = signed.operations[0];
    if (operation.type === "invokeHostFunction") {
      const path = "receipts/" + expected.hash + ".json";
      try {
        const call = operation.func.invokeContract();
        await writeRecord(path, JSON.stringify({
          hash: expected.hash, signer: expected.signer, at: new Date().toISOString(),
          contractId: Address.fromScAddress(call.contractAddress()).toString(),
          method: call.functionName().toString(), indexed: false,
        }));
      } catch {
        if (!await readRecord(path).catch(() => undefined)) {
          response.status(503).json({ error: "Cannot store the transaction record. Nothing was submitted." });
          return;
        }
      }
    }
    let reservation: string | undefined;
    if (expected.key) {
      const path = "deployments/" + expected.key;
      try {
        await writeRecord(path, expected.hash);
        reservation = path;
      } catch {
        const previous = await existingHash(expected.key).catch(() => undefined);
        if (!previous) {
          response.status(503).json({ error: "Cannot record the escrow transaction. Nothing was submitted." });
          return;
        }
        if (previous !== expected.hash) {
          response.status(409).json({ txHash: previous, error: "Matching escrow already submitted. Verify the existing transaction." });
          return;
        }
        // Only an identical transaction may be retried after an uncertain response.
      }
    }
    try {
      const sent = await stellar.sendTransaction(signed);
      if (sent.status === "ERROR") {
        if (reservation) await deleteRecord(reservation);
        response.status(422).json({ ...result, error: "Stellar testnet rejected the transaction." });
        return;
      }
      if (sent.status === "TRY_AGAIN_LATER") {
        response.status(503).json({ ...result, error: "Stellar testnet requested a retry of the same signed transaction." });
        return;
      }
      response.status(202).json({ ...result, status: "submitted" });
    } catch {
      response.status(503).json({ ...result, error: "Submission is unconfirmed. Check this transaction hash before retrying." });
    }
  });

  return router;
}
