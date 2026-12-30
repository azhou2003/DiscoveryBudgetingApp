import Papa from "papaparse";
import { z } from "zod";
import { states, moveHsa } from "./plan.js";
import { monthPattern } from "./goals.js";

const amount = z.number().min(0).max(1e12);
const rate = amount.max(100);
const name = z.string().trim().min(1).max(100);
const value = z.strictObject({
  amount: amount.nullable(),
  freq: z.enum(["weekly", "monthly", "annual"]),
  pre: z.boolean(),
  payroll: z.boolean(),
  deductible: amount,
  fica: z.boolean(),
});
const deduction = value
  .extend({
    unit: z.enum(["dollars", "percent", "surplus"]).optional(),
  })
  .refine(
    (v) =>
      v.unit !== "surplus" || (v.freq === "monthly" && (v.amount ?? 0) <= 100),
    "Invalid surplus percentage.",
  )
  .refine(
    (v) =>
      v.unit !== "percent" ||
      (v.payroll && v.freq !== "weekly" && (v.amount ?? 0) <= 100),
    "Percentages require monthly or annual payroll and a rate from 0 to 100.",
  );
const allocation = (schema) =>
  z.strictObject({
    name,
    base: schema,
    changes: z.record(z.string().regex(/^([0-9]|1[01])$/), schema),
  });
const item = allocation(value);
const actuals = z
  .record(z.string().regex(/^([0-9]|1[01])$/), amount)
  .optional();
const categoryValue = value
  .extend({
    unit: z.enum(["dollars", "gross", "net", "surplus"]).optional(),
  })
  .refine(
    (v) =>
      !["gross", "net", "surplus"].includes(v.unit) ||
      (v.freq === "monthly" && (v.amount ?? 0) <= 100),
    "Category percentages must be between 0 and 100 and applied monthly.",
  );
const share = z.union([rate, z.literal("auto"), z.literal(false)]);
const split = z
  .strictObject({
    base: share,
    changes: z.record(z.string().regex(/^([0-9]|1[01])$/), share),
  })
  .optional();
const subcategory = allocation(deduction).extend({
  split,
  actuals,
  account: z.enum(["", "401k", "ira", "hsa"]).optional(),
});
const category = allocation(categoryValue)
  .extend({
    split,
    actuals,
    kind: z.enum(["Spending", "Retirement", "Savings"]),
    items: z.array(subcategory),
    removed: z.array(subcategory).optional(),
  })
  .refine((c) => {
    const names = [...c.items, ...(c.removed ?? [])].map((s) =>
      s.name.toLowerCase(),
    );
    return new Set(names).size === names.length;
  }, "Subcategory names must be unique, including removed items.");
const goal = z
  .strictObject({
    name,
    subcategory: name.optional(),
    target: amount,
    deadline: z.union([z.iso.date(), z.string().regex(monthPattern), z.literal("")]),
    category: name,
    startMonth: z.string().regex(monthPattern).optional(),
    endMonth: z.string().regex(monthPattern).optional(),
  })
  .refine((g) => {
    if (!g.startMonth) return !g.endMonth;
    if (g.deadline) return !g.endMonth && g.deadline.slice(0, 7) >= g.startMonth;
    return !!g.endMonth && g.endMonth >= g.startMonth;
  }, "Invalid goal period.");
