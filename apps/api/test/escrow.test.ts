import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import express from "express";
import { deploymentKey, escrowRouter, receiptContract } from "../src/routes/escrow.js";
import { nextStep } from "../src/services/escrowActions.js";

test("fund once and release each approved milestone independently", () => {
  const steps = ["Wallet", "Contract"].map(description => ({
    description, amount: 10000000n, receiver: "recipient", status: "pending", evidence: "",
    flags: { approved: false, released: false, resolved: false, disputed: false },
  }));
  assert.deepEqual(nextStep(steps, 0n), { index: 0, action: "fund", amount: 20000000n });
  assert.throws(() => nextStep(steps, 1n), /partial funding/);
  for (const [index, step] of steps.entries()) {
    const balance = BigInt(2 - index) * step.amount;
    assert.deepEqual(nextStep(steps, balance), { index, action: "submit", amount: step.amount });
    step.status = "completed";
    assert.equal(nextStep(steps, balance).action, "approve");
    step.flags.approved = true;
    assert.equal(nextStep(steps, balance).action, "release");
    step.flags.released = true;
  }
  assert.throws(() => nextStep(steps, 0n), /All milestones have been released/);
});

test("duplicate deployment detection normalizes equivalent USDC amounts", () => {
  const input = { signer: "payer", receiver: "recipient", title: "Artwork",
    milestones: [{ description: "Draft", amount: "1" }, { description: "Final", amount: "4" }] };
  const key = deploymentKey(input);
  input.milestones[0].amount = "01.0000000";
  assert.equal(deploymentKey(input), key);
  assert.notEqual(deploymentKey({ ...input, receiver: "other" }), key);
  assert.equal(deploymentKey({ ...input, releaseSigner: input.signer }), key);
  assert.notEqual(deploymentKey({ ...input, releaseSigner: "releaser" }), key);
  input.milestones[0].amount = "1.0000001";
  assert.notEqual(deploymentKey(input), key);
});

test("extracts a contract ID from direct and multi-release receipts", () => {
  const id = "CD5752QCDFQEC7K5YG6KE4IBAHH6PW7UQODCXKFSK3RAFPFRGCX34QOA";
  assert.equal(receiptContract([id, {}]), id);
  assert.equal(receiptContract(id), id);
  assert.equal(receiptContract(["invalid", {}]), undefined);
  assert.equal(receiptContract(undefined), undefined);
});

test("escrow returns JSON errors without contacting external services", async (t) => {
  const app = express();
  app.use("/escrow", escrowRouter());
  const server = app.listen(0, "127.0.0.1");
  t.after(() => { server.close(); });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const cases = [
    ["deploy", "{", 400],
    ["deploy", JSON.stringify({ title: "x".repeat(41000) }), 413],
    ["deploy", "{}", 503],
    ["trustline", "{}", 400],
    ["submit", "{}", 400],
    ["status/invalid", undefined, 400],
  ] as const;
  for (const [path, body, status] of cases) {
    const response = await fetch(`http://127.0.0.1:${address.port}/escrow/${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json" },
      body,
    });
    assert.equal(response.status, status, path);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.match((await response.json()).error, /.+/);
  }
});
