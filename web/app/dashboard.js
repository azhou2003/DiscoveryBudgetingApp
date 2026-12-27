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
} from "lucide-react";
import { months, money, sum, projection, row } from "../lib/plan";
import { Num, Choice, Modal, Category, Coverage } from "./controls";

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
  const rows = annual ? calc.rows : [calc.rows[m]];
  const net = sum(rows, (r) => r.net),
    allocated = sum(rows, (r) => r.allocated),
    left = net - allocated;
  const cats = p.cats.map((c, i) => ({
    ...c,
    total: sum(rows, (r) => r.cats[i].total),
    over: sum(rows, (r) => r.cats[i].over),
    payroll: sum(rows, (r) => r.cats[i].payroll),
  }));
  const kinds = ["Spending", "Retirement", "Savings"];
  function save(cat) {
    change({
      cats:
        edit === "new"
          ? [...p.cats, cat]
          : p.cats.map((c, i) => (i === edit ? cat : c)),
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
            max={Math.max(1, net)}
            value={Math.min(Math.max(1, net), allocated)}
          />
        </div>
      </div>
      <Coverage calc={calc} />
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
              className={
                r.left < -0.005 || r.cats.some((c) => c.over > 0.005)
                  ? "warn"
                  : ""
              }
            >
              {months[i].slice(0, 3)}
              <b>{money(r.left)}</b>
              {r.cats.some((c) => c.over > 0.005) && (
                <small>Check limits</small>
              )}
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
                sum(
                  cats.filter((c) => c.kind === k),
                  (c) => c.total,
                ),
              )}
            </b>
          </span>
        ))}
      </div>
      <div className="between">
        <h2>Categories</h2>
        <button className="soft" onClick={() => set("new")}>
          <Plus />
          Category
        </button>
      </div>
      <p className="muted">
        Select a category to edit its default or specific months. Totals include
        payroll contributions.
      </p>
      <div className="tiles">
        {cats.map((c, i) => {
          const Icon = icons[c.name] ?? Wallet;
          return (
            <button className="tile" key={c.name} onClick={() => set(i)}>
              <span className="between">
                <Icon />
                <ArrowUpRight />
              </span>
              <span>{c.name}</span>
              <b>{money(c.total)}</b>
              {c.over > 0.005 ? (
                <small className="warn">Items {money(c.over)} over limit</small>
              ) : c.payroll > 0 ? (
                <small>{money(c.payroll)} via payroll</small>
              ) : null}
            </button>
          );
        })}
      </div>
      {typeof edit === "number" && (
        <Category
          original={p.cats[edit]}
          m={m}
          save={save}
          close={() => set(null)}
        />
      )}
      {edit === "new" && (
        <Modal title="New category" close={() => set(null)}>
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
            disabled={!name.trim() || cats.some((c) => c.name === name.trim())}
            onClick={() => {
              save({ ...row(name.trim()), kind, items: [] });
              set(cats.length);
            }}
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
  const planned =
    sum(calc.rows, (x) =>
      sum(x.cats, (c, i) => (p.cats[i].kind === "Retirement" ? c.total : 0)),
    ) / 12;
  const { series, value, real, income, today } = projection(r, planned);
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
                unit={age ? "" : cash ? "$" : "%"}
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
          Leave monthly contributions blank to use your budget average of{" "}
          {money(planned)}. Changes here stay separate from the budget.
        </p>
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
