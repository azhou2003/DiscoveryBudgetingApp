import { months, sum } from "./plan.js";

export const daysInMonth = (year, month) => new Date(year, month, 0).getDate();
export function deadlineDate(value) {
  if (value.length !== 7) return value;
  const [year, month] = value.split("-").map(Number);
  return `${value}-${daysInMonth(year, month)}`;
}

export function deadlineLabel(value) {
  const [year, month, day] = deadlineDate(value).split("-").map(Number);
  return `${months[month - 1]} ${day}, ${year}`;
}

const cents = (value) => Math.round(value * 100);

// Use the same cent precision as the annual review. A deadline bar tracks
// cumulative progress, while the monthly pace reflects what is still needed.
export function monthlyGoal(goal, year, amounts, month) {
  const report = goalProgress(goal, year, amounts);
  const target = cents(goal.target);
  const remaining = goal.deadline ? (report?.duration ?? 0) - month : 1;
  const prior = goal.deadline ? sum(amounts.slice(0, month), cents) : 0;
  const actual = cents(amounts[month]);
  const needed =
    remaining > 0 ? Math.ceil(Math.max(0, target - prior) / remaining) : 0;
  const total = remaining > 0 ? (prior + actual) / 100 : (report?.actual ?? 0);
  return {
    total,
    needed: needed / 100,
    overdue: remaining <= 0,
    reached: report?.reached <= month ? report.reached : undefined,
    completed: total >= target / 100,
    short: remaining > 0 ? Math.max(0, needed - actual) / 100 : report?.gap,
  };
}

export function goalProgress(goal, year, amounts) {
  if (!amounts) return null;
  const target = cents(goal.target);
  const values = amounts.map(cents);
  if (!goal.deadline) {
    const hits = values.filter((v) => v >= target).length;
    const gap = sum(values, (v) => Math.max(0, target - v));
    return {
      hits,
      gap: gap / 100,
      actual: sum(values) / 100,
      target: (target * 12) / 100,
    };
  }
  const [dueYear, month] = goal.deadline.split("-").map(Number);
  const duration = (dueYear - year) * 12 + month;
  if (duration <= 0) return null;
  let total = 0,
    reached;
  values.slice(0, duration).forEach((v, i) => {
    total += v;
    if (total >= target && reached === undefined) reached = i;
  });
  const gap = Math.max(
    0,
    Math.round((target * Math.min(12, duration)) / duration) - total,
  );
  return {
    duration,
    reached,
    gap: gap / 100,
    actual: total / 100,
    target: target / 100,
  };
}
