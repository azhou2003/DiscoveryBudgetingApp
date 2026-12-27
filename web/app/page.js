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
  Database,
  Plus,
} from "lucide-react";
import { create, copyYear, calculate, months } from "../lib/plan";
import { decode, encode } from "../lib/backup";
import { Modal, Income, Goals } from "./controls";
import { Budget, Retirement } from "./dashboard";
import Scenery from "./scenery";

const storageKey = "discovery-v1";
const views = ["Budget", "Income", "Goals", "Retirement"];
const titles = ["", "Income & taxes", "Savings goals", "Retirement outlook"];
const steps = ["Income & taxes", "Monthly budget", "Savings goals"];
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
  const [view, show] = useState(0);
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
    const now = new Date();
    date(now);
    select(now.getMonth());
    get(storageKey)
      .then((existing) => {
        save(existing ?? {});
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
  const p = draft ?? book[year];
  const calc = p && calculate(p);
  const m = month === -1 ? today.getMonth() : month;
  const wizard = draft && !demo;
  const startYear = Math.max(current, ...Object.keys(book).map(Number)) + 1;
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
    const prior = book[y - 1] ?? book[year];
    setDraft(prior ? copyYear(prior, y) : create(y, sample));
    next(0);
    show(0);
    select(y === current ? today.getMonth() : 0);
    tryDemo(sample);
    open("");
  }
  function exit() {
    setDraft(null);
    tryDemo(false);
    next(0);
    show(0);
    open("");
  }
  function navigate(i) {
    if (i !== 0 && month === -1) select(today.getMonth());
    show(i);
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
                    onClick={() => navigate(i)}
                  >
                    {v}
                  </button>
                ))}
              </nav>
              <div className="inline">
                <select
                  aria-label="Plan year"
                  value={year}
                  disabled={demo}
                  onChange={(e) =>
                    e.target.value === "new"
                      ? open("new")
                      : choose(+e.target.value)
                  }
                >
                  {Object.keys(demo ? { [p.year]: 1 } : book).map((y) => (
                    <option key={y}>{y}</option>
                  ))}
                  <option value="new">+ New year</option>
                </select>
                <button
                  title="Import and export"
                  aria-label="Backups"
                  onClick={() => open("backup")}
                >
                  <Database />
                </button>
              </div>
            </>
          ) : wizard ? (
            <button onClick={exit}>Cancel setup</button>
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
          <progress value={step + 1} max="3" />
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
            <button onClick={() => (step ? next(step - 1) : exit())}>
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
              {step === 2 ? "Open my budget" : "Continue"}
              <ArrowRight />
            </button>
          </div>
        </main>
      ) : (
        <main className="shell workspace">
          {demo && (
            <div className="between demo">
              <span>Sample plan · Changes are temporary</span>
              <button onClick={exit}>Exit sample</button>
            </div>
          )}
          {rollover && (
            <div className="between block">
              <span>Ready for {current}?</span>
              <button onClick={() => dismiss(current)}>Later</button>
              <button className="primary" onClick={() => start(current)}>
                Set up {current}
              </button>
            </div>
          )}
          <div className="between heading">
            <h1>
              {view
                ? titles[view]
                : month === -1
                  ? `${year} overview`
                  : `${months[m]} ${p.year}`}
            </h1>
            {view !== 3 && (
              <div className="inline period">
                <button
                  aria-label="Previous month"
                  disabled={month <= 0}
                  onClick={() => select(month - 1)}
                >
                  <ChevronLeft />
                </button>
                <select
                  aria-label="Budget period"
                  value={month}
                  onChange={(e) => select(+e.target.value)}
                >
                  {view === 0 && <option value="-1">Full year</option>}
                  {months.map((x, i) => (
                    <option key={x} value={i}>
                      {x}
                    </option>
                  ))}
                </select>
                <button
                  aria-label="Next month"
                  disabled={month === 11}
                  onClick={() => select(month + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
            )}
          </div>
          {view === 0 ? (
            <Budget {...props} annual={month === -1} setMonth={select} />
          ) : view === 3 ? (
            <Retirement {...props} />
          ) : (
            <section key={`${year}-${m}`} className="panel">
              {view === 1 ? <Income {...props} /> : <Goals {...props} />}
            </section>
          )}
          <footer className="between">
            <small>{demo ? "Sample only" : status}</small>
            <button onClick={() => open("new")} disabled={demo}>
              <Plus />
              New year
            </button>
            <button onClick={() => open("backup")}>Import / export CSV</button>
          </footer>
        </main>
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
            }[modal]
          }
        >
          {modal === "new" && (
            <>
              <p>
                Start with a copy of your yearly defaults. Review them before
                saving.
              </p>
              {Array.from(
                { length: startYear - current },
                (_, i) => current + i + 1,
              )
                .filter((y) => !book[y])
                .map((y) => (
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
