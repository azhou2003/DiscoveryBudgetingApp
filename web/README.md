# Discovery

Use `web` as the Next.js project root. Run `npm ci`, `npm test`, `npm run dev`.
Financial records live in IndexedDB on the current origin. Back up before clearing browser data or switching origins. CSV files are unencrypted.

## CSV v1

UTF-8, comma-delimited, header `version,year,record,data`. All four fields required. Version is `1`; year is a four-digit plan key. Each data cell contains one JSON object, quoted per CSV rules. The executable field schema is `lib/backup.js`. Records within a year:

- `settings` once: salary (annual USD), state code, city selection, filing status, rates array (federal/state/local percentage points, null for automatic or unavailable).
- `category` one or more: unique name, kind, base allocation, changes, items (nested subcategories). Category and subcategory allocation objects contain amount (USD or null for blank), freq, pre (pre-tax), payroll (deducted from paycheck), fica (payroll tax exempt if pre-tax), deductible (confirmed monthly USD for direct contributions). Changes map zero-based month numbers to full replacement allocations. Missing keys inherit; zero is explicit.
- `goal` zero or more: name, category name, target USD, deadline (`YYYY-MM` or empty for recurring).
- `retirement` once: age and end in years, balance USD, contribution monthly USD or null for linked budget, growth/inflation/withdraw annual percentage points.

## Estimate scope

2026 wage estimates use `us-tax-data` (CalcVerseAI; IRS Rev. Proc. 2025-32, SSA and Tax Foundation tables), NYC resident brackets and Philadelphia's [wage tax schedule](https://www.phila.gov/services/payments-assistance-taxes/taxes/business-taxes/business-taxes-by-type/wage-tax-employers/). Single-earner model, standard deduction, simplified state deductions and credits, single state schedule for heads of household. Excludes special credits, itemization, multi-state allocation, contribution eligibility checks and state payroll programs. Other years need manual income tax rates and exclude payroll tax. Review estimates against pay stubs.
