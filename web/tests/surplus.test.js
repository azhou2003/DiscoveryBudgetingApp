import test from "node:test";
import assert from "node:assert/strict";
import {
  create,
  calculate,
  budgetBalance,
  budgetComparison,
  copyYear,
  update,
  sum,
  setSplit,
  separateShares,
} from "../lib/plan.js";
import { analyze } from "../lib/actuals.js";
import { encode, decode } from "../lib/backup.js";

function example() {
  const p = create(2027);
  p.rates = [0, 0, 0];
  p.salary.base.amount = 60000;
  p.cats[0].base.amount = 2000;
  p.spends = [
    { month: 0, name: "Trip", amount: 800.75 },
    { month: 0, name: "Gift", amount: 199.25 },
  ];
  return p;
}
const remainder = (item, amount = null) =>
  update(item, -1, -1, { unit: "surplus", freq: "monthly", amount });

test("whole category and item shares add to fixed amounts exactly once", () => {
  const p = example();
  p.cats[0] = setSplit(p.cats[0], [-1, -1], 20);
  p.cats[0].items[0] = setSplit(p.cats[0].items[0], [-1, -1], 30);
  const food = p.cats[1];
  food.items[0].base.amount = 500;
  food.items[0] = setSplit(food.items[0], [-1, -1], "auto");
  const calc = calculate(p);
  const jan = calc.rows[0];
  assert.equal(jan.surplusPool, 1500);
  assert.equal(jan.cats[0].total, 2750);
  assert.equal(jan.cats[0].parts, 450);
  assert.equal(jan.cats[1].items[0].applied, 1250);
  assert.equal(jan.left, 0);
  assert.equal(analyze(p, calc).actual, 60000);
  assert.deepEqual(decode(encode({ 2027: p }))[2027], p);
});

test("split overrides are independent of fixed budgets and clear on rollover", () => {
  const p = example();
  let c = setSplit(p.cats[0], [-1, -1], 50);
  c = setSplit(c, [1, 2], false);
  c = setSplit(c, [2, 2], undefined);
  p.cats[0] = update(c, -1, -1, { amount: 1000 });
  const { rows } = calculate(p);
  assert.deepEqual(
    rows.slice(0, 3).map((r) => r.cats[0].total),
    [2500, 1000, 3000],
  );
  assert.equal(calculate(copyYear(p, 2028)).rows[1].cats[0].total, 3000);
});

test("legacy surplus items keep previously inactive direct budgets out of totals", () => {
  const p = example();
  p.cats[0].items[0] = remainder(p.cats[0].items[0], 50);
  const next = separateShares(p);
  assert.equal(calculate(next).rows[0].cats[0].total, 2000);
  assert.equal(next.cats[0].items[0].split.base, 50);
  assert.equal(p.cats[0].base.amount, 2000);
});

test("one-time spending counts once, in the selected month only", () => {
  const p = example();
  const calc = calculate(p);
  assert.equal(calc.rows[0].left, 2000);
  assert.equal(calc.rows[1].left, 3000);
  const report = analyze(p, calc);
  assert.equal(report.actual, 25000);
  assert.equal(report.planned, 24000);
  assert.equal(report.totals.at(-1).difference, -1000);
  assert.equal(report.periods[0].entries.at(-1).name, "Gift");
  assert.equal(analyze(p, calc, true).difference, 0);
  assert.equal(copyYear(p, 2028).spends, undefined);
});

test("category and subcategory share one pool after fixed costs and spontaneous spending", () => {
  const p = example();
  p.cats[5] = remainder(p.cats[5], 60);
  p.cats[1].base.amount = 3000;
  p.cats[1].items[0].base.amount = 500;
  p.cats[1].items[1] = remainder(p.cats[1].items[1], 40);
  const { rows } = calculate(p);
  assert.equal(rows[0].cats[5].total, 900);
  assert.equal(rows[0].cats[1].total, 1100);
  assert.equal(rows[1].cats[5].total, 1500);
  assert.equal(rows[0].left, 0);
  assert.deepEqual(decode(encode({ 2027: p }))[2027], p);
  p.spends.push({ month: 0, name: "Repair", amount: 2000 });
  const jan = calculate(p).rows[0];
  assert.equal(jan.left, -500);
  assert.equal(jan.cats[1].total, 500);
  assert.equal(jan.cats[5].total, 0);
});

