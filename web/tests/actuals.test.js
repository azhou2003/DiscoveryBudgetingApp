import test from "node:test";
import assert from "node:assert/strict";
import {
  create,
  copyYear,
  calculate,
  update,
  moveHsa,
  removeItem,
} from "../lib/plan.js";
import { recordActual, analyze } from "../lib/actuals.js";
import { encode, decode } from "../lib/backup.js";

function oldHsaPlan() {
  const p = create(2026);
  p.salary.base.amount = 120000;
  const retirement = p.cats.find((c) => c.name === "Retirement");
  const health = p.cats.find((c) => c.name === "Health");
  const hsa = retirement.items.pop();
  assert.equal(hsa.name, "HSA");
  hsa.base.amount = 400;
  hsa.actuals = { 0: 250 };
  health.items.push(update(hsa, 1, 1, { amount: 500 }));
  return p;
}

test("old HSA entries move into retirement with actuals, overrides and payroll limits", () => {
  const old = oldHsaPlan();
  const next = moveHsa(old);
  assert.deepEqual(decode(encode({ 2026: old }))[2026], next);
  assert.equal(moveHsa(next), next);
  const hsa = next.cats[4].items.at(-1);
  assert.deepEqual(hsa, old.cats[7].items.at(-1));
  assert.equal(
    next.cats[7].items.some((s) => s.name === "HSA"),
    false,
  );
  const calc = calculate(next);
  assert.equal(calc.rows[1].payroll, 500);
  const contributions = analyze(next, calc, true);
  assert.equal(contributions.planned, 4400);
  assert.equal(contributions.actual, 4250);
  assert.equal(analyze(next, calc).actual, 0);
  assert.deepEqual(
    calc.rows.map((r) => r.net),
    calculate(old).rows.map((r) => r.net),
  );
});

test("moving an archived HSA keeps it inactive", () => {
  const old = oldHsaPlan();
  old.cats[7] = removeItem(old.cats[7], 2);
  const next = moveHsa(old);
  assert.deepEqual(next.cats[4].removed[0], old.cats[7].removed[0]);
  assert.equal(calculate(next).rows[0].payroll, 0);
});

test("linked goals follow a migrated HSA even when the account name is taken", () => {
  const p = oldHsaPlan();
  p.cats[4].items.push(structuredClone(p.cats[7].items.at(-1)));
  p.goals.push({
    category: "Health",
    subcategory: "HSA",
    target: 200,
    name: "Healthcare",
    deadline: "",
  });
  const moved = moveHsa(p);
  assert.equal(moved.goals[0].category, "Retirement");
  assert.equal(moved.goals[0].subcategory, "HSA 2");
  assert.deepEqual(decode(encode({ 2026: moved }))[2026], moved);
});

test("HSA migration preserves an existing direct retirement budget", () => {
  const old = oldHsaPlan();
  old.cats[4].base.amount = 300;
  old.cats[7].base.amount = 700;
  const next = moveHsa(old);
  const calc = calculate(next);
  assert.equal(analyze(next, calc, true).planned, 8000);
  assert.equal(calc.rows[0].allocated, 300);
  assert.equal(analyze(next, calc).actual, 0);
});

test("annual spending can exceed budget while staying within income", () => {
  const p = create(2027);
  p.rates = [0, 0, 0];
  p.salary.base.amount = 60000;
  p.cats[0].base.amount = 4000;
  p.cats[5].base.amount = 800;
  p.spends = [{ month: 0, name: "Trip", amount: 3000 }];
  const report = () => analyze(p, calculate(p));
  assert.equal(report().difference, -3000);
  assert.equal(report().incomeBalance, 9000);
  p.spends[0].amount = 12000;
  assert.equal(report().incomeBalance, 0);
  p.spends[0].amount = 12000.01;
  assert.equal(report().incomeBalance, -0.01);
  p.cats[0].base.amount = 5100;
  p.spends = [];
  assert.equal(report().difference, 0);
  assert.equal(report().incomeBalance, -1200);
});

