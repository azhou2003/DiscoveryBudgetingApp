import test from "node:test";
import assert from "node:assert/strict";
import {
  create,
  calculate,
  copyYear,
  monthly,
  at,
  update,
  sum,
  projection,
  states,
} from "../lib/plan.js";
import { encode, decode } from "../lib/backup.js";

test("raise and job loss reweight annual tax and preserve untouched inputs", () => {
  const p = create(2026);
  p.salary.base.amount = 60000;
  p.salary = update(p.salary, 6, 11, { amount: 72000 });
  p.rates = [10, 0, 0];
  const { rows } = calculate(p);
  assert.equal(
    sum(rows, (r) => r.gross),
    66000,
  );
  assert.equal(rows[6].taxes[0], 600);
  p.salary = update(p.salary, 8, 9, { amount: 0 });
  assert.equal(calculate(p).rows[8].net, 0);
  assert.equal(at(p.salary, 10).amount, 72000);
  const copy = copyYear(p, 2027);
  assert.equal(at(copy.salary, 10).amount, 60000);
  assert.equal(calculate(copy).auto, false);
});

test("weekly allocations retain explicit zero, restore and inherit defaults", () => {
  const p = create(2026);
  let groceries = p.cats[1].items[0];
  groceries.base = { ...groceries.base, amount: 150, freq: "weekly" };
  assert.equal(monthly(groceries.base), 650);
  groceries = update(groceries, 11, 11, { amount: 800, freq: "monthly" });
  p.cats[1].items[0] = groceries;
  assert.equal(
    sum(calculate(p).rows, (r) => r.allocated),
    7950,
  );
  p.cats[1].base.amount = 0;
  assert.equal(calculate(p).rows[11].cats[1].over, 800);
  assert.equal(calculate(p).rows[11].allocated, 0);
  assert.equal(monthly(at(update(groceries, 11, 11, null), 11)), 650);
});

test("401(k), payroll HSA, and direct deductible IRA have different tax bases", () => {
  const p = create(2026);
  p.salary.base.amount = 100000;
  p.state = "TX";
  const before = calculate(p);
  assert.equal(before.totals[0].toFixed(2), "13170.00");
  assert.equal(before.totals[3].toFixed(2), "6200.00");
  const retirement = p.cats[4].items;
  retirement[0].base.amount = 500;
  retirement[2].base.amount = 200;
  retirement[2].base.deductible = 100;
  p.cats[7].items[2].base.amount = 100;
  const { bases, rows } = calculate(p);
  assert.ok(Math.abs(bases[0] - 91600) < 0.001);
  assert.ok(Math.abs(bases[3] - 98800) < 0.001);
  assert.equal(rows[0].allocated, 200);
  assert.equal(rows[0].payroll, 600);
});

test("2026 state, local and unavailable tax data", () => {
  const p = create(2026);
  p.salary.base.amount = 120000;
  assert.equal(Object.keys(states).length, 51);
  for (const state of Object.keys(states)) {
    p.state = state;
    assert.ok(Number.isFinite(calculate(p).rows[0].net));
  }
  p.city = "Philadelphia";
  assert.equal(calculate(p).totals[2], 4485);
  p.city = "NYC";
  assert.equal(calculate(p).totals[2].toFixed(2), "4216.29");
  assert.deepEqual(calculate(copyYear(p, 2027)).modes, [
    "Excluded",
    "Excluded",
    "Excluded",
  ]);
});

test("CSV round trip preserves complete plans, rejects invalid input", () => {
  const p = create(2026, true);
  p.goals[0].name = 'Vacation, "summer"';
  p.salary = update(p.salary, 4, 5, { amount: 0 });
  const book = { 2026: p, 2027: copyYear(p, 2027) };
  const csv = encode(book);
  assert.deepEqual(decode(csv), book);
  assert.throws(() => decode(csv.replace("monthly", "hourly")), /Row 2/);
  assert.throws(() => decode("other,file"));
});

test("retirement scenario includes the planned amount once and honors zero overrides", () => {
  const r = create(2026).retire;
  r.growth = 0;
  assert.equal(projection(r, 500).value, 210000);
  r.contribution = 0;
  assert.equal(projection(r, 500).value, 0);
});
