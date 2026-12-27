import Papa from "papaparse";
import { z } from "zod";
import { states } from "./plan.js";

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
const item = z.strictObject({
  name,
  base: value,
  changes: z.record(z.string().regex(/^([0-9]|1[01])$/), value),
});
const schemas = {
  settings: z.strictObject({
    salary: item,
    state: z.enum(["", ...Object.keys(states)]),
    city: z.enum(["", "NYC", "Philadelphia", "Philadelphia work", "None"]),
    status: z.enum(["single", "married_filing_jointly", "head_of_household"]),
    rates: z.array(rate.nullable()).length(3),
  }),
  category: item.extend({
    kind: z.enum(["Spending", "Retirement", "Savings"]),
    items: z.array(item),
  }),
  goal: z.strictObject({
    name,
    target: amount,
    deadline: z.string().regex(/^(\d{4}-(0[1-9]|1[0-2]))?$/),
    category: name,
  }),
  retirement: z.strictObject({
    age: z.int().min(0).max(110),
    end: z.int().min(1).max(110),
    contribution: amount.nullable(),
    balance: amount,
    growth: rate,
    inflation: rate,
    withdraw: rate,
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
    if (!p.salary || !p.retire || !p.cats.length)
      throw Error(`${p.year}: missing settings, retirement or categories.`);
    if (p.goals.some((g) => !p.cats.some((c) => c.name === g.category)))
      throw Error(`${p.year}: unknown goal category.`);
  }
  return plans;
}
