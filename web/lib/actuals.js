import { calculate, months, sum } from "./plan.js";
import { goalDates } from "./goals.js";

// Compare at cent precision so fractional monthly allocations don't create
// spurious over/under indicators.
const round = (n) => Math.round(n * 100) / 100;

export function recordActual(category, month, index, value) {
  function write(source) {
    const actuals = { ...source.actuals };
    if (value === null) delete actuals[month];
    else actuals[month] = round(value);
    return { ...source, actuals };
  }
  if (index === -1) return write(category);
  return {
    ...category,
    items: category.items.map((s, i) => (i === index ? write(s) : s)),
  };
}

function summarize(rows) {
  const planned = round(sum(rows, (r) => r.planned));
  const actual = round(sum(rows, (r) => r.actual));
  const recorded = sum(rows, (r) => r.recorded);
  return { planned, actual, difference: round(planned - actual), recorded };
}

export function goalAmounts(plan, calc, goal) {
  const index = plan.cats.findIndex((c) => c.name === goal.category);
  const category = plan.cats[index];
  if (!category) return null;
  if (goal.subcategory) {
    const item = category.items.findIndex((s) => s.name === goal.subcategory);
    if (item < 0) return null;
    return calc.rows.map((r, m) =>
      round(
        category.items[item].actuals?.[m] ?? r.cats[index].items[item].applied,
      ),
    );
  }
  return calc.rows.map(
    (r, m) => compare(plan.cats[index], r.cats[index], m, index).actual,
  );
}

export function trackedGoals(plan, calc, plans) {
  const calculations = new Map();
  const tracked = [];
  const owners = [plan, ...Object.values(plans).filter((p) => p.year < plan.year)];
  for (const owner of owners) {
    owner.goals.forEach((g, index) => {
      const { endMonth } = goalDates(g, owner.year);
      if (owner !== plan && (!g.startMonth || endMonth < `${plan.year}-01`))
        return;

      const amounts = goalAmounts(plan, calc, g);
      const priorAmounts = [];
      if (amounts && g.deadline) {
        for (let year = owner.year; year < plan.year; year++) {
          const earlier = plans[year];
          let values;
          if (earlier) {
            if (!calculations.has(year))
              calculations.set(year, calculate(earlier));
            values = goalAmounts(earlier, calculations.get(year), g);
          }
          priorAmounts.push(...(values ?? Array(12).fill(0)));
        }
      }
      tracked.push({ g, owner, index, amounts, priorAmounts });
    });
  }
  return tracked;
}

function compare(category, budget, month, index) {
  const planned = round(budget.total);
  const lines = category.items.map((s, i) => ({
    name: s.name,
    index: i,
    planned: round(budget.items[i].applied),
    value: s.actuals?.[month],
  }));
  const remainder = Math.max(0, round(planned - budget.parts));
  const other = category.actuals?.[month];
  // Category-only plans can be logged in one field. Once itemized, never
  // add an unallocated category allowance on top of recorded purchases.
  const itemized = lines.some((line) => line.value !== undefined);
  lines.push({
    name: category.items.length ? "Other / unassigned" : category.name,
    index: -1,
    planned: remainder,
    value: other,
    fallback: itemized ? 0 : remainder,
  });
  const recorded = lines.filter((line) => line.value !== undefined).length;
  const actual = recorded
    ? round(sum(lines, (line) => line.value ?? line.fallback ?? line.planned))
    : planned;
  return {
    name: category.name,
    kind: category.kind,
    index,
    planned,
    actual,
    difference: round(planned - actual),
    recorded,
    lines,
  };
}

export function analyze(plan, calc, contributions = false) {
  const categories = plan.cats
    .map((c, index) => ({ c, index }))
    .filter(({ c }) =>
      contributions ? c.kind !== "Spending" : c.kind === "Spending",
    );
  const periods = calc.rows.map((row, m) => {
    const entries = categories.map(({ c, index }) =>
      compare(c, row.cats[index], m, index),
    );
    if (!contributions)
      row.spends.forEach((spend, i) => {
        entries.push({
          index: `once-${i}`,
          name: spend.name,
          once: true,
          planned: 0,
          actual: spend.amount,
          difference: -spend.amount,
          recorded: 1,
        });
      });
    return { ...summarize(entries), entries, name: months[m], index: m };
  });
  const totals = categories.map(({ c, index }, i) => ({
    ...summarize(periods.map((r) => r.entries[i])),
    name: c.name,
    index,
  }));
  const oneTime = periods.flatMap((period) =>
    period.entries.filter((c) => c.once),
  );
  if (oneTime.length)
    totals.push({
      ...summarize(oneTime),
      name: "Spontaneous spending",
      index: "once",
    });
  const report = { ...summarize(periods), periods, totals };
  if (!contributions) {
    report.incomeEvents = calc.rows.flatMap((row) => row.incomeEvents);
    report.extraIncome = round(sum(report.incomeEvents, (event) => event.net));
    // Add back payroll expenses before subtracting actual spending so those
    // expenses are counted only once.
    report.takeHome = round(sum(calc.rows, (row) => row.net));
    report.payrollSpending = round(
      sum(calc.rows, (row) =>
        sum(categories, ({ index }) => row.cats[index].payroll),
      ),
    );
    report.income = round(report.takeHome + report.payrollSpending);
    report.incomeBalance = round(report.income - report.actual);
  }
  return report;
}
