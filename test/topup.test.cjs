const test = require("node:test");
const assert = require("node:assert");
const { planTopup, topupTarget } = require("../src/lib/topup.cjs");
const { planTick, RENT_PER_MARKET, SOL_RESERVE } = require("../src/lib/roller.cjs");

test("topupTarget: reserve + rent per rung per asset + buffer", () => {
  assert.strictEqual(topupTarget({ assetsNeeding: 0, rent: 0.036, reserve: 0.01 }), 0);
  assert.strictEqual(topupTarget({ assetsNeeding: 2, rungsPerAsset: 1, rent: 0.036, reserve: 0.01 }), 0.086);
});
test("planTopup: nothing when the builder already has enough", () => {
  assert.deepStrictEqual(planTopup({ need: 0.05, have: 0.06, donors: [{ label: "t", sol: 1, floor: 0.05 }] }), []);
});
test("planTopup: largest spare first, never below a donor's floor, covers the shortfall", () => {
  const out = planTopup({ need: 0.086, have: 0.0119, donors: [{ label: "trader", sol: 0.19, floor: 0.06 }, { label: "b1", sol: 0.05, floor: 0.0 }] });
  assert.strictEqual(out[0].label, "trader");
  const total = out.reduce((s, t) => s + t.sol, 0);
  assert.ok(total >= 0.086 - 0.0119 - 1e-9);
  assert.ok(out[0].sol <= 0.19 - 0.06);
});
test("planTopup: splits across donors when one is not enough, and returns what exists when all are short", () => {
  const out = planTopup({ need: 0.3, have: 0, donors: [{ label: "a", sol: 0.11, floor: 0.01 }, { label: "b", sol: 0.08, floor: 0.01 }, { label: "c", sol: 0.005, floor: 0.01 }] });
  assert.deepStrictEqual(out.map((t) => t.label), ["a", "b"]);
  for (const t of out) assert.ok(Number.isInteger(t.lamports) && t.lamports > 0);
});
test("after a 1-rung-per-asset top-up the roller creates one ATM rung for SOL and BTC", () => {
  const cfg = { assets: ["SOL", "BTC"], maxRungs: 2, deposit: 100 };
  const now = 1796050000;
  const before = planTick({ now, markets: [], balances: { sol: 0.0119, usdc: 179006 }, cfg });
  assert.strictEqual(before.create.length, 0);
  assert.strictEqual(before.skipped.filter((s) => s.reason === "low-balance").length, 2);
  const need = topupTarget({ assetsNeeding: 2, rent: RENT_PER_MARKET, reserve: SOL_RESERVE });
  const after = planTick({ now, markets: [], balances: { sol: need, usdc: 179006 }, cfg });
  assert.deepStrictEqual(after.create.map((c) => [c.asset, c.probs]), [["SOL", [0.5]], ["BTC", [0.5]]]);
});
