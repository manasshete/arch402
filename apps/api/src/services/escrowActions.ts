import { Address, Asset, Contract, Networks, Transaction, TransactionBuilder, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { z } from "zod";
import { testnetUsdcIssuer, type createTrustlessWork } from "../integrations/trustless.js";

export const actionInput = z.object({
  signer: z.string(),
  deploymentHash: z.string().regex(/^[a-f0-9]{64}$/),
  evidence: z.string().trim().max(256).default(""),
}).strict();

export class ActionError extends Error {}
const stateSchema = z.object({
  title: z.string(),
  roles: z.object({ approver: z.string(), release_signer: z.string(), service_provider: z.string() }),
  trustline: z.object({ address: z.literal(new Asset("USDC", testnetUsdcIssuer).contractId(Networks.TESTNET)) }),
  milestones: z.array(z.object({
    amount: z.bigint().positive(), description: z.string(), receiver: z.string(),
    status: z.string(), evidence: z.string(),
    flags: z.object({ approved: z.boolean(), released: z.boolean(), disputed: z.boolean(), resolved: z.boolean() }),
  })).min(1).max(5),
});

export function nextStep(steps: z.infer<typeof stateSchema>["milestones"], balance: bigint) {
  const index = steps.findIndex(m => !m.flags.released);
  if (index < 0) throw new ActionError("All milestones have been released.");
  const remaining = steps.reduce((sum, m) => m.flags.released ? sum : sum + m.amount, 0n);
  const m = steps[index];
  if (steps.some(item => item.flags.disputed || item.flags.resolved)) throw new ActionError("Disputed escrows require manual review.");
  if (balance < remaining && (balance !== 0n || steps.some(item => item.flags.released))) {
    throw new ActionError("Unexpected partial funding. Check the contract balance before proceeding.");
  }
  const action = balance === 0n ? "fund" : m.flags.approved ? "release" : m.status === "completed" ? "approve" : "submit";
  return { index, action, amount: action === "fund" ? remaining : m.amount } as const;
}

export async function prepareStep(server: rpc.Server, provider: ReturnType<typeof createTrustlessWork>,
  { signer, deploymentHash, evidence }: z.infer<typeof actionInput>) {
  const receipt = await server.getTransaction(deploymentHash);
  if (receipt.status !== "SUCCESS" || !receipt.returnValue) throw new ActionError("Enter a confirmed deployment transaction hash.");
  const [id] = z.array(z.unknown()).parse(scValToNative(receipt.returnValue));
  const escrow = new Contract(z.string().parse(id));
  const instance = (await server.getLedgerEntries(escrow.getFootprint())).entries[0]?.val.contractData().val().instance();
  if (instance?.executable().wasmHash().toString("hex") !== "5618791548edfc44074e4b79e5d1b29f5712ff98eead12d22fb4d7f04d4edbf2") {
    throw new ActionError("Unsupported escrow contract version.");
  }
  const account = await server.getAccount(signer);
  const read = async (op: xdr.Operation) => {
    const tx = new TransactionBuilder(account, { fee: "100", networkPassphrase: Networks.TESTNET })
      .addOperation(op).setTimeout(90).build();
    const result = await server.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(result) || !result.result) throw new ActionError("Could not read the contract state.");
    return result.result.retval;
  };
  const raw = await read(escrow.call("get_escrow"));
  const state = stateSchema.parse(scValToNative(raw));
  const usdc = new Contract(state.trustline.address);
  const balance = z.bigint().parse(scValToNative(await read(usdc.call("balance", escrow.address().toScVal()))));
  const { action, index, amount } = nextStep(state.milestones, balance);
  const role = action === "submit" ? state.roles.service_provider : action === "release" ? state.roles.release_signer : state.roles.approver;
  if (signer !== role) throw new ActionError("Connect the " + action + " role wallet: " + role);
  if (action === "submit" && !evidence) throw new ActionError("Enter evidence for milestone " + (index + 1) + ".");
  const units = Number(amount) / 1e7;
  const unsigned = await provider.prepareAction(escrow.contractId(), signer, index, units, action, evidence);
  const tx = TransactionBuilder.fromXDR(unsigned, Networks.TESTNET);
  if (!(tx instanceof Transaction) || tx.source !== signer || tx.operations.length !== 1) throw new ActionError("Unexpected transaction source.");
  const op = tx.operations[0];
  if (op.type !== "invokeHostFunction" || (op.source && op.source !== signer)) throw new ActionError("Unexpected operation.");
  const call = op.func.invokeContract();
  const methods = { fund: "fund_escrow", submit: "change_milestone_status", approve: "approve_milestone", release: "release_milestone_funds" };
  const args = call.args().map((x): unknown => scValToNative(x));
  const matches = {
    fund: () => args.length === 3 && args[0] === signer && call.args()[1].toXDR().equals(raw.toXDR()) && args[2] === amount,
    submit: () => args.length === 2 && args[1] === signer && z.tuple([z.object({ index: z.literal(index), evidence: z.literal(evidence), status: z.literal("completed") })]).safeParse(args[0]).success,
    approve: () => args.length === 2 && args[0] === index && args[1] === signer,
    // Fee account verified against both USDC transfer events in ledgers 6349369 and 6349393.
    release: () => args.length === 3 && args[0] === signer &&
      args[1] === "GA6KH5VWPCHBOEF63X57SPX6T4H366YFFKKGCVDBTXT2N7JVL6PJCK7G" && args[2] === index,
  };
  if (Address.fromScAddress(call.contractAddress()).toString() !== id || call.functionName().toString() !== methods[action] || !matches[action]()) {
    throw new ActionError("Provider returned mismatched contract terms.");
  }
  const m = state.milestones[index];
  return { tx, details: { contractId: escrow.contractId(), action, amount: units, milestone: index + 1,
    description: m.description, receiver: m.receiver, balance: Number(balance) / 1e7,
    evidence: action === "submit" ? evidence : m.evidence } };
}
