import { useEffect, useId, useRef, useState } from "react";
import Choice from "./choice";
import { trackedGoals } from "../../lib/actuals";
import {
  goalDates,
  goalMilestoneLabel,
  goalPeriodLabel,
  monthPattern,
  monthlyGoal,
} from "../../lib/goals";
export { Choice };
import {
  X,
  Plus,
  Trash2,
  Pencil,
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
  updateSamePayrollSource,
  row,
  money,
  exactMoney,
  sum,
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
export function Num({ direct = false, ...props }) {
  return direct ? <DirectNumber {...props} /> : <SteppedNumber {...props} />;
}

const groupedAmount = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 20,
});
const groupedFraction = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 20,
});

function DirectNumber({
  label,
  value,
  onChange,
  inputRef,
  unit = "$",
  max = 1e12,
  step = "any",
  placeholder = "0",
}) {
  const id = useId();
  const [text, setText] = useState(null);
  const format = Number.isInteger(value) ? groupedAmount : groupedFraction;
  const display =
    unit === "$" && value != null ? format.format(value) : (value ?? "");

  function edit(input) {
    const raw = input.trim();
    const entry =
      unit === "$"
        ? raw.replace(/^\$\s*/, "")
        : raw.replace(/%$/, "").trimEnd();
    const digits = unit === "$" ? entry.replaceAll(",", "") : entry;
    if (!(step === 1 ? /^\d*$/ : /^\d*(?:\.\d*)?$/).test(digits)) return;
    const amount = digits === "" || digits === "." ? null : Number(digits);
    const next = amount === null ? null : Math.min(amount, max);
    setText(amount === next ? entry : String(max));
    if (next !== (value ?? null)) onChange(next);
  }

  return (
    <div className="number-field">
      <label htmlFor={id}>{label}</label>
      <div className="input direct-number">
        {unit === "$" && (
          <span className="number-unit" aria-hidden="true">
            $
          </span>
        )}
        <input
          id={id}
          ref={inputRef}
          type="text"
          inputMode={step === 1 ? "numeric" : "decimal"}
          value={text ?? display}
          placeholder={placeholder}
          onChange={(e) => edit(e.target.value)}
          onBlur={() => setText(null)}
        />
        {unit === "%" && (
          <span className="number-unit" aria-hidden="true">
            %
          </span>
        )}
      </div>
    </div>
  );
}

