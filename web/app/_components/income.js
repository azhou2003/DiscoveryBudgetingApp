import { useRef, useState } from "react";
import { ChevronDown, Info, Landmark, Plus, Wallet } from "lucide-react";
import {
  accountNames,
  Choice,
  FieldHelp,
  LimitNotice,
  monthOptions,
  Num,
  PayrollAmount,
} from "./controls";
import {
  at,
  exactMoney,
  hasName,
  money,
  months,
  row,
  setPayrollSource,
  states,
  sum,
  update,
  updateSamePayrollSource,
} from "../../lib/plan";

const filingStatuses = {
  single: "Single",
  married_filing_jointly: "Married filing jointly",
  head_of_household: "Head of household",
};
const stateOptions = {
  "": "Select a state",
  ...Object.fromEntries(
    Object.entries(states)
      .map(([code, state]) => [code, state.name])
      .sort(([, a], [, b]) => a.localeCompare(b)),
  ),
};
const taxNames = ["Federal", "State", "Local"];
const taxTreatments = { pre: "Pre-tax", post: "Post-tax" };

function TakeHome({ calc, first, last, setup }) {
  const annual = setup || first < 0;
  const rows = annual ? calc.rows : calc.rows.slice(first, last + 1);
  const period = annual
    ? "Full year"
    : first === last
      ? months[first]
      : `${months[first]}–${months[last]}`;
  const takeHome = sum(rows, (r) => r.net);
  const extra = rows.some((r) => r.incomeEvents.length)
    ? [["One-time income (after estimated tax)", sum(rows, (r) => r.extraNet)]]
    : [];
  const secondary = setup
    ? takeHome
    : annual
      ? takeHome / 12
      : sum(calc.rows, (r) => r.net);
  const incomplete = !calc.auto || calc.modes.includes("Excluded");
  const breakdown = [
    ["Gross pay", sum(rows, (r) => r.gross)],
    ["Payroll deductions", -sum(rows, (r) => r.payroll)],
    ...taxNames.map((name, i) => [
      `${name} income tax · ${calc.modes[i]}`,
      -sum(rows, (r) => r.taxes[i]),
    ]),
    ...["Social Security", "Medicare"].map((name, i) => [
      calc.auto ? name : `${name} · Excluded`,
      -sum(rows, (r) => r.taxes[i + 3]),
    ]),
    ...extra,
  ];

  return (
    <section className="income-estimate" aria-label="Take-home estimate">
      <div className="income-estimate-heading">
        <h2>Estimated take-home pay</h2>
        <span className="income-estimate-period">
          {annual ? `${calc.year} plan` : `${period} · ${calc.year}`}
        </span>
      </div>
      <dl className="income-estimate-figures">
        <div>
          <dt>
            {setup ? "Average per month" : annual ? "Full year" : "Selected period"}
          </dt>
          <dd>{money(setup ? takeHome / 12 : takeHome)}</dd>
        </div>
        <div>
          <dt>{annual && !setup ? "Average per month" : "Full year"}</dt>
          <dd>{money(secondary)}</dd>
        </div>
      </dl>
      {incomplete && (
        <small className="income-estimate-note">
          <Info aria-hidden="true" />
          Some taxes are excluded. See Tax settings.
        </small>
      )}
      <details>
        <summary>
          {setup ? "Annual pay & tax breakdown" : "Pay & tax breakdown"}
          <ChevronDown aria-hidden="true" />
        </summary>
        {!annual && (
          <p className="muted">
            Salary taxes are estimated for the year and shared across pay periods.
          </p>
        )}
        <dl>
          {breakdown.map(([label, amount]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{money(amount || 0)}</dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}

function PayPeriod({ editMonths, setEditMonths, monthRange, setMonthRange }) {
  const [start, end] = monthRange;
  return (
    <div className="income-scope">
      <div className="schedule-mode">
        Salary & payroll apply to
        <div className="segments" role="group" aria-label="Salary and payroll apply to">
          <button
            type="button"
            aria-pressed={!editMonths}
            onClick={() => setEditMonths(false)}
          >
            Yearly default
          </button>
          <button
            type="button"
            aria-pressed={editMonths}
            onClick={() => setEditMonths(true)}
          >
            Specific months
          </button>
        </div>
      </div>
      {editMonths && (
        <fieldset className="date-period">
          <legend>
            Pay period <small className="muted">Both months count</small>
          </legend>
          <div className="field-pair">
            <Choice
              label="Start month"
              value={start}
              options={monthOptions}
              onChange={(value) => {
                const month = Number(value);
                setMonthRange([month, start === end ? month : Math.max(month, end)]);
              }}
            />
            <Choice
              label="End month"
              value={end}
              options={Object.fromEntries(Object.entries(monthOptions).slice(start))}
              onChange={(value) => setMonthRange([start, Number(value)])}
            />
          </div>
          {start < end && (
            <small className="muted income-range-note">
              Showing {months[start]} values. Edits apply through {months[end]}.
            </small>
          )}
        </fieldset>
      )}
    </div>
  );
}

function TaxSettings({ p, calc, change }) {
  const rateInputs = useRef([]);
  const localities = {
    "": "Not set",
    None: "No local income tax",
    ...(p.state === "NY" || p.city === "NYC"
      ? { NYC: "New York City resident" }
      : {}),
    ...(p.state === "PA" || p.city === "Philadelphia"
      ? { Philadelphia: "Philadelphia resident" }
      : {}),
    "Philadelphia work": "Philadelphia nonresident worker",
  };
  const excluded = taxNames.filter((_, i) => calc.modes[i] === "Excluded");
  const manual = p.rates.filter((rate) => rate !== null).length;
  const setRate = (i, value) =>
    change({ rates: p.rates.map((rate, j) => (i === j ? value : rate)) });

  return (
    <section className="income-card" aria-label="Tax settings">
      <div className="income-card-heading">
        <div>
          <div className="income-heading-title">
            <Landmark aria-hidden="true" />
            <h2>Tax settings</h2>
          </div>
          <small className="muted">Applies to all of {p.year}</small>
        </div>
        <FieldHelp label="What the tax estimate covers">
          <span>
            Automatic estimates use single-earner W-2 wages and standard deductions.
            They cover federal tax, Social Security, Medicare, all 50 states and DC,
            NYC residents, and Philadelphia wages. Enter a manual local rate for
            other cities.
          </span>
          <span>
            Special credits and state payroll programs are excluded. State
            estimates use single brackets for heads of household.
          </span>
        </FieldHelp>
      </div>
      <div className="grid income-tax-profile">
        <Choice
          label="Filing status"
          value={p.status}
          options={filingStatuses}
          onChange={(status) => change({ status })}
        />
        <Choice
          label="State"
          value={p.state}
          options={stateOptions}
          onChange={(state) => change({ state, city: "" })}
        />
        <Choice
          label="Local income tax"
          value={p.city}
          options={localities}
          onChange={(city) => change({ city })}
        />
      </div>
      {(!calc.auto || excluded.length > 0) && (
        <p className="warn">
          {!calc.auto
            ? `Automatic estimates are unavailable for ${p.year}. Enter manual income tax rates below. Social Security and Medicare are excluded.`
            : `Income tax not included: ${excluded.map((name) => name.toLowerCase()).join(" and ")}. Choose a location or enter a manual rate below.`}
        </p>
      )}
      <details className="income-disclosure" open={!calc.auto || undefined}>
        <summary>
          <span>Manual tax rates</span>
          {manual > 0 && <small>{manual} set</small>}
          <ChevronDown aria-hidden="true" />
        </summary>
        <div className="income-detail-body">
          <p className="muted">
            Enter effective rates to override the estimate. Each rate applies to
            the annual wages shown, before standard deductions. Leave blank to use
            the automatic estimate where available.
          </p>
          <div className="grid income-rate-grid">
            {taxNames.map((name, i) => (
              <div className="income-rate" key={name}>
                <Num
                  direct
                  inputRef={(input) => {
                    rateInputs.current[i] = input;
                  }}
                  label={`${name} tax rate`}
                  unit="%"
                  max={100}
                  placeholder={calc.modes[i]}
                  value={p.rates[i]}
                  onChange={(rate) => setRate(i, rate)}
                />
                <small className="muted">On {money(calc.bases[i])} in wages</small>
                {p.rates[i] !== null && (
                  <button
                    type="button"
                    className="link"
                    aria-label={`Clear ${name.toLowerCase()} tax rate`}
                    onClick={() => {
                      rateInputs.current[i]?.focus({ preventScroll: true });
                      setRate(i, null);
                    }}
                  >
                    Clear rate
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </details>
    </section>
  );
}

function ContributionLimits({ p, calc, change }) {
  const setLimits = (patch) => change({ limits: { ...p.limits, ...patch } });
  return (
    <details className="income-disclosure">
      <summary>
        <span>Contribution limits</span>
        <small>{p.year}</small>
        <ChevronDown aria-hidden="true" />
      </summary>
      <div className="income-detail-body">
        <div className="income-card-heading">
          <p className="muted">
            Adjust estimated 401(k), IRA, and HSA limits for your plan.
          </p>
          <FieldHelp label="How contribution limits work">
            <span>
              Traditional and Roth contributions share the same 401(k) or IRA limit.
              Enter your age if you qualify for catch-up contributions.
            </span>
            <span>
              Other HSA deposits reduce the available limit. Estimates assume
              full-year eligibility and omit earned-income, Roth, and employer plan rules.
            </span>
          </FieldHelp>
        </div>
        <div className="grid income-limit-grid">
          <Num
            direct
            label="Age at year-end (optional)"
            unit=""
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
            direct
            label="Other annual HSA deposits"
            value={p.limits?.otherHsa}
            onChange={(v) => setLimits({ otherHsa: v ?? 0 })}
          />
        </div>
        <small className="muted">Include employer HSA contributions above.</small>
        <dl className="income-limits">
          {Object.entries(calc.limits).map(([key, limit]) => (
            <div key={key}>
              <dt>{accountNames[key]} planned / limit</dt>
              <dd>
                {money(
                  sum(calc.rows, (r) =>
                    sum(r.contributions, (s) => (s.account === key ? s.applied : 0)),
                  ),
                )}{" "}
                / {money(limit)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </details>
  );
}

function AddDeduction({ p, change }) {
  const [name, setName] = useState("");
  const [added, setAdded] = useState("");
  const [treatment, setTreatment] = useState("pre");
  const [group, setGroup] = useState(
    p.cats.find((c) => c.name === "Insurance")?.name ?? p.cats[0]?.name ?? "",
  );
  const category = p.cats.find((c) => c.name === group);
  const exists = category && hasName(category.items, name);
  const removed = category && hasName(category.removed ?? [], name);
  const canAdd = name.trim() && category && !exists && !removed;

  function submit(event) {
    event.preventDefault();
    if (!canAdd) return;
    const deduction = row(name.trim());
    deduction.base = { ...deduction.base, payroll: true, pre: treatment === "pre" };
    change({
      cats: p.cats.map((c) =>
        c === category ? { ...c, items: [...c.items, deduction] } : c,
      ),
    });
    setName("");
    setAdded(deduction.name);
  }

  if (!p.cats.length)
    return (
      <p className="muted">Add a budget category to create a payroll deduction.</p>
    );

  return (
    <details className="income-disclosure income-add">
      <summary>
        <span><Plus aria-hidden="true" /> Add a new deduction</span>
        <ChevronDown aria-hidden="true" />
      </summary>
      <form className="income-detail-body" onSubmit={submit}>
        <p className="muted">This adds a payroll budget item for the full plan year.</p>
        <div className="grid">
          <label>
            Deduction name
            <input
              type="text"
              placeholder="e.g. Medical premium"
              maxLength={100}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setAdded("");
              }}
            />
          </label>
          <Choice
            label="Budget category"
            value={group}
            options={Object.fromEntries(p.cats.map((c) => [c.name, c.name]))}
            onChange={setGroup}
          />
          <Choice
            label="Tax treatment for new deduction"
            displayLabel="Tax treatment"
            value={treatment}
            options={taxTreatments}
            onChange={setTreatment}
          />
        </div>
        {exists && (
          <small className="muted">An item with that name already exists in {group}.</small>
        )}
        {removed && (
          <small className="muted">Restore this item from {group} in your budget.</small>
        )}
        <button type="submit" className="soft" disabled={!canAdd}>
          Add deduction
        </button>
        {added && category && hasName(category.items, added) && (
          <small className="muted" role="status">
            {added} was added. Set its amount above.
          </small>
        )}
      </form>
    </details>
  );
}

function LinkDeduction({ p, monthsInScope, link }) {
  const [group, setGroup] = useState("");
  const [selection, setSelection] = useState("");
  const [linked, setLinked] = useState(null);
  const summary = useRef(null);
  const groups = p.cats
    .map((cat, i) => ({
      name: cat.name,
      i,
      items: cat.items
        .map((item, j) => ({ item, j }))
        .filter(({ item }) => monthsInScope.some((m) => !at(item, m).payroll)),
    }))
    .filter((cat) => cat.items.length > 0);
  const category =
    groups.find((cat) => String(cat.i) === group) ??
    groups.find((cat) => cat.name === "Insurance") ??
    groups[0];
  const selected = category?.items.find(({ j }) => `item-${j}` === selection);
  const linkedItem = linked && p.cats[linked.i]?.items[linked.j];

  function submit(event) {
    event.preventDefault();
    if (!selected) return;
    link(category.i, selected.j);
    setLinked({ i: category.i, j: selected.j });
    setSelection("");
    summary.current?.focus({ preventScroll: true });
  }

  return (
    <details className="income-disclosure income-add">
      <summary ref={summary}>
        <span>Link an existing budget item</span>
        <ChevronDown aria-hidden="true" />
      </summary>
      <form className="income-detail-body" aria-label="Link a budget item" onSubmit={submit}>
        {category ? (
          <>
            <p className="muted">
              Choose an item already in your budget that comes out of your paycheck.
            </p>
            <div className="grid">
              <Choice
                label="Budget category"
                value={category.i}
                options={Object.fromEntries(groups.map((cat) => [cat.i, cat.name]))}
                onChange={(value) => {
                  setGroup(value);
                  setSelection("");
                }}
              />
              <Choice
                label="Budget subcategory"
                value={selection}
                options={{
                  "": "Choose a subcategory",
                  ...Object.fromEntries(
                    category.items.map(({ item, j }) => [`item-${j}`, item.name]),
                  ),
                }}
                onChange={setSelection}
              />
            </div>
            <button type="submit" className="soft" disabled={!selected}>Link item</button>
          </>
        ) : (
          <p className="muted">No unlinked budget subcategories for this period.</p>
        )}
        {linkedItem && monthsInScope.every((m) => at(linkedItem, m).payroll) && (
          <small className="muted" role="status">
            {linkedItem.name} is now paid via payroll for this period.
          </small>
        )}
      </form>
    </details>
  );
}

function PayrollSettings({ name, value, patch, unlink }) {
  return (
    <details className="income-payroll-settings">
      <summary>
        <span>Payroll settings</span>
        <small>· {taxTreatments[value.pre ? "pre" : "post"]}</small>
        <span className="sr-only"> for {name}</span>
        <ChevronDown aria-hidden="true" />
      </summary>
      <div className="grid income-payroll-detail">
        <Choice
          label={`Tax treatment: ${name}`}
          displayLabel="Tax treatment"
          value={value.pre ? "pre" : "post"}
          options={taxTreatments}
          onChange={(treatment) => patch({ pre: treatment === "pre" })}
        />
        <div className="income-payroll-actions">
          {value.pre && (
            <label className="inline">
              <input
                type="checkbox"
                checked={value.fica}
                onChange={(e) => patch({ fica: e.target.checked })}
              />
              Exempt from Social Security and Medicare
            </label>
          )}
          <div>
            <button
              type="button"
              className="link"
              aria-label={`Pay from take-home instead: ${name}`}
              onClick={unlink}
            >
              Pay from take-home instead
            </button>
            {value.unit === "percent" && (
              <small className="muted">Converts the percentage to a fixed amount.</small>
            )}
          </div>
        </div>
      </div>
    </details>
  );
}

export default function Income({ p, change, calc, m, setup = false }) {
  const [editMonths, setEditMonths] = useState(false);
  const [monthRange, setMonthRange] = useState([m, m]);
  const salaryInput = useRef(null);
  const payrollSummary = useRef(null);
  const [a, b] = editMonths ? monthRange : [-1, -1];
  const monthsInScope = Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const first = setup ? m : a;
  const last = setup ? m : b;
  const salary = at(p.salary, a).amount;
  const gross = (salary ?? 0) / 12;
  const linked = p.cats
    .flatMap((cat, i) => cat.items.map((item, j) => ({ cat, item, i, j })))
    .filter(({ item }) => at(item, a).payroll);
  const entered = linked.filter(({ item }) => at(item, a).amount !== null).length;
  const [showPayrollInitially] = useState(!setup && entered > 0);
  const hasOverride = (item) =>
    a >= 0 &&
    Object.keys(item.changes).some((month) => +month >= a && +month <= b);
  const hasPayrollOverride = (item, month) =>
    item.changes[month] && (item.base.payroll || at(item, month).payroll);
  const canRestorePayroll = p.cats.some((cat) =>
    cat.items.some((item) => monthsInScope.some((m) => hasPayrollOverride(item, m))),
  );

  function changeItem(i, j, editItem) {
    change({
      cats: p.cats.map((cat, k) =>
        i === k
          ? {
              ...cat,
              items: cat.items.map((item, n) =>
                j === n ? editItem(item) : item,
              ),
            }
          : cat,
      ),
    });
  }

  function changeSource(i, j, payroll) {
    changeItem(i, j, (item) => setPayrollSource(item, p.salary, [a, b], payroll));
  }

  return (
    <div className="income-form">
      {setup && (
        <p className="muted">
          Start with your usual pay and tax details. You can set different
          amounts for individual months after setup.
        </p>
      )}
      <TakeHome calc={calc} {...{ first, last, setup }} />
      <section className="income-card" aria-label="Salary and payroll">
        <div className="income-card-heading">
          <div className="income-heading-title">
            <Wallet aria-hidden="true" />
            <h2>Salary & payroll</h2>
          </div>
          <FieldHelp label="How salary and payroll settings work">
            {!setup && (
              <span>
                Yearly defaults apply to months without overrides. When editing a
                range, the fields show the first month’s values. Changes apply to
                every month selected.
              </span>
            )}
            <span>
              Payroll deductions come out of your paycheck before you budget
              your take-home pay. Percentage deductions follow gross pay each month.
            </span>
          </FieldHelp>
        </div>
        {!setup && (
          <PayPeriod {...{ editMonths, setEditMonths, monthRange, setMonthRange }} />
        )}
        <div className="income-salary">
          <Num
            direct
            inputRef={salaryInput}
            key={a}
            label="Annual salary before taxes"
            value={salary}
            placeholder="e.g. 85,000"
            onChange={(amount) => change({ salary: update(p.salary, a, b, { amount }) })}
          />
          {salary !== null && (
            <small className="muted"><b>{exactMoney(gross)}</b> gross per month</small>
          )}
          {hasOverride(p.salary) && (
            <button
              type="button"
              className="link"
              onClick={() => {
                salaryInput.current?.focus({ preventScroll: true });
                change({ salary: update(p.salary, a, b, null) });
              }}
            >
              Restore yearly salary default
            </button>
          )}
        </div>
        <div className="income-options">
          <details className="income-disclosure" open={showPayrollInitially || undefined}>
            <summary ref={payrollSummary}>
              <span>Payroll deductions</span>
              <small>{entered > 0 ? `${entered} set` : "Optional"}</small>
              <ChevronDown aria-hidden="true" />
            </summary>
            <div className="income-detail-body">
              <p className="muted">
                Manage items taken out of your paycheck, such as a 401(k)
                contribution or a health premium. Payroll items stay linked to your budget.
              </p>
              {linked.map(({ cat, item, i, j }) => {
                const value = at(item, a);
                const patch = (changes) =>
                  changeItem(i, j, (item) =>
                    updateSamePayrollSource(item, [a, b], changes),
                  );
                return (
                  <div className="income-payroll-item" key={`${a}:${i}:${j}`}>
                    <small className="muted">{cat.name}</small>
                    <PayrollAmount
                      direct
                      name={item.name}
                      {...{ value, gross, patch }}
                    />
                    <PayrollSettings
                      name={item.name}
                      value={value}
                      patch={patch}
                      unlink={() => {
                        payrollSummary.current?.focus({ preventScroll: true });
                        changeSource(i, j, false);
                      }}
                    />
                    {monthsInScope.some((m) => !at(item, m).payroll) && (
                      <small className="muted">
                        Changes here apply only to months paid via payroll.
                      </small>
                    )}
                  </div>
                );
              })}
              {canRestorePayroll && (
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    payrollSummary.current?.focus({ preventScroll: true });
                    change({
                      cats: p.cats.map((cat) => ({
                        ...cat,
                        items: cat.items.map((item) =>
                          monthsInScope.reduce(
                            (next, m) =>
                              hasPayrollOverride(item, m) ? update(next, m, m, null) : next,
                            item,
                          ),
                        ),
                      })),
                    });
                  }}
                >
                  Restore yearly payroll defaults
                </button>
              )}
              <LinkDeduction
                p={p}
                monthsInScope={monthsInScope}
                link={(i, j) => changeSource(i, j, true)}
              />
              <AddDeduction p={p} change={change} />
            </div>
          </details>
          {calc.limits && <ContributionLimits {...{ p, calc, change }} />}
        </div>
        {(calc.limits || calc.rows.some((r) => r.contributions.length > 0)) && (
          <LimitNotice calc={calc} month={first === last ? first : -1} />
        )}
      </section>
      <TaxSettings {...{ p, calc, change }} />
    </div>
  );
}
