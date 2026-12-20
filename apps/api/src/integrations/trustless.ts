import { z } from "zod";

const testnetUrl = "https://dev.api.trustlesswork.com";
export const testnetUsdcIssuer = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const unsignedResponse = z.object({ unsignedTransaction: z.string().min(1) });

export class TrustlessWorkError extends Error {
  constructor(readonly status: number) {
    super(`Trustless Work testnet returned HTTP ${status}`);
  }
}

export function createTrustlessWork(apiKey: string) {
  async function post(path: string, body: object, method = "POST") {
    const response = await fetch(new URL(path, testnetUrl), {
      method,
      headers: { "Content-Type": "application/json", "x-api-key": apiKey },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new TrustlessWorkError(response.status);
    return response.json() as Promise<unknown>;
  }

  return {
    async sync(txHash: string) {
      const result = await post("/indexer/update-from-txhash", { txHash }, "PUT");
      z.object({ status: z.literal("SUCCESS") }).parse(result);
    },
    async prepareAction(contractId: string, signer: string, index: number, amount: number,
      action: "fund" | "submit" | "approve" | "release", evidence: string) {
      const milestoneIndex = String(index);
      const requests = {
        fund: ["fund-escrow", { signer, amount }],
        submit: ["change-milestone-status", { serviceProvider: signer, milestoneIndex, newStatus: "completed", newEvidence: evidence }],
        approve: ["approve-milestone", { approver: signer, milestoneIndex }],
        release: ["release-milestone-funds", { releaseSigner: signer, milestoneIndex }],
      } as const;
      const [path, fields] = requests[action];
      const result = await post("/escrow/multi-release/" + path, { contractId, ...fields });
      return unsignedResponse.parse(result).unsignedTransaction;
    },
    async prepareDeployment(input: {
      signer: string;
      receiver: string;
      releaseSigner?: string;
      engagementId: string;
      title: string;
      milestones: { description: string; amount: number }[];
    }) {
      const { receiver, releaseSigner, ...escrow } = input;
      const { signer } = escrow;
      const result = await post("/deployer/multi-release", {
        ...escrow,
        description: "Arch402 milestone escrow",
        platformFee: 0,
        roles: {
          approver: signer,
          serviceProvider: receiver,
          platformAddress: signer,
          releaseSigner: releaseSigner ?? signer,
          disputeResolver: signer,
        },
        milestones: escrow.milestones.map((milestone) => ({ ...milestone, receiver })),
        trustline: {
          address: testnetUsdcIssuer,
          symbol: "USDC",
        },
      });
      return unsignedResponse.parse(result).unsignedTransaction;
    },
  };
}
