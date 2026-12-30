import { months, share } from "./plan.js";

const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
const amount = (n) => dollars.format(n).replace(/\.00$/, "");
const highest = (rows) =>
  rows.reduce((best, r) => (!best || r.actual > best.actual ? r : best), null);
const themes = {
  Entertainment: ["Encore, please", "tickets"],
  Travel: ["Out of office", "travel"],
  Food: ["A full table", "food"],
  Giving: ["Big heart energy", "heart"],
  Savings: ["A little more for later", "savings"],
  Retirement: ["Future you says thanks", "future"],
};

// Prefer distinctive moments. Rotate similarly ranked stories without reshuffling on refresh.
export function yearWraps(report, year, savings = false) {
  const { periods, actual, totals } = report;
  const selected = [];
  const income = savings ? [] : (report.incomeEvents ?? []);
  if (income.length) {
    const biggestIncome = income.reduce((best, event) =>
      event.net > best.net ? event : best,
    );
    const month = months[biggestIncome.month];
    selected.push({
      kind: "income",
      icon: "income",
      title: income.length === 1 ? "A little extra" : "Extra income added up",
      value: amount(report.extraIncome),
      detail: income.length === 1
        ? `${biggestIncome.name} in ${month} was your one-time income this year, after any estimated tax.`
        : `${income.length} income events boosted your take-home. ${biggestIncome.name} in ${month} was the biggest, at ${amount(biggestIncome.net)} after any estimated tax.`,
      month: biggestIncome.month,
    });
  }
  if (!actual) return selected;
  const stories = [];
  const add = (kind, score, title, value, detail, month, icon = kind) => {
    stories.push({ kind, score, title, value, detail, month, icon });
  };
  const purchases = periods.flatMap((r) =>
    r.entries.filter((c) => c.once).map((c) => ({ ...c, month: r.index })),
  );
  const biggest = highest(purchases);
  if (biggest) {
    const month = periods[biggest.month];
    add(
      "surprise",
      8 + Math.min(3, ((biggest.actual * 12) / actual) * 10),
      "Spontaneous Spend",
      amount(biggest.actual),
      `${biggest.name} in ${month.name} was your biggest off-budget buy of ${year}.`,
      month.index,
    );
  }
  const average = actual / 12;
  const low = Math.min(...periods.map((r) => r.actual));
  if (
    !savings &&
    low < average - 0.01 &&
    periods.filter((r) => r.actual === low).length === 1
  ) {
    const quiet = periods.find((r) => r.actual === low);
    add(
      "quiet",
      7 + Math.min(3, 10 * (1 - low / average)),
      "Your wallet took a breather",
      quiet.name,
      `You spent ${amount(low)}, ${amount(average - low)} below your monthly average. Your lightest month of the year.`,
      quiet.index,
    );
  }
  const groups = totals.filter((c) => c.index !== "once" && c.actual > 0);
  for (const group of groups) {
    const rows = periods.map((r) => ({
      actual: r.entries.find((c) => c.index === group.index).actual,
      index: r.index,
    }));
    const peak = highest(rows);
    if (rows.filter((r) => r.actual === peak.actual).length !== 1) continue;
    const theme = Object.hasOwn(themes, group.name) ? themes[group.name] : null;
    const [title, icon] = theme ?? ["A standout month", "star"];
    const score =
      (theme ? 7 : 4) + Math.min(4, (12 * peak.actual) / group.actual - 1);
    add(
      "category",
      score,
      title,
      periods[peak.index].name,
      `${group.name} peaked at ${amount(peak.actual)}. That one month made up ${share(peak.actual, group.actual)} of your annual ${group.name} total.`,
      peak.index,
      icon,
    );
  }
  const best = highest(
    periods.map((r) => ({
      ...r,
      actual: savings ? -r.difference : r.difference,
    })),
  );
  if (
    best.actual > 0 &&
    periods.filter(
      (r) =>
        Math.abs(r.difference - (savings ? -best.actual : best.actual)) < 0.001,
    ).length === 1
  ) {
    add(
      "beat",
      savings ? 10 : 6,
      savings ? "A gift to future you" : "Room to spare",
      amount(best.actual),
      savings
        ? `You put away that much extra in ${best.name}, your biggest leap past your savings plan.`
        : `That’s how far under budget you finished in ${best.name}, your biggest cushion all year.`,
      best.index,
    );
  }
  let streak = 0,
    longest = 0,
    end = 0;
  for (const r of periods) {
    const good = savings
      ? r.actual > 0
      : r.planned > 0 && r.actual <= r.planned;
    streak = good ? streak + 1 : 0;
    if (streak > longest) {
      longest = streak;
      end = r.index;
    }
  }
  if (longest >= 2)
    add(
      "streak",
      longest < 12 ? 7 : 5,
      "On a roll",
      `${longest} months`,
      `From ${periods[end - longest + 1].name} through ${periods[end].name}, you ${savings ? "put money away" : "stayed within budget"} every single month.`,
    );

  const top = highest(groups);
  if (top && top.actual < actual && top.actual === highest(totals).actual)
    add(
      "mix",
      4,
      savings ? "First in line" : "The main character",
      share(top.actual, actual),
      `${top.name} accounted for ${amount(top.actual)} of the ${amount(actual)} you ${savings ? "put away" : "spent"} this year.`,
    );
  const threshold = [
    1000000, 500000, 250000, 100000, 50000, 25000, 10000, 5000, 1000, 500, 100,
    50, 10, 1,
  ].find((n) => n <= actual);
  let running = 0;
  const halfway = periods.find(
    (r) =>
      (running += r.actual) >=
      (savings && threshold ? threshold : actual / 2) - 0.0001,
  );
  add(
    "milestone",
    savings ? 6 : 3,
    savings && threshold ? "Milestone unlocked" : "Halfway there",
    halfway.name,
    savings && threshold
      ? `By the end of ${halfway.name}, your contributions for the year had reached ${amount(threshold)}.`
      : `By the end of ${halfway.name}, you’d ${savings ? "saved" : "spent"} at least half of your annual total.`,
    halfway.index,
  );
  const days = new Date(Date.UTC(year, 1, 29)).getUTCDate() === 29 ? 366 : 365;
  add(
    "daily",
    2,
    savings ? "Small steps add up" : "A day in the life",
    actual / days < 0.005 ? "< $0.01" : amount(actual / days),
    `That’s your ${savings ? "savings" : "spending"} per day, averaged across all ${days} days of ${year}.`,
  );
  const active = periods.filter((r) => r.actual > 0);
  if (active.length < 12 || longest < 2)
    add(
      "active",
      1,
      "Mark the calendar",
      `${active.length} ${active.length === 1 ? "month" : "months"}`,
      `${savings ? "Contributions" : "Expenses"} showed up in ${active.length} of the year’s 12 months.`,
    );

  const ranked = stories.sort((a, b) => b.score - a.score);
  while (selected.length < 3) {
    const choices = ranked.filter(
      (s) => !selected.some((p) => p.kind === s.kind),
    );
    const distinct = choices.filter(
      (s) =>
        s.month === undefined || !selected.some((p) => p.month === s.month),
    );
    const pool = distinct.length ? distinct : choices;
    const contenders = pool.filter((s) => pool[0].score - s.score < 1.5);
    selected.push(
      contenders[
        (year + Math.round(actual) + selected.length) % contenders.length
      ],
    );
  }
  return selected;
}
