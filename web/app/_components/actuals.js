import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Pencil,
  Sparkles,
  TrendingUp,
  CalendarDays,
  Target,
  ArrowUpRight,
  Ticket,
  Plane,
  Utensils,
  Heart,
  Leaf,
  Star,
  Flag,
  Sun,
  Flame,
  PiggyBank,
  Trophy,
  CircleDollarSign,
} from "lucide-react";
import { analyze, recordActual, trackedGoals } from "../../lib/actuals";
import {
  goalMilestoneLabel,
  goalPeriodLabel,
  goalProgress,
} from "../../lib/goals";
import { yearWraps } from "../../lib/wraps";
import { months, share, sum, exactMoney as format } from "../../lib/plan";
import { Num } from "./controls";
import SpendEditor from "./spend-editor";

function Difference({ row, contributions }) {
  const d = row.difference;
  if (!d) return <small>On plan</small>;
  const favorable = contributions ? d < 0 : d > 0;
  const label = contributions
    ? d < 0
      ? "extra"
      : "short"
    : d > 0
      ? "under"
      : "over";
  return (
    <strong className={favorable ? "favorable" : "unfavorable"}>
      <span className="amount">{format(Math.abs(d))}</span> {label}
    </strong>
  );
}

function Summary({ row, contributions }) {
  const d = row.difference;
  const label = contributions
    ? d > 0
      ? "Below savings plan"
      : "Above savings plan"
    : d > 0
      ? "Under budget"
      : "Over budget";
  return (
    <div className="balance budget-banner month-summary">
      <div>
        <span>{contributions ? "Contributed" : "Spent"}</span>
        <div className="big">{format(row.actual)}</div>
      </div>
      <div className="banner-figures">
        <div className="between">
          <span>Planned</span>
          <b>{format(row.planned)}</b>
        </div>
        <div className="between">
          <span>{d ? label : "On plan"}</span>
          <b>{d ? format(Math.abs(d)) : "✓"}</b>
        </div>
        <div className="month-meter" aria-hidden="true">
          <span
            style={{
              width: `${(100 * Math.min(row.actual, row.planned)) / Math.max(row.actual, row.planned, 0.01)}%`,
            }}
          />
          {row.actual > row.planned && <i />}
        </div>
      </div>
    </div>
  );
}

function Entries({ p, change, m, period, contributions }) {
  const [help, setHelp] = useState(false);
  const [purchase, setPurchase] = useState(null);
  const regular = period.entries.filter((c) => !c.once);
  const purchases = contributions
    ? []
    : (p.spends ?? [])
        .map((s, index) => ({ ...s, index }))
        .filter((s) => s.month === m);
  function edit(category, index, value) {
    change({
      cats: p.cats.map((c, i) =>
        i === category ? recordActual(c, m, index, value) : c,
      ),
    });
  }
  return (
    <>
      <Summary row={period} contributions={contributions} />
      {!!purchases.length && (
        <section className="purchase-list">
          <div className="between">
            <span className="inline">
              <Sparkles />
              One-time spending
            </span>
            <b>{format(sum(purchases, (s) => s.amount))}</b>
          </div>
          {purchases.map((s) => (
            <button
              key={s.index}
              aria-label={`Edit ${s.name}, ${format(s.amount)}`}
              onClick={() => setPurchase(s)}
            >
              <span>{s.name}</span>
              <b>{format(s.amount)}</b>
              <Pencil />
            </button>
          ))}
        </section>
      )}
      {purchase && (
        <SpendEditor
          existing={purchase}
          month={m}
          close={() => setPurchase(null)}
          save={(value) => {
            const spends = [...p.spends];
            if (value) spends[purchase.index] = value;
            else spends.splice(purchase.index, 1);
            change({ spends });
            setPurchase(null);
          }}
        />
      )}
      <div className="between entry-heading">
        <h2>{contributions ? "Contributions" : "Spending by category"}</h2>
        <button
          aria-expanded={help}
          aria-label="How to enter actuals"
          onClick={() => setHelp(!help)}
        >
          <CircleHelp />
        </button>
      </div>
      {help && (
        <p className="budget-help">
          Enter {months[m]} amounts only. Blank items follow the plan. Enter 0
          for none, or clear an entry to restore the planned amount.
        </p>
      )}
      {!regular.length ? (
        <p className="block">
          Add a {contributions ? "savings or retirement" : "spending"} category
          in Plan to enter amounts here.
        </p>
      ) : (
        <div className={`ledger ${contributions ? "" : "spending-variance"}`}>
          {regular.map((c) => (
            <details key={c.index}>
              <summary>
                <span>
                  {c.name}
                  <small>
                    Plan <span className="amount">{format(c.planned)}</span>
                    {c.recorded ? ` · ${c.recorded} entered` : ""}
                  </small>
                </span>
                <span>
                  <span className="amount">{format(c.actual)}</span>
                  <Difference row={c} contributions={contributions} />
                </span>
                <ChevronDown />
              </summary>
              <div className="entry-fields">
                <div className="entry-row muted">
                  <small>Item</small>
                  <small>Planned</small>
                  <small>Actual ($)</small>
                </div>
                {c.lines.map((line) => (
                  <div key={line.index} className="entry-row">
                    <span>{line.name}</span>
                    <span className="amount">{format(line.planned)}</span>
                    <Num
                      hideLabel
                      unit=""
                      step={0.01}
                      label={`${months[m]} ${c.name} ${line.name} actual`}
                      placeholder={String(line.fallback ?? line.planned)}
                      value={line.value}
                      onChange={(value) => edit(c.index, line.index, value)}
                    />
                  </div>
                ))}
                {c.lines.length > 1 && c.lines.at(-1).planned > 0 && (
                  <small className="muted">
                    Once you enter an item, unassigned money counts only if you
                    record it under Other.
                  </small>
                )}
              </div>
            </details>
          ))}
        </div>
      )}
    </>
  );
}

