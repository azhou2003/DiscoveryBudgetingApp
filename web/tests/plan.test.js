import test from "node:test";
import assert from "node:assert/strict";
import {
  create,
  calculate,
  budgetComparison,
  copyYear,
  monthly,
  at,
  update,
  setPayrollSource,
  updateSamePayrollSource,
  sum,
  share,
  states,
} from "../lib/plan.js";
import { encode, decode } from "../lib/backup.js";

test("one-time income uses manual rates and feeds only its month's budget and surplus", () => {
  const p = create(2027);
  p.rates = [15, 5, null];
  p.cats[0].base = { ...p.cats[0].base, unit: "net", amount: 10 };
  p.cats[1].split = { base: "auto", changes: {} };
  p.incomeEvents = [
    { month: 5, name: "Freelance", amount: 500, taxed: true },
    { month: 5, name: "Gift", amount: 100, taxed: false },
  ];
  const saved = decode(encode({ 2027: p }))[2027];
  assert.deepEqual(saved.incomeEvents, p.incomeEvents);
  assert.equal(copyYear(saved, 2028).incomeEvents, undefined);

  const { rows } = calculate(saved);
  const june = rows[5];
  assert.equal(june.net, 500);
  assert.equal(june.gross, 0);
  assert.equal(budgetComparison([june], "gross").income, 600);
  assert.equal(june.cats[0].total, 50);
  assert.equal(june.surplusPool, 450);
  assert.equal(june.cats[1].surplus, 450);
  assert.equal(june.left, 0);
  assert.ok(rows.every((r, m) => m === 5 || r.net === 0));
});

test("automatic one-time income tax follows brackets without reassigning salary tax", () => {
  const p = create(2026);
  p.salary.base.amount = 65000;
  p.state = "NY";
  p.city = "NYC";
  const salaryOnly = calculate(p);
  p.incomeEvents = [
    { month: 3, name: "Freelance", amount: 2000, taxed: true },
    { month: 10, name: "Gift", amount: 5000, taxed: false },
  ];
  const { rows } = calculate(p);
  p.salary.base.amount += 2000;
  const asSalary = calculate(p);
  const marginalTax = sum(asSalary.totals.slice(0, 3)) -
    sum(salaryOnly.totals.slice(0, 3));
  assert.ok(marginalTax > 0);
  assert.ok(Math.abs(rows[3].extraNet - (2000 - marginalTax)) < 0.001);
  assert.equal(rows[10].extraNet, 5000);
  for (const [m, r] of rows.entries())
    assert.deepEqual(r.taxes, salaryOnly.rows[m].taxes);
});

test("budget shares separate pre-tax, payroll and direct post-tax retirement contributions", () => {
  const p = create(2028);
  p.salary.base.amount = 120000;
  p.rates = [0, 0, 0];
  const items = p.cats[4].items;
  items[0].base.amount = 700;
  items[1].base.amount = 300;
  items[2].base.amount = 100;
  items[3].base.amount = 900;
  items[3] = update(items[3], 1, 1, { amount: 1800 });
  const { rows } = calculate(p);
  const post = budgetComparison([rows[0]], "net");
  assert.equal(post.income, 9000);
  assert.equal(post.amounts[4], 900);
  assert.equal(post.categories[4], "10%");
  assert.equal(rows[0].allocated, 1000);
  assert.equal(rows[0].cats[4].total, 2000);
  assert.equal(budgetComparison([rows[0]], "gross").categories[4], "20%");
  assert.equal(budgetComparison(rows, "net").amounts[4], 11700);
});

