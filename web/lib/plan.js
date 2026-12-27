import tax from "us-tax-data";

export const states = tax.states;
export const months =
  "January February March April May June July August September October November December".split(
    " ",
  );
export const groups = {
  Housing: ["Rent", "Mortgage"],
  Food: ["Groceries", "Dining out"],
  Transportation: ["Car payments", "Fuel", "Public transit"],
  Utilities: ["Electricity", "Water", "Gas", "Internet", "Phone"],
  Retirement: [
    "Traditional 401(k)",
    "Roth 401(k)",
    "Traditional IRA",
    "Roth IRA",
  ],
  Savings: ["Emergency fund", "Investments"],
  Insurance: ["Health insurance", "Auto", "Home or renters"],
  Health: ["Medical visits", "Prescriptions", "HSA"],
  Family: ["Childcare"],
  Household: ["Supplies", "Clothing"],
  Entertainment: ["Subscriptions", "Events"],
  Travel: ["Transportation", "Lodging"],
  Education: ["Tuition", "Books"],
  Debt: ["Student loans", "Credit cards", "Personal loans"],
  Giving: ["Gifts", "Donations"],
  Miscellaneous: [],
};
export const sum = (items, fn = (x) => x) =>
  items.reduce((a, x, i) => a + fn(x, i), 0);
export const money = (n) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
export const monthly = (v) =>
  (v.amount ?? 0) * { weekly: 52 / 12, monthly: 1, annual: 1 / 12 }[v.freq];