function YearHero({ report, contributions }) {
  const [help, toggle] = useState(false);
  const balance = report.incomeBalance;
  const status =
    balance < 0
      ? "Spending over income"
      : balance > 0
        ? "Income after spending"
        : "Spending equals income";
  return (
    <section className={`review-hero ${contributions ? "saving-hero" : ""}`}>
      <svg
        className="review-art"
        viewBox="0 0 1000 115"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {["#b4e1bc", "#68c6a6", "#388e7c", "#f7bc66"].map((color, i) => (
          <path
            key={color}
            d={`M-10 ${38 + i * 22} C 150 ${171 - i * 28}, 264 ${-57 + i * 26}, 470 ${49 + i * 16} S 780 ${125 - i * 23}, 1010 ${6 + i * 31} L1010 120 H-10Z`}
            fill={color}
          />
        ))}
      </svg>
      <div>
        <div className="hero-label">
          {contributions ? "You saved and invested" : status}
          {!contributions && (
            <button
              aria-label="How income is compared"
              aria-expanded={help}
              onClick={() => toggle(!help)}
            >
              <CircleHelp />
            </button>
          )}
        </div>
        <div className={`big ${balance < 0 ? "deficit" : ""}`}>
          {format(contributions ? report.actual : Math.abs(balance))}
        </div>
        {help && !contributions && (
          <small>
            Take-home pay {report.incomeEvents.length > 0 ? "including one-time income " : ""}
            {report.payrollSpending > 0
              ? `plus ${format(report.payrollSpending)} in payroll expenses `
              : ""}
            minus spending, before transfers to savings.
          </small>
        )}
      </div>
      <div className="hero-figures banner-figures">
        {!contributions && (
          <div className="between">
            <span>
              {report.payrollSpending
                ? "Income for spending"
                : report.incomeEvents.length ? "Take-home pay + extra income" : "Take-home pay"}
            </span>
            <b>{format(report.income)}</b>
          </div>
        )}
        <div className="between">
          <span>{contributions ? "Savings target" : "Total spent"}</span>
          <b>{format(contributions ? report.planned : report.actual)}</b>
        </div>
        {!contributions && (
          <div className="between">
            <span>Planned spending</span>
            <b>{format(report.planned)}</b>
          </div>
        )}
        <div className="between">
          <span>{contributions ? "Against target" : "Against budget"}</span>
          <Difference row={report} contributions={contributions} />
        </div>
      </div>
    </section>
  );
}

