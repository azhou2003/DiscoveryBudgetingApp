import { useState } from "react";
import {
  House,
  Car,
  ShoppingBasket,
  Wallet,
  Lightbulb,
  Leaf,
  PiggyBank,
  Plus,
  ArrowUpRight,
  ChevronRight,
  Shield,
  HeartPulse,
  Plane,
  Music,
  GraduationCap,
  Sparkles,
  Trash2,
  Split,
  CircleHelp,
  X,
} from "lucide-react";
import {
  months,
  money,
  sum,
  projection,
  row,
  employerMatch,
  plannedRetirement,
  budgetComparison,
  share,
  availableCategories,
  addCategory,
  removeCategory,
  hasName,
  calculate,
  splitAt,
  setSplit,
} from "../lib/plan";
import {
  Num,
  Choice,
  Modal,
  Category,
  Coverage,
  LimitNotice,
  Scope,
} from "./controls";

const icons = {
  Housing: House,
  Food: ShoppingBasket,
  Transportation: Car,
  Utilities: Lightbulb,
  Retirement: Leaf,
  Savings: PiggyBank,
  Insurance: Shield,
  Health: HeartPulse,
  Travel: Plane,
  Entertainment: Music,
  Education: GraduationCap,
};
export function SpendEditor({ existing, month, save, close }) {
  const [name, rename] = useState(existing?.name ?? "");
  const [amount, setAmount] = useState(existing?.amount ?? null);
  return (
    <Modal title="Spontaneous spend" close={close}>
      <p>
        Recorded once in {months[month]} as unplanned spending. You can go over
        budget.
      </p>
      <label>
        What was it?
        <input
          autoFocus
          maxLength={100}
          placeholder="Birthday gift, weekend trip…"
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
      </label>
      <Num
        label="Amount spent"
        value={amount}
        onChange={setAmount}
        step={0.01}
      />
      <div className="actions">
        {existing ? (
          <button className="danger" onClick={() => save(null)}>
            <Trash2 />
            Remove
          </button>
        ) : (
          <button onClick={close}>Cancel</button>
        )}
        <button
          className="primary"
          disabled={!name.trim() || Math.round(amount * 100) <= 0}
          onClick={() =>
            save({
              name: name.trim(),
              amount: Math.round(amount * 100) / 100,
              month,
            })
          }
        >
          {existing ? "Save changes" : "Add spend"}
        </button>
      </div>
    </Modal>
  );
}
function SplitEditor({ plan, m, annual, save, close }) {
  const [cats, stage] = useState(plan.cats);
  const destinations = cats.flatMap((c, i) =>
    [c, ...c.items].map((item, k) => ({
      item,
      i,
      j: k - 1,
      key: `${i}:${k - 1}`,
      label: k ? `${c.name} · ${item.name}` : c.name,
    })),
  );
  const overridden = (month) =>
    destinations.some(({ item }) => item.split?.changes[month] !== undefined);
  const [range, setRange] = useState(
    !annual && overridden(m) ? [m, m] : [-1, -1],
  );
  const [a, b] = range;
  const [draft, setDraft] = useState(null);
  const [category, pick] = useState("");
  const [sub, select] = useState("");
  const [adding, showAdd] = useState(false);
  const [help, showHelp] = useState(false);
  const shares =
    draft ??
    Object.fromEntries(
      destinations.map(({ key, item }) => [key, splitAt(item, a)]),
    );
  const change = (key, value) => setDraft({ ...shares, [key]: value });
  const selected = destinations.filter((d) => shares[d.key] !== false);
  const available = destinations.filter((d) => shares[d.key] === false);
  const options = available.filter((d) => String(d.i) === category);
  const target = options.find((d) => d.key === sub) ?? options[0];
  function apply(reset = false) {
    if (!reset && !draft) return cats;
    function write(item, key) {
      if (!item.split && (reset || shares[key] === false)) return item;
      const next = setSplit(item, range, reset ? undefined : shares[key]);
      if (a === -1)
        months.forEach((_, month) => {
          if (overridden(month))
            next.split.changes[month] = splitAt(item, month);
        });
      return next;
    }
    return cats.map((c, i) => ({
      ...write(c, `${i}:-1`),
      items: c.items.map((s, j) => write(s, `${i}:${j}`)),
    }));
  }
  const inherited = months.findIndex((_, i) => !overridden(i));
  const month = a >= 0 ? a : overridden(m) && inherited >= 0 ? inherited : m;
  const preview = calculate({ ...plan, cats: apply() });
  const pay = preview.rows[month];
  const allocated = sum(pay.cats, (c) => c.surplus);
  const picking = adding || !selected.length;
  return (
    <Modal
      className="category-editor split-editor"
      title="Whatever is left"
      close={close}
      tools={
        <button
          aria-label="Allocation help"
          aria-expanded={help}
          onClick={(e) => {
            e.currentTarget.closest("dialog").scrollTop = 0;
            showHelp(!help);
          }}
        >
          <CircleHelp />
        </button>
      }
    >
      {help && (
        <div className="budget-help">
          <p>
            After fixed budgets and one-time spending, the remaining money adds
            to the categories or subcategories you choose.
          </p>
          <p>
            Leave a percentage blank to split the unassigned share equally
            across all Auto entries. Monthly splits override the yearly default.
          </p>
        </div>
      )}
      <div className="edit-summary">
        <div>
          <small>{months[month]} available</small>
          <strong>{money(pay.surplusPool)}</strong>
        </div>
        <Scope
          compact
          range={range}
          setRange={(v) => {
            if (v[0] !== a) {
              stage(apply());
              setDraft(null);
            } else {
              setDraft(shares);
            }
            setRange(v);
            showAdd(false);
            pick("");
            select("");
          }}
        />
        {!!selected.length && (
          <div className="split-progress">
            <div aria-hidden="true">
              <span
                style={{
                  width: `${pay.surplusPool ? Math.min(100, (100 * allocated) / pay.surplusPool) : 0}%`,
                }}
              />
            </div>
            <div className="between">
              <small>{money(allocated)} allocated</small>
              <small>{money(Math.max(0, pay.left))} left</small>
            </div>
          </div>
        )}
      </div>
      <div className="between item-heading">
        <h3>Allocations</h3>
        {!!selected.length && !!available.length && (
          <button
            className="link"
            aria-expanded={adding}
            onClick={() => showAdd(!adding)}
          >
            {adding ? (
              <>
                <X />
                Close
              </>
            ) : (
              <>
                <Plus />
                Add
              </>
            )}
          </button>
        )}
      </div>
      {!selected.length && !available.length && (
        <small>Add a category to start allocating.</small>
      )}
      {available.length > 0 && picking && (
        <div className="add-item">
          <div className="grid">
            <Choice
              label="Category"
              value={category}
              options={{
                "": "Choose category",
                ...Object.fromEntries(
                  available.map(({ i }) => [i, plan.cats[i].name]),
                ),
              }}
              onChange={(v) => {
                pick(v);
                select("");
              }}
            />
            <Choice
              label="Subcategory (optional)"
              disabled={!target}
              value={target?.key ?? ""}
              options={
                target
                  ? Object.fromEntries(
                      options.map(({ key, j, item }) => [
                        key,
                        j < 0 ? "Whole category" : item.name,
                      ]),
                    )
                  : { "": "Whole category" }
              }
              onChange={select}
            />
          </div>
          <button
            className="soft"
            disabled={!target}
            onClick={() => {
              change(target.key, "auto");
              showAdd(false);
              pick("");
              select("");
            }}
          >
            <Plus />
            Add allocation
          </button>
        </div>
      )}
      {selected.map(({ key, i, j, label }) => {
        const c = pay.cats[i];
        const value = j < 0 ? c.direct : c.items[j].surplus;
        return (
          <div className="split-line" key={key}>
            <div>
              {label}
              <small>
                {money(value)}
                {(shares[key] === "auto" || pay.surplusPercent > 100) &&
                pay.surplusPool > 0
                  ? ` · ${share(value, pay.surplusPool)}`
                  : ""}
              </small>
            </div>
            <Num
              hideLabel
              label={`${label} share (%)`}
              unit="%"
              max={100}
              placeholder="Auto"
              value={shares[key] === "auto" ? null : shares[key]}
              onChange={(v) => change(key, v ?? "auto")}
            />
            <button
              aria-label={`Remove ${label} allocation`}
              onClick={() => change(key, false)}
            >
              <X />
            </button>
          </div>
        );
      })}
      {pay.surplusPercent > 100.00001 && (
        <small className="warn">
          Shares total {Number(pay.surplusPercent.toFixed(2))}%. Scaled
          proportionally to 100%.
        </small>
      )}
      {a < 0 && inherited < 0 && (
        <small>
          Every month has a custom split. Restore a month to use the default.
        </small>
      )}
      {a >= 0 && months.some((_, i) => i >= a && i <= b && overridden(i)) && (
        <button
          className="link"
          onClick={() => {
            stage(apply(true));
            setDraft(null);
          }}
        >
          Restore yearly split for selection
        </button>
      )}
      <div className="actions">
        <button onClick={close}>Cancel</button>
        <button className="primary" onClick={() => save(apply())}>
          Save split
        </button>
      </div>
    </Modal>
  );
}

