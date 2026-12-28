# Discovery

Discovery is a local-first budgeting app by Anjie Zhou. It estimates take-home pay, helps you build a monthly budget and track savings goals, and lets you compare actual spending with your plan. An annual review shows how your spending and savings added up over the year.

Plans are saved in the browser's IndexedDB. Discovery has no accounts or server-side storage for financial records. CSV import and export let you back up your plan or move it to another browser. Tax and retirement projections are planning estimates.

## Tech stack

Discovery uses Next.js 16 (App Router), React 19, JavaScript, and CSS. `idb-keyval` handles browser persistence, Papa Parse and Zod handle CSV parsing and validation, and `us-tax-data` supplies tax tables. The project uses Node.js 22 and npm.

## Repository structure

| Path | Contents |
| --- | --- |
| [`web/app/`](web/app/) | Landing page, onboarding, budgeting workspace, and UI components |
| [`web/lib/`](web/lib/) | Budget, tax, and retirement calculations, annual reports, and CSV backups |
| [`web/tests/`](web/tests/) | Tests for calculations, plan changes, and backup compatibility |
| [`legacy/`](legacy/) | Archived Python/PyQt desktop prototype |

The [web app notes](web/README.md) document plan behavior, the CSV format, and the scope of financial estimates.

## Deployment

Discovery targets Vercel for production, with `discovery.anjiezhou.dev` as the custom domain. The deployment uses the Next.js preset, `web` as its root directory, Node.js 22.x, and `main` as its production branch. The default Next.js build requires no environment variables or external database.

## Local development

```sh
cd web
npm ci
npm run dev -- --port 3147
```

The development app is available at [127.0.0.1:3147](http://127.0.0.1:3147). `npm test` runs the test suite, and `npm run build` creates a production build.