const schemas = {
  settings: z.strictObject({
    salary: item,
    spends: z
      .array(
        z.strictObject({
          month: z.int().min(0).max(11),
          name,
          amount: amount.positive(),
        }),
      )
      .optional(),
    incomeEvents: z
      .array(
        z.strictObject({
          month: z.int().min(0).max(11),
          name,
          amount: amount.positive(),
          taxed: z.boolean(),
        }),
      )
      .optional(),
    removed: z
      .array(
        z
          .strictObject({ category, goals: z.array(goal) })
          .refine(
            (entry) =>
              entry.goals.every((g) => g.category === entry.category.name),
            "Invalid removed goal category.",
          ),
      )
      .optional(),
    limits: z
      .strictObject({
        age: z.int().min(0).max(120).optional(),
        family: z.boolean().optional(),
        otherHsa: amount.optional(),
      })
      .optional(),
    state: z.enum(["", ...Object.keys(states)]),
    city: z.enum(["", "NYC", "Philadelphia", "Philadelphia work", "None"]),
    status: z.enum(["single", "married_filing_jointly", "head_of_household"]),
    rates: z.array(rate.nullable()).length(3),
  }),
  category,
  goal,
  retirement: z.strictObject({
    age: z.int().min(0).max(110),
    end: z.int().min(1).max(110),
    contribution: amount.nullable(),
    balance: amount,
    growth: rate,
    inflation: rate,
    withdraw: rate,
    matchRate: amount.max(1000).optional(),
    matchUpTo: rate.optional(),
  }),
};
const header = ["version", "year", "record", "data"];
export function encode(plans) {
  const rows = [header];
  for (const { year, cats, goals, retire, ...settings } of Object.values(
    plans,
  )) {
    const add = (type, data) =>
      rows.push([1, year, type, JSON.stringify(data)]);
    add("settings", settings);
    cats.forEach((c) => add("category", c));
    goals.forEach((g) => add("goal", g));
    add("retirement", retire);
  }
  return Papa.unparse(rows);
}
export function decode(text) {
  const { data, errors } = Papa.parse(text, {
    skipEmptyLines: true,
    delimiter: ",",
  });
  if (errors.length)
    throw Error(`CSV row ${(errors[0].row ?? 0) + 1}: ${errors[0].message}`);
  if (
    data.length < 2 ||
    JSON.stringify(data.shift()) !== JSON.stringify(header)
  )
    throw Error(
      "Expected a Discovery CSV with version, year, record and data columns.",
    );
  const plans = {};
  data.forEach((fields, i) => {
    const [version, key, type, json] = fields;
    function fail(msg) {
      throw Error(`Row ${i + 2}: ${msg}`);
    }
    if (fields.length !== 4 || version !== "1")
      fail("Expected four columns and version 1.");
    if (!/^(19|20|21)\d\d$/.test(key)) fail("Invalid year.");
    if (!Object.hasOwn(schemas, type)) fail("Unknown record type.");
    let raw;
    try {
      raw = JSON.parse(json);
    } catch {
      fail("Invalid JSON in data.");
    }
    const result = schemas[type].safeParse(raw);
    if (!result.success) {
      const issue = result.error.issues[0];
      fail(`${type}.${issue.path.join(".")}: ${issue.message}`);
    }
    const plan = (plans[key] ??= { year: Number(key), cats: [], goals: [] });
    if (type === "category") {
      if (plan.cats.some((c) => c.name === result.data.name))
        fail("Duplicate category name.");
      plan.cats.push(result.data);
    } else if (type === "goal") plan.goals.push(result.data);
    else if (type === "settings" && !plan.salary)
      Object.assign(plan, result.data);
    else if (type === "retirement" && !plan.retire) plan.retire = result.data;
    else fail(`Duplicate ${type}.`);
  });
  for (const p of Object.values(plans)) {
    if (!p.salary || !p.retire || (!p.cats.length && !p.removed?.length))
      throw Error(`${p.year}: missing settings, retirement or categories.`);
    const names = [...p.cats, ...(p.removed ?? []).map((r) => r.category)].map(
      (c) => c.name.toLowerCase(),
    );
    if (new Set(names).size !== names.length)
      throw Error(`${p.year}: duplicate active or removed category.`);
    if (p.goals.some((g) => !p.cats.some((c) => c.name === g.category)))
      throw Error(`${p.year}: unknown goal category.`);
    for (const { category, goals } of [
      ...p.cats.map((category) => ({
        category,
        goals: p.goals.filter((g) => g.category === category.name),
      })),
      ...(p.removed ?? []),
    ]) {
      const items = [...category.items, ...(category.removed ?? [])];
      if (
        goals.some(
          (g) =>
            g.startMonth &&
            (+g.startMonth.slice(0, 4) !== p.year ||
              (g.endMonth ?? g.deadline) > "2199-12-31"),
        )
      )
        throw Error(
          `${p.year}: goal period must start in its plan year and end by 2199.`,
        );
      if (
        goals.some(
          (g) => g.subcategory && !items.some((s) => s.name === g.subcategory),
        )
      )
        throw Error(`${p.year}: unknown goal subcategory.`);
    }
    plans[p.year] = moveHsa(p);
  }
  return plans;
}