test("displayed shares round together and stay within 100% even when over budget", () => {
  const p = create(2027);
  p.rates = [0, 0, 0];
  p.salary.base.amount = 72000;
  for (const c of p.cats.slice(0, 5)) c.base.amount = 1000;
  p.spends = [
    { month: 0, name: "Trip", amount: 1000 },
    { month: 1, name: "Repair", amount: 7000 },
  ];
  const { rows } = calculate(p);
  for (const basis of ["net", "gross"]) {
    for (const selection of [[rows[0]], [rows[1]], rows]) {
      const report = budgetComparison(selection, basis);
      const labels = [...report.categories, ...report.purchases];
      assert.equal(
        sum(labels, (x) => Math.round(parseFloat(x) * 10)),
        selection === rows ? 944 : 1000,
      );
    }
  }
  const over = budgetComparison([rows[1]], "net");
  assert.equal(over.over, true);
  assert.equal(over.base, 12000);
  assert.equal(over.purchases[0], "58.3%");
  assert.equal(rows[1].left, -6000);
  p.salary.base.amount = 0;
  assert.equal(budgetComparison(calculate(p).rows, "net").categories[0], "—");
});

test("category percentages use gross or take-home pay independently of allocation order", () => {
  const p = create(2026);
  p.salary.base.amount = 120000;
  p.salary = update(p.salary, 6, 11, { amount: 144000 });
  p.cats[4].items[0].base.amount = 500;
  p.cats[0] = update(p.cats[0], -1, -1, { unit: "gross", amount: 25 });
  p.cats[1] = update(p.cats[1], -1, -1, { unit: "net", amount: 10 });
  const { rows } = calculate(p);
  assert.equal(rows[0].cats[0].total, 2500);
  assert.equal(rows[6].cats[0].total, 3000);
  for (const r of rows) {
    assert.equal(r.cats[1].total, r.net * 0.1);
    assert.equal(r.allocated, r.gross * 0.25 + r.net * 0.1);
  }
  assert.equal(
    share(
      sum(rows, (r) => r.cats[1].total),
      sum(rows, (r) => r.net),
    ),
    "10%",
  );
  assert.equal(share(100, 0), "—");
});

test("percentage defaults survive dollar overrides, zero income and backups", () => {
  const p = create(2026);
  p.salary.base.amount = 96000;
  p.salary = update(p.salary, 5, 5, { amount: 0 });
  p.cats[0] = update(p.cats[0], -1, -1, { unit: "net", amount: 20 });
  p.cats[0] = update(p.cats[0], 6, 8, { unit: "dollars", amount: 1500 });
  const saved = decode(encode({ 2026: p }))[2026];
  assert.deepEqual(saved, p);
  const { rows } = calculate(saved);
  assert.equal(rows[5].cats[0].total, 0);
  assert.equal(rows[6].cats[0].total, 1500);
  assert.equal(rows[9].cats[0].total, rows[9].net * 0.2);
  p.cats[0].base.amount = 110;
  assert.throws(() => decode(encode({ 2026: p })), /Category percentages/);
});

test("only the final 5% fits when the 401(k) limit is reached in December", () => {
  const p = create(2026);
  p.salary.base.amount = 120000;
  const items = p.cats[4].items;
  items[0] = update(items[0], -1, -1, { amount: 20, unit: "percent" });
  items[0] = update(items[0], 0, 0, { amount: 40 });
  const { rows, bases } = calculate(p);
  assert.equal(rows[10].payroll, 2000);
  assert.equal(rows[11].payroll, 500);
  assert.equal(rows[11].payroll / rows[11].gross, 0.05);
  assert.equal(rows[11].cats[4].total, 500);
  assert.equal(bases[0], 95500);
  assert.equal(bases[3], 120000);
  assert.equal(items[0].base.amount, 20);
  const next = copyYear(p, 2027);
  const nextItems = next.cats[4].items;
  nextItems[0] = update(nextItems[0], 0, 0, { amount: 40 });
  assert.equal(calculate(next).rows[11].payroll, 1500);
  assert.equal(calculate(copyYear(p, 2028)).rows[11].payroll, 2000);
});

