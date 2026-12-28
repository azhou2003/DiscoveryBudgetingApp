import { months, sum } from "./plan.js";

export const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

export function goalDates(goal, year) {
  return {
    startMonth: goal.startMonth ?? `${year}-01`,
    endMonth: goal.deadline
      ? goal.deadline.slice(0, 7)
      : (goal.endMonth ?? `${year}-12`),
  };
}

export function goalPeriodLabel(goal, year) {
  const { startMonth, endMonth } = goalDates(goal, year);
  const [startYear, start] = startMonth.split("-").map(Number);
  const [endYear, end] = endMonth.split("-").map(Number);
  if (startMonth === endMonth) return `${months[end - 1]} ${endYear}`;
  const first = months[start - 1].slice(0, 3);
  const last = months[end - 1].slice(0, 3);
  return startYear === endYear
    ? `${first}–${last} ${endYear}`
    : `${first} ${startYear} – ${last} ${endYear}`;
}

export function goalMilestoneLabel(year, month) {
  if (month >= 0) return months[month];
  const date = new Date(year, month, 1);
  return `${months[date.getMonth()]} ${date.getFullYear()}`;
}

function goalOffsets(goal, year) {
  const { startMonth, endMonth } = goalDates(goal, year);
  function offset(value) {
    const [y, m] = value.split("-").map(Number);
    return (y - year) * 12 + m - 1;
  }
  return [offset(startMonth), offset(endMonth)];
}

const cents = (value) => Math.round(value * 100);

// Prior amounts end in December immediately before this plan year.
function deadlineTotals(target, amounts, priorAmounts, first, last) {
  let total = 0;
  let reached;
  for (let m = Math.max(first, -priorAmounts.length); m <= last; m++) {
    total += cents((m < 0 ? priorAmounts.at(m) : amounts[m]) ?? 0);
    if (reached === undefined && total >= target) reached = m;
  }
  return { total, reached };
}

export function monthlyGoal(goal, year, amounts, month, priorAmounts = []) {
  const [start, end] = goalOffsets(goal, year);
  if (month < start) return { notStarted: true };
  if (!goal.deadline && month > end) return { ended: true };

  const target = cents(goal.target);
  const actual = cents(amounts[month] ?? 0);
  if (!goal.deadline)
    return {
      total: actual / 100,
      completed: actual >= target,
      short: Math.max(0, target - actual) / 100,
    };

  const overdue = month > end;
  const { total, reached } = deadlineTotals(
    target,
    amounts,
    priorAmounts,
    start,
    Math.min(month, end),
  );
  const needed = overdue
    ? 0
    : Math.ceil(Math.max(0, target - (total - actual)) / (end - month + 1));
  return {
    total: total / 100,
    needed: needed / 100,
    overdue,
    reached,
    completed: total >= target,
    short: Math.max(0, overdue ? target - total : needed - actual) / 100,
  };
}

export function goalProgress(goal, year, amounts, priorAmounts = []) {
  if (!amounts) return null;
  const [start, end] = goalOffsets(goal, year);
  const first = Math.max(0, start);
  const last = Math.min(end, 11);
  if (last < first) return null;

  const target = cents(goal.target);
  if (!goal.deadline) {
    const values = amounts.slice(first, last + 1).map(cents);
    const hits = values.filter((v) => v >= target).length;
    const monthCount = last - first + 1;
    return {
      hits,
      monthCount,
      gap: sum(values, (v) => Math.max(0, target - v)) / 100,
      actual: sum(values) / 100,
      target: (target * monthCount) / 100,
    };
  }
  const { total, reached } = deadlineTotals(
    target,
    amounts,
    priorAmounts,
    start,
    last,
  );
  const expected = Math.round((target * (last - start + 1)) / (end - start + 1));
  return {
    continues: end > 11,
    reached,
    gap: Math.max(0, expected - total) / 100,
    actual: total / 100,
    target: target / 100,
  };
}
