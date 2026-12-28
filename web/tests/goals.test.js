import test from "node:test";
import assert from "node:assert/strict";
import {
  addItem,
  calculate,
  copyYear,
  create,
  removeItem,
} from "../lib/plan.js";
import { goalAmounts, trackedGoals } from "../lib/actuals.js";
import { goalPeriodLabel, goalProgress, monthlyGoal } from "../lib/goals.js";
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
    monthCount: 12,
    gap: 100,
    actual: 1200,
    target: 1200,
  });
});

test("recurring targets count only months from start to end, inclusive", () => {
  const g = {
    ...savingsGoal,
    target: 100,
    startMonth: "2026-03",
    endMonth: "2026-05",
  };
  const amounts = [1000, 1000, 150, 20, 100, 1000, ...Array(6).fill(0)];
  assert.equal(monthlyGoal(g, 2026, amounts, 1).notStarted, true);
  assert.equal(monthlyGoal(g, 2026, amounts, 2).total, 150);
  assert.equal(monthlyGoal(g, 2026, amounts, 4).total, 100);
  assert.equal(monthlyGoal(g, 2026, amounts, 5).ended, true);
  assert.deepEqual(goalProgress(g, 2026, amounts), {
    hits: 2,
    monthCount: 3,
    gap: 80,
    actual: 270,
    target: 300,
  });
});

test("deadline progress carries over saved budget amounts and counts only the goal period", () => {
  const p = create(2026);
  const savings = p.cats.find((c) => c.name === savingsGoal.category);
  const item = savings.items[0];
  item.base.amount = 50;
  item.actuals = { 9: 1000, 10: 0, 11: 75 };
  const goal = {
    ...savingsGoal,
    subcategory: item.name,
    startMonth: "2026-11",
    deadline: "2027-02",
    target: 150,
  };
  p.goals.push(goal);
  const firstYear = goalAmounts(p, calculate(p), goal);
  assert.equal(monthlyGoal(goal, 2026, firstYear, 9).notStarted, true);
  assert.equal(monthlyGoal(goal, 2026, firstYear, 10).needed, 37.5);
  assert.equal(goalProgress(goal, 2026, firstYear).actual, 75);

  const next = copyYear(p, 2027);
  assert.deepEqual(next.goals, []);
  const nextItem = next.cats.find((c) => c.name === savings.name).items[0];
  nextItem.actuals = { 1: 40, 2: 1000 };
  const [tracked] = trackedGoals(next, calculate(next), { 2026: p, 2027: next });
  const { owner, g, amounts, priorAmounts } = tracked;
  assert.equal(owner.year, 2026);
  assert.deepEqual(g, goal);
  assert.equal(monthlyGoal(g, 2027, amounts, 0, priorAmounts).total, 125);
  assert.equal(monthlyGoal(g, 2027, amounts, 1, priorAmounts).reached, 1);
  assert.equal(monthlyGoal(g, 2027, amounts, 2, priorAmounts).total, 165);
  assert.equal(goalProgress(g, 2027, amounts, priorAmounts).actual, 165);
  const later = copyYear(next, 2028);
  assert.deepEqual(
    trackedGoals(later, calculate(later), { 2026: p, 2027: next }),
    [],
  );
});

test("three-year goals survive backup and reflect corrections to earlier actuals", () => {
  const p = create(2026);
  const savings = (plan) => plan.cats.find((c) => c.name === "Savings");
  savings(p).items[0].base.amount = 50;
  p.goals.push(
    { ...savingsGoal, startMonth: "2026-11", deadline: "2028-03" },
    { ...savingsGoal, startMonth: "2026-11", endMonth: "2028-03" },
  );
  const middle = copyYear(p, 2027);
  const last = copyYear(middle, 2028);
  const book = decode(encode({ 2026: p, 2027: middle, 2028: last }));
  const reports = () =>
    trackedGoals(book[2028], calculate(book[2028]), book).map(
      ({ g, amounts, priorAmounts }) =>
        goalProgress(g, 2028, amounts, priorAmounts),
    );
  const [deadline, recurring] = reports();
  assert.equal(deadline.actual, 850);
  assert.equal(deadline.gap, 50);
  assert.equal(recurring.monthCount, 3);
  assert.equal(recurring.actual, 150);
  savings(book[2026]).items[0].actuals = { 11: 300 };
  const [corrected] = reports();
  assert.equal(corrected.actual, 1100);
  assert.equal(corrected.reached, -2); // November 2027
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
    { ...savingsGoal, startMonth: "2028-02", endMonth: "2028-11" },
    ...["2028-02-29", "2029-04"].map((deadline) => ({
      ...savingsGoal,
      deadline,
    })),
  );
  const csv = encode({ 2028: p });
  assert.deepEqual(decode(csv)[2028].goals, p.goals);
  assert.throws(() => decode(csv.replace("2028-02-29", "2028-02-30")));
  assert.throws(
    () => decode(csv.replace("2028-11", "2028-01")),
    /Invalid goal period/,
  );
  assert.throws(
    () => decode(csv.replace('2028-02""', '2027-02""')),
    /start in its plan year/,
  );
  assert.equal(
    goalPeriodLabel({ deadline: "2028-02-29" }, 2028),
    goalPeriodLabel({ deadline: "2028-02" }, 2028),
  );
  assert.deepEqual(
    copyYear(p, 2029).goals.map((g) => g.deadline),
    ["", "2029-04"],
  );
});