test("automatic shares divide only the remainder and manual overrides can leave money free", () => {
  const p = example();
  p.cats[1] = remainder(p.cats[1], 25);
  p.cats[2] = remainder(p.cats[2]);
  p.cats[3] = remainder(p.cats[3]);
  p.cats[2] = update(p.cats[2], 1, 1, { amount: 10 });
  p.cats[3] = update(p.cats[3], 1, 1, { amount: 15 });
  p.cats[3] = update(p.cats[3], 2, 2, { amount: 100 });
  const { rows } = calculate(p);
  assert.equal(rows[0].cats[2].total, 750);
  assert.equal(rows[0].cats[3].total, 750);
  assert.equal(rows[1].left, 1500);
  assert.equal(rows[2].left, 0);
  assert.equal(rows[2].cats[3].total, 2400);
});

test("annual balances ignore sub-cent surplus rounding but preserve real overages", () => {
  const p = example();
  p.salary.base.amount = 60000.07;
  p.spends = [];
  p.cats[5] = remainder(p.cats[5]);
  const { rows } = calculate(p);
  assert.ok(sum(rows, (row) => row.net - row.allocated) < -0.04);
  assert.ok(rows.every((row) => budgetBalance([row]) === 0));
  assert.equal(budgetBalance(rows), 0);
  assert.equal(budgetComparison(rows, "net").over, false);

  p.spends.push({ month: 0, name: "Repair", amount: 3000.06 });
  const over = calculate(p).rows;
  assert.equal(budgetBalance([over[0]]), -0.05);
  assert.equal(budgetBalance(over), -0.05);
  assert.equal(budgetComparison(over, "net").over, true);
});

test("payroll surplus honors annual caps and doesn't double count deductions", () => {
  const p = create(2026);
  p.salary.base.amount = 120000;
  p.state = "TX";
  p.cats[4].items[0] = remainder(p.cats[4].items[0]);
  const calc = calculate(p);
  assert.equal(calc.approximate, false);
  assert.equal(
    sum(calc.rows, (r) => r.payroll),
    24500,
  );
  assert.ok(Math.abs(calc.rows[0].left) < 0.005);
  assert.equal(calc.rows[0].allocated, 0);
  assert.equal(calc.rows[11].payroll, 0);
});

test("a large net percentage and payroll surplus settle before and after a cap", () => {
  const p = create(2026);
  p.salary.base.amount = 48000;
  p.cats[0] = update(p.cats[0], -1, -1, { unit: "net", amount: 98 });
  const retirement = p.cats[4];
  retirement.items[1] = setSplit(retirement.items[1], [-1, -1], "auto");
  const calc = calculate(p);
  assert.equal(calc.approximate, false);
  assert.ok(Math.abs(calc.rows[0].left) < 0.005);
  assert.ok(Math.abs(sum(calc.rows, (r) => r.payroll) - 24500) < 0.005);
  assert.equal(calc.rows[11].payroll, 0);
});

test("payroll and cash shares do not trade a penny across variable-pay months", () => {
  const p = create(2026);
  p.state = "TX";
  p.salary.base.amount = 175376;
  p.salary = update(p.salary, 3, 5, { amount: 19030 });
  p.cats[0] = update(p.cats[0], -1, -1, { unit: "net", amount: 68 });
  p.cats[1].items[1].base.amount = 328;
  p.cats[4].items[0].base.amount = 124;
  p.spends = [{ month: 2, name: "Repair", amount: 2532 }];
  p.cats[3].items[3] = setSplit(p.cats[3].items[3], [-1, -1], "auto");
  p.cats[4].items[0] = setSplit(p.cats[4].items[0], [-1, -1], 68);
  const result = calculate(p);
  assert.equal(result.approximate, false);
  assert.ok(result.rows.every((r) => r.left >= -0.005));
  assert.ok(Math.abs(sum(result.rows, (r) => r.payroll) - 24500) < 0.005);
});