export function Budget({
  p,
  change,
  calc,
  m,
  annual,
  setMonth,
  setup = false,
}) {
  const [edit, set] = useState(null);
  const [name, rename] = useState("");
  const [kind, setKind] = useState("Spending");
  const [basis, setBasis] = useState("net");
  const [spend, setSpend] = useState(null);
  const oneTime = (p.spends ?? [])
    .map((s, i) => ({ ...s, index: i }))
    .filter((s) => annual || s.month === m);
  function saveSpend(value) {
    const spends = [...(p.spends ?? [])];
    if (!value) spends.splice(spend.index, 1);
    else if (spend.index === undefined) spends.push(value);
    else spends[spend.index] = value;
    change({ spends });
    setSpend(null);
  }
  const rows = annual ? calc.rows : [calc.rows[m]];
  const oneTimeTotal = sum(rows, (r) => r.spentOnce);
  const comparison = budgetComparison(rows, basis, oneTime);
  const basisLabel = comparison.over
    ? "allocated total"
    : basis === "net"
      ? "take-home pay"
      : "gross pay";
  const net = sum(rows, (r) => r.net),
    allocated = sum(rows, (r) => r.allocated),
    left = net - allocated;
  const cats = p.cats.map((c, i) => ({
    ...c,
    total: comparison.amounts[i],
    full: sum(rows, (r) => r.cats[i].total),
    payroll: sum(rows, (r) => r.cats[i].payroll),
  }));
  const kinds = ["Spending", "Retirement", "Savings"];
  const choices = availableCategories(p);
  function add(category) {
    change(addCategory(p, category));
    set(cats.length);
    rename("");
    setKind("Spending");
  }
  function save(cat) {
    change({
      cats: p.cats.map((c, i) => (i === edit ? cat : c)),
    });
    set(null);
    rename("");
  }
  return (
    <>
      <div className="balance">
        <div>
          <span>{left < -0.005 ? "Over budget" : "Left to budget"}</span>
          <div className="big">{money(Math.abs(left))}</div>
        </div>
        <div>
          <div className="between">
            <span>Take-home pay</span>
            <b>{money(net)}</b>
          </div>
          <div className="between">
            <span>Allocated from pay</span>
            <b>{money(allocated)}</b>
          </div>
          <progress
            aria-label="Allocated from take-home pay"
            max={Math.max(1, net)}
            value={Math.min(Math.max(1, net), allocated)}
          />
        </div>
      </div>
      <Coverage calc={calc} />
      {calc.approximate && (
        <p className="warn">
          Payroll and surplus estimates did not settle to the cent. Review the
          allocations.
        </p>
      )}
      <LimitNotice calc={calc} month={annual ? -1 : m} />
      {left < -0.005 && (
        <p className="warn">
          {annual ? p.year : months[m]} allocations exceed available pay by{" "}
          {money(-left)}.
        </p>
      )}
      {annual && (
        <div className="year">
          {calc.rows.map((r, i) => (
            <button
              key={i}
              onClick={() => setMonth(i)}
              className={r.left < -0.005 ? "warn" : ""}
            >
              {months[i].slice(0, 3)}
              <b>{money(r.left)}</b>
              {r.left < -0.005 && <small>Over budget</small>}
            </button>
          ))}
        </div>
      )}
      <div className="totals">
        {kinds.map((k) => (
          <span key={k}>
            {k}{" "}
            <b>
              {money(
                (k === "Spending" ? oneTimeTotal : 0) +
                  sum(
                    cats.filter((c) => c.kind === k),
                    (c) => c.total,
                  ),
              )}
            </b>
          </span>
        ))}
      </div>
      <div className="between category-actions">
        <h2>Categories</h2>
        {!annual && !setup && (
          <button
            className="one-time-button"
            onClick={() => setSpend({ month: m })}
          >
            <Plus aria-hidden="true" />
            Spontaneous spend
          </button>
        )}
        <button className="soft" onClick={() => set("new")}>
          <Plus />
          Category
        </button>
      </div>
      <div className="share-controls">
        <div
          className="segments"
          role="group"
          aria-label="Compare category amounts with"
        >
          {["net", "gross"].map((key) => (
            <button
              key={key}
              aria-pressed={basis === key}
              onClick={() => setBasis(key)}
            >
              {key === "net" ? "Post-tax" : "Pre-tax"}
            </button>
          ))}
        </div>
        <small className="muted">
          {comparison.income > 0
            ? `% of ${money(comparison.base)} ${basisLabel}${basis === "net" ? " · Excludes payroll and pre-tax items" : ""}`
            : "No income to compare"}
        </small>
      </div>
      <div className="tiles">
        <button className="tile surplus-card" onClick={() => set("split")}>
          <span className="between">
            <Split />
            <ArrowUpRight />
          </span>
          <span>Whatever is left</span>
          <b>{money(sum(rows, (r) => r.surplusPool))}</b>
          <small>
            {rows.some((r) => r.surplusCount)
              ? `${money(sum(rows, (r) => sum(r.cats, (c) => c.surplus)))} allocated`
              : "Set up allocations"}
          </small>
        </button>
        {oneTime.map((s, i) => (
          <button
            key={`once-${s.index}`}
            className="tile one-time-tile"
            onClick={() => setSpend(s)}
          >
            <span className="between">
              <Sparkles />
              <ArrowUpRight />
            </span>
            <span>{s.name}</span>
            <span className="tile-amount">
              <b>{money(s.amount)}</b>
              <span className="share">{comparison.purchases[i]}</span>
            </span>
            <small>One-time · {months[s.month]}</small>
          </button>
        ))}
        {cats.map((c, i) => {
          const Icon = icons[c.name] ?? Wallet;
          return (
            <button className="tile" key={c.name} onClick={() => set(i)}>
              <span className="between">
                <Icon />
                <ArrowUpRight />
              </span>
              <span>{c.name}</span>
              <span className="tile-amount">
                <b>{money(c.total)}</b>
                <span
                  className="share"
                  title={`${comparison.categories[i]} of ${basisLabel}`}
                >
                  {comparison.categories[i]}
                </span>
              </span>
              {c.payroll > 0 && (
                <small>
                  {money(c.payroll)} via payroll
                  {basis === "net" ? " excluded" : ""}
                </small>
              )}
              {basis === "net" && c.full - c.total - c.payroll > 0.005 && (
                <small>
                  {money(c.full - c.total - c.payroll)} pre-tax excluded
                </small>
              )}
              {rows.some((r) => r.cats[i].surplus > 0) && (
                <small>Includes surplus</small>
              )}
            </button>
          );
        })}
      </div>
      {edit === "split" && (
        <SplitEditor
          plan={p}
          m={m}
          annual={annual}
          save={(cats) => {
            change({ cats });
            set(null);
          }}
          close={() => set(null)}
        />
      )}
      {spend && (
        <SpendEditor
          month={spend.month}
          existing={spend.index === undefined ? null : spend}
          save={saveSpend}
          close={() => setSpend(null)}
        />
      )}
      {!cats.length && (
        <p className="block">
          Select + Category to restore a template or create your own.
        </p>
      )}
      {typeof edit === "number" && (
        <Category
          original={p.cats[edit]}
          plan={p}
          m={m}
          save={save}
          remove={() => {
            change(removeCategory(p, edit));
            set(null);
          }}
          close={() => set(null)}
        />
      )}
      {edit === "new" && (
        <Modal title="Add category" close={() => set(null)}>
          {choices.length > 0 && (
            <>
              <h3>Available categories</h3>
              <div className="template-options">
                {choices.map((c) => (
                  <button className="soft" key={c.name} onClick={() => add(c)}>
                    <Plus />
                    {c.name}
                  </button>
                ))}
              </div>
              <small className="muted">
                Removed categories return with their saved settings, actuals and
                goals.
              </small>
            </>
          )}
          <h3>Custom category</h3>
          <label>
            Category name
            <input
              maxLength={100}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          <Choice
            label="Group"
            options={Object.fromEntries(kinds.map((k) => [k, k]))}
            value={kind}
            onChange={setKind}
          />
          <button
            className="primary"
            disabled={!name.trim() || hasName([...p.cats, ...choices], name)}
            onClick={() => add({ ...row(name.trim()), kind, items: [] })}
          >
            Set budget <ChevronRight />
          </button>
        </Modal>
      )}
    </>
  );
}
export function Retirement({ p, change, calc }) {
  const r = p.retire;
  const planned = plannedRetirement(p, calc);
  const match = employerMatch(calc, r);
  const { series, value, real, income, today } = projection(r, planned, match);
  const points = series
    .map(
      (y, i) =>
        `${(480 * i) / Math.max(1, series.length - 1)},${150 - (145 * y) / Math.max(1, value)}`,
    )
    .join(" ");
  const fields = {
    age: "Current age",
    end: "Retirement age",
    balance: "Current savings",
    contribution: "Monthly contribution",
    growth: "Annual return",
    inflation: "Annual inflation",
    withdraw: "Withdrawal rate",
  };
  return (
    <div className="split">
      <section className="panel">
        <h2>Your scenario</h2>
        <div className="grid">
          {Object.entries(fields).map(([k, label]) => {
            const age = ["age", "end"].includes(k),
              cash = ["balance", "contribution"].includes(k);
            return (
              <Num
                key={k}
                label={label}
                unit={age ? "#" : cash ? "$" : "%"}
                min={k === "end" ? 1 : 0}
                max={age ? 110 : cash ? 1e12 : 100}
                step={age ? 1 : "any"}
                placeholder={k === "contribution" ? money(planned) : "0"}
                value={r[k]}
                onChange={(v) =>
                  change({
                    retire: {
                      ...r,
                      [k]:
                        v ??
                        (k === "contribution" ? null : k === "end" ? 1 : 0),
                    },
                  })
                }
              />
            );
          })}
        </div>
        <p className="muted">
          {r.contribution == null
            ? `Using ${money(planned)}/month, the average of all 12 months in your ${p.year} plan.`
            : `Using your manual contribution. Clear it to use the ${p.year} monthly average of ${money(planned)}.`}{" "}
          Employer match is added separately. Changes here stay separate from
          the budget.
        </p>
        <h3>401(k) employer match</h3>
        <div className="grid">
          <Num
            label="Match rate"
            unit="%"
            max={1000}
            value={r.matchRate}
            onChange={(v) =>
              change({ retire: { ...r, matchRate: v ?? undefined } })
            }
          />
          <Num
            label="Up to % of gross pay"
            unit="%"
            max={100}
            value={r.matchUpTo}
            onChange={(v) =>
              change({ retire: { ...r, matchUpTo: v ?? undefined } })
            }
          />
        </div>
        <p className="muted">
          For a 50% match on the first 6% of pay, enter 50 and 6. Match uses
          planned monthly 401(k) deposits after limits, with no year-end
          true-up. A lower savings scenario scales the deposits down.
        </p>
        <div className="block">
          <strong>{money(match)} / year from your employer</strong>
          <br />
          {money((r.contribution ?? planned) + match / 12)} / month invested on
          average, including match.
        </div>
      </section>
      {r.end <= r.age ? (
        <p className="warn">Choose a retirement age above your current age.</p>
      ) : (
        <section className="forecast">
          <span>Projected balance at {r.end}</span>
          <div className="big">{money(value)}</div>
          <p>{money(real)} in today’s dollars</p>
          <svg viewBox="0 0 480 155" aria-label="Projected savings over time">
            <polygon points={`0,150 ${points} 480,150`} fill="#F6BC6835" />
            <polyline
              points={points}
              fill="none"
              stroke="#F6BC68"
              strokeWidth="3"
            />
          </svg>
          <div className="between">
            <small>Age {r.age}</small>
            <small>{r.end}</small>
          </div>
          <h3>{money(income)} / month</h3>
          <p>Estimated withdrawals · {money(today)} in today’s dollars</p>
          <small>
            Constant monthly contributions, compounded monthly. Before taxes and
            fees. Returns are hypothetical.
          </small>
        </section>
      )}
    </div>
  );
}
