# Discovery web app

This directory contains the Next.js app that runs Discovery's budgeting workspace in the browser. The [repository README](../README.md) covers the project, local development, and deployment.

## Code map

| Path | Responsibility |
| --- | --- |
| `app/page.js` | Workspace, onboarding, navigation, and loading/saving plans in IndexedDB |
| `app/_components/` | Budget, income, actuals, goals, retirement, and shared UI |
| `lib/plan.js` | Plan defaults, yearly rollover, calculations for pay, budgets, surplus, and retirement |
| `lib/actuals.js`, `lib/goals.js`, `lib/wraps.js` | Actuals inheritance, goal progress, and annual reporting |
| `lib/backup.js` | CSV format, validation, and import compatibility |
| `tests/` | Calculation, migration, and backup regression tests |

The plan stores inputs and overrides; it does not store derived totals. Actuals are separate from the plan and feed reports and goals. Income stays staged until explicitly confirmed, and retirement scenarios do not change the budget.

## Savings goals

Both the start and end months count. Monthly goals compare each month separately. Deadline goals add up contributions through the selected month and stop at the deadline. Budget → Budget Wrapped uses the same rules through December or the goal's end month, whichever comes first.

Each new goal is saved in its starting year. It appears automatically in later plans through its end year. Editing or removing it affects the whole period. Choose any saved year in the year picker to review or correct earlier contributions. Progress uses actuals where entered and planned amounts otherwise. Years without a saved plan contribute zero.

Older goals without a start month retain their original yearly behavior: they begin in January, and recurring goals run through December. Editing and saving one gives it an explicit period.

## CSV v1

`settings.spends` optionally contains one-time purchases: `{month, name, amount}` with zero-based month and positive USD. They appear once as actual unplanned spending. Categories and subcategories may carry a separate `split: {base, changes}` with percentages (0–100), `"auto"` for equal sharing of the remainder, or `false` for no allocation. Shares add to fixed budgets. Older `unit: "surplus"` settings are converted when opened. Calculated dollar shares are not persisted.

Each category and subcategory may contain an `actuals` object mapping zero-based month numbers to nonnegative USD amounts. Category entries cover other/unassigned spending only. Missing subcategory values inherit the effective monthly allocation; explicit zero records no spending. With no recorded entries a category assumes its full budget. Once itemized, unused category allowance is excluded unless recorded separately. Actuals stay in the original year and do not change plan, tax or projection inputs.

Category allocations optionally specify `unit`: `dollars` (default), `gross` (percentage of gross pay), or `net` (percentage of take-home pay). Percentage amounts are 0–100 and use `freq: "monthly"`. Each month uses its own pay, before allocating any categories. The display toggle is independent of saved allocation units.

UTF-8, comma-delimited, header `version,year,record,data`. All four fields required. Version is `1`; year is a four-digit plan key. Each data cell contains one JSON object, quoted per CSV rules. The executable field schema is `lib/backup.js`. Records within a year:

- `settings` once: salary (annual USD), state code, city selection, filing status, rates array (federal/state/local percentage points, null for automatic or unavailable).
- `category` one record per active category: unique name, kind, base allocation, changes, items (nested subcategories). Category and subcategory allocation objects contain amount (USD or null for blank), freq, pre (pre-tax), payroll (deducted from paycheck), fica (payroll tax exempt if pre-tax), deductible (confirmed monthly USD for direct contributions). Changes map zero-based month numbers to full replacement allocations. Missing keys inherit; zero is explicit.
- `settings.removed` optionally stores an array of `{category, goals}` entries. `category.removed` optionally stores removed subcategories. These use the same schemas as active entries. A year needs at least one active or removed category.
- `goal` zero or more: name, category name, optional subcategory name, target USD, `startMonth` (`YYYY-MM` in the owning plan year), and `deadline` (`YYYY-MM` or empty for recurring). Recurring goals also have an `endMonth` (`YYYY-MM`). Imports accept legacy `YYYY-MM-DD` deadlines and use the full month.
- `retirement` once: age and end in years, balance USD, contribution monthly USD or null for linked budget, growth/inflation/withdraw annual percentage points.

Subcategory allocations may include `unit` (`dollars` by default, including older backups). For monthly or annual payroll deductions, `unit: "percent"` makes `amount` a percentage of gross pay (0–100). Annual percentages are allocated by each month's share of gross pay. Annual dollar deductions use equal monthly installments.

## Estimate scope

CSV v1 also accepts optional `settings.limits` (`age` at year-end, `family` boolean, `otherHsa` annual USD), subcategory `account` (`401k`, `ira`, `hsa`, or empty to opt out; inferred from names when omitted), and `retirement.matchRate` and `retirement.matchUpTo` in percentage points. Backups store intended contributions; applied amounts are recomputed.

Contribution caps are available for 2026 and 2027. The 2026 caps follow [IRS Notice 2025-67](https://www.irs.gov/pub/irs-drop/n-25-67.pdf) and [Rev. Proc. 2025-19](https://www.irs.gov/irb/2025-21_IRB); the 2027 caps follow [IRS Notice 2026-66](https://www.irs.gov/pub/irs-drop/n-26-66.pdf) and [Rev. Proc. 2026-24](https://www.irs.gov/irb/2026-25_irb#REV-PROC-2026-24). HSA catch-ups follow [Publication 969](https://www.irs.gov/publications/p969). Assumes full-year eligibility and one participant. Does not determine compensation eligibility, Roth phaseouts, required Roth treatment for some catch-up contributions, or combined contributions from other plans. Match is per month without a year-end true-up and annualized as an average in the projection. Other years without data remain uncapped.

2026 wage estimates use `us-tax-data` (CalcVerseAI; IRS Rev. Proc. 2025-32, SSA and Tax Foundation tables), NYC resident brackets and Philadelphia's [wage tax schedule](https://www.phila.gov/services/payments-assistance-taxes/taxes/business-taxes/business-taxes-by-type/wage-tax-employers/). Single-earner model, standard deduction, simplified state deductions and credits, single state schedule for heads of household. Excludes special credits, itemization, multi-state allocation, contribution eligibility checks and state payroll programs. Other years need manual income tax rates and exclude payroll tax. Review estimates against pay stubs.