function Highlights({ report, contributions }) {
  const peak = Math.max(...report.periods.map((r) => r.actual));
  const leaders = report.periods.filter((r) => r.actual === peak);
  const hits = report.periods.filter((r) =>
    contributions ? r.difference <= 0 : r.difference >= 0,
  );
  const equal = leaders.length === 12;
  return (
    <div className="year-stats">
      <section>
        <div>
          <CalendarDays />
          Monthly average
        </div>
        <strong className="amount">{format(report.actual / 12)}</strong>
        <small>{contributions ? "Saved" : "Spent"} across 12 months</small>
      </section>
      <section>
        <div>
          <TrendingUp />
          {equal
            ? "Steady all year"
            : contributions
              ? "Most saved"
              : "Highest spending"}
        </div>
        <strong>{equal ? "12 months" : leaders[0].name}</strong>
        <small>
          <span className="amount">{format(peak)}</span>
          {leaders.length > 1
            ? ` in ${equal ? "every month" : `${leaders.length} months`}`
            : contributions
              ? " contributed"
              : " spent"}
        </small>
      </section>
      <section>
        <div>
          <Target />
          {contributions ? "Savings plan met" : "Within budget"}
        </div>
        <strong>
          {hits.length} <span>/ 12 months</span>
        </strong>
        <div className="month-dots">
          {report.periods.map((r) => (
            <span
              key={r.index}
              title={`${r.name} · ${hits.includes(r) ? "On target" : "Off target"}`}
              data-hit={hits.includes(r)}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

const palette = [
  "#236653",
  "#efa854",
  "#78b8a4",
  "#a798ca",
  "#d47757",
  "#9cb477",
];
function CategoryChart({ categories, contributions }) {
  const [focus, setFocus] = useState(null);
  const sorted = categories
    .filter((c) => c.actual > 0)
    .sort((a, b) => b.actual - a.actual);
  const total = sum(sorted, (c) => c.actual);
  const parts =
    sorted.length <= 6
      ? sorted
      : [
          ...sorted.slice(0, 5),
          {
            name: "All other categories",
            index: "other",
            actual: sum(sorted.slice(5), (c) => c.actual),
          },
        ];
  const active = parts[focus] ?? parts[0];
  let start = 0;
  const stops = parts.map(({ actual }, i) => {
    const end = start + (100 * actual) / total;
    const segment = `${palette[i]} ${start}% ${end}%`;
    start = end;
    return segment;
  });
  return (
    <section className="category-chart">
      <h2>{contributions ? "How you saved" : "Where it went"}</h2>
      {active ? (
        <div className="mix-chart">
          <div
            className="donut"
            style={{ background: `conic-gradient(${stops.join(",")})` }}
            aria-hidden="true"
          >
            <div>
              <strong>{share(active.actual, total)}</strong>
              <small>{active.name}</small>
            </div>
          </div>
          <div className="mix-list">
            {parts.map((c, i) => (
              <button
                key={c.index}
                aria-pressed={active === c}
                aria-label={`${c.name}, ${format(c.actual)}, ${share(c.actual, total)}`}
                onClick={() => setFocus(i)}
                onMouseEnter={() => setFocus(i)}
                onFocus={() => setFocus(i)}
              >
                <i style={{ background: palette[i] }} />
                <span>{c.name}</span>
                <b>{format(c.actual)}</b>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="muted">
          No {contributions ? "contributions" : "spending"} this year.
        </p>
      )}
    </section>
  );
}

function AnnualChart({ report, contributions, openMonth }) {
  const [active, setActive] = useState(null);
  const [running, setRunning] = useState(false);
  const periods = running
    ? report.periods.map((r, i) => {
        const toDate = report.periods.slice(0, i + 1);
        return {
          ...r,
          actual: sum(toDate, (t) => t.actual),
          planned: sum(toDate, (t) => t.planned),
        };
      })
    : report.periods;
  const month = periods[active];
  const max = Math.max(1, ...periods.flatMap((r) => [r.actual, r.planned]));
  const actualLabel = contributions ? "Contributed" : "Spent";
  const points = (key) =>
    periods
      .map((r, i) => `${i * 10 + 5},${100 - (100 * r[key]) / max}`)
      .join(" ");
  return (
    <section
      className="annual-chart"
      aria-label="Monthly plan compared with actual amounts"
    >
      <div className="between">
        <h2>{contributions ? "Savings" : "Spending"} trend</h2>
        <div className="segments">
          <button aria-pressed={!running} onClick={() => setRunning(false)}>
            Monthly
          </button>
          <button aria-pressed={running} onClick={() => setRunning(true)}>
            Cumulative
          </button>
        </div>
      </div>
      <div>
        <div className="chart-caption">
          <span className="actual-key">
            {actualLabel} {month && format(month.actual)}
          </span>
          <span className="plan-key">
            Planned {month && format(month.planned)}
          </span>
          <span>
            {month
              ? `${running ? "Through " : ""}${month.name}`
              : "Select a month to review"}
          </span>
        </div>
        <div
          className="monthly-bars"
          onMouseLeave={() => setActive(null)}
          onBlur={() => setActive(null)}
        >
          {running && (
            <svg
              className="running-chart"
              viewBox="0 0 120 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <polygon
                points={`5,100 ${points("actual")} 115,100`}
                fill="#dcebdd"
              />
              <polyline
                points={points("actual")}
                fill="none"
                stroke="var(--green)"
                strokeWidth="4"
                vectorEffect="non-scaling-stroke"
              />
              <polyline
                points={points("planned")}
                fill="none"
                stroke="#d98823"
                strokeWidth="3"
                strokeDasharray="6 5"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          )}
          {periods.map((r) => (
            <button
              key={r.index}
              aria-label={`${r.name.slice(0, 3)}: ${actualLabel} ${format(r.actual)}, planned ${format(r.planned)} ${running ? "through" : "in"} ${r.name}. Review month`}
              onFocus={() => setActive(r.index)}
              onMouseEnter={() => setActive(r.index)}
              onClick={() => openMonth(r.index)}
            >
              <span className="bar-track">
                {!running && (
                  <>
                    <span style={{ height: `${(100 * r.actual) / max}%` }} />
                    <i style={{ bottom: `${(100 * r.planned) / max}%` }} />
                  </>
                )}
              </span>
              <span>{r.name.slice(0, 3)}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function Breakdown({ rows, title, contributions, openMonth }) {
  const max = Math.max(...rows.map((r) => Math.abs(r.difference)), 0.01);
  const Component = openMonth ? "button" : "div";
  return (
    <section
      className={`report-panel ${contributions ? "" : "spending-variance"}`}
    >
      <h2>{title}</h2>
      {rows.map((r) => {
        const favorable = contributions ? r.difference < 0 : r.difference > 0;
        return (
          <Component
            key={r.index}
            className="report-row"
            onClick={openMonth ? () => openMonth(r.index) : undefined}
          >
            <span>
              {r.name}
              <small className="row-amount">{format(r.actual)}</small>
            </span>
            <span className="variance-bar" aria-hidden="true">
              <span
                className={favorable ? "gain" : "loss"}
                style={{ width: `${(50 * Math.abs(r.difference)) / max}%` }}
              />
            </span>
            <Difference row={r} contributions={contributions} />
            {openMonth && <ChevronRight />}
          </Component>
        );
      })}
    </section>
  );
}

const wrapIcons = {
  surprise: Sparkles,
  quiet: Leaf,
  tickets: Ticket,
  travel: Plane,
  food: Utensils,
  heart: Heart,
  savings: PiggyBank,
  future: Leaf,
  star: Star,
  beat: Trophy,
  streak: Flame,
  mix: Star,
  milestone: Flag,
  daily: Sun,
  active: CalendarDays,
  income: CircleDollarSign,
};

function Wraps({ report, year, contributions, openMonth, openIncomeMonth }) {
  const stories = yearWraps(report, year, contributions);
  if (!stories.length) return null;
  return (
    <section className="wraps" aria-label={`${year} highlights`}>
      {stories.map(({ kind, icon, title, value, detail, month }) => {
        const Icon = wrapIcons[icon];
        const Card = month === undefined ? "article" : "button";
        return (
          <Card
            key={kind}
            className="wrap"
            onClick={month === undefined ? undefined : () =>
              (kind === "income" ? openIncomeMonth : openMonth)(month)
            }
          >
            <span className="wrap-symbol">
              <Icon />
            </span>
            <span className="wrap-title">{title}</span>
            <strong>{value}</strong>
            <span>{detail}</span>
            {month !== undefined && (
              <span className="wrap-link">
                View {months[month]} <ArrowUpRight />
              </span>
            )}
          </Card>
        );
      })}
    </section>
  );
}

function GoalReview({ p, calc, plans }) {
  const cards = trackedGoals(p, calc, plans)
    .map(({ g, owner, index, amounts, priorAmounts }) => {
      const result = goalProgress(g, p.year, amounts, priorAmounts);
      if (!result) return null;
      const { actual, target, gap, hits, reached, monthCount, continues } = result;
      const done = g.deadline ? reached !== undefined : hits === monthCount;
      const Icon = done ? Trophy : Target;
      let status;
      if (!g.deadline) {
        const count = `${monthCount} ${monthCount === 1 ? "month" : "months"}`;
        status = `${hits} of ${count} met${gap ? ` · ${format(gap)} short across missed months` : ""}`;
      } else if (done) {
        status = `Goal reached in ${goalMilestoneLabel(p.year, reached)}`;
      } else if (continues) {
        status = `${gap ? `${format(gap)} behind pace` : "On track"} · ${format(target - actual)} to go`;
      } else {
        status = `${format(gap)} short by the deadline`;
      }
      return (
        <article key={`${owner.year}-${index}`} className="goal-result">
          <div className="between">
            <b>{g.name}</b>
            <Icon aria-hidden="true" />
          </div>
          <small>
            {g.category}
            {g.subcategory && ` / ${g.subcategory}`}
            {!g.deadline && (
              <> · <span className="amount">{format(g.target)}</span> monthly</>
            )}
          </small>
          <small>{goalPeriodLabel(g, owner.year)}</small>
          <strong>
            <span className="amount">{format(actual)}</span>{" "}
            <small>
              of <span className="amount">{format(target)}</span>
            </small>
          </strong>
          <progress
            aria-label={g.name}
            value={hits ?? Math.min(actual, target)}
            max={monthCount ?? (target || 1)}
          />
          <span className={gap ? "goal-gap" : ""}>{status}</span>
        </article>
      );
    })
    .filter(Boolean);
  if (!cards.length) return null;
  return (
    <section className="report-panel">
      <h2>Goal progress</h2>
      <div className="goal-results">{cards}</div>
    </section>
  );
}

function YearReport({ report, contributions, openMonth, openIncomeMonth, p, calc, plans }) {
  const year = p.year;
  const categories = report.totals.filter((c) => c.planned || c.actual);
  return (
    <>
      <YearHero {...{ report, contributions }} />
      {report.actual || report.planned ? (
        <Highlights {...{ report, contributions }} />
      ) : (
        <p className="block">
          No {contributions ? "contributions" : "spending"} yet. Add amounts in
          Plan or Actuals to see your highlights.
        </p>
      )}
      <div className="review-graphs">
        <AnnualChart {...{ report, contributions, openMonth }} />
        <CategoryChart {...{ categories, contributions }} />
      </div>
      <Wraps {...{ report, year, contributions, openMonth, openIncomeMonth }} />
      <GoalReview {...{ p, calc, plans }} />
      <div className="grid report">
        <Breakdown
          title="By month"
          rows={report.periods}
          {...{ contributions, openMonth }}
        />
        {categories.length > 0 && (
          <Breakdown
            title="By category"
            rows={categories.sort(
              (a, b) => Math.abs(b.difference) - Math.abs(a.difference),
            )}
            contributions={contributions}
          />
        )}
      </div>
    </>
  );
}

export default function Actuals({
  p,
  calc,
  plans,
  m,
  change,
  annual,
  openMonth,
  openIncomeMonth,
  contributions,
}) {
  const report = analyze(p, calc, contributions);
  return (
    <div className="actuals">
      {annual ? (
        <YearReport
          p={p}
          calc={calc}
          plans={plans}
          key={`${p.year}-${contributions}`}
          {...{ report, contributions, openMonth, openIncomeMonth }}
        />
      ) : (
        <Entries
          key={`${p.year}-${m}-${contributions}`}
          {...{ p, m, change, contributions }}
          period={report.periods[m]}
        />
      )}
    </div>
  );
}
