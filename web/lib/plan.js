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
    "HSA",
  ],
  Savings: ["Emergency fund", "Investments"],
  Insurance: ["Health insurance", "Auto", "Home or renters"],
  Health: ["Medical visits", "Prescriptions"],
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
const cents = (amount) => Math.round(amount * 100) || 0;
const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
export const exactMoney = (n) => currency.format(n).replace(/\.00$/, "");
export const money = (n) =>
  Math.abs(n) >= 0.005 && Math.abs(n) < 1
    ? exactMoney(n)
    : n.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      });
export function monthly(v, gross = 0) {
  if (v.unit === "surplus") return 0;
  if (v.payroll && v.unit === "percent") return gross * ((v.amount ?? 0) / 100);
  return (
    (v.amount ?? 0) * { weekly: 52 / 12, monthly: 1, annual: 1 / 12 }[v.freq]
  );
}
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
// Shares have their own overrides so changing a split never freezes a fixed budget.
export const splitAt = (item, m) =>
  item.split?.changes[m] ?? item.split?.base ?? false;
export function setSplit(item, [start, end], value) {
  const split = {
    base: item.split?.base ?? false,
    changes: { ...item.split?.changes },
  };
  if (start === -1) split.base = value;
  else
    for (let m = start; m <= end; m++) {
      if (value === undefined) delete split.changes[m];
      else split.changes[m] = value;
    }
  return { ...item, split };
}

// Earlier plans stored a share instead of a fixed amount.
export function separateShares(plan) {
  if (!plan) return plan;
  const categories = (p) => [
    ...p.cats,
    ...(p.removed ?? []).map((r) => r.category),
  ];
  const rows = (c) => [c, ...c.items, ...(c.removed ?? [])];
  const legacy = (v) => v.unit === "surplus";
  if (
    !categories(plan).some((c) =>
      rows(c).some((s) => [s.base, ...Object.values(s.changes)].some(legacy)),
    )
  )
    return plan;
  const next = structuredClone(plan);
  for (const c of categories(next)) {
    // A legacy surplus item suppressed any direct budget, even with a blank share.
    const hidden = (m) =>
      at(c, m).amount !== null &&
      !legacy(at(c, m)) &&
      c.items.some((i) => legacy(at(i, m))) &&
      !c.items.some((i) => !legacy(at(i, m)) && isItemized(at(i, m)));
    const clearDefault = hidden(-1);
    months.forEach((_, m) => {
      if (hidden(m)) {
        if (!clearDefault || c.changes[m])
          c.changes[m] = { ...at(c, m), amount: null };
      } else if (clearDefault && !c.changes[m]) c.changes[m] = { ...c.base };
    });
    if (clearDefault) c.base.amount = null;
    for (const s of rows(c)) {
      if (![s.base, ...Object.values(s.changes)].some(legacy)) continue;
      const read = (m) => {
        const v = at(s, m);
        if (
          !legacy(v) ||
          (s === c && c.items.some((i) => isItemized(at(i, m))))
        )
          return false;
        return v.amount ?? "auto";
      };
      const base = read(-1);
      const changes = {};
      months.forEach((_, m) => {
        const value = read(m);
        if (value !== base || s.changes[m]) changes[m] = value;
      });
      s.split = { base, changes };
      for (const v of [s.base, ...Object.values(s.changes)]) {
        if (legacy(v)) Object.assign(v, { unit: "dollars", amount: null });
      }
    }
  }
  return next;
}
export function update(item, start, end, patch) {
  if (start === -1) return { ...item, base: { ...item.base, ...patch } };
  const changes = { ...item.changes };
  for (let m = start; m <= end; m++) {
    if (patch === null) delete changes[m];
    else changes[m] = { ...at(item, m), ...patch };
  }
  return { ...item, changes };
}

export function setPayrollSource(item, salary, [start, end], payroll) {
  let next = item;
  for (let m = start; m <= end; m++) {
    const value = at(item, m);
    if (value.payroll === payroll) continue;
    if (payroll || value.unit !== "percent") {
      next = update(next, m, m, { payroll });
      continue;
    }
    // A percentage of gross pay needs a fixed budget when paid from take-home.
    const gross = (at(salary, m).amount ?? 0) / 12;
    const amount = monthly(value, gross) * (value.freq === "annual" ? 12 : 1);
    next = update(next, m, m, {
      payroll: false,
      unit: "dollars",
      amount: value.amount === null ? null : Number(amount.toFixed(2)),
    });
  }
  return next;
}

