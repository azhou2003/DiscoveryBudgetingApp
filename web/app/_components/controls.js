import { useEffect, useId, useRef, useState } from "react";
import Choice from "./choice";
import { goalAmounts } from "../../lib/actuals";
import { deadlineDate, deadlineLabel, monthlyGoal } from "../../lib/goals";
export { Choice };
import {
  X,
  Plus,
  Trash2,
  Ellipsis,
  CircleHelp,
  ChevronUp,
  ChevronDown,
  SlidersHorizontal,
} from "lucide-react";
import {
  months,
  monthly,
  at,
  update,
  row,
  money,
  exactMoney,
  sum,
  states,
  accountType,
  calculate,
  budgetBase,
  categoryAmount,
  budgetComparison,
  availableItems,
  removeItem,
  addItem,
  hasName,
  isItemized,
} from "../../lib/plan";

export function Modal({ title, close, children, tools, className }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} className={className} aria-label={title} onCancel={close}>
      <div className="between">
        <h2>{title}</h2>
        {tools}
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
  hideLabel = false,
  value,
  onChange,
  unit = "$",
  max = 1e12,
  min = 0,
  step = "any",
  placeholder = "0",
}) {
  const id = useId();
  const [cleared, setCleared] = useState(false);
  function commit(next) {
    setCleared(next === null);
    onChange(
      next === null
        ? null
        : Math.min(max, Math.max(min, step === 1 ? Math.floor(next) : next)),
    );
  }
  function adjust(direction) {
    const increment = step === "any" ? 1 : step;
    commit(
      Number(
        ((cleared ? 0 : (value ?? 0)) + direction * increment).toFixed(10),
      ),
    );
  }
  return (
    <div className="number-field">
      {!hideLabel && <label htmlFor={id}>{label}</label>}
      <div className="input">
        {unit && unit !== "%" && (
          <span className="number-unit" aria-hidden="true">
            {unit}
          </span>
        )}
        <input
          id={id}
          aria-label={hideLabel ? label : undefined}
          type="number"
          inputMode={step === 1 ? "numeric" : "decimal"}
          value={cleared ? "" : (value ?? "")}
          min={min}
          max={max}
          step={step}
          placeholder={cleared && placeholder === "0" ? "" : placeholder}
          onChange={(e) =>
            commit(e.target.value === "" ? null : e.target.valueAsNumber)
          }
          onBlur={() => setCleared(false)}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              adjust(e.key === "ArrowUp" ? 1 : -1);
            }
          }}
        />
        {unit === "%" && (
          <span className="number-unit" aria-hidden="true">
            %
          </span>
        )}
        <div className="number-steps">
          {[1, -1].map((direction) => (
            <button
              key={direction}
              type="button"
              tabIndex={-1}
              aria-label={`${direction === 1 ? "Increase" : "Decrease"} ${label}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => adjust(direction)}
            >
              {direction === 1 ? <ChevronUp /> : <ChevronDown />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
const monthOptions = Object.fromEntries(months.entries());
export function Scope({ range, setRange, compact = false, label }) {
  const [a, b] = range;
  return (
    <div className={compact ? "grid edit-period" : "grid block"}>
      <Choice
        label={label ?? (compact ? "Applies to" : "Apply changes to")}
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
      ) : compact ? null : (
        <small>All months inherit this value unless overridden.</small>
      )}
    </div>
  );
}
function PayrollAmount({ name, value, gross, patch, applied }) {
  const { amount, freq, unit = "dollars" } = value;
  const percent = unit === "percent";
  const dollars = monthly(value, gross);
  const periods = { monthly: "Monthly", annual: "Annual" };
  if (!percent) periods.weekly = "Weekly";
  const edit = (changes) =>
    patch({ amount, freq, unit, payroll: true, ...changes });
  function changeUnit(next) {
    const annual = freq === "annual";
    const converted =
      next === "percent"
        ? gross
          ? (dollars / gross) * 100
          : null
        : dollars * (annual ? 12 : 1);
    edit({
      unit: next,
      freq: annual ? "annual" : "monthly",
      amount:
        amount === null ||
        converted === null ||
        (next === "percent" && converted > 100)
          ? null
          : Number(converted.toFixed(4)),
    });
  }
  return (
    <div>
      <div className="payroll-fields">
        <Num
          label={name}
          value={amount}
          unit={percent ? "%" : "$"}
          max={percent ? 100 : 1e12}
          onChange={(amount) => edit({ amount })}
        />
        <Choice
          label="Unit"
          value={unit}
          onChange={changeUnit}
          options={{ dollars: "$ · Dollars", percent: "% · Gross pay" }}
        />
        <Choice
          label="Frequency"
          value={freq}
          options={periods}
          onChange={(freq) => edit({ freq })}
        />
      </div>
      {amount !== null &&
        (applied === undefined || Math.abs(applied - dollars) > 0.005) && (
          <small className="muted">
            {money(dollars)}/mo requested before annual limits
          </small>
        )}
    </div>
  );
}
const accountNames = { "401k": "401(k)", ira: "IRA", hsa: "HSA" };
export function LimitNotice({
  calc,
  month,
  accounts = Object.keys(accountNames),
}) {
  if (!calc.limits)
    return accounts.length ? (
      <p className="muted">
        Contribution limits are unavailable for this plan year. This estimate
        does not cap contributions.
      </p>
    ) : null;
  return accounts.map((key) => {
    const amounts = calc.rows.map((r) =>
      sum(
        r.contributions.filter((s) => s.account === key),
        (s) => s.applied,
      ),
    );
    const first = calc.rows.findIndex((r) =>
      r.contributions.some(
        (s) => s.account === key && s.requested - s.applied > 0.005,
      ),
    );
    if (first === -1) return null;
    return (
      <p className="block" key={key}>
        <b>
          {accountNames[key]} · {money(calc.limits[key])} annual limit
        </b>
        <br />
        {months[first]} adjusted to {money(amounts[first])}.
        {first < 11 &&
          " Later contributions in this plan year are capped at $0."}
        {month >= 0 &&
          month !== first &&
          ` ${months[month]}: ${money(amounts[month])}.`}
      </p>
    );
  });
}
export function IncomeReview({ before, after, draft, year, confirm, cancel }) {
  const sections = {
    salary: "salary",
    cats: "payroll deductions",
    status: "filing status",
    state: "state",
    city: "locality",
    rates: "tax rates",
    limits: "contribution limits",
  };
  const fields = Object.keys(draft).map((k) => sections[k]);
  const annual = (calc) => money(sum(calc.rows, (r) => r.net));
  return (
    <>
      <p>
        Apply changes to {new Intl.ListFormat("en").format(fields)} in your{" "}
        {year} plan?
      </p>
      <div className="block">
        <strong>Estimated annual take-home pay</strong>
        <div className="between">
          <span>Current</span>
          <span>{annual(before)}</span>
        </div>
        <div className="between total">
          <b>Updated</b>
          <b>{annual(after)}</b>
        </div>
      </div>
      <div className="actions">
        <button onClick={cancel}>Keep editing</button>
        <button className="primary" onClick={confirm}>
          Confirm changes
        </button>
      </div>
    </>
  );
}
export function Income({ p, change, calc, m, setup = false }) {
  const [payrollHelp, setPayrollHelp] = useState(false);
  const [range, setRange] = useState([-1, -1]);
  const [a, b] = range;
  const first = setup ? m : a;
  const last = setup ? m : b;
  const estimateRows = first < 0 ? calc.rows : calc.rows.slice(first, last + 1);
  const estimatePeriod =
    first < 0
      ? "Annual"
      : first === last
        ? months[first]
        : `${months[first]}–${months[last]}`;
  const takeHome = money(sum(estimateRows, (r) => r.net));
  const setLimits = (patch) => change({ limits: { ...p.limits, ...patch } });
  const linked = p.cats
    .flatMap((cat, i) => cat.items.map((s, j) => ({ s, i, j })))
    .filter(({ s }) => at(s, a).payroll);
  const [extra, setExtra] = useState("");
  const [group, setGroup] = useState(
    p.cats.find((c) => c.name === "Insurance")?.name ?? p.cats[0]?.name ?? "",
  );
  const payrollGroup = p.cats.find((c) => c.name === group);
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
  function patchItem(i, j, changes) {
    change({
      cats: p.cats.map((c, k) =>
        i !== k
          ? c
          : {
              ...c,
              items: c.items.map((s, n) =>
                n === j ? update(s, a, b, changes) : s,
              ),
            },
      ),
    });
  }
  return (
    <div className="income-form">
      {setup ? (
        <p className="muted">
          Set your salary and payroll defaults and tax settings for {p.year}.
          You can add month-specific salary and payroll amounts after setup.
        </p>
      ) : (
        <div className="edit-summary">
          <div>
            <small>
              {first < 0
                ? "Estimated annual take-home pay"
                : `${estimatePeriod} estimated take-home pay`}
            </small>
            <strong>{takeHome}</strong>
          </div>
          <Scope
            compact
            label="Salary & payroll deductions"
            {...{ range, setRange }}
          />
          <small className="income-scope-note">
            {a < 0
              ? "Months without overrides use these salary and payroll defaults."
              : "Values shown are for the first selected month. Salary and payroll amount edits apply to every selected month."}{" "}
            Filing status, location, tax rates, and contribution limit settings
            apply to the full plan year.
          </small>
        </div>
      )}
      <div className="grid">
        <Num
          label="Gross salary (annual rate)"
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
            "": "No locality selected",
            None: "No local tax",
            ...(p.state === "NY" ? { NYC: "New York City resident" } : {}),
            ...(p.state === "PA"
              ? { Philadelphia: "Philadelphia resident" }
              : {}),
            "Philadelphia work": "Philadelphia nonresident worker",
          }}
          onChange={(city) => change({ city })}
        />
      </div>
      {a >= 0 && (
        <button
          className="link"
          onClick={() => change({ salary: update(p.salary, a, b, null) })}
        >
          Restore yearly salary default for selected months
        </button>
      )}
      <div className="between">
        <h3>Payroll deductions</h3>
        <button
          aria-label="Payroll help"
          aria-expanded={payrollHelp}
          onClick={() => setPayrollHelp(!payrollHelp)}
        >
          <CircleHelp />
        </button>
      </div>
      {payrollHelp && (
        <div className="budget-help">
          <p>
            Percentages follow gross pay each month. Annual dollar amounts are
            divided by 12. Edit a linked budget category to change tax
            treatment.
          </p>
        </div>
      )}
      {linked.map(({ s, i, j }) => (
        <PayrollAmount
          key={`${i}-${j}`}
          name={s.name}
          value={at(s, a)}
          gross={(at(p.salary, a).amount ?? 0) / 12}
          patch={(v) => patchItem(i, j, v)}
        />
      ))}
      <LimitNotice calc={calc} month={first === last ? first : -1} />
      {calc.limits && (
        <details>
          <summary>
            Contribution limits for {p.year} <ChevronDown />
          </summary>
          <p>
            Traditional and Roth contributions share the applicable 401(k) or
            IRA limit. The estimate assumes full-year eligibility and uses your
            age and HSA coverage to estimate the limits.
          </p>
          <div className="grid limits-grid">
            <Num
              label="Age at year-end (optional)"
              unit="#"
              placeholder="No catch-up"
              step={1}
              max={120}
              value={p.limits?.age}
              onChange={(age) => setLimits({ age: age ?? undefined })}
            />
            <Choice
              label="HSA coverage"
              value={p.limits?.family ? "family" : "self"}
              options={{ self: "Self-only", family: "Family" }}
              onChange={(v) => setLimits({ family: v === "family" })}
            />
            <Num
              label="Other annual HSA deposits, including employer"
              value={p.limits?.otherHsa}
              onChange={(v) => setLimits({ otherHsa: v ?? 0 })}
            />
          </div>
          {Object.entries(calc.limits).map(([key, limit]) => (
            <div className="between" key={key}>
              <span>{accountNames[key]} planned / limit in this plan</span>
              <b>
                {money(
                  sum(calc.rows, (r) =>
                    sum(r.contributions, (s) =>
                      s.account === key ? s.applied : 0,
                    ),
                  ),
                )}{" "}
                / {money(limit)}
              </b>
            </div>
          ))}
          <small>
            Other HSA deposits reduce the HSA limit shown. These estimates do
            not check earned income, Roth eligibility, or employer plan rules.
          </small>
        </details>
      )}
      <details>
        <summary>
          Add a pre-tax payroll deduction <ChevronDown />
        </summary>
        <p>
          This creates a budget item for the full plan year. Set its amount
          under Payroll deductions.
        </p>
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
            !payrollGroup ||
            hasName(
              [...payrollGroup.items, ...(payrollGroup.removed ?? [])],
              extra,
            )
          }
          onClick={addDeduction}
        >
          Add deduction
        </button>
        {!payrollGroup && <p>Add a budget category first.</p>}
        {payrollGroup && hasName(payrollGroup.removed ?? [], extra) && (
          <p>Restore this subcategory from {group} in your budget.</p>
        )}
      </details>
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
          Restore defaults for the payroll items shown
        </button>
      )}
      <details>
        <summary>
          Tax rates & coverage <ChevronDown />
        </summary>
        <p>
          Enter an effective rate to override an estimate. Each manual rate
          applies to the annual wage amount shown, before standard deductions.
          Clear the rate to use the automatic estimate where available.
        </p>
        <div className="grid tax-grid">
          {["Federal", "State", "Local"].map((name, i) => (
            <Num
              key={name}
              label={`${name} · ${money(calc.bases[i])}`}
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
          {calc.auto
            ? "Automatic estimates cover federal income tax, Social Security, Medicare, all 50 states and DC, NYC residents, and Philadelphia wages. These single-earner W-2 estimates exclude special credits and state payroll programs. State estimates use single brackets for heads of household. Actual withholding can differ."
            : `Automatic tax estimates are unavailable for ${p.year}. Enter effective income tax rates to include those taxes. Social Security and Medicare are excluded.`}
        </p>
      </details>
      <div className="block">
        <strong>{estimatePeriod} take-home estimate</strong>
        {first >= 0 && (
          <p className="muted">
            This period’s taxes are its share of the full-year estimate.
          </p>
        )}
        {[
          "Gross pay",
          "Payroll deductions",
          ...["Federal", "State", "Local"].map(
            (x, i) => `${x} · ${calc.modes[i]}`,
          ),
          ...["Social Security", "Medicare"].map((tax) =>
            calc.auto ? tax : `${tax} · Excluded`,
          ),
        ].map((x, i) => (
          <div key={x} className="between">
            <span>{x}</span>
            <span>
              {money(
                sum(estimateRows, (r) => [r.gross, r.payroll, ...r.taxes][i]),
              )}
            </span>
          </div>
        ))}
        <div className="between total">
          <b>Take-home pay</b>
          <b>{takeHome}</b>
        </div>
        <Coverage calc={calc} />
      </div>
    </div>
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
          {excluded.join(", ")} income tax excluded. Select a location or enter
          manual rates in Income & taxes.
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
function CategoryBudget({ item, set, range, pay, month, total }) {
  const [a, b] = range;
  const value = at(item, a);
  const unit = value.unit ?? "dollars";
  const percent = unit !== "dollars";
  const patch = (changes) =>
    set(
      update(item, a, b, {
        unit,
        amount: value.amount,
        freq: value.freq,
        ...changes,
      }),
    );
  function switchUnit(next) {
    if (next === unit) return;
    const dollars = categoryAmount(value, pay);
    const base = budgetBase(pay, next);
    const converted =
      next === "dollars" ? dollars : base > 0 ? (100 * dollars) / base : null;
    const amount =
      value.amount === null ||
      converted === null ||
      (next !== "dollars" && converted > 100)
        ? null
        : Number(converted.toFixed(next === "dollars" ? 2 : 4));
    patch({ unit: next, amount, freq: "monthly" });
  }
  const basis = unit === "gross" ? "gross" : "net";
  const base = budgetBase(pay, basis);
  return (
    <div className="allocation category-budget">
      <div
        className="segments"
        role="group"
        aria-label="Set category budget in"
      >
        {Object.entries({
          dollars: "$ Dollars",
          net: "% Post-tax",
          gross: "% Pre-tax",
        }).map(([key, label]) => (
          <button
            key={key}
            aria-pressed={unit === key}
            onClick={() => switchUnit(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid">
        <Num
          label="Category budget"
          unit={percent ? "%" : "$"}
          max={percent ? 100 : 1e12}
          value={value.amount}
          placeholder="0"
          onChange={(amount) => patch({ amount })}
        />
        {percent ? (
          <div className="conversion">
            <small>{months[month]} budget</small>
            <strong>{money(total)}</strong>
          </div>
        ) : (
          <Choice
            label="Frequency"
            value={value.freq}
            onChange={(freq) => patch({ freq })}
            options={{
              monthly: "Monthly",
              weekly: "Weekly",
              annual: "Annual",
            }}
          />
        )}
      </div>
      {percent && (
        <small className="muted">
          Based on {money(base)}{" "}
          {basis === "gross" ? "gross pay" : "take-home pay"}
        </small>
      )}
      {a >= 0 && Object.keys(item.changes).some((m) => +m >= a && +m <= b) && (
        <button className="link" onClick={() => set(update(item, a, b, null))}>
          Restore default
        </button>
      )}
    </div>
  );
}
function Allocation({ item, set, range, gross, remove, applied }) {
  const [a, b] = range,
    v = at(item, a);
  const patch = (changes) => set(update(item, a, b, changes));
  return (
    <div className="allocation removable">
      {v.payroll ? (
        <PayrollAmount
          name={item.name}
          value={v}
          gross={gross}
          patch={patch}
          applied={applied}
        />
      ) : (
        <div className="grid">
          <Num
            label={item.name}
            value={v.amount}
            onChange={(amount) =>
              patch({ amount, unit: "dollars", freq: v.freq })
            }
          />
          <Choice
            label="Frequency"
            value={v.freq}
            onChange={(freq) =>
              patch({ freq, unit: "dollars", amount: v.amount })
            }
            options={{ monthly: "Monthly", weekly: "Weekly", annual: "Annual" }}
          />
        </div>
      )}
      <div className="item-tools">
        <details className="item-settings">
          <summary>
            <SlidersHorizontal />{" "}
            {v.payroll ? "Payroll" : v.pre ? "Pre-tax" : "Settings"}
            {(v.payroll || v.freq !== "monthly") && ` · ${money(applied)}/mo`}
            <span className="sr-only"> settings for {item.name}</span>
          </summary>
          <div className="settings-body">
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
                onChange={(source) =>
                  patch(
                    source === "payroll"
                      ? { payroll: true }
                      : {
                          payroll: false,
                          unit: "dollars",
                          freq: v.freq,
                          amount:
                            v.unit === "percent" && v.amount !== null
                              ? Number(
                                  (
                                    monthly(v, gross) *
                                    (v.freq === "annual" ? 12 : 1)
                                  ).toFixed(2),
                                )
                              : v.amount,
                        },
                  )
                }
              />
            </div>
            <Choice
              label="Annual limit group · all months"
              options={{ "": "None", ...accountNames }}
              value={accountType(item)}
              onChange={(account) => set({ ...item, account })}
            />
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
            <button
              className="danger"
              aria-label={`Remove subcategory: ${item.name}`}
              onClick={remove}
            >
              <Trash2 />
              Remove subcategory
            </button>
          </div>
        </details>
      </div>
      {a >= 0 && Object.keys(item.changes).some((m) => +m >= a && +m <= b) && (
        <button className="link" onClick={() => set(update(item, a, b, null))}>
          Restore default
        </button>
      )}
    </div>
  );
}
function CategoryMenu({ onRemove }) {
  const [open, toggle] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!open) return;
    function dismiss(e) {
      if (!root.current.contains(e.target)) toggle(false);
    }
    function escape(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        toggle(false);
        trigger.current.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div className="category-menu" ref={root}>
      <button
        ref={trigger}
        aria-label="Category options"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <Ellipsis />
      </button>
      {open && (
        <button
          className="danger"
          onClick={() => {
            toggle(false);
            onRemove();
          }}
        >
          <Trash2 />
          Remove category
        </button>
      )}
    </div>
  );
}
function PostTaxShare({ row, index, month }) {
  const comparison = budgetComparison([row], "net");
  return (
    <p>
      Post-tax share: {comparison.categories[index]} of {months[month]}{" "}
      {comparison.over ? "allocations" : "take-home pay"}. This excludes payroll
      and pre-tax items.
    </p>
  );
}
export function Category({ original, plan, m, save, close, remove }) {
  const [cat, set] = useState(original);
  const [range, setRange] = useState(
    [original, ...original.items].some((s) => s.changes[m]) ? [m, m] : [-1, -1],
  );
  const [name, rename] = useState("");
  const [confirming, confirm] = useState(false);
  const [help, showHelp] = useState(false);
  const [adding, showAdd] = useState(false);
  const choices = availableItems(cat);
  const gross = (at(plan.salary, range[0]).amount ?? 0) / 12;
  const index = plan.cats.indexOf(original);
  const preview = calculate({
    ...plan,
    cats: plan.cats.map((c, i) => (i === index ? cat : c)),
  });
  const hasOverride = (i) =>
    cat.changes[i] || cat.items.some((s) => s.changes[i]);
  const inherited = months.findIndex((_, i) => !hasOverride(i));
  const month =
    range[0] >= 0 ? range[0] : hasOverride(m) && inherited >= 0 ? inherited : m;
  const { total } = preview.rows[month].cats[index];
  const itemized = cat.items.some((s) => isItemized(at(s, range[0])));
  const accounts = [...new Set(cat.items.map(accountType).filter(Boolean))];
  return (
    <Modal
      title={cat.name}
      close={close}
      className="category-editor"
      tools={
        <>
          <button
            aria-label="Budget help"
            aria-expanded={help}
            onClick={(event) => {
              event.currentTarget.closest("dialog").scrollTop = 0;
              showHelp(!help);
            }}
          >
            <CircleHelp />
          </button>
          <CategoryMenu onRemove={() => confirm(true)} />
        </>
      }
    >
      {confirming && (
        <Modal title={`Remove ${original.name}?`} close={() => confirm(false)}>
          <p>
            Exclude this category, its payroll deductions, actuals and linked
            goals from {plan.year} until you restore it. Unsaved changes will be
            lost.
          </p>
          <div className="actions">
            <button onClick={() => confirm(false)}>Keep category</button>
            <button className="danger" onClick={remove}>
              Confirm removal
            </button>
          </div>
        </Modal>
      )}
      {help && (
        <div className="budget-help">
          {preview.rows[month].net > 0 && (
            <PostTaxShare
              row={preview.rows[month]}
              index={index}
              month={month}
            />
          )}
          <p>
            <b>Yearly default</b> applies to months without overrides. Select a
            month and an end month for a temporary change.
          </p>
          <p>
            <b>Subcategories</b> add up to the budget. Clear all amounts to
            enter a category budget directly. Additions and removals apply to
            all of {plan.year} when saved. Restore items with Add.
          </p>
        </div>
      )}
      <div className="edit-summary">
        <div>
          <small>{months[month]} budget</small>
          <strong>{money(total)}</strong>
          {preview.rows[month].cats[index].surplus > 0 && (
            <small>
              Includes {money(preview.rows[month].cats[index].surplus)} surplus
            </small>
          )}
        </div>
        <Scope compact {...{ range, setRange }} />
      </div>
      {range[0] === -1 && inherited === -1 && (
        <small className="warn">
          Every month has an override. Restore a month to use this default.
        </small>
      )}
      {!itemized && (
        <CategoryBudget
          item={cat}
          {...{ set, range, month }}
          pay={preview.rows[month]}
          total={total - preview.rows[month].cats[index].surplus}
        />
      )}
      {preview.rows[month].left < -0.005 && (
        <p className="warn">
          {months[month]}: {money(-preview.rows[month].left)} over your overall
          budget.
        </p>
      )}
      <div className="between item-heading">
        <h3>Subcategories</h3>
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
      </div>
      <LimitNotice calc={preview} month={month} accounts={accounts} />
      {adding && (
        <div className="add-item">
          {choices.length > 0 && (
            <>
              <small className="muted">Add back to {cat.name}</small>
              <div className="template-options">
                {choices.map((s) => (
                  <button
                    key={s.name}
                    className="soft"
                    onClick={() => {
                      set(addItem(cat, s));
                      showAdd(false);
                    }}
                  >
                    <Plus />
                    {s.name}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="inline">
            <input
              autoFocus
              maxLength={100}
              aria-label="New subcategory"
              placeholder="New subcategory"
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
            <button
              className="soft"
              disabled={
                !name.trim() || hasName([...cat.items, ...choices], name)
              }
              onClick={() => {
                set(addItem(cat, row(name.trim())));
                rename("");
                showAdd(false);
              }}
            >
              <Plus />
              Add
            </button>
          </div>
          <small>Subcategory changes apply to all of {plan.year}.</small>
        </div>
      )}
      {cat.items.map((item, i) => (
        <Allocation
          key={item.name}
          remove={() => {
            set(removeItem(cat, i));
            showAdd(true);
          }}
          applied={preview.rows[month].cats[index].items[i].applied}
          {...{ item, range, gross }}
          set={(v) =>
            set({ ...cat, items: cat.items.map((s, j) => (i === j ? v : s)) })
          }
        />
      ))}
      <div className="actions">
        <button onClick={close}>Cancel</button>
        <button className="primary" onClick={() => save(cat)}>
          Save budget
        </button>
      </div>
    </Modal>
  );
}
export function Goals({ p, change, calc, today, onDirty }) {
  const [goal, set] = useState({
    name: "",
    target: null,
    category:
      p.cats.find((c) => c.kind === "Savings")?.name ?? p.cats[0]?.name ?? "",
    deadline: "",
  });
  const [edit, setEdit] = useState(-1);
  const [progressMonth, setProgressMonth] = useState(null);
  const currentYear = today.getFullYear();
  const defaultMonth =
    p.year === currentYear ? today.getMonth() : p.year < currentYear ? 11 : 0;
  const m = progressMonth ?? defaultMonth;
  // A cleared date stays in deadline mode until the user chooses a schedule.
  const dated = goal.deadline !== "";
  const minimum = `${p.year}-01-01`;
  const maximum = "2199-12-31";
  const invalidDate =
    dated &&
    (!goal.deadline || goal.deadline < minimum || goal.deadline > maximum);
  const original = p.goals[edit];
  const dirty = original
    ? goal.name !== original.name ||
      goal.target !== original.target ||
      goal.category !== original.category ||
      goal.subcategory !== original.subcategory ||
      goal.deadline !== deadlineDate(original.deadline)
    : !!(goal.name || goal.target || dated);
  const goalName = useRef(null);
  useEffect(() => {
    onDirty?.(dirty);
  }, [dirty, onDirty]);
  if (!p.cats.length)
    return <p>Add or restore a category in your budget to set a goal.</p>;
  const items = p.cats.find((c) => c.name === goal.category)?.items ?? [];
  const tracked = p.goals.map((g) => ({ g, amounts: goalAmounts(p, calc, g) }));
  function resetGoal() {
    set({ category: goal.category, name: "", target: null, deadline: "" });
    setEdit(-1);
  }
  return (
    <>
      {tracked.some(({ amounts }) => amounts) && (
        <div className="between goal-progress-heading">
          <div>
            <h2>Goal progress</h2>
            <p className="muted">
              Progress uses recorded actuals, with planned amounts as a
              fallback.
            </p>
          </div>
          <Choice
            label="Progress month"
            value={m}
            options={monthOptions}
            onChange={(month) => setProgressMonth(+month)}
          />
        </div>
      )}
      {tracked.map(({ g, amounts }, i) => {
        if (!amounts)
          return (
            <div className="block" key={i}>
              <b>{g.name} · Paused</b>
              <p>
                Restore{" "}
                {g.subcategory ? `${g.subcategory} in ${g.category}` : g.category}{" "}
                in your budget to resume tracking.
              </p>
            </div>
          );
        const {
          total,
          completed,
          needed,
          overdue: pastDeadlineMonth,
          reached,
          short,
        } = monthlyGoal(g, p.year, amounts, m);
        let status = "On track";
        if (reached !== undefined) {
          status = `Target met in ${months[reached]}`;
        } else if (completed) {
          status = "Monthly target met";
        } else if (pastDeadlineMonth) {
          status =
            short === undefined
              ? "Deadline month passed"
              : `${exactMoney(short)} short by the end of the deadline month`;
        } else if (short) {
          status = `${exactMoney(short)} below this month’s ${g.deadline ? "pace" : "target"}`;
        }
        return (
          <div className="block" key={i}>
            <div className="between">
              <b>{g.name}</b>
              <span>
                {exactMoney(g.target)}{" "}
                {g.deadline ? `by ${deadlineLabel(g.deadline)}` : "per month"}
              </span>
            </div>
            <p>
              {g.category}
              {g.subcategory && ` / ${g.subcategory}`} · {exactMoney(total)}{" "}
              {pastDeadlineMonth
                ? "through the deadline month"
                : `${g.deadline ? "through" : "in"} ${months[m]}`}
              {g.deadline &&
                !completed &&
                !pastDeadlineMonth &&
                ` · Monthly pace from ${months[m]}: ${exactMoney(needed)}`}
            </p>
            <progress
              aria-label={g.name}
              value={Math.min(total, g.target)}
              max={g.target || 1}
            />
            <div className="between">
              <span>{status}</span>
              <div className="inline">
                <button
                  disabled={dirty}
                  title={
                    dirty
                      ? "Save or discard your current draft first"
                      : undefined
                  }
                  onClick={() => {
                    set({ ...g, deadline: deadlineDate(g.deadline) });
                    setEdit(i);
                    goalName.current?.focus();
                  }}
                >
                  Edit
                </button>
                <button
                  aria-label="Remove goal"
                  onClick={() => {
                    change({ goals: p.goals.filter((_, j) => j !== i) });
                    if (edit === i) {
                      resetGoal();
                    } else if (edit > i) setEdit(edit - 1);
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
            ref={goalName}
            maxLength={100}
            value={goal.name}
            placeholder="Emergency fund"
            onChange={(e) => set({ ...goal, name: e.target.value })}
          />
        </label>
        <Choice
          label="Track category"
          value={goal.category}
          options={Object.fromEntries(p.cats.map((c) => [c.name, c.name]))}
          onChange={(category) =>
            set({ ...goal, category, subcategory: undefined })
          }
        />
        {items.length > 0 && (
          <Choice
            label="Track subcategory (optional)"
            value={goal.subcategory ?? ""}
            options={{
              "": "Whole category",
              ...Object.fromEntries(items.map((s) => [s.name, s.name])),
            }}
            onChange={(subcategory) =>
              set({ ...goal, subcategory: subcategory || undefined })
            }
          />
        )}
        <Num
          label={dated ? "Total target by deadline" : "Monthly target"}
          step={0.01}
          value={goal.target}
          onChange={(target) => set({ ...goal, target })}
        />
        <div className="goal-schedule">
          Schedule
          <div className="segments" role="group" aria-label="Schedule">
            <button
              type="button"
              aria-pressed={!dated}
              onClick={() => set({ ...goal, deadline: "" })}
            >
              Recurring monthly
            </button>
            <button
              type="button"
              aria-pressed={dated}
              onClick={() => {
                if (!dated) set({ ...goal, deadline: `${p.year}-12-31` });
              }}
            >
              By a deadline
            </button>
          </div>
        </div>
        {dated && (
          <label>
            Deadline
            <input
              type="date"
              required
              min={minimum}
              max={maximum}
              value={goal.deadline ?? ""}
              aria-invalid={invalidDate}
              onChange={(e) =>
                set({ ...goal, deadline: e.target.value || null })
              }
            />
            {invalidDate && (
              <small role="alert">
                Choose a deadline from {p.year} through 2199.
              </small>
            )}
          </label>
        )}
      </div>
      <p className="muted">
        {dated
          ? "Enter the total you want to save by the deadline. Progress counts only this plan year’s amounts, including the full deadline month if it falls in this year."
          : "Enter the amount you want to save each month. Each month is measured separately."}{" "}
        Goals track the selected budget category or subcategory without
        changing its allocation.
      </p>
      <div className="inline">
        <button
          disabled={
            !goal.name.trim() ||
            Math.round(goal.target * 100) < 1 ||
            invalidDate
          }
          className="soft"
          onClick={() => {
            const next = {
              ...goal,
              target: Math.round(goal.target * 100) / 100,
              name: goal.name.trim(),
            };
            change({
              goals:
                edit < 0
                  ? [...p.goals, next]
                  : p.goals.map((g, i) => (i === edit ? next : g)),
            });
            resetGoal();
          }}
        >
          {edit < 0 ? "Add goal" : "Save goal"}
        </button>
        {(dirty || edit >= 0) && (
          <button onClick={resetGoal}>
            {dirty ? "Discard draft" : "Cancel edit"}
          </button>
        )}
      </div>
    </>
  );
}
