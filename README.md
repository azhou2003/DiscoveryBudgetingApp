# Discovery

Discovery is an open-source budgeting app. It estimates take-home pay, helps you build a monthly budget, and lets you compare actual spending with your plan. An annual review shows how your spending and savings added up over the year.

No data is saved server side.

## Tech stack

Discovery uses Next.js 16 (App Router), React 19, JavaScript, and CSS. `idb-keyval` handles browser persistence, Papa Parse and Zod handle CSV parsing and validation, and `us-tax-data` supplies tax tables. The project uses Node.js 22 and npm.

## Deployment

Discovery targets Vercel for production. The deployment uses the Next.js preset, `web` as its root directory, Node.js 22.x, and `main` as its production branch. The default Next.js build requires no environment variables or external database.

## Local development

```sh
cd web
npm ci
npm run dev -- --port 3147
```

The development app is available at [127.0.0.1:3147](http://127.0.0.1:3147). `npm test` runs the test suite, and `npm run build` creates a production build.