export function updateSamePayrollSource(item, [start, end], patch) {
  const { payroll } = at(item, start);
  let next = item;
  for (let m = start; m <= end; m++) {
    if (at(item, m).payroll === payroll) next = update(next, m, m, patch);
  }
  return next;
}

function template(name) {
  return {
    ...row(name),
    items: groups[name].map((x) => row(x)),
    kind: ["Retirement", "Savings"].includes(name) ? name : "Spending",
  };
}
export function hasName(items, name) {
  return items.some(
    (item) => item.name.toLowerCase() === name.trim().toLowerCase(),
  );
}
export function availableCategories(plan) {
  const saved = (plan.removed ?? []).map((entry) => entry.category);
  const missing = Object.keys(groups).filter(
    (name) => !hasName([...plan.cats, ...saved], name),
  );
  return [...saved, ...missing.map(template)];
}
export function availableItems(cat) {
  const saved = cat.removed ?? [];
  const names = Object.hasOwn(groups, cat.name) ? groups[cat.name] : [];
  return [
    ...saved,
    ...names
      .filter((name) => !hasName([...cat.items, ...saved], name))
      .map((name) => row(name)),
  ];
}
export function removeCategory(plan, index) {
  const category = plan.cats[index];
  const linked = plan.goals.filter((g) => g.category === category.name);
  return {
    cats: plan.cats.filter((_, i) => i !== index),
    goals: plan.goals.filter((g) => g.category !== category.name),
    removed: [...(plan.removed ?? []), { category, goals: linked }],
  };
}
export function addCategory(plan, category) {
  const removed = plan.removed ?? [];
  const saved = removed.find((entry) => entry.category.name === category.name);
  return {
    cats: [...plan.cats, saved?.category ?? category],
    goals: [...plan.goals, ...(saved?.goals ?? [])],
    removed: removed.filter((entry) => entry !== saved),
  };
}
export function removeItem(cat, index) {
  return {
    ...cat,
    items: cat.items.filter((_, i) => i !== index),
    removed: [...(cat.removed ?? []), cat.items[index]],
  };
}
export function addItem(cat, item) {
  return {
    ...cat,
    items: [...cat.items, item],
    removed: (cat.removed ?? []).filter((s) => s.name !== item.name),
  };
}
// Upgrade the old Health template on load, keeping the original account row intact.
export function moveHsa(plan) {
  const categories = (p) => [
    ...p.cats,
    ...(p.removed ?? []).map((r) => r.category),
  ];
  const healthIn = (p) => categories(p).find((c) => c.name === "Health");
  const isHsa = (s) => s.name === "HSA" && accountType(s) === "hsa";
  const old = healthIn(plan);
  if (!old || ![...old.items, ...(old.removed ?? [])].some(isHsa)) return plan;
  const next = structuredClone(plan);
  const health = healthIn(next);
  const active = health.items.find(isHsa);
  const hsa = active ?? health.removed.find(isHsa);
  const enabled = active && next.cats.includes(health);
  const all = categories(next);
  let target = all.find(
    (c) => c.name === "Retirement" && c.kind === "Retirement",
  );
  const periods = [-1, ...months.keys()];
  // Avoid replacing a direct retirement allowance with an itemized contribution.
  const conflict =
    target &&
    enabled &&
    periods.some(
      (m) =>
        isItemized(at(hsa, m)) &&
        at(target, m).amount > 0 &&
        !target.items.some((s) => isItemized(at(s, m))),
    );
  if (!target || conflict || (enabled && !next.cats.includes(target))) {
    if (!enabled) return plan;
    let name = "HSA contributions";
    for (let n = 2; hasName(all, name); n++) name = `HSA contributions ${n}`;
    target = { ...row(name), kind: "Retirement", items: [] };
    next.cats.push(target);
  }
  if (active) health.items = health.items.filter((s) => s !== hsa);
  else health.removed = health.removed.filter((s) => s !== hsa);
  if (enabled) {
    // Moving the last itemized amount must not reactivate a dormant Health budget.
    const hidden = (m) =>
      isItemized(at(hsa, m)) && !health.items.some((s) => isItemized(at(s, m)));
    for (const m of months.keys()) {
      if (health.changes[m] && hidden(m)) health.changes[m].amount = null;
      else if (
        !health.changes[m] &&
        health.base.amount !== null &&
        hidden(m) !== hidden(-1)
      )
        health.changes[m] = {
          ...health.base,
          amount: hidden(m) ? null : health.base.amount,
        };
    }
    if (hidden(-1)) health.base.amount = null;
  }
  const existing = [...target.items, ...(target.removed ?? [])];
  for (let n = 2; hasName(existing, hsa.name); n++) hsa.name = `HSA ${n}`;
  const owner = (category) =>
    next.removed?.find((entry) => entry.category === category) ?? next;
  const source = owner(health);
  const linked = source.goals.filter(
    (g) => g.category === health.name && g.subcategory === "HSA",
  );
  if (linked.length) {
    source.goals = source.goals.filter((g) => !linked.includes(g));
    owner(target).goals.push(
      ...linked.map((g) => ({
        ...g,
        category: target.name,
        subcategory: hsa.name,
      })),
    );
  }
  if (enabled) target.items.push(hsa);
  else (target.removed ??= []).push(hsa);
  return next;
}
export function create(year) {
  return {
    year,
    cats: Object.keys(groups).map(template),
    salary: row("Annual salary"),
    state: "",
    city: "",
    status: "single",
    rates: [null, null, null],
    goals: [],
    // Keep the scenario record for compatibility with CSV v1 backups.
    retire: {
      age: 30,
      end: 65,
      balance: 0,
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
  for (const entry of [next, ...(next.removed ?? [])]) {
    // Goals with explicit periods stay in their original plan.
    entry.goals = entry.goals.filter(
      (g) =>
        !g.startMonth && (!g.deadline || Number(g.deadline.slice(0, 4)) >= year),
    );
  }
  delete next.spends;
  delete next.incomeEvents;
  next.salary.changes = {};
  for (const c of [
    ...next.cats,
    ...(next.removed ?? []).map((r) => r.category),
  ]) {
    c.changes = {};
    if (c.split) c.split.changes = {};
    delete c.actuals;
    for (const item of [...c.items, ...(c.removed ?? [])]) {
      item.changes = {};
      if (item.split) item.split.changes = {};
      delete item.actuals;
    }
  }
  return next;
}
export function accountType(item) {
  if (item.account !== undefined) return item.account;
  const name = item.name.toLowerCase().replace(/[()]/g, "");
  if (/\b401\s*k\b/.test(name)) return "401k";
  if (/\bira\b/.test(name) && !/\b(sep|simple)\b/.test(name)) return "ira";
  if (/\bhsa\b/.test(name)) return "hsa";
  return "";
}

const contributionRules = {
  // IRS Notice 2025-67 and Rev. Proc. 2025-19.
  2026: {
    ...tax.federal.retirementLimits,
    catchUp401kAge60To63: 11250,
    hsaSelf: 4400,
    hsaFamily: 8750,
  },
  // IRS Notice 2026-66 and Rev. Proc. 2026-24.
  2027: {
    employee401k: 25500,
    catchUp401kAge50: 8500,
    catchUp401kAge60To63: 11750,
    ira: 7500,
    catchUpIraAge50: 1100,
    hsaSelf: 4500,
    hsaFamily: 9000,
  },
};

function limitsFor(p) {
  const rules = contributionRules[p.year];
  if (!rules) return null;
  const { age = 0, family = false, otherHsa = 0 } = p.limits ?? {};
  const catchUp =
    age >= 60 && age <= 63
      ? rules.catchUp401kAge60To63
      : age >= 50
        ? rules.catchUp401kAge50
        : 0;
  return {
    "401k": rules.employee401k + catchUp,
    ira: rules.ira + (age >= 50 ? rules.catchUpIraAge50 : 0),
    hsa: Math.max(
      0,
      (family ? rules.hsaFamily : rules.hsaSelf) +
        (age >= 55 ? 1000 : 0) -
        otherHsa,
    ),
  };
}

const budgetIncome = (pay, basis) =>
  basis === "gross" ? pay.gross + (pay.extraGross ?? 0) : pay.net;

export function budgetBase(pay, basis) {
  return Math.max(0, budgetIncome(pay, basis));
}

export function categoryAmount(value, pay) {
  if (value.unit === "gross" || value.unit === "net")
    return budgetBase(pay, value.unit) * ((value.amount ?? 0) / 100);
  return monthly(value);
}

export function budgetBalance(rows) {
  // Sub-cent differences from splits should not add up to an annual overage.
  return sum(rows, (r) => cents(r.left)) / 100;
}

export function share(amount, base) {
  if (base <= 0) return "—";
  const percent = (100 * amount) / base;
  if (percent > 0 && percent < 0.1) return "<0.1%";
  return `${Number(percent.toFixed(1))}%`;
}

// Display basis only. Direct deductible contributions still use cash in the
// budget balance, even when omitted from the post-tax comparison.
export function budgetComparison(
  rows,
  basis,
  purchases = rows.flatMap((r) => r.spends),
) {
  const income = Math.max(
    0,
    sum(rows, (r) => budgetIncome(r, basis)),
  );
  const monthlyAmounts = rows.map((r) =>
    r.cats.map((c) => {
      if (basis === "gross") return c.total;
      return Math.max(
        0,
        c.cash - sum(c.items, (s) => (s.pre && !s.payroll ? s.applied : 0)),
      );
    }),
  );
  const amounts = monthlyAmounts[0].map((_, i) =>
    sum(monthlyAmounts, (values) => values[i]),
  );
  const values = [...amounts, ...purchases.map((s) => s.amount)];
  const allocated = sum(values);
  const balance = sum(rows, (r, i) => {
    const spent = sum(
      purchases.filter((s) => s.month === r.month),
      (s) => s.amount,
    );
    return cents(budgetIncome(r, basis) - sum(monthlyAmounts[i]) - spent);
  });
  const over = allocated > 0 && balance < 0;
  const base = Math.max(income, allocated);
  // Apportion tenths together so independent rounding can't push the sum over 100%.
  const exact = values.map((v) => (base ? (1000 * v) / base : 0));
  const tenths = exact.map(Math.floor);
  const spare = Math.min(1000, Math.round(sum(exact))) - sum(tenths);
  const order = exact
    // Equal fractions should tie even when their integer parts differ in size.
    .map((x, i) => ({ i, remainder: Math.round((x - tenths[i]) * 1e9) }))
    .sort((a, b) => b.remainder - a.remainder);
  for (const { i } of order.slice(0, spare)) tenths[i]++;
  const labels = tenths.map((n) => (income ? `${n / 10}%` : "—"));
  return {
    amounts,
    income,
    base,
    over,
    categories: labels.slice(0, amounts.length),
    purchases: labels.slice(amounts.length),
  };
}

export const isItemized = (v) => v.unit === "surplus" || v.amount !== null;

function allocation(c, m, items, pay, targets) {
  const dollars = (s) => s.applied;
  const parts = sum(items, dollars),
    payroll = sum(
      items.filter((s) => s.payroll),
      dollars,
    );
  // Explicit zero and capped contributions still count as itemized.
  const direct = targets.get(c) ?? 0;
  const total =
    parts +
    direct +
    (items.some(isItemized) ? 0 : categoryAmount(at(c, m), pay));
  const surplus = direct + sum(items, (s) => s.surplus);
  return {
    direct,
    total,
    parts,
    payroll,
    surplus,
    cash: Math.max(0, total - payroll),
    items,
  };
}
function wages(p, m, remaining, targets) {
  const gross = (at(p.salary, m).amount ?? 0) / 12;
  const entries = p.cats.map((c) =>
    c.items.map((s) => {
      const value = at(s, m);
      const fixed = monthly(value, gross);
      const requested = fixed + (targets.get(s) ?? 0);
      return {
        ...value,
        name: s.name,
        account: accountType(s),
        fixed,
        requested,
        applied: requested,
      };
    }),
  );
  const items = entries.flat();
  // Split the last month's allowance proportionately across accounts sharing a limit.
  for (const key of Object.keys(remaining)) {
    const group = items.filter((s) => s.account === key);
    const wanted = sum(group, (s) => s.requested);
    if (wanted > remaining[key]) {
      const fixed = sum(group, (s) => s.fixed);
      for (const s of group)
        s.applied =
          fixed > 0 && fixed >= remaining[key]
            ? s.fixed * (remaining[key] / fixed)
            : s.fixed +
              (s.requested - s.fixed) *
                ((remaining[key] - fixed) / (wanted - fixed));
    }
    remaining[key] = Math.max(0, remaining[key] - wanted);
  }
  for (const s of items) s.surplus = Math.max(0, s.applied - s.fixed);
  const pre = items.filter((s) => s.pre);
  const exempt = (s) =>
    s.payroll ? s.applied : Math.min(s.applied, s.deductible);
  const base = (values) => Math.max(0, gross - sum(values, exempt));
  const federal = base(pre);
  const state = base(
    pre.filter((s) => {
      if (["CA", "NJ"].includes(p.state) && s.account === "hsa") return false;
      if (p.state === "PA" && /401|403|457|IRA/.test(s.name)) return false;
      return true;
    }),
  );
  const fica = base(pre.filter((s) => s.payroll && s.fica));
  const local = p.city.startsWith("Philadelphia") ? gross : federal;
  return {
    gross,
    contributions: items.filter((s) => s.account && s.requested > 0),
    entries,
    payroll: sum(items, (s) => (s.payroll ? s.applied : 0)),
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
function philadelphiaRate(city, month) {
  if (city === "Philadelphia") return month < 6 ? 0.0374 : 0.03735;
  return month < 6 ? 0.0343 : 0.03425;
}

function incomeTaxes(p, [fed, state, local], philadelphiaTax) {
  const auto = p.year === 2026;
  const city =
    p.city === "None"
      ? 0
      : p.city === "NYC"
        ? nyc(local, p.status)
        : p.city.startsWith("Philadelphia")
          ? philadelphiaTax
          : null;
  return [
    auto
      ? tax.federalTax(fed - tax.federal.standardDeduction[p.status], p.status)
      : null,
    auto && p.state ? tax.stateTax(state, p.state, { status: p.status }) : null,
    auto || p.city === "None" ? city : null,
  ];
}

function calculatePass(p, targets, eventsByMonth, taxableIncome) {
  const limits = limitsFor(p);
  const remaining = { ...limits };
  const rows = months.map((_, m) => wages(p, m, remaining, targets[m]));
  const bases = rows[0].bases.map((_, i) => sum(rows, (r) => r.bases[i]));
  const auto = p.year === 2026;
  const payroll = auto
    ? tax.fica(bases[3], p.status)
    : { socialSecurity: 0, medicare: 0 };
  const isPhiladelphia = p.city.startsWith("Philadelphia");
  const philadelphiaTax = isPhiladelphia
    ? sum(rows, (r, m) => r.gross * philadelphiaRate(p.city, m))
    : 0;
  const taxes = incomeTaxes(p, bases, philadelphiaTax);
  const modes = taxes.map((t, i) =>
    p.rates[i] !== null ? "Manual" : t === null ? "Excluded" : "Automatic",
  );
  const totals = taxes.map((t, i) =>
    p.rates[i] === null ? (t ?? 0) : (p.rates[i] * bases[i]) / 100,
  );
  totals.push(payroll.socialSecurity, payroll.medicare);
  // Share the additional annual income tax across taxable events only.
  // Philadelphia's automatic rate is applied in each event's own month.
  let extraRate = 0;
  if (taxableIncome) {
    const withExtra = incomeTaxes(
      p,
      bases.map((base) => base + taxableIncome),
      philadelphiaTax,
    );
    extraRate = sum(taxes, (t, i) => {
      if (p.rates[i] !== null) return p.rates[i] / 100;
      return ((withExtra[i] ?? 0) - (t ?? 0)) / taxableIncome;
    });
  }
  for (const [m, r] of rows.entries()) {
    r.month = m;
    r.taxes = totals.map((v, i) => {
      const j = Math.min(i, 3);
      return bases[j] ? (v * r.bases[j]) / bases[j] : 0;
    });
    const eventRate = extraRate + (
      auto && isPhiladelphia && p.rates[2] === null
        ? philadelphiaRate(p.city, m)
        : 0
    );
    r.incomeEvents = eventsByMonth[m].map((event) => ({
      ...event,
      net: event.taxed ? event.amount * (1 - eventRate) : event.amount,
    }));
    r.extraGross = sum(r.incomeEvents, (event) => event.amount);
    r.extraNet = sum(r.incomeEvents, (event) => event.net);
    r.net = r.gross - r.payroll - sum(r.taxes) + r.extraNet;
    r.cats = p.cats.map((c, i) =>
      allocation(c, m, r.entries[i], r, targets[m]),
    );
    delete r.entries;
    r.spends = (p.spends ?? []).filter((s) => s.month === m);
    r.spentOnce = sum(r.spends, (s) => s.amount);
    r.allocated = sum(r.cats, (c) => c.cash) + r.spentOnce;
    r.left = r.net - r.allocated;
    r.surplusPool = Math.max(0, r.left + sum(r.cats, (c) => c.surplus));
  }
  return { rows, modes, bases, totals, auto, limits, year: p.year };
}

function splitSurplus(p, m, pool) {
  const entries = p.cats
    .flatMap((c) => [c, ...c.items])
    .filter((item) => splitAt(item, m) !== false)
    // Round payroll first. Otherwise a penny assigned to an earlier cash
    // item can change the paycheck that determines the pool on the next pass.
    .sort((a, b) => Number(at(b, m).payroll) - Number(at(a, m).payroll));
  const percent = sum(entries, (s) =>
    splitAt(s, m) === "auto" ? 0 : splitAt(s, m),
  );
  const auto = entries.filter((s) => splitAt(s, m) === "auto").length;
  const remainder = auto ? Math.max(0, 100 - percent) / auto : 0;
  const targets = new Map();
  // Cumulative rounding assigns any odd cents exactly once.
  let cumulative = 0,
    assigned = 0;
  for (const item of entries) {
    const value = splitAt(item, m);
    cumulative += value === "auto" ? remainder : value;
    const cents = Math.round(
      (pool * 100 * cumulative) / Math.max(100, percent),
    );
    targets.set(item, (cents - assigned) / 100);
    assigned = cents;
  }
  return { targets, percent };
}

export function calculate(p) {
  p = separateShares(p);
  const eventsByMonth = months.map(() => []);
  (p.incomeEvents ?? []).forEach((event, index) =>
    eventsByMonth[event.month].push({ ...event, index }),
  );
  const taxableIncome = sum(p.incomeEvents ?? [], (event) =>
    event.taxed ? event.amount : 0,
  );
  let targets = months.map(() => new Map());
  const pools = months.map(() => ({ input: 0 }));
  // Recalculate payroll, taxes, and budgets together until the split settles.
  for (let pass = 0; pass < 32; pass++) {
    const result = calculatePass(p, targets, eventsByMonth, taxableIncome);
    let changed = false;
    const next = result.rows.map((r, m) => {
      const split = splitSurplus(p, m, r.surplusPool);
      r.surplusPercent = split.percent;
      r.surplusCount = split.targets.size;
      if (
        ![...split.targets].some(
          ([key, value]) => targets[m].get(key) !== value,
        )
      )
        return split.targets;
      changed = true;
      // Payroll shares can free up more surplus by reducing budgets based on
      // take-home pay. Extrapolate slow convergence, then verify through a
      // full pass that includes taxes, caps, and rounding.
      const { input, previous, output } = pools[m];
      const delta = previous === undefined ? 0 : input - previous;
      const slope =
        Math.abs(delta) > 0.1 ? (r.surplusPool - output) / delta : 0;
      let nextPool = r.surplusPool;
      if (slope > 0.5 && slope < 1 && pass < 24) {
        nextPool = Math.max(
          0,
          Math.min(
            r.gross + r.extraGross,
            input + (r.surplusPool - input) / (1 - slope),
          ),
        );
      }
      pools[m] = { input: nextPool, previous: input, output: r.surplusPool };
      if (nextPool !== r.surplusPool)
        return splitSurplus(p, m, nextPool).targets;
      return split.targets;
    });
    if (!changed || pass === 31) {
      result.approximate = changed;
      return result;
    }
    targets = next;
  }
}
