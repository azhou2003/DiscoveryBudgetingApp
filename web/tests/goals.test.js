import test from "node:test";
import assert from "node:assert/strict";
import {
  addItem,
  calculate,
  copyYear,
  create,
  removeItem,
} from "../lib/plan.js";
import { goalAmounts } from "../lib/actuals.js";
import { deadlineDate, goalProgress, monthlyGoal } from "../lib/goals.js";
import { encode, decode } from "../lib/backup.js";

const savingsGoal = {
  name: "Emergency fund",
  category: "Savings",
  target: 900,
  deadline: "",
};

test("monthly goal cards show cumulative progress, cent shortfalls and stop at the deadline", () => {
  const g = { deadline: "2026-03-01", target: 100 };
  const amounts = [33.33, 33.33, 33.33, 200, ...Array(8).fill(0)];
  assert.equal(monthlyGoal(g, 2026, amounts, 1).total, 66.66);
  assert.equal(monthlyGoal(g, 2026, amounts, 2).short, 0.01);
  assert.equal(monthlyGoal(g, 2026, amounts, 3).total, 99.99);
  assert.equal(monthlyGoal(g, 2026, amounts, 3).completed, false);
  amounts[2] = 33.34;
  assert.equal(monthlyGoal(g, 2026, amounts, 2).reached, 2);
  assert.equal(
    monthlyGoal({ ...g, deadline: "" }, 2026, amounts, 3).total,
    200,
  );
});

test("subcategory goals isolate actuals including zero, inherit blanks and resume after restoration", () => {
  const p = create(2026);
  p.goals.push(savingsGoal);
  const index = p.cats.findIndex((c) => c.name === "Savings");
  const [item, other] = p.cats[index].items;
  item.base.amount = 150;
  item.actuals = { 0: 0, 1: 350 };
  other.actuals = { 0: 1000 };
  const g = { ...p.goals[0], subcategory: item.name, target: 200 };
  p.goals.push(g);
  const values = goalAmounts(p, calculate(p), g);
  assert.deepEqual(values.slice(0, 3), [0, 350, 150]);
  assert.equal(goalProgress(g, p.year, values).hits, 1);
  assert.equal(
    goalProgress({ ...g, deadline: "2026-04-01" }, p.year, values).reached,
    1,
  );
  assert.ok(goalAmounts(p, calculate(p), p.goals[0])[0] >= 1000);
  p.cats[index] = removeItem(p.cats[index], 0);
  const restored = decode(encode({ 2026: p }))[2026];
  const linked = restored.goals[1];
  assert.deepEqual(linked, g);
  assert.equal(goalAmounts(restored, calculate(restored), linked), null);
  restored.cats[index] = addItem(
    restored.cats[index],
    restored.cats[index].removed[0],
  );
  assert.deepEqual(goalAmounts(restored, calculate(restored), linked), values);
});

test("actuals override plans and later contributions cannot erase a missed deadline", () => {
  const p = create(2026);
  const g = { ...savingsGoal, deadline: "2026-02-12", target: 1000 };
  const savings = p.cats.find((c) => c.name === g.category);
  savings.items[0].base.amount = 750;
  for (const item of savings.items) item.actuals = { 0: 0 };
  const values = goalAmounts(p, calculate(p), g);
  const missed = goalProgress(g, p.year, values);
  assert.equal(missed.actual, 750);
  assert.equal(missed.gap, 250);
  assert.equal(missed.reached, undefined);
  g.deadline = "2026-06";
  assert.equal(goalProgress(g, p.year, values).reached, 2);
});

test("monthly shortfalls survive offsetting contributions", () => {
  const values = Array(12).fill(100);
  values[0] = 0;
  values[1] = 200;
  assert.deepEqual(goalProgress({ target: 100, deadline: "" }, 2026, values), {
    hits: 11,
    gap: 100,
    actual: 1200,
    target: 1200,
  });
});

test("future deadlines measure progress against the year-end pace", () => {
  const g = { target: 2400, deadline: "2027-12-31" };
  const result = goalProgress(g, 2026, Array(12).fill(90));
  assert.equal(result.gap, 120);
  assert.equal(result.actual, 1080);
  assert.equal(goalProgress(g, 2028, []), null);
});

test("backups accept real calendar dates and old months, and expired goals stay behind", () => {
  const p = create(2028);
  p.goals.push(
    savingsGoal,
    ...["2028-02-29", "2029-04"].map((deadline) => ({
      ...savingsGoal,
      deadline,
    })),
  );
  const csv = encode({ 2028: p });
  assert.deepEqual(decode(csv)[2028].goals, p.goals);
  assert.throws(() => decode(csv.replace("2028-02-29", "2028-02-30")));
  assert.equal(deadlineDate("2028-02"), "2028-02-29");
  assert.deepEqual(
    copyYear(p, 2029).goals.map((g) => g.deadline),
    ["", "2029-04"],
  );
});