export const setting = (name = "", amount = null) => ({
  amount,
  freq: "monthly",
  pre: /^(Traditional|HSA|Pre-tax 457)/i.test(name),
  payroll: /401|403|457|^HSA$/i.test(name),
  deductible: 0,
  fica: name === "HSA",
});
export function row(name, amount = null) {
  return { name, base: setting(name, amount), changes: {} };
}
export const at = (item, m) => item.changes[m] ?? item.base;
export function update(item, start, end, patch) {
  if (start === -1) return { ...item, base: { ...item.base, ...patch } };
  const changes = { ...item.changes };
  for (let m = start; m <= end; m++) {
    if (patch === null) delete changes[m];
    else changes[m] = { ...at(item, m), ...patch };
  }
  return { ...item, changes };
}
export function create(year, sample = false) {
  const cats = Object.entries(groups).map(([name, items]) => ({
    ...row(name),
    items: items.map((x) => row(x)),
    kind: ["Retirement", "Savings"].includes(name) ? name : "Spending",
  }));
  if (sample) {
    [1850, 650, 380, 220, 600, 750, 140, 90, null, null, 150].forEach(
      (v, i) => (cats[i].base.amount = v),
    );
    cats[0].items[0].base.amount = 1850;
    cats[1].items[0].base.amount = 450;
    cats[1].items[1].base.amount = 200;
    cats[4].items[0].base.amount = 600;
    cats[5].items[0].base.amount = 750;
  }
  return {
    year,
    cats,
    salary: row("Annual salary", sample ? 96000 : null),
    state: sample ? "TX" : "",
    city: sample ? "None" : "",
    status: "single",
    rates: [null, null, null],
    goals: sample
      ? [{ name: "Rainy day", target: 900, deadline: "", category: "Savings" }]
      : [],
    retire: {
      age: 30,
      end: 65,
      balance: sample ? 40000 : 0,
      contribution: null,
      growth: 6,
      inflation: 2.5,
      withdraw: 4,
    },
  };
}
export function copyYear(plan, year) {
  const next = structuredClone(plan);
  next.year = year;
  next.salary.changes = {};
  for (const c of next.cats) {
    c.changes = {};
    c.items.forEach((s) => (s.changes = {}));
  }
  return next;
}
function allocation(c, m) {
  const items = c.items.map((s) => ({ ...at(s, m), name: s.name }));
  const parts = sum(items, monthly),
    payroll = sum(
      items.filter((s) => s.payroll),
      monthly,
    );
  const v = at(c, m),
    total = v.amount === null ? parts : monthly(v);
  return {
    total,
    parts,
    payroll,
    cash: Math.max(0, total - payroll),
    over: Math.max(0, parts - total),
    items,
  };
}
function wages(p, m) {
  const cats = p.cats.map((c) => allocation(c, m));
  const gross = (at(p.salary, m).amount ?? 0) / 12;
  const pre = cats.flatMap((c) => c.items).filter((s) => s.pre);
  const exempt = (s) =>
    s.payroll ? monthly(s) : Math.min(monthly(s), s.deductible);
  const base = (values) => Math.max(0, gross - sum(values, exempt));
  const federal = base(pre);
  const state = base(
    pre.filter((s) => {
      if (["CA", "NJ"].includes(p.state) && s.name === "HSA") return false;
      if (p.state === "PA" && /401|403|457|IRA/.test(s.name)) return false;
      return true;
    }),
  );
  const fica = base(pre.filter((s) => s.payroll && s.fica));
  const local = p.city.startsWith("Philadelphia") ? gross : federal;
  return {
    gross,
    cats,
    payroll: sum(cats, (c) => c.payroll),
    bases: [federal, state, local, fica],
  };
}
function nyc(wages, status) {
  const [deduction, a, b, c] = {
    single: [8000, 12000, 25000, 50000],
    married_filing_jointly: [16050, 21600, 45000, 90000],
    head_of_household: [11200, 14400, 30000, 60000],
  }[status];
  const x = Math.max(0, wages - deduction);
  return (
    0.03078 * x +
    0.00684 * Math.max(0, x - a) +
    0.00057 * Math.max(0, x - b) +
    0.00057 * Math.max(0, x - c)
  );
}
export function calculate(p) {
  const rows = months.map((_, m) => wages(p, m));
  const bases = rows[0].bases.map((_, i) => sum(rows, (r) => r.bases[i]));
  const [fed, state, local, fica] = bases;
  const auto = p.year === 2026;
  const payroll = auto
    ? tax.fica(fica, p.status)
    : { socialSecurity: 0, medicare: 0 };
  const city =
    p.city === "None"
      ? 0
      : p.city === "NYC"
        ? nyc(local, p.status)
        : p.city.startsWith("Philadelphia")
          ? sum(
              rows,
              (r, m) =>
                r.gross *
                (p.city === "Philadelphia"
                  ? m < 6
                    ? 0.0374
                    : 0.03735
                  : m < 6
                    ? 0.0343
                    : 0.03425),
            )
          : null;
  const taxes = [
    auto
      ? tax.federalTax(fed - tax.federal.standardDeduction[p.status], p.status)
      : null,
    auto && p.state ? tax.stateTax(state, p.state, { status: p.status }) : null,
    auto || p.city === "None" ? city : null,
  ];
  const modes = taxes.map((t, i) =>
    p.rates[i] !== null ? "Manual" : t === null ? "Excluded" : "Automatic",
  );
  const totals = taxes.map((t, i) =>
    p.rates[i] === null ? (t ?? 0) : (p.rates[i] * bases[i]) / 100,
  );
  totals.push(payroll.socialSecurity, payroll.medicare);
  for (const r of rows) {
    r.taxes = totals.map((v, i) => {
      const j = Math.min(i, 3);
      return bases[j] ? (v * r.bases[j]) / bases[j] : 0;
    });
    r.net = r.gross - r.payroll - sum(r.taxes);
    r.allocated = sum(r.cats, (c) => c.cash);
    r.left = r.net - r.allocated;
  }
  return { rows, modes, bases, totals, auto };
}
export function projection(inputs, planned) {
  const { age, end, balance, contribution, growth, inflation, withdraw } =
    inputs;
  const series = [balance],
    rate = (1 + growth / 100) ** (1 / 12);
  let value = balance;
  for (let i = 1; i <= (end - age) * 12; i++) {
    value = value * rate + (contribution ?? planned);
    if (i % 12 === 0) series.push(value);
  }
  const real = value / (1 + inflation / 100) ** Math.max(0, end - age);
  return {
    series,
    value,
    real,
    income: (value * withdraw) / 1200,
    today: (real * withdraw) / 1200,
  };
}
