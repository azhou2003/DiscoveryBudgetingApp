"use client";

import { useEffect, useState, useRef } from "react";
import { get, set } from "idb-keyval";
import {
  Compass,
  ArrowRight,
  Upload,
  Download,
  LockKeyhole,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  ChevronDown,
  Database,
  Plus,
} from "lucide-react";
import {
  create,
  copyYear,
  calculate,
  months,
  separateShares,
  moveHsa,
} from "../lib/plan";
import { decode, encode } from "../lib/backup";
import { Modal, Income, IncomeReview, Goals } from "./_components/controls";
import { Budget, Retirement } from "./_components/dashboard";
import Actuals from "./_components/actuals";
import Choice from "./_components/choice";
import Scenery from "./_components/scenery";

const storageKey = "discovery-v1";
const views = ["Budget", "Income", "Goals", "Retirement"];
const titles = ["", "Income & taxes", "Savings goals", "Retirement outlook"];
const steps = ["Income & taxes", "Monthly budget", "Savings goals"];
function PeriodPicker({ month, select, year, annual, today }) {
  const [expanded, expand] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!expanded) return;
    root.current
      .querySelector('[aria-pressed="true"]')
      ?.focus({ preventScroll: true });
    function dismiss(e) {
      if (!root.current.contains(e.target)) expand(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [expanded]);
  function close() {
    expand(false);
    trigger.current.focus({ preventScroll: true });
  }
  function choose(i) {
    select(i);
    close();
  }
  const label = months[month] ?? "Full year";
  return (
    <div
      className="inline period"
      ref={root}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          expand(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && expanded) close();
        const step = {
          ArrowLeft: -1,
          ArrowRight: 1,
          ArrowUp: -3,
          ArrowDown: 3,
        }[e.key];
        if (step && e.target.dataset.month) {
          e.preventDefault();
          root.current
            .querySelector(
              `[data-month="${Number(e.target.dataset.month) + step}"]`,
            )
            ?.focus();
        }
      }}
    >
      <button
        aria-label="Previous month"
        disabled={month <= 0}
        onClick={() => {
          select(month - 1);
          expand(false);
        }}
      >
        <ChevronLeft />
      </button>
      <button
        ref={trigger}
        className="period-trigger"
        aria-expanded={expanded}
        aria-label={`Budget period: ${label} ${year}`}
        onClick={() => expand(!expanded)}
      >
        <CalendarDays />
        {label}
        <ChevronDown />
      </button>
      {expanded && (
        <div
          className="month-menu"
          role="group"
          aria-label={`Choose a period in ${year}`}
        >
          <strong>{year}</strong>
          {months.map((name, i) => (
            <button
              key={name}
              data-month={i}
              aria-label={name}
              aria-pressed={month === i}
              aria-current={
                year === today.getFullYear() && today.getMonth() === i
                  ? "date"
                  : undefined
              }
              onClick={() => choose(i)}
            >
              {name.slice(0, 3)}
            </button>
          ))}
          {annual && (
            <button
              className="full-year"
              aria-pressed={month === -1}
              onClick={() => choose(-1)}
            >
              Full year
            </button>
          )}
        </div>
      )}
      <button
        aria-label="Next month"
        disabled={month === 11}
        onClick={() => {
          select(month + 1);
          expand(false);
        }}
      >
        <ChevronRight />
      </button>
    </div>
  );
}
function download(plans) {
  const url = URL.createObjectURL(
    new Blob([encode(plans)], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.download = "discovery.csv";
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export default function Page() {
  const [book, save] = useState(null);
  const [draft, setDraft] = useState(null);
  const [demo, tryDemo] = useState(false);
  const [step, next] = useState(0);
  const [goalDraft, setGoalDraft] = useState(false);
  const [incomeDraft, stageIncome] = useState(null);
  const [pendingLeave, setPendingLeave] = useState(null);
  const [goalKey, resetGoal] = useState(0);
  const [view, show] = useState(0);
  const [budgetView, setBudgetView] = useState("Plan");
  const [contributions, setContributions] = useState(false);
  const [month, select] = useState(0);
  const [year, choose] = useState(0);
  const [today, date] = useState(null);
  const [modal, open] = useState("");
  const [message, notify] = useState("");
  const [restored, preview] = useState(null);
  const [status, report] = useState("");
  const [dismissed, dismiss] = useState(null);
  const file = useRef();
  const current = today?.getFullYear();
  useEffect(() => {
    if (!incomeDraft && !goalDraft) return;
    function warn(event) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [incomeDraft, goalDraft]);
  useEffect(() => {
    const now = new Date();
    date(now);
    select(now.getMonth());
    get(storageKey)
      .then((existing) => {
        save(
          Object.fromEntries(
            Object.entries(existing ?? {}).map(([year, plan]) => [
              year,
              moveHsa(separateShares(plan)),
            ]),
          ),
        );
        choose(
          existing?.[now.getFullYear()]
            ? now.getFullYear()
            : Number(Object.keys(existing ?? {}).pop()) || now.getFullYear(),
        );
        report("Saved in this browser");
      })
      .catch(() => {
        save({});
        report("Storage unavailable · export a backup");
      });
    const check = () => date(new Date());
    const timer = setInterval(check, 60000);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, []);
  if (!book || !today)
    return (
      <div className="loading">
        <Compass /> Discovery
      </div>
    );
  const p = separateShares(draft ?? book[year]);
  const calc = p && calculate(p);
  const incomePlan = incomeDraft ? { ...p, ...incomeDraft } : p;
  const incomeCalc = incomeDraft ? calculate(incomePlan) : calc;
  function leave(action) {
    if (incomeDraft || goalDraft) setPendingLeave(() => action);
    else action();
  }
  const m = month === -1 ? today.getMonth() : month;
  const wizard = draft && !demo;
  const startYear = Math.min(
    2199,
    Math.max(current, ...Object.keys(book).map(Number)) + 1,
  );
  const newYears = Array.from(
    { length: startYear - current },
    (_, i) => current + i + 1,
  ).filter((y) => !book[y]);
  const rollover =
    !draft &&
    p &&
    !book[current] &&
    dismissed !== current &&
    Object.keys(book).some((y) => +y < current);
  function persist(data) {
    save(data);
    report("Saving…");
    set(storageKey, data)
      .then(() => report("Saved in this browser"))
      .catch(() => report("Could not save · export a backup"));
  }
  function change(patch) {
    const changed = { ...p, ...patch };
    if (draft) setDraft(changed);
    else persist({ ...book, [year]: changed });
  }
  function start(y, sample = false) {
    setBudgetView("Plan");
    const prior = book[y - 1] ?? book[year];
    setDraft(prior ? copyYear(prior, y) : create(y, sample));
    next(0);
    show(0);
    select(y === current ? today.getMonth() : 0);
    tryDemo(sample);
    open("");
  }
  function exit() {
    setBudgetView("Plan");
    setDraft(null);
    tryDemo(false);
    next(0);
    show(0);
    open("");
  }
  function navigate(i) {
    if (i === view) return;
    leave(() => {
      if (i !== 0 && month === -1) select(today.getMonth());
      show(i);
    });
  }
  async function load(e) {
    const csv = e.target.files[0];
    e.target.value = "";
    if (!csv) return;
    try {
      if (csv.size > 10000000)
        throw Error("Choose a backup smaller than 10 MB.");
      preview(decode(await csv.text()));
      open("restore");
    } catch (err) {
      notify(err.message);
      open("error");
    }
  }
  const props = { p, change, calc, m };
  const upload = (
    <button className="outline" onClick={() => file.current.click()}>
      <Upload />
      Import CSV
    </button>
  );
  return (
    <>
      <input
        hidden
        type="file"
        accept=".csv,text/csv"
        ref={file}
        onChange={load}
      />
      <header>
        <div className="shell between">
          <div className="brand">
            <Compass />
            Discovery
          </div>
          {p && !wizard ? (
            <>
              <nav>
                {views.map((v, i) => (
                  <button
                    key={v}
                    className={view === i ? "active" : ""}
                    aria-current={view === i ? "page" : undefined}
                    onClick={() => navigate(i)}
                  >
                    {v}
                  </button>
                ))}
              </nav>
              <div className="inline">
                <Choice
                  compact
                  label="Plan year"
                  value={year}
                  disabled={demo}
                  options={{
                    ...Object.fromEntries(
                      Object.keys(demo ? { [p.year]: 1 } : book).map((y) => [
                        y,
                        y,
                      ]),
                    ),
                    ...(newYears.length ? { new: "+ New year" } : {}),
                  }}
                  onChange={(value) =>
                    leave(() =>
                      value === "new" ? open("new") : choose(+value),
                    )
                  }
                />
                <button
                  title="Import and export"
                  aria-label="Backups"
                  onClick={() => leave(() => open("backup"))}
                >
                  <Database />
                </button>
              </div>
            </>
          ) : wizard ? (
            <button onClick={() => leave(exit)}>Cancel setup</button>
          ) : (
            <button className="outline" onClick={() => start(current, true)}>
              Try a sample plan <ArrowRight />
            </button>
          )}
        </div>
      </header>
      {!p ? (
        <main className="welcome">
          <div className="shell hero">
            <Scenery />
            <section>
              <div className="eyebrow">Personal finance</div>
              <h1>
                Your money,
                <br />
                <em>month by month.</em>
              </h1>
              <p>
                See what you take home, give each month a budget, and explore
                how your savings could grow.
              </p>
              <div className="inline">
                <button className="gold" onClick={() => start(current)}>
                  Get started <ArrowRight />
                </button>
                {upload}
              </div>
              <small className="inline">
                <LockKeyhole />
                Saved in this browser · No account needed
              </small>
            </section>
          </div>
        </main>
      ) : wizard ? (
        <main className="wizard shell">
          <div className="eyebrow">
            {p.year} setup · Step {step + 1} of 3
          </div>
          <progress aria-label="Setup progress" value={step + 1} max="3" />
          <h1>{steps[step]}</h1>
          {step === 0 && book[year] && (
            <p className="block">
              Copied yearly defaults from {book[p.year - 1]?.year ?? year}.
              Review your income and manual rates. Monthly overrides stay in the
              original plan.
            </p>
          )}
          {step === 0 ? (
            <Income {...props} setup />
          ) : step === 1 ? (
            <Budget {...props} setup />
          ) : (
            <Goals {...props} onDirty={setGoalDraft} />
          )}
          {step === 2 && goalDraft && (
            <p className="muted">
              Save or discard this goal before opening your budget.
            </p>
          )}
          <div className="actions">
            <button
              onClick={() => leave(() => (step ? next(step - 1) : exit()))}
            >
              <ChevronLeft />
              Back
            </button>
            <button
              className="primary"
              disabled={step === 2 && goalDraft}
              onClick={() => {
                if (step === 2) {
                  persist({ ...book, [p.year]: p });
                  choose(p.year);
                  exit();
                } else next(step + 1);
                window.scrollTo(0, 0);
              }}
            >
              {step === 2
                ? "Open my budget"
                : step === 0
                  ? "Confirm income"
                  : "Continue"}
              <ArrowRight />
            </button>
          </div>
        </main>
      ) : (
        <main className="shell workspace">
          {demo && (
            <div className="between demo">
              <span>Sample plan · Changes are temporary</span>
              <button onClick={() => leave(exit)}>Exit sample</button>
            </div>
          )}
          {rollover && (
            <div className="between block">
              <span>Ready for {current}?</span>
              <button onClick={() => dismiss(current)}>Later</button>
              <button
                className="primary"
                onClick={() => leave(() => start(current))}
              >
                Set up {current}
              </button>
            </div>
          )}
          <div className="between heading">
            <h1>
              {view
                ? titles[view]
                : budgetView === "Year analysis"
                  ? `${p.year} in review`
                  : month === -1
                    ? `${year} overview`
                    : `${months[m]} ${p.year}`}
            </h1>
            {view !== 3 && (view !== 0 || budgetView !== "Year analysis") && (
              <PeriodPicker
                {...{ month, year, today }}
                select={(i) => {
                  if (i !== month) {
                    if (view === 2) select(i);
                    else leave(() => select(i));
                  }
                }}
                annual={view === 0 && budgetView === "Plan"}
              />
            )}
          </div>
          {view === 0 && (
            <div className="budget-toolbar">
              <div
                className="segments budget-tabs"
                role="group"
                aria-label="Budget view"
              >
                {["Plan", "Actuals", "Year analysis"].map((label) => (
                  <button
                    key={label}
                    aria-pressed={budgetView === label}
                    onClick={() => {
                      if (label === "Actuals" && month === -1) select(m);
                      setBudgetView(label);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {budgetView !== "Plan" && (
                <div
                  className="segments"
                  role="group"
                  aria-label="Activity type"
                >
                  <button
                    aria-pressed={!contributions}
                    onClick={() => setContributions(false)}
                  >
                    Spending
                  </button>
                  <button
                    aria-pressed={contributions}
                    onClick={() => setContributions(true)}
                  >
                    Savings & retirement
                  </button>
                </div>
              )}
            </div>
          )}
          {view === 0 && budgetView !== "Plan" ? (
            <Actuals
              {...props}
              contributions={contributions}
              annual={budgetView === "Year analysis"}
              openMonth={(i) => {
                select(i);
                setBudgetView("Actuals");
                window.scrollTo(0, 0);
              }}
            />
          ) : view === 0 ? (
            <Budget {...props} annual={month === -1} setMonth={select} />
          ) : view === 3 ? (
            <Retirement {...props} />
          ) : (
            <section
              key={`${year}-${view === 2 ? "goals" : m}`}
              className="panel"
            >
              {view === 1 ? (
                <>
                  <Income
                    p={incomePlan}
                    calc={incomeCalc}
                    m={m}
                    change={(patch) =>
                      stageIncome((previous) => ({ ...previous, ...patch }))
                    }
                  />
                  {incomeDraft && (
                    <div className="actions income-actions">
                      <small>Unsaved changes</small>
                      <button onClick={() => stageIncome(null)}>Discard</button>
                      <button
                        className="primary"
                        onClick={() => open("income")}
                      >
                        Review changes
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <Goals key={goalKey} {...props} onDirty={setGoalDraft} />
              )}
            </section>
          )}
          <footer className="between">
            <small>
              {incomeDraft ? "Income preview" : demo ? "Sample only" : status}
            </small>
            <button
              onClick={() => leave(() => open("new"))}
              disabled={demo || !newYears.length}
            >
              <Plus />
              New year
            </button>
            <button onClick={() => leave(() => open("backup"))}>
              Import / export CSV
            </button>
          </footer>
        </main>
      )}
      {pendingLeave && (
        <Modal
          title={
            incomeDraft ? "Discard income changes?" : "Discard goal changes?"
          }
          close={() => setPendingLeave(null)}
        >
          <p>Your edits haven’t been applied to the plan.</p>
          <div className="actions">
            <button onClick={() => setPendingLeave(null)}>Keep editing</button>
            <button
              className="danger"
              onClick={() => {
                stageIncome(null);
                if (goalDraft) {
                  setGoalDraft(false);
                  resetGoal((key) => key + 1);
                }
                setPendingLeave(null);
                pendingLeave();
              }}
            >
              Discard and leave
            </button>
          </div>
        </Modal>
      )}
      {modal && (
        <Modal
          close={() => open("")}
          title={
            {
              new: "Start a new year",
              backup: "Backups",
              error: "Import failed",
              restore: "Import this plan?",
              income: "Update income & taxes?",
            }[modal]
          }
        >
          {modal === "income" && incomeDraft && (
            <IncomeReview
              before={calc}
              after={incomeCalc}
              year={p.year}
              draft={incomeDraft}
              cancel={() => open("")}
              confirm={() => {
                change(incomeDraft);
                stageIncome(null);
                open("");
              }}
            />
          )}
          {modal === "new" && (
            <>
              <p>
                Start with a copy of your yearly defaults. Review them before
                saving.
              </p>
              {newYears.map((y) => (
                <button key={y} className="primary" onClick={() => start(y)}>
                  Set up {y}
                  <ArrowRight />
                </button>
              ))}
            </>
          )}
          {modal === "backup" && (
            <>
              <p>
                Clearing site data erases your plan. Save a private copy to
                transfer or restore it. CSV files contain unencrypted financial
                details.
              </p>
              <div className="inline">
                <button
                  className="primary"
                  onClick={() => download(demo ? { [p.year]: p } : book)}
                >
                  <Download />
                  Export CSV
                </button>
                {upload}
              </div>
            </>
          )}
          {modal === "error" && <p>{message}</p>}
          {modal === "restore" && (
            <>
              <p>
                Years: {Object.keys(restored).join(", ")}.{" "}
                {Object.keys(book).length > 0
                  ? "This replaces all saved years in this browser. Export a backup first."
                  : ""}
              </p>
              <button
                className="primary"
                onClick={() => {
                  persist(restored);
                  choose(
                    restored[current] ? current : +Object.keys(restored).pop(),
                  );
                  exit();
                }}
              >
                Confirm import
              </button>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
