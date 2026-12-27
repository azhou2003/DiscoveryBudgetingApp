import { useEffect, useRef, useState } from "react";
import { X, Plus, Trash2 } from "lucide-react";
import {
  months,
  monthly,
  at,
  update,
  row,
  money,
  sum,
  states,
} from "../lib/plan";

export function Modal({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <div className="between">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Num({
  label,
  value,
  onChange,
  unit = "$",
  max = 1e12,
  min = 0,
  step = "any",
  placeholder = "0",
}) {
  return (
    <label>
      {label}
      <span className="input">
        <span>{unit}</span>
        <input
          type="number"
          inputMode="decimal"
          value={value ?? ""}
          min={min}
          max={max}
          step={step}
          placeholder={placeholder}
          onChange={(e) =>
            onChange(
              e.target.value === ""
                ? null
                : Math.min(
                    max,
                    Math.max(
                      min,
                      step === 1
                        ? Math.floor(+e.target.value)
                        : +e.target.value,
                    ),
                  ),
            )
          }
        />
      </span>
    </label>
  );
}
export function Choice({ label, value, onChange, options }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {Object.entries(options)
          .sort(([a], [b]) => Number(b === "-1") - Number(a === "-1"))
          .map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
      </select>
    </label>
  );
}
const monthOptions = Object.fromEntries(months.entries());
export function Scope({ range, setRange }) {
  const [a, b] = range;
  return (
    <div className="grid block">
      <Choice
        label="Apply changes to"
        value={a}
        options={{ "-1": "Yearly default", ...monthOptions }}
        onChange={(v) => setRange([+v, +v])}
      />
      {a >= 0 ? (
        <Choice
          label="Through"
          value={b}
          options={Object.fromEntries([...months.entries()].slice(a))}
          onChange={(v) => setRange([a, +v])}
        />
      ) : (
        <small>All months inherit this value unless overridden.</small>
      )}
    </div>
  );
}
export function Income({ p, change, calc, m, setup = false }) {
  const [range, setRange] = useState(p.salary.changes[m] ? [m, m] : [-1, -1]);
  const [a, b] = range;
  const current = calc.rows[a < 0 ? m : a];
  const linked = p.cats
    .flatMap((cat, i) => cat.items.map((s, j) => ({ s, i, j })))
    .filter(({ s }) => at(s, a).payroll);
  const [extra, setExtra] = useState("");
  const [group, setGroup] = useState(
    p.cats.find((c) => c.name === "Insurance")?.name ?? p.cats[0].name,
  );
  function addDeduction() {
    const deduction = row(extra.trim());
    deduction.base.payroll = true;
    deduction.base.pre = true;
    change({
      cats: p.cats.map((c) =>
        c.name === group ? { ...c, items: [...c.items, deduction] } : c,
      ),
    });
    setExtra("");
  }
  function patchItem(i, j, amount) {
    change({
      cats: p.cats.map((c, k) =>
        i !== k
          ? c
          : {
              ...c,
              items: c.items.map((s, n) =>
                n === j ? update(s, a, b, { amount }) : s,
              ),
            },
      ),
    });
  }
  return (
    <>
      {!setup && <Scope {...{ range, setRange }} />}
      <div className="grid">
        <Num
          label="Annual gross salary"
          value={at(p.salary, a).amount}
          onChange={(amount) =>
            change({ salary: update(p.salary, a, b, { amount }) })
          }
        />
        <Choice
          label="Filing status"
          value={p.status}
          options={{
            single: "Single",
            married_filing_jointly: "Married filing jointly",
            head_of_household: "Head of household",
          }}
          onChange={(status) => change({ status })}
        />
        <Choice
          label="State"
          value={p.state}
          options={{
            "": "Select state",
            ...Object.fromEntries(
              Object.entries(states).map(([k, v]) => [k, v.name]),
            ),
          }}
          onChange={(state) => change({ state, city: "" })}
        />
        <Choice
          label="City or municipality"
          value={p.city}
          options={{
            "": "Skip / manual rate",
            None: "No local tax",
            ...(p.state === "NY" ? { NYC: "New York City resident" } : {}),
            ...(p.state === "PA"
              ? { Philadelphia: "Philadelphia resident" }
              : {}),
            "Philadelphia work": "Work in Philadelphia only",
          }}
          onChange={(city) => change({ city })}
        />
      </div>
      {a >= 0 && (
        <button
          className="link"
          onClick={() => change({ salary: update(p.salary, a, b, null) })}
        >
          Restore default salary for selection
        </button>
      )}
      <h3>Payroll deductions</h3>
      <div className="grid">
        {linked.map(({ s, i, j }) => (
          <Num
            key={`${i}-${j}`}
            label={`${s.name} · ${at(s, a).freq}`}
            value={at(s, a).amount}
            onChange={(v) => patchItem(i, j, v)}
          />
        ))}
      </div>
      <details>
        <summary>Add a pre-tax payroll deduction</summary>
        <div className="grid">
          <label>
            Deduction name
            <input
              placeholder="e.g. Medical premium"
              maxLength={100}
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
            />
          </label>
          <Choice
            label="Budget category"
            value={group}
            options={Object.fromEntries(p.cats.map((c) => [c.name, c.name]))}
            onChange={setGroup}
          />
        </div>
        <button
          className="soft"
          disabled={
            !extra.trim() ||
            p.cats
              .find((c) => c.name === group)
              ?.items.some((s) => s.name === extra.trim())
          }
          onClick={addDeduction}
        >
          Add deduction
        </button>
      </details>
      <p className="muted">
        Linked to your budget. Edit a category to add payroll items or change
        their tax treatment.
      </p>
      {a >= 0 && (
        <button
          className="link"
          onClick={() =>
            change({
              cats: p.cats.map((c) => ({
                ...c,
                items: c.items.map((s) =>
                  at(s, a).payroll ? update(s, a, b, null) : s,
                ),
              })),
            })
          }
        >
          Restore default payroll items for selection
        </button>
      )}
      <details>
        <summary>Tax rates & coverage</summary>
        <p>
          Enter an effective rate to override an estimate. Clear it to return to
          the default. Location, filing status and rates apply to the full year.
        </p>
        <div className="grid">
          {["Federal", "State", "Local"].map((name, i) => (
            <Num
              key={name}
              label={`${name} · ${money(calc.bases[i])} eligible`}
              unit="%"
              max={100}
              placeholder={calc.modes[i]}
              value={p.rates[i]}
              onChange={(v) =>
                change({ rates: p.rates.map((r, j) => (i === j ? v : r)) })
              }
            />
          ))}
        </div>
        <p>
          2026 estimates: federal, Social Security, Medicare, 50 states, DC, NYC
          residents and Philadelphia wages. Simplified single-earner W-2
          estimates exclude special credits and state payroll programs. State
          estimates use single brackets for heads of household. Actual
          withholding can differ.
        </p>
      </details>
      <div className="block">
        <strong>{months[a < 0 ? m : a]} estimate</strong>
        {[
          "Gross pay",
          "Payroll deductions",
          ...["Federal", "State", "Local"].map(
            (x, i) => `${x} · ${calc.modes[i]}`,
          ),
          "Social Security",
          "Medicare",
        ].map((x, i) => (
          <div key={x} className="between">
            <span>{x}</span>
            <span>
              {money([current.gross, current.payroll, ...current.taxes][i])}
            </span>
          </div>
        ))}
        <div className="between total">
          <b>Take-home pay</b>
          <b>{money(current.net)}</b>
        </div>
        <Coverage calc={calc} />
      </div>
    </>
  );
}
export function Coverage({ calc }) {
  const excluded = ["Federal", "State", "Local"].filter(
    (_, i) => calc.modes[i] === "Excluded",
  );
  return (
    <>
      {excluded.length > 0 && (
        <p className="warn">
          {excluded.join(", ")} income tax excluded. Set location or rates in
          Income.
        </p>
      )}
      {!calc.auto && (
        <p className="warn">
          Payroll taxes unavailable for this year. Take-home pay may be
          overstated.
        </p>
      )}
    </>
  );
}
function Allocation({ item, set, range, sub = false }) {
  const [a, b] = range,
    v = at(item, a);
  const patch = (changes) => set(update(item, a, b, changes));
  return (
    <div className="allocation">
      <div className="grid">
        <Num
          label={sub ? item.name : "Category budget"}
          placeholder={sub ? "0" : "Sum of items"}
          value={v.amount}
          onChange={(amount) => patch({ amount })}
        />
        <Choice
          label="Frequency"
          value={v.freq}
          onChange={(freq) => patch({ freq })}
          options={{ monthly: "Monthly", weekly: "Weekly", annual: "Annual" }}
        />
      </div>
      {sub && (
        <details>
          <summary>
            {v.pre ? "Pre-tax" : "Post-tax"} ·{" "}
            {v.payroll ? "Payroll" : "Take-home pay"} · {money(monthly(v))}/mo
          </summary>
          <div className="grid">
            <Choice
              label="Tax treatment"
              value={v.pre ? "pre" : "post"}
              options={{ pre: "Pre-tax", post: "Post-tax" }}
              onChange={(v) => patch({ pre: v === "pre" })}
            />
            <Choice
              label="Paid from"
              value={v.payroll ? "payroll" : "direct"}
              options={{ payroll: "Payroll", direct: "Take-home pay" }}
              onChange={(v) => patch({ payroll: v === "payroll" })}
            />
          </div>
          {v.pre &&
            (v.payroll ? (
              <label className="inline">
                <input
                  type="checkbox"
                  checked={v.fica}
                  onChange={(e) => patch({ fica: e.target.checked })}
                />
                Exempt from Social Security and Medicare
              </label>
            ) : (
              <Num
                label="Confirmed deductible amount per month"
                value={v.deductible}
                onChange={(x) => patch({ deductible: x ?? 0 })}
              />
            ))}
        </details>
      )}
      {a >= 0 && Object.keys(item.changes).some((m) => +m >= a && +m <= b) && (
        <button className="link" onClick={() => set(update(item, a, b, null))}>
          Restore default
        </button>
      )}
    </div>
  );
}
export function Category({ original, m, save, close }) {
  const [cat, set] = useState(original);
  const [range, setRange] = useState(
    [original, ...original.items].some((s) => s.changes[m]) ? [m, m] : [-1, -1],
  );
  const [name, rename] = useState("");
  const total = sum(cat.items, (s) => monthly(at(s, range[0])));
  const budget = at(cat, range[0]);
  const excess = total - monthly(budget);
  return (
    <Modal title={cat.name} close={close}>
      <Scope {...{ range, setRange }} />
      <Allocation item={cat} {...{ set, range }} />
      <div className="between">
        <h3>Subcategories</h3>
        <b>{money(total)} / mo</b>
      </div>
      {budget.amount !== null && excess > 0.005 && (
        <p className="warn">{money(excess)} over category budget</p>
      )}
      {cat.items.map((item, i) => (
        <Allocation
          key={i}
          sub
          {...{ item, range }}
          set={(v) =>
            set({ ...cat, items: cat.items.map((s, j) => (i === j ? v : s)) })
          }
        />
      ))}
      <div className="inline">
        <input
          maxLength={100}
          aria-label="New subcategory"
          placeholder="New subcategory"
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
        <button
          className="soft"
          disabled={
            !name.trim() || cat.items.some((s) => s.name === name.trim())
          }
          onClick={() => {
            set({ ...cat, items: [...cat.items, row(name.trim())] });
            rename("");
          }}
        >
          <Plus />
          Add
        </button>
      </div>
      <div className="actions">
        <button onClick={close}>Cancel</button>
        <button className="primary" onClick={() => save(cat)}>
          Save budget
        </button>
      </div>
    </Modal>
  );
}
export function Goals({ p, change, calc, m, onDirty }) {
  const [goal, set] = useState({
    name: "",
    target: null,
    category: p.cats.find((c) => c.kind === "Savings")?.name ?? p.cats[0].name,
    deadline: "",
  });
  const [edit, setEdit] = useState(-1);
  const dirty = !!(goal.name || goal.target || goal.deadline);
  useEffect(() => {
    onDirty?.(dirty);
  }, [dirty, onDirty]);
  return (
    <>
      {p.goals.map((g, i) => {
        const [year, month] = g.deadline.split("-").map(Number);
        const remaining = g.deadline ? (year - p.year) * 12 + month - m : 1;
        const needed = g.target / Math.max(1, remaining);
        const planned =
          calc.rows[m].cats[p.cats.findIndex((c) => c.name === g.category)]
            .total;
        return (
          <div className="block" key={i}>
            <div className="between">
              <b>{g.name}</b>
              <span>
                {money(g.target)} {g.deadline ? `by ${g.deadline}` : "/ month"}
              </span>
            </div>
            <p>
              {g.category} · {money(planned)} planned in {months[m]} ·{" "}
              {remaining <= 0
                ? "Deadline passed"
                : `${money(needed)}/mo needed`}
            </p>
            <progress value={Math.min(planned, needed)} max={needed || 1} />
            <div className="between">
              <span>
                {planned >= needed
                  ? "On track"
                  : `${money(needed - planned)} short this month`}
              </span>
              <div className="inline">
                <button
                  onClick={() => {
                    set(g);
                    setEdit(i);
                  }}
                >
                  Edit
                </button>
                <button
                  aria-label="Remove goal"
                  onClick={() => {
                    change({ goals: p.goals.filter((_, j) => j !== i) });
                    setEdit(-1);
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
          </div>
        );
      })}
      <h3>{edit < 0 ? "New savings goal" : "Edit savings goal"}</h3>
      <div className="grid">
        <label>
          Goal name
          <input
            maxLength={100}
            value={goal.name}
            placeholder="Emergency fund"
            onChange={(e) => set({ ...goal, name: e.target.value })}
          />
        </label>
        <Choice
          label="Compare with category"
          value={goal.category}
          options={Object.fromEntries(p.cats.map((c) => [c.name, c.name]))}
          onChange={(category) => set({ ...goal, category })}
        />
        <Num
          label="Target amount"
          value={goal.target}
          onChange={(target) => set({ ...goal, target })}
        />
        <label>
          Deadline · blank for monthly
          <input
            type="month"
            value={goal.deadline}
            max="2199-12"
            onChange={(e) => set({ ...goal, deadline: e.target.value })}
          />
        </label>
      </div>
      <p className="muted">
        For deadlines, enter the amount still needed as of {months[m]}. Goals
        compare planned amounts without allocating more money.
      </p>
      <div className="inline">
        <button
          disabled={
            !goal.name.trim() || !goal.target || goal.deadline.length > 7
          }
          className="soft"
          onClick={() => {
            const next = { ...goal, name: goal.name.trim() };
            change({
              goals:
                edit < 0
                  ? [...p.goals, next]
                  : p.goals.map((g, i) => (i === edit ? next : g)),
            });
            set({ ...goal, name: "", target: null, deadline: "" });
            setEdit(-1);
          }}
        >
          {edit < 0 ? "Add goal" : "Save goal"}
        </button>
        {dirty && (
          <button
            onClick={() => {
              set({ ...goal, name: "", target: null, deadline: "" });
              setEdit(-1);
            }}
          >
            Discard draft
          </button>
        )}
      </div>
    </>
  );
}
