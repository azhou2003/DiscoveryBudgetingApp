# Discovery

Discovery is a local-first budgeting and retirement planner. Estimate take-home pay, plan monthly spending and savings, record actuals, and review how the year went.

## Run locally

Use Node.js 22 and npm:

```sh
cd web
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Run `npm test` and `npm run build` from `web/` before opening a pull request.

## Deploy to Vercel

Import this repository as a **Next.js** project, set **Root Directory** to `web`, and select **Node.js 22.x**. Keep the default build and output settings. Discovery needs no environment variables or database. Set the production branch to `main` and use a preview deployment to verify setup, saving across a reload, and CSV import/export before promoting to production.

For `discovery.anjiezhou.dev`, add the domain in the Vercel project and use the DNS record Vercel supplies. Browser data is stored separately for each origin: use a CSV backup to move a plan from localhost or a preview URL to production.

## Repository map

- [`web/`](web/README.md) — Next.js app, financial calculations, tests, and backup format.
- [`legacy/`](legacy/README.md) — archived Python/PyQt prototype, separate from the deployment.

Financial records stay in the current browser’s IndexedDB. CSV backups contain unencrypted financial data. Tax and retirement projections are planning estimates.