function SteppedNumber({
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
export const monthOptions = Object.fromEntries(months.entries());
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
export function PayrollAmount({ name, value, gross, patch, applied, direct }) {
  const { amount, freq, unit = "dollars" } = value;
  const percent = unit === "percent";
  const dollars = monthly(value, gross);
  const weeklyEquivalent = direct && !percent && freq === "weekly";
  const entryFrequency = weeklyEquivalent ? "monthly" : freq;
  const entryAmount =
    weeklyEquivalent && amount !== null ? Number(dollars.toFixed(2)) : amount;
  const periods = { monthly: "Monthly", annual: "Annual" };
  if (!percent) periods.weekly = "Weekly";
  const edit = (changes) =>
    patch({ amount, freq, unit, ...changes });
  function changeUnit(next, period = freq === "annual" ? "annual" : "monthly") {
    const converted =
      next === "percent"
        ? gross
          ? (dollars / gross) * 100
          : null
        : dollars / monthly({ amount: 1, freq: period });
    edit({
      unit: next,
      freq: period,
      amount:
        amount === null ||
        converted === null ||
        converted > (next === "percent" ? 100 : 1e12)
          ? null
          : Number(converted.toFixed(4)),
    });
  }
  return (
    <div>
      <div className="payroll-fields">
        <Num
          direct={direct}
          label={name}
          value={entryAmount}
          unit={percent ? "%" : "$"}
          max={percent ? 100 : 1e12}
          onChange={(amount) => edit({ amount, freq: entryFrequency })}
        />
        {direct ? (
          <Choice
            label={`Deducted as: ${name}`}
            displayLabel="Deducted as"
            value={percent ? "percent" : entryFrequency}
            options={{
              monthly: "Dollars per month",
              annual: "Dollars per year",
              percent: "% of gross pay",
            }}
            onChange={(basis) => {
              if (basis === "percent") changeUnit("percent");
              else if (percent || weeklyEquivalent) changeUnit("dollars", basis);
              else edit({ freq: basis });
            }}
          />
        ) : (
          <>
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
          </>
        )}
      </div>
      {amount !== null &&
        (direct
          ? percent || freq !== "monthly"
          : applied === undefined || Math.abs(applied - dollars) > 0.005) && (
          <small className="muted">
            {weeklyEquivalent
              ? "Monthly equivalent of your saved weekly deduction."
              : `${money(dollars)}/mo requested before annual limits`}
          </small>
        )}
    </div>
  );
}
export const accountNames = { "401k": "401(k)", ira: "IRA", hsa: "HSA" };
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
  const patch = (changes) => set(updateSamePayrollSource(item, range, changes));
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
            {v.payroll ? "Paid via payroll" : v.pre ? "Pre-tax" : "Settings"}
            {(v.payroll || v.freq !== "monthly") && ` · ${money(applied)}/mo`}
            <span className="sr-only"> settings for {item.name}</span>
          </summary>
          <div className="settings-body">
            {v.payroll && (
              <p className="muted">
                Manage the payroll link and tax treatment in Income & taxes.
              </p>
            )}
            <div className="field-pair">
              {!v.payroll && (
                <Choice
                  label="Tax treatment"
                  value={v.pre ? "pre" : "post"}
                  options={{ pre: "Pre-tax", post: "Post-tax" }}
                  onChange={(v) => patch({ pre: v === "pre" })}
                />
              )}
              <Choice
                label="Annual limit group"
                options={{ "": "None", ...accountNames }}
                value={accountType(item)}
                onChange={(account) => set({ ...item, account })}
              />
            </div>
            {v.pre && !v.payroll && (
              <Num
                label="Confirmed deductible amount per month"
                value={v.deductible}
                onChange={(x) => patch({ deductible: x ?? 0 })}
              />
            )}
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
export function Category({
  original,
  plan,
  m,
  isNew,
  setup,
  save,
  close,
  remove,
}) {
  const [cat, set] = useState(original);
  const newBudgetRange = setup ? [-1, -1] : [m, months.length - 1];
  const [selectedRange, setRange] = useState(isNew ? newBudgetRange : null);
  const range =
    selectedRange ??
    ([original, ...original.items].some((s) => s.changes[m]) ? [m, m] : [-1, -1]);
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
  function addSubcategory(item) {
    if (!cat.removed?.some((s) => s.name === item.name))
      setRange((previous) => previous ?? newBudgetRange);
    set(addItem(cat, item));
    rename("");
    showAdd(false);
  }
  return (
    <Modal
      title={cat.name}
      close={close}
      className="category-editor"
      tools={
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
      }
    >
      {confirming && (
        <Modal title={`Remove ${original.name}?`} close={() => confirm(false)}>
          <p>
            Exclude this category, its payroll deductions, actuals and linked
            goals from {plan.year} until you restore it.{" "}
            {plan.goals.some(
              (g) =>
                g.category === original.name &&
                g.startMonth &&
                goalDates(g, plan.year).endMonth > `${plan.year}-12`,
            ) && "Goals started here will also be hidden in later years. "}
            Unsaved changes will be lost.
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
            enter a category budget directly. Subcategories appear in every
            month, and their amounts follow the selected range. Restore removed
            items with Add.
          </p>
          <p>
            To pay a subcategory through your paycheck, link it under Payroll
            deductions in <b>Income &amp; taxes</b>. Subcategory edits apply to
            months that use the same payment source as the first month selected.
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
                    onClick={() => addSubcategory(s)}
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
              onClick={() => addSubcategory(row(name.trim()))}
            >
              <Plus />
              Add
            </button>
          </div>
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
        <button
          type="button"
          className="danger category-remove"
          aria-label="Remove category"
          title="Remove category"
          onClick={() => confirm(true)}
        >
          <Trash2 aria-hidden="true" />
        </button>
        <button className="primary" onClick={() => save(cat)}>
          Save budget
        </button>
      </div>
    </Modal>
  );
}
export function FieldHelp({ label, children }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [open]);
  return (
    <span
      className="field-help"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          setOpen(true);
        }}
      >
        <CircleHelp aria-hidden="true" />
      </button>
      <span id={id} role="tooltip" hidden={!open}>
        {children}
      </span>
    </span>
  );
}

function GoalCard({ entry, year, month, onEdit }) {
  const { g, owner, amounts, priorAmounts } = entry;
  const source = g.subcategory ? `${g.category} / ${g.subcategory}` : g.category;
  const result = amounts
    ? monthlyGoal(g, year, amounts, month, priorAmounts)
    : {};
  const { total, completed, needed, overdue, notStarted, ended, reached, short } =
    result;
  let status;
  if (!amounts) status = `Paused · Restore ${source} in Budget`;
  else if (notStarted) status = "Not started";
  else if (ended) status = "Goal period ended";
  else if (overdue && !completed) status = "Deadline passed";

  return (
    <article className="goal-result goal-card">
      <div className="between goal-card-heading">
        <h3>{g.name}</h3>
        <div className="inline goal-card-tools">
          <FieldHelp label={`Details for ${g.name}`}>
            <span>Budget source: {source}</span>
            {reached !== undefined && (
              <span>Target reached in {goalMilestoneLabel(year, reached)}.</span>
            )}
            {g.deadline && needed > 0 && !completed && (
              <span>
                {months[month]} pace: {exactMoney(needed)}
                {short > 0 && ` · ${exactMoney(short)} below pace`}
              </span>
            )}
          </FieldHelp>
          {onEdit && (
            <button
              type="button"
              aria-label={`Edit ${g.name}`}
              title="Edit goal"
              onClick={onEdit}
            >
              <Pencil aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <small className="muted">
        {g.deadline ? "Deadline" : "Monthly"} · {goalPeriodLabel(g, owner.year)}
      </small>
      {total !== undefined ? (
        <>
          <strong>
            <span className="amount">{exactMoney(total)}</span>{" "}
            <small>
              of <span className="amount">{exactMoney(g.target)}</span>
            </small>
          </strong>
          <progress
            aria-label={`${g.name} progress`}
            aria-valuetext={`${exactMoney(total)} of ${exactMoney(g.target)}`}
            value={Math.min(total, g.target)}
            max={g.target || 1}
          />
        </>
      ) : (
        <strong>
          <span className="amount">{exactMoney(g.target)}</span>{" "}
          <small>{g.deadline ? "target" : "per month"}</small>
        </strong>
      )}
      {status && <small className="muted">{status}</small>}
    </article>
  );
}

function GoalEditor({ owner, original, onSave, onRemove, onClose, onDirty }) {
  const goalName = useRef(null);
  const [goal, set] = useState(original);
  const [confirming, confirm] = useState(false);
  const firstMonth = `${owner.year}-01`;
  const lastMonth = `${owner.year}-12`;
  const validStart =
    monthPattern.test(goal.startMonth) &&
    goal.startMonth >= firstMonth &&
    goal.startMonth <= lastMonth;
  const endMinimum = validStart ? goal.startMonth : firstMonth;
  const validEnd =
    monthPattern.test(goal.endMonth) &&
    goal.endMonth >= endMinimum &&
    goal.endMonth <= "2199-12";
  const dirty =
    goal.name !== original.name ||
    goal.target !== original.target ||
    goal.category !== original.category ||
    goal.subcategory !== original.subcategory ||
    goal.startMonth !== original.startMonth ||
    goal.endMonth !== original.endMonth ||
    goal.byDeadline !== original.byDeadline;
  const canSave =
    goal.name.trim() &&
    Math.round(goal.target * 100) >= 1 &&
    validStart &&
    validEnd;
  useEffect(() => {
    onDirty?.(dirty);
  }, [dirty, onDirty]);
  useEffect(() => {
    goalName.current?.focus({ preventScroll: true });
  }, []);
  const items = owner.cats.find((c) => c.name === goal.category)?.items ?? [];
  const missingItem =
    goal.subcategory && !items.some((item) => item.name === goal.subcategory);
  return (
    <>
      <Modal
        title={onRemove ? "Edit savings goal" : "New savings goal"}
        close={onClose}
        className="goal-editor"
      >
        <form
          className="goal-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSave) return;
            const { endMonth, byDeadline, ...fields } = goal;
            onSave({
              ...fields,
              name: goal.name.trim(),
              target: Math.round(goal.target * 100) / 100,
              ...(byDeadline
                ? { deadline: endMonth }
                : { deadline: "", endMonth }),
            });
          }}
        >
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
          <div className="field-pair">
            <div className="schedule-mode">
              Schedule
              <div className="segments" role="group" aria-label="Schedule">
                <button
                  type="button"
                  aria-pressed={!goal.byDeadline}
                  onClick={() => set({ ...goal, byDeadline: false })}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  aria-pressed={goal.byDeadline}
                  onClick={() => set({ ...goal, byDeadline: true })}
                >
                  By deadline
                </button>
              </div>
            </div>
            <Num
              label={goal.byDeadline ? "Total target" : "Monthly target"}
              step={0.01}
              value={goal.target}
              onChange={(target) => set({ ...goal, target })}
            />
          </div>
          <fieldset className="date-period">
            <legend>
              Goal period <small className="muted">Both months count</small>
            </legend>
            <div className="field-pair">
              <label>
                Start month
                <input
                  type="month"
                  required
                  min={firstMonth}
                  max={lastMonth}
                  placeholder="YYYY-MM"
                  value={goal.startMonth}
                  aria-invalid={!validStart}
                  onChange={(e) => set({ ...goal, startMonth: e.target.value })}
                />
                {!validStart && (
                  <small role="alert">
                    Choose a start month in {owner.year}.
                  </small>
                )}
              </label>
              <label>
                End month
                <input
                  type="month"
                  required
                  min={endMinimum}
                  max="2199-12"
                  placeholder="YYYY-MM"
                  value={goal.endMonth}
                  aria-invalid={!validEnd}
                  onChange={(e) => set({ ...goal, endMonth: e.target.value })}
                />
                {!validEnd && (
                  <small role="alert">
                    Choose a month from the start month through 2199.
                  </small>
                )}
              </label>
            </div>
          </fieldset>
          <div className="field-pair">
            <Choice
              label="Budget category"
              value={goal.category}
              options={Object.fromEntries(
                owner.cats.map((c) => [c.name, c.name]),
              )}
              onChange={(category) =>
                set({ ...goal, category, subcategory: undefined })
              }
            />
            {(items.length > 0 || missingItem) && (
              <Choice
                label="Subcategory"
                value={goal.subcategory ?? ""}
                options={{
                  "": "Whole category",
                  ...(missingItem
                    ? { [goal.subcategory]: `${goal.subcategory} (removed)` }
                    : {}),
                  ...Object.fromEntries(items.map((s) => [s.name, s.name])),
                }}
                onChange={(subcategory) =>
                  set({ ...goal, subcategory: subcategory || undefined })
                }
              />
            )}
          </div>
          <div className="actions goal-editor-actions">
            {onRemove && (
              <button
                type="button"
                className="danger"
                onClick={() => confirm(true)}
              >
                Remove goal
              </button>
            )}
            <div className="inline">
              <button type="button" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="primary" disabled={!canSave}>
                {onRemove ? "Save goal" : "Add goal"}
              </button>
            </div>
          </div>
        </form>
      </Modal>
      {confirming && (
        <Modal title="Remove savings goal?" close={() => confirm(false)}>
          <p>
            Remove “{original.name}”? Your budget entries will stay as they are.
          </p>
          <div className="actions">
            <button onClick={() => confirm(false)}>Keep goal</button>
            <button className="danger" onClick={onRemove}>
              Confirm removal
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

export function Goals({ p, calc, today, plans, setup, changeGoals, onDirty }) {
  const currentYear = today.getFullYear();
  const defaultMonth =
    p.year === currentYear ? today.getMonth() : p.year < currentYear ? 11 : 0;
  const [progressMonth, setProgressMonth] = useState(null);
  const [editor, setEditor] = useState(null);
  const tracked = trackedGoals(p, calc, plans);
  const hasProgress = tracked.some(({ amounts }) => amounts);
  const newButton = useRef(null);
  const editButton = useRef(null);

  function openNew(event) {
    editButton.current = event.currentTarget;
    setEditor({
      year: p.year,
      initial: {
        name: "",
        target: null,
        category:
          p.cats.find((c) => c.kind === "Savings")?.name ?? p.cats[0].name,
        startMonth: `${p.year}-${String(defaultMonth + 1).padStart(2, "0")}`,
        endMonth: `${p.year}-12`,
        byDeadline: false,
      },
    });
  }

  function openEdit(event, { g, owner, index }) {
    editButton.current = event.currentTarget;
    const { name, target, category, subcategory } = g;
    setEditor({
      year: owner.year,
      index,
      initial: {
        name,
        target,
        category,
        subcategory,
        ...goalDates(g, owner.year),
        byDeadline: !!g.deadline,
      },
    });
  }

  function closeEditor(focus = editButton.current) {
    setEditor(null);
    onDirty?.(false);
    requestAnimationFrame(() => focus?.focus({ preventScroll: true }));
  }

  const owner = editor && (editor.year === p.year ? p : plans[editor.year]);
  const editing = editor?.index !== undefined;
  return (
    <>
      <div className="between goal-toolbar">
        <div className="inline">
          <h2>Goal progress</h2>
          {hasProgress && (
            <FieldHelp label="How goal progress is calculated">
              <span>
                Monthly goals show one month. Deadline goals add up through the
                selected month.
              </span>
              <span>
                Progress uses recorded actuals where available and planned
                amounts otherwise.
              </span>
            </FieldHelp>
          )}
        </div>
        <div className="inline">
          {hasProgress && (
            <Choice
              label="Progress month"
              value={progressMonth ?? defaultMonth}
              options={monthOptions}
              onChange={(month) => setProgressMonth(+month)}
              compact
            />
          )}
          {p.cats.length > 0 && (
            <button
              type="button"
              className="primary"
              ref={newButton}
              onClick={openNew}
            >
              <Plus aria-hidden="true" /> New goal
            </button>
          )}
        </div>
      </div>
      {tracked.length ? (
        <div className="goal-results goals-list">
          {tracked.map((entry) => (
            <GoalCard
              key={`${entry.owner.year}-${entry.index}`}
              entry={entry}
              year={p.year}
              month={progressMonth ?? defaultMonth}
              onEdit={
                !setup || entry.owner === p
                  ? (event) => openEdit(event, entry)
                  : undefined
              }
            />
          ))}
        </div>
      ) : (
        <p className="muted">
          {p.cats.length
            ? "No goals yet. Set a monthly savings target or save toward a deadline."
            : "Add or restore a budget category to set a goal."}
        </p>
      )}
      {editor && (
        <GoalEditor
          owner={owner}
          original={editor.initial}
          onDirty={onDirty}
          onClose={() => closeEditor()}
          onSave={(goal) => {
            changeGoals(
              owner.year,
              editing
                ? owner.goals.map((g, i) => (i === editor.index ? goal : g))
                : [...owner.goals, goal],
            );
            closeEditor();
          }}
          onRemove={
            editing
              ? () => {
                  changeGoals(
                    owner.year,
                    owner.goals.filter((_, i) => i !== editor.index),
                  );
                  closeEditor(newButton.current);
                }
              : undefined
          }
        />
      )}
    </>
  );
}
