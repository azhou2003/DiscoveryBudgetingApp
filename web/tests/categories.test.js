import test from "node:test";
import assert from "node:assert/strict";
import {
  create,
  copyYear,
  row,
  update,
  calculate,
  addItem,
  removeItem,
  addCategory,
  removeCategory,
  availableCategories,
  availableItems,
} from "../lib/plan.js";
import { encode, decode } from "../lib/backup.js";

test("itemized amounts replace direct budgets per month and only overall excess matters", () => {
  const p = create(2026);
  p.salary.base.amount = 60000;
  const food = p.cats[1];
  food.base.amount = 600;
  food.items[0] = update(food.items[0], 0, 1, { amount: 450 });
  food.items[1] = update(food.items[1], 0, 0, { amount: 200 });
  food.items[0] = update(food.items[0], 2, 2, { amount: 0 });
  const { rows } = calculate(p);
  assert.deepEqual(
    rows.slice(0, 4).map((r) => r.allocated),
    [650, 450, 0, 600],
  );
  assert.equal(rows[0].left, rows[0].net - 650);
  p.cats[1] = removeItem(food, 1);
  assert.equal(calculate(p).rows[0].allocated, 450);
  p.cats[1] = addItem(p.cats[1], availableItems(p.cats[1])[0]);
  p.cats[0].base.amount = rows[0].net - 500;
  assert.equal(calculate(p).rows[0].left, -150);
});

test("removing and restoring a category preserves goals, overrides and actuals", () => {
  const p = create(2026);
  p.salary.base.amount = 60000;
  p.goals.push({
    name: "Emergency fund",
    target: 900,
    deadline: "",
    category: "Savings",
    startMonth: "2026-06",
    endMonth: "2026-12",
  });
  p.cats[5].items[0].base.amount = 750;
  p.cats[5].items[0].actuals = { 0: 25 };
  p.cats[5] = update(p.cats[5], 1, 1, { amount: 100 });
  const original = structuredClone(p.cats[5]);
  const removed = { ...p, ...removeCategory(p, 5) };
  assert.equal(removed.goals.length, 0);
  assert.equal(
    calculate(removed).rows[0].left,
    calculate(p).rows[0].left + 750,
  );
  const saved = decode(encode({ 2026: removed }))[2026];
  assert.deepEqual(availableCategories(saved), [original]);
  const restored = {
    ...saved,
    ...addCategory(saved, availableCategories(saved)[0]),
  };
  assert.deepEqual(restored.goals, p.goals);
  assert.deepEqual(restored.cats.at(-1), original);
  assert.equal(availableCategories(restored).length, 0);
  const next = copyYear(saved, 2027);
  const [category] = availableCategories(next);
  assert.deepEqual(next.removed[0].goals, []);
  assert.deepEqual(category.changes, {});
  assert.equal(category.items[0].actuals, undefined);
  assert.deepEqual(saved.removed[0].category, original);
});

test("removed payroll items leave take-home calculations until restored", () => {
  const p = create(2026);
  p.salary.base.amount = 60000;
  p.cats[4].items[0].base.amount = 600;
  p.cats[4] = removeItem(p.cats[4], 0);
  assert.equal(calculate(p).rows[0].payroll, 0);
  const saved = decode(encode({ 2026: p }))[2026];
  const [item] = availableItems(saved.cats[4]);
  assert.equal(item.name, "Traditional 401(k)");
  saved.cats[4] = addItem(saved.cats[4], item);
  assert.equal(calculate(saved).rows[0].payroll, 600);
  assert.equal(availableItems(saved.cats[4]).length, 0);
});

test("missing templates and custom entries can coexist", () => {
  const p = create(2026);
  p.cats = p.cats.filter((c) => c.name !== "Housing");
  const custom = { ...row("Pets"), kind: "Spending", items: [row("Vet", 45)] };
  const removed = removeItem(custom, 0);
  assert.deepEqual(availableItems(removed), custom.items);
  const [housing] = availableCategories(p);
  assert.deepEqual(
    housing.items.map((i) => i.name),
    ["Rent", "Mortgage"],
  );
  housing.items.pop();
  assert.equal(availableItems(housing)[0].name, "Mortgage");
});

test("a plan with every category removed still round trips", () => {
  let p = create(2026);
  while (p.cats.length) p = { ...p, ...removeCategory(p, 0) };
  const saved = decode(encode({ 2026: p }))[2026];
  assert.equal(availableCategories(saved).length, 16);
  assert.equal(calculate(saved).rows[0].allocated, 0);
});
