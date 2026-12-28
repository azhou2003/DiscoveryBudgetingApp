import test from "node:test";
import assert from "node:assert/strict";
import { create, calculate } from "../lib/plan.js";
import { analyze } from "../lib/actuals.js";
import { yearWraps } from "../lib/wraps.js";

function review(p, savings = false) {
  return yearWraps(analyze(p, calculate(p), savings), p.year, savings);
}

test("standout purchases, quiet months and entertainment peaks use the right month", () => {
  const p = create(2026);
  const housing = p.cats.find((c) => c.name === "Housing");
  housing.base.amount = 1000;
  housing.actuals = { 2: 350 };
  p.cats.find((c) => c.name === "Entertainment").actuals = { 4: 450 };
  p.spends = [
    { month: 9, name: "Pottery wheel", amount: 510.75 },
    { month: 10, name: "Clay", amount: 30 },
  ];
  const cards = review(p);
  assert.equal(cards.length, 3);
  assert.deepEqual(review(p), cards);
  const surprise = cards.find((s) => s.kind === "surprise");
  assert.equal(surprise.month, 9);
  assert.equal(surprise.value, "$510.75");
  assert.match(surprise.detail, /Pottery wheel/);
  assert.equal(cards.find((s) => s.kind === "quiet").month, 2);
  assert.equal(cards.find((s) => s.icon === "tickets").month, 4);
});

test("empty years and flat budgets never invent a unique peak", () => {
  const p = create(2028);
  assert.deepEqual(review(p), []);
  p.cats[0].base.amount = 305;
  const cards = review(p);
  assert.equal(new Set(cards.map((c) => c.kind)).size, 3);
  assert.equal(cards.find((c) => c.kind === "daily").value, "$10");
  assert.ok(
    !cards.some((c) => ["quiet", "category", "surprise"].includes(c.kind)),
  );
});

test("savings wraps use contributions, independently of purchases", () => {
  const p = create(2026);
  p.spends = [{ month: 3, name: "Piano", amount: 2500 }];
  p.cats[5].base.amount = 400;
  p.cats[5].actuals = { 2: 650 };
  const cards = review(p, true);
  assert.equal(cards.length, 3);
  assert.ok(!cards.some((c) => c.kind === "surprise"));
  assert.equal(cards.find((c) => c.kind === "beat").value, "$250");
  assert.equal(cards.find((c) => c.kind === "milestone").month, 11);
});