test("traditional and Roth share employee limits; HSA and IRA stop independently", () => {
  const p = create(2026);
  p.salary.base.amount = 240000;
  const items = p.cats[4].items;
  for (const [i, v] of [3000, 1000, 500, 500].entries())
    items[i].base.amount = v;
  items.find((s) => s.name === "HSA").base.amount = 1000;
  const { rows, bases } = calculate(p);
  assert.equal(rows[6].cats[4].items[0].applied, 375);
  assert.equal(rows[6].cats[4].items[1].applied, 125);
  assert.equal(rows[7].cats[4].cash, 500);
  assert.equal(rows[8].cats[4].total, 0);
  assert.equal(
    rows[4].cats[4].items.find((s) => s.name === "HSA").applied,
    400,
  );
  assert.equal(bases[3], 235600);
  assert.equal(bases[0], 240000 - 4400 - 24500 * 0.75);
  p.limits = { family: true, age: 61, otherHsa: 500 };
  assert.deepEqual(calculate(p).limits, {
    "401k": 35750,
    ira: 8600,
    hsa: 9250,
  });
});

test("2027 caps use the plan year, age at year-end, and HSA coverage", () => {
  const p = create(2027);
  assert.deepEqual(calculate(p).limits, { "401k": 25500, ira: 7500, hsa: 4500 });
  for (const [age, limit401k, hsa] of [
    [49, 25500, 8500],
    [50, 34000, 8500],
    [54, 34000, 8500],
    [55, 34000, 9500],
    [59, 34000, 9500],
    [60, 37250, 9500],
    [63, 37250, 9500],
    [64, 34000, 9500],
  ]) {
    p.limits = { age, family: true, otherHsa: 500 };
    assert.deepEqual(calculate(p).limits, {
      "401k": limit401k,
      ira: age < 50 ? 7500 : 8600,
      hsa,
    });
  }
  assert.equal(calculate(copyYear(p, 2028)).limits, null);
});

test("2027 payroll includes eligible 401(k) catch-up deferrals", () => {
  const p = create(2027);
  p.salary.base.amount = 240000;
  p.limits = { age: 60 };
  p.cats[4].items[0].base.amount = 5000;
  const calc = calculate(p);
  assert.equal(sum(calc.rows, (row) => row.payroll), 37250);
});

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
  assert.equal(calculate(p).rows[11].allocated, 800);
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
  retirement.find((s) => s.name === "HSA").base.amount = 100;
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
  const p = create(2026);
  p.salary.base.amount = 60000;
  p.state = "TX";
  p.city = "None";
  p.cats[0].items[0].base.amount = 1200;
  p.retire.balance = 24000;
  p.retire.matchRate = 50;
  p.retire.matchUpTo = 6;
  p.goals.push({
    name: 'Vacation, "summer"',
    target: 900,
    deadline: "",
    category: "Savings",
  });
  p.salary = update(p.salary, 4, 5, { amount: 0 });
  const book = { 2026: p, 2027: copyYear(p, 2027) };
  const csv = encode(book);
  assert.deepEqual(decode(csv), book);
  assert.throws(() => decode(csv.replace("monthly", "hourly")), /Row 2/);
  assert.throws(() => decode("other,file"));
  assert.throws(() => decode("version,year,record,data"));
  p.cats[0].items[1].name = p.cats[0].items[0].name.toUpperCase();
  assert.throws(
    () => decode(encode({ 2026: p })),
    /Subcategory names must be unique/,
  );
});

test("payroll percentages track gross pay, monthly overrides and unpaid months", () => {
  const p = create(2026);
  p.salary.base.amount = 96000;
  p.salary = update(p.salary, 6, 11, { amount: 120000 });
  p.salary = update(p.salary, 10, 10, { amount: 0 });
  const items = p.cats[4].items;
  items[0] = update(items[0], -1, -1, {
    unit: "percent",
    freq: "annual",
    amount: 7.5,
  });
  items[0] = update(items[0], 11, 11, { freq: "monthly", amount: 10 });
  const { rows, bases } = calculate(p);
  assert.equal(rows[0].payroll, 600);
  assert.equal(rows[6].payroll, 750);
  assert.equal(rows[10].payroll, 0);
  assert.equal(rows[11].payroll, 1000);
  assert.equal(rows[11].cats[4].total, 1000);
  assert.equal(rows[11].allocated, 0);
  assert.equal(bases[0], 90400);
  assert.equal(bases[3], 98000);
  assert.deepEqual(decode(encode({ 2026: p }))[2026], p);
  items[0].base.amount = 101;
  assert.throws(() => decode(encode({ 2026: p })), /Percentages require/);
});