test("income includes payroll expenses once and excludes payroll savings", () => {
  const p = create(2027);
  p.rates = [0, 0, 0];
  p.salary.base.amount = 60000;
  Object.assign(p.cats[0].items[0].base, { payroll: true, amount: 100 });
  p.cats[4].items[0].base.amount = 500;
  const report = analyze(p, calculate(p));
  assert.equal(report.takeHome, 52800);
  assert.equal(report.income, 54000);
  assert.equal(report.incomeBalance, 52800);
});

test("all twelve months count planned spending and savings until overridden", () => {
  const p = create(2026);
  p.cats[0].base.amount = 1200;
  p.cats[5].items[0].base.amount = 300;
  const calc = calculate(p);
  for (const contributions of [false, true]) {
    const report = analyze(p, calc, contributions);
    const monthly = contributions ? 300 : 1200;
    assert.equal(report.periods.length, 12);
    assert.equal(report.actual, monthly * 12);
    assert.ok(
      report.periods.every((r) => r.actual === monthly && r.difference === 0),
    );
  }
  p.cats[0] = recordActual(p.cats[0], 6, -1, 0);
  assert.equal(analyze(p, calc).actual, 1200 * 11);
});

test("blank items track the plan, zero is explicit, and clearing restores inheritance", () => {
  const p = create(2026);
  const food = p.cats[1];
  food.items[0].base.amount = 400;
  food.items[1].base.amount = 100;
  const report = () => analyze(p, calculate(p));
  assert.equal(report().difference, 0);
  p.cats[1] = recordActual(food, 0, 0, 0);
  assert.equal(report().periods[0].actual, 100);
  assert.equal(report().periods[1].actual, 500);
  p.cats[1].items[0] = update(p.cats[1].items[0], 0, 0, { amount: 450 });
  assert.equal(report().difference, 450);
  p.cats[1] = recordActual(p.cats[1], 0, 0, null);
  assert.equal(report().periods[0].actual, 550);
  assert.equal(report().recorded, 0);
});

test("monthly and category differences reconcile without double counting unassigned amounts", () => {
  const p = create(2026);
  p.cats[0].base.amount = 1000;
  p.cats[1].base.amount = 600;
  p.cats[0] = recordActual(p.cats[0], 0, -1, 975.25);
  p.cats[1] = recordActual(p.cats[1], 0, 0, 400);
  p.cats[1] = recordActual(p.cats[1], 0, -1, 100);
  p.cats[1] = recordActual(p.cats[1], 1, 1, 750);
  const r = analyze(p, calculate(p));
  assert.equal(r.periods[0].difference, 124.75);
  assert.equal(r.periods[1].difference, -150);
  assert.equal(r.totals[1].difference, -50);
  assert.equal(r.difference, -25.25);
  assert.equal(r.planned, 19200);
  assert.equal(r.actual, 19225.25);
});

test("savings shortfalls stay separate, use capped amounts and never change plan inputs", () => {
  const p = create(2026);
  p.cats[4].items[0].base.amount = 2500;
  const calc = calculate(p);
  p.cats[4] = recordActual(p.cats[4], 0, 0, 2000);
  const savings = analyze(p, calc, true);
  assert.equal(savings.planned, 24500);
  assert.equal(savings.actual, 24000);
  assert.equal(analyze(p, calc).difference, 0);
  assert.deepEqual(calculate(p), calc);
});

test("actuals survive CSV, reject negatives, and reset at rollover", () => {
  const p = create(2026);
  p.cats[0].items[0].actuals = { 0: 1200 };
  p.cats[0] = recordActual(p.cats[0], 11, -1, 0);
  assert.deepEqual(decode(encode({ 2026: p }))[2026], p);
  const next = copyYear(p, 2027);
  assert.equal(analyze(next, calculate(next)).recorded, 0);
  assert.equal(p.cats[0].actuals[11], 0);
  p.cats[0].actuals[11] = -1;
  assert.throws(() => decode(encode({ 2026: p })), /actuals/);
});