test("annual payroll dollars and post-tax percentages use separate tax treatment", () => {
  const p = create(2026);
  p.salary.base.amount = 96000;
  const items = p.cats[4].items;
  items[0] = update(items[0], -1, -1, { freq: "annual", amount: 1200 });
  items[1] = update(items[1], -1, -1, { unit: "percent", amount: 5 });
  const { rows, bases } = calculate(p);
  assert.equal(rows[0].payroll, 500);
  assert.equal(bases[0], 94800);
});

test("linking a budget item moves only the selected months to payroll", () => {
  const p = create(2028);
  p.salary.base.amount = 96000;
  p.rates = [0, 0, 0];
  const items = p.cats.find((category) => category.name === "Insurance").items;
  items[0] = update(items[0], -1, -1, { amount: 120 });
  items[0] = update(items[0], 2, 2, { amount: 150 });
  const original = items[0];
  items[0] = setPayrollSource(original, p.salary, [1, 2], true);

  assert.deepEqual(items[0].base, original.base);
  assert.equal(at(items[0], 1).amount, 120);
  assert.equal(at(items[0], 2).amount, 150);
  const { rows } = calculate(p);
  assert.deepEqual(rows.slice(0, 4).map((r) => r.payroll), [0, 120, 150, 0]);
  assert.deepEqual(rows.slice(0, 4).map((r) => r.allocated), [120, 0, 0, 120]);
  assert.deepEqual(rows.slice(0, 4).map((r) => r.left), [7880, 7880, 7850, 7880]);
});

test("unlinking percentage payroll deductions uses each month's salary and frequency", () => {
  const p = create(2026);
  p.salary.base.amount = 96000;
  p.salary = update(p.salary, 1, 1, { amount: 120000 });
  const items = p.cats.find((category) => category.name === "Retirement").items;
  items[1] = update(items[1], -1, -1, { unit: "percent", freq: "annual", amount: 5 });
  items[1] = update(items[1], 1, 1, { freq: "monthly" });
  items[1] = update(items[1], 2, 2, { amount: null });
  const original = items[1];
  items[1] = setPayrollSource(original, p.salary, [0, 2], false);

  assert.deepEqual(items[1].base, original.base);
  assert.deepEqual(
    [0, 1, 2].map((m) => {
      const { payroll, unit, amount } = at(items[1], m);
      return [payroll, unit, amount];
    }),
    [[false, "dollars", 4800], [false, "dollars", 500], [false, "dollars", null]],
  );
  assert.equal(monthly(at(items[1], 0)), 400);
  assert.equal(at(items[1], 3).unit, "percent");
  assert.deepEqual(decode(encode({ 2026: p }))[2026], p);
});

test("editing an amount across months preserves amounts with a different payment source", () => {
  const p = create(2026);
  const item = p.cats.find((category) => category.name === "Insurance").items[0];
  item.base.amount = 120;
  const linked = setPayrollSource(item, p.salary, [1, 1], true);
  const changedDirect = updateSamePayrollSource(linked, [0, 2], { amount: 150 });
  const changedPayroll = updateSamePayrollSource(changedDirect, [1, 2], { amount: 160 });

  assert.deepEqual(
    [0, 1, 2].map((m) => {
      const { payroll, amount } = at(changedPayroll, m);
      return [payroll, amount];
    }),
    [[false, 150], [true, 160], [false, 150]],
  );
});
