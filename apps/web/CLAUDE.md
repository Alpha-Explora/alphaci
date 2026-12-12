# CLAUDE.md — AlphaCI web (apps/web)

Next.js 16 (App Router, React 19, Tailwind 4) frontend for the AlphaCI CI/CD
platform. Canonical current-state documentation for both apps is the OKF bundle
at the monorepo root, [`docs/`](../../docs/index.md); web-only concepts are
under `docs/architecture/web/`. Start with the
[Golden Copy executive report](../../docs/executive/golden-copy-executive-report.md).
Product context and the self-hosted direction are in the workspace `AGENTS.md`
at the Alpha Explora workspace root (outside this repository). API details are
in `apps/api/README.md` and `docs/architecture/api/`.

npm workspace name is `@alphaci/web` (`apps/web`); the repo is the `Alpha-Explora/alphaci` monorepo.

---

## Product shape

AlphaCI runs on the customer's own server. One frontend image serves every
self-hosted customer: it is built with `NEXT_PUBLIC_API_BASE_URL=/api/v1` and
the `enterprise` profile and edition, and sits behind Caddy on the same origin
as the backend (see [Self-hosted frontend image](../../docs/runbooks/runbook-selfhost-web-image.md)).
The same code still builds the hosted SaaS and EDU editions.

What the UI covers today, by feature domain:

- `projects` — the project page tabs: Overview, Code (file browser, browse at a
  commit, branch creation, a switch between the Project's repositories),
  Commits, Pull requests, Checklists, Pipeline (runs grouped by commit),
  Hosting (environments, promotion, deploy rollback), QA Studio, PO Studio,
  Audit, History (releases), Settings. Projects link to deployed sites only,
  never to Vercel/Render dashboards or GitHub.
- `checklists` — QA checklists and test suites (test cases under each user
  story), QA Studio verification runs with evidence and sign-off, PO Studio
  acceptance and merge to main, iterations, and QA reports.
- `workflows` — the Create project wizard (one or two repositories; Vercel /
  Render, on-prem host, or CI only) and the workflow studio.
- `hosts` — on-prem machine enrollment and environment assignment
  ([contract](../../docs/architecture/web/onprem-hosts.md)).
- `notifications` — Inbox and live notifications (an `EventSource` stream with
  periodic fallback), including workspace membership alerts.
- `teams`, `groups`, `workspace`, `home`, `runs`, `settings`, `admin`, `auth`,
  `capabilities`, `guide`, `public-site` — see the
  [feature map](../../docs/architecture/web/feature-map.generated.md).

---

## Architecture: feature-sliced MVVM

This is the thing to understand before changing anything. Routes under `src/app/`
are a **routing table**, not a place for code. Almost every one is a single line:

```tsx
export { RunsListView as default } from "@/features/runs/list";
```

Business logic lives in `src/features/<domain>/<action>/`:

```
src/features/runs/
├── model/          pure rules + types. No React, no fetch, no Next.
├── data/           the ONLY place in the domain that does I/O.
└── list/
    ├── view-models/   state, effects, orchestration. Owns one `status`.
    ├── views/         renders what the ViewModel gives it.
    └── index.ts       the slice's public API — the only legal import path.
```

`model/` and `data/` sit at domain level because sibling actions share them.
Domains present today: `admin`, `auth`, `capabilities`, `checklists`, `groups`,
`guide`, `home`, `hosts`, `notifications`, `projects`, `public-site`, `runs`,
`settings`, `teams`, `workflows`, `workspace`.

`src/shared/` holds domain-free code only: `api/` (transport, wire contracts,
the API proxy rewrite), `browser/`, `composition/` (build profile and edition),
`layout/`, `styles/` (tokens, reset, typography) and `ui/`.

### The rules are enforced, not suggested

| Command | What it checks |
|---------|----------------|
| `npm run boundaries` | dependency-cruiser: layer + cycle rules (see `.dependency-cruiser.cjs`) |
| `npm run arch:check` | `scripts/check-boundaries.mjs`: thin-page, no-http-in-views, no-react-in-model, one-vm-status (warning) |
| `npm run arch:check:touched` | the same, but only files changed vs `origin/main` |

Both are **at zero** and there is no known-violations baseline. If you add a
violation, fix the edge — do not add a baseline to land it.

The dependency-cruiser rules in short:

- **`routes-compose-only`** — `src/app/` may import a feature barrel and
  `shared/`, nothing deeper.
- **`no-deep-feature-imports`** — cross-feature imports go through `index.ts`,
  or through `data/index.ts` for another feature's I/O. Within your own domain,
  reach freely into `model/` and `data/`.
- **`views-must-not-fetch`** — `views/` must not import `data/` at runtime.
  Type-only imports are exempt: they are erased and carry no coupling. A
  feature's `index.ts` re-exports its `data/` modules as types only
  (`export type *`), so a view that imports a barrel cannot fetch through it;
  view-models take operations from `data/index.ts`.
- **`no-legacy-source-roots`** — `src/components/`, `src/hooks/`, and
  domain-specific `src/lib/` modules do not exist; new code is owned by a
  feature or by `shared/`.
- **`shared-must-not-know-features`** — `src/shared/` sits below every feature.
- **`no-circular`** — any cycle fails.

Keep routes thin, import cross-feature code through public barrels, and put new
domain UI, orchestration, and transport in the owning feature slice. Update
every consumer in the same change; do not leave deep-import shims.

`scripts/check-boundaries.mjs` and `scripts/lib/paths.mjs` are vendored
byte-identical from the `next-feature-architecture` skill (the skill repo is
private; `check-boundaries.mjs` dynamically imports `paths.mjs` at runtime,
which is why both files are here). `scripts/**` is not linted.

---

## CSS

`src/app/globals.css` (~1,600 lines) starts with an import manifest. The import
order is load-bearing:

```css
@import "tailwindcss";
@import "../shared/styles/tokens.css";     /* then reset, typography */
@import "../styles/base.css";              /* then keyframes, theme, page stylesheets */
@import "../features/projects/...css";     /* four feature-owned sheets */
@import "../styles/components.css";        /* LAST, deliberately */
```

`components.css` is last because `.glass-panel` must beat `.section-card`,
`.latest-result-banner` and `.team-detail-surface` — equal specificity, so
source order decides. Two classes are still pinned in `globals.css` itself
(`latest-result-banner__eyebrow`, `latest-result-banner__chips`); moving them
flips a tie. Other feature CSS sits beside its views
(`src/features/**/views/*.css`) and is imported by the view that uses it.

### Lint tiers

`npm run lint:css` runs stylelint over `src/**/*.css` in tiers:

| Path | Severity |
|------|----------|
| `src/shared/styles/**` | error — tokens, reset, typography |
| `src/features/**` | error — where new CSS goes |
| `src/styles/**` | **warning**, under a ceiling — lifted out of globals.css |
| `src/app/globals.css` | ignored |

The warning tier runs under `--max-warnings=646` in `package.json` (645
warnings today). **When you fix warnings, lower the ceiling in `package.json`
in the same commit** — slack you leave is slack the next person spends.

Three stylelint rules are deliberately overridden; each one, obeyed, breaks something:

- `property-no-vendor-prefix` — off. Every hit is a prefix Safari still needs
  (`-webkit-backdrop-filter`, `-webkit-mask-image`, `-webkit-appearance`),
  and no autoprefixer runs in this build, so `--fix` would delete working CSS.
- `selector-not-notation: "simple"` — `:not(.a):not(.b)` has specificity
  0,2,0; the "complex" `:not(.a, .b)` has 0,1,0, a silent drop that can flip a
  cascade winner.
- `declaration-block-no-redundant-longhand-properties` — ignores `overflow`:
  the two-value `overflow` shorthand needs Safari 15, and the longhands work everywhere.

In the warning tier `no-duplicate-selectors` is a warning, not an error,
because merging the blocks moves declarations and can change which rule wins.
The raw-`rgba()` pattern is a real `RegExp` shared by both tiers, so they
cannot diverge.

### Token debt

`src/shared/styles/tokens.css` holds the design tokens; the `src/styles/` files
still carry hundreds of raw `rgba()` and ~120 hex literals. Substituting a
token is **not** a no-op: `--accent-rose-glow` is `rgba(244,63,94,.3)` in dark
and `rgba(225,29,72,.15)` in light, so replacing a literal that matches the
dark value changes light theme. This is a reading job, not a codemod.

**Verifying a CSS refactor:** flatten every changed file to a multiset of
`at-rule context || selector { declarations }` and diff against `HEAD`. Equal
multisets plus unchanged source order is the only real proof a "safe" edit
didn't move a cascade winner.

---

## Data flow rules

- **Never store provider tokens in the browser.** GitHub access tokens and
  Render/Vercel credentials live only in the backend.
- All GitHub API calls are proxied through the backend. The FE talks only to
  the API base (`NEXT_PUBLIC_API_BASE_URL`).
- No direct Supabase or database client in the FE.
- `src/shared/api/request.ts` sends `credentials: "include"` on every call so
  the session cookie `cicd_workflow_sid` is sent. On a separate origin the FE
  origin must be in the backend's `ALLOWED_ORIGINS` (and `FRONTEND_URL`).
- The Create Project UI is catalog-driven — read repo shapes, project types,
  workflow recipes, defaults and on-prem service runtimes (`serviceRuntime`)
  from the backend rather than hardcoding them.

### API base URL

`request.ts` resolves the base once, at module load:
`NEXT_PUBLIC_API_BASE_URL`, else the legacy `NEXT_PUBLIC_API_URL` (with a
production warning), else `http://localhost:4000` (with a production error).
A value without `/api/v1` gets it appended. `NEXT_PUBLIC_*` values are inlined
at build time, so changing one needs a rebuild.

Relative `/api/v1` means same origin: the self-hosted image relies on Caddy to
route `/api/*` to the backend. On a hosted deployment, `API_PROXY_TARGET`
(build time) makes this Next.js server proxy `/api/v1/*` to the backend
(`src/shared/api/api-proxy-rewrites.ts`) so the cookie is first-party.

### Sign-in and sign-out

The login page links to `<api>/auth/github/start?returnTo=<fe>/auth/callback?...`;
the backend runs GitHub OAuth, sets the cookie and redirects back. `/auth/me`
returns the session. Use `useAuthSession().signOut` / `isSigningOut` for
sign-out; do not call `logout()` and `refresh()` by hand.

### ViewModel conventions

- One `status` per ViewModel (`arch:check` warns otherwise). Don't add a second
  loading boolean beside it.
- Guard async resolution with `useLatestRequestSequence()`
  (`@shared/async/latest-request-sequence`), not just an `active` flag, so a
  slow first request cannot overwrite a fast second one: `begin()` a lease per
  request, check `lease.isCurrent()` before setting state, and return
  `lease.cancel` from an effect. It also drops answers that land after unmount.
  ESLint (`no-restricted-syntax`) rejects a hand-counted `useRef(0)` counter.
- Effects resolve; **handlers** own the loading transition. Setting state
  synchronously inside an effect trips `react-hooks/set-state-in-effect`, and
  every instance of it in this repo turned out to be a real bug.
- Errors returned to views are display strings, never API objects.

---

## Routes

28 pages plus the `/healthz` route handler. Everything except `/`, `/login`,
`/signup` and `/auth/callback` is a one-line re-export from a feature. The
generated [route map](../../docs/architecture/web/route-map.generated.md) is the full list.

```
/                     SaaS landing (public-site) or redirect to /login
/login  /signup  /auth/callback      /healthz (liveness, no backend call)
/home  /inbox  /guide  /settings     /admin  /admin/feedback  /admin/users/[id]
/workflows  /teams  /checklists  /activity  /hosts
/runs  /runs/report
/projects/[projectId]                /projects/[projectId]/qa/report/[runId]
/qa/project-report/[deliveryProjectId]/[runId]
/groups/[groupId]  .../activity  .../members  .../systems  .../systems/[systemId]
/groups/[groupId]/repositories/[repositoryId]
/groups/[groupId]/delivery-projects/[deliveryProjectId]
```

Route groups `(access)`, `(public)` and `(platform)` only organize files; they
do not change URLs. There is no shared `(platform)/layout.tsx`.

The team pages all show the team selected in the header's workspace picker
(the only team selector; one list under "Your teams", sorted by name, where a
platform admin's non-member teams are merged in; a "+" Create team button sits
at the right end of that heading for Team leads and Admins): `/workflows` its
Project cards, `/teams` its members, `/checklists` its older QA checklists (read-only),
`/activity` its activity & audit feed, and `/settings?tab=team` its own
settings. `/teams` forwards old `?section=` links to those pages
(`legacyTeamsRedirect` in `features/teams/model/teams-rules.ts`). The sidebar
offers Activity only to whoever the backend lets read the feed — a Team lead
(global app role `lead`) who belongs to the selected team, or an admin /
platform admin (`canOpenTeamActivity` in
`features/workspace/selection/model/workspace-types.ts`).

---

## API ownership

`src/shared/api/` owns generic transport (`request`, `ApiError`,
`getApiBaseUrl`) and the wire types in `contracts.ts`. Each domain's
endpoint functions live in its feature `data/` layer. Other features consume
those operations through a domain or action barrel; routes never import data
modules directly.

Wire types the API also uses live in the workspace package
`@alphaci/api-contracts` (`packages/api-contracts`), which the API's own code
imports for the same responses. `contracts.ts` re-exports them (some under the
names this app already used, e.g. `ProjectDriftFinding` for
`DeploymentDriftFinding`), so features keep importing from `contracts.ts`; do
not import the package from a feature. Do not redefine a type the package
exports. When the API's shape and this app's expectation differ, the API wins:
change the package and fix the web consumers in the same pull request. The
rest of `contracts.ts` is still hand-written and moves to the package one
domain at a time (see the package README).

Groups, group members and delivery projects (`HierarchyGroup`,
`HierarchyGroupMember`, `HierarchyDeliveryProject`) are in the package, and the
API's e2e suite checks its real responses against them. Do not widen one of
those types in a feature to cover a field the API does not send; a fixture that
builds one has to carry every field the type names.

Who may do what by app role is not written here. The role rules the API also
enforces (create a Project or repository, hosting and environment variables,
requirements, pull-request routes) and the pipeline branch names live in
`@alphaci/persona-rules` (`packages/persona-rules`); a feature's `model/` file
re-exports or wraps them. Do not write a second role list for a rule that
package already has: change the list there, with its test, and both sides move.

---

## Billing model

No payment gateway. Entitlement is agreed by contract and granted
administratively: no checkout, no paywall, no `/subscribe`.
`getAuthenticatedRedirectPath` sends every authenticated user to the path they
asked for; only guests are redirected, to `/login`. On the backend,
`SUBSCRIPTION_GATE_ENABLED=false` treats every user as fully entitled.

---

## Composition

`ALPHACI_BUILD_PROFILE` (`hosted` | `enterprise`, default `enterprise`) and
`ALPHACI_EDITION` (`saas` | `edu` | `enterprise`) are read by `next.config.ts`
at build time and inlined as `NEXT_PUBLIC_ALPHACI_*`. The profile decides which
feature barrels compile; excluded barrels are aliased to `notFound()` stubs
written to `.capability-stubs/` from the workspace package
`@alphaci/capability-catalog` (`packages/capability-catalog` at the monorepo root). Only the `saas` edition serves the
landing page at `/`. Runtime capability flags come from
`GET /api/v1/capabilities`; source code never branches on edition.

---

## Conventions

- TypeScript strict; `allowJs: false`. Path aliases: `@/` → `src/`,
  `@shared/` → `src/shared/`, `@features/` → `src/features/`.
  `@alphaci/capability-catalog` resolves through the npm workspace.
  Existing code uses `@/` almost everywhere; prefer it.
- `"use client"` only where a browser API, state or an event handler needs it.
- Tailwind 4 — no `tailwind.config.js`; configured via CSS.
- No hardcoded API URLs — use `getApiBaseUrl()` / `request`.
- Production functions stay at cyclomatic complexity ≤ 10 (Oxlint `complexity`
  on `src/**`; `npm run complexity` is the audit). Views are not exempt.
- Conventional Commits. Never push to `main` directly.

---

## Config

**`next.config.ts`**:
- `env` injects `NEXT_PUBLIC_ALPHACI_BUILD_PROFILE` / `NEXT_PUBLIC_ALPHACI_EDITION`.
- Resolves the build profile from the catalog package and aliases excluded
  feature barrels (webpack `resolve.alias`, `turbopack.resolveAlias`).
- `rewrites()` adds the `/api/v1/*` proxy when `API_PROXY_TARGET` is set at build.
- `images.remotePatterns` allows GitHub and Google avatar hosts.
- `turbopack.root` pins the monorepo root, where dependencies are hoisted.
- A `headers()` rule sets `Cache-Control: no-store, must-revalidate` on
  documents, with a negative lookahead excluding `/_next/*` (those are
  content-hashed and must stay immutably cached).

**`.oxlintrc.json`** and **`eslint.config.mjs`** — `npm run lint` (the CI
gate) runs Oxlint, then ESLint, both over `src` with `--max-warnings=0`.
Oxlint runs the rules of `eslint-config-next` core-web-vitals + typescript,
the React Compiler rules (`react-hooks/*`, named `react/*` in Oxlint), the
`complexity` cap and the `_`-prefix convention for intentionally unused
names, and reports unused disable directives. ESLint keeps only what Oxlint
lacks (`react/no-deprecated`,
`@next/next/no-location-assign-relative-destination`); `eslint-plugin-oxlint`
turns everything else off there. Existing `// eslint-disable-next-line`
comments work for both. New rules go in `.oxlintrc.json` when Oxlint has
them (`npx oxlint --rules`). `scripts/**` is not linted.

**`jest.config.js`** — `next/jest`, jsdom; roots `tests/` and `src/`; setup
`jest.setup.js` (imports `@testing-library/jest-dom`). Coverage is always
collected; it excludes `src/app/**`, `src/shared/layout/**`, `src/shared/ui/**`
and feature `views/**` (except two tracked views). Global floor: **branches 47,
functions 42, lines 50, statements 47**.

---

## Testing

```bash
npm test                # jest --runInBand (whole suite, with coverage)
npm run test:e2e        # playwright test: the mocked end-to-end suite
npm run test:fullstack  # the web against the real API; needs Docker
```

Both end-to-end suites run on `@playwright/test`: a trace and a screenshot of
each failed test, one retry in CI (a test that passes only on retry is
reported flaky), and an HTML report (`npx playwright show-report <dir>`).

`test:e2e` (`playwright.config.ts`, the CI job `Web e2e`) builds the web with
`NEXT_PUBLIC_API_BASE_URL=/api/v1`, starts it on port 4173 and runs
`tests/e2e/*.spec.ts`. Each spec answers `/api/v1` in the browser: the QA
journeys (`qa-journeys.ts`) with `QaMockBackend`, whose replies use the web's
wire types and whose rules are ported from the API, so a request the real
server would refuse fails the journey. Any page or console error fails it too.
`-g "qa:h"` runs one journey; `E2E_BASE_URL` runs the suite against an app
already running (for example `next dev`) instead of building. A change to a
QA rule in the API changes the matching rule in `QaMockBackend` in the same
pull request. Reports go to `playwright-report/e2e/` and `test-results/e2e/`.
On Windows, set `NEXT_PUBLIC_API_BASE_URL=/api/v1` from PowerShell or cmd, not
Git Bash: Git Bash turns a value starting with `/` into a Windows path.

`test:fullstack` (`tests/fullstack/run.ts`, the CI job `Full-stack e2e`)
uses no fixtures. It starts the API e2e suite's disposable Postgres, applies
the migrations with the self-hosted runner, starts the compiled API in
self-hosted mode (`ALPHACI_DEPLOYMENT_MODE=selfhosted`, `DEV_QUICK_LOGIN=true`,
throwaway secrets, provider reads off) with the composition settings and
`*_ENABLED` feature flags of `deploy/selfhost/alphaci.env.example`, builds the web with
`NEXT_PUBLIC_API_BASE_URL=/api/v1` and `API_PROXY_TARGET` pointed at that API, and
runs `next start`. Then it runs `tests/fullstack/journeys.spec.ts` with
`tests/fullstack/playwright.config.ts` (one worker): each test signs in
through quick login and checks pages that show what the API returned. A test
fails on any page or console error, on a failed or 4xx/5xx same-origin request
it did not expect, or on a browser request to a non-loopback host; the run
fails if the API or the web server tries to reach one (they go through a
refusing proxy, `egress-guard.ts`). It always stops everything and writes
`test-results/fullstack/`: `report.json` (the stack's steps), one log per
process, and Playwright's HTML report in `report/`. It overwrites `.next`;
`-- --skip-build` reuses `apps/api/dist` and a `.next` it built, and further
arguments go to `playwright test`. Ports 4310/3310 (override with
`FULLSTACK_API_PORT` / `FULLSTACK_WEB_PORT`) and 55432 (the fixture) must be free.
A production build never shows the quick-login button (it also needs
`NODE_ENV=development`), so the journey sends the button's
`POST /api/v1/auth/dev/quick-login` from the page.

Tests live in `tests/unit/` (`tests/unit/features/<domain>/...` follows the
feature layout) and beside source as `*.test.ts(x)` / `*.spec.ts` under `src/`.
`tests/performance/k6-smoke.ts` needs the k6 CLI and is not picked up by
`npm test`. There is no accepted failure baseline: a failing test is a failure
to fix, not a known count to compare against.

New `model/` code is the cheap place to add tests — it's pure, so it needs no
DOM.

---

## Commands

```bash
npm run dev             # next dev --turbopack, port 3000
npm run dev:enterprise  # also dev:saas, dev:edu — sets profile + edition
npm run build           # next build --webpack
npm run build:profile -- --profile enterprise   # build + profile exclusion check
npm run typecheck       # TypeScript 7 tsc --noEmit -p tsconfig.typecheck.json (~2 s)
npm run lint            # oxlint, then eslint, over src --max-warnings=0 (the CI gate)
npm run lint:css        # stylelint, tiered, with the warning ceiling
npm run boundaries      # dependency-cruiser
npm run arch:check      # MVVM layer checks
npm run complexity      # cyclomatic complexity audit
npm run arch:new        # scaffold a feature slice (needs the NFA skill on disk)
npm run check:documentation       # edition branches, capability sources (bundle, maps, changelog: run it at the root)
npm run generate:architecture-maps  # regenerate ../../docs/architecture/web/*.generated.md, the surface matrix and the pack files
```

Full local gate, in the order failures are cheapest to read:

```bash
npm run typecheck && npm run lint && npm run lint:css \
  && npm run boundaries && npm run arch:check && npm test && npm run build \
  && npm run check:documentation
```

CI (the `Web …` jobs of `.github/workflows/ci.yml` at the monorepo root, Node 26) also runs the capability
surface and build-profile checks, both profile builds, and
`npm run complexity`.

Lockfile is the monorepo root `package-lock.json` — use npm, and run `npm install` from the root. Port 3000 must match `FRONTEND_URL`
in the backend `.env`.

### Key versions

| Package | Version |
|---------|---------|
| `next` | ^16.3.3 |
| `react` / `react-dom` | ^19.2.5 |
| `tailwindcss` | ^4.2.4 |
| `typescript` | ^6.0.3 (API users: jest, ESLint, `next build`) |
| `typescript-7` (alias of `typescript`) | ^7.0.2 (`typecheck` only) |
| `oxlint` | ^1.90.0 (not type-aware here, as ESLint was not) |
| `eslint` / `eslint-plugin-oxlint` | ^10.14.0 / ^1.90.0 |
| `framer-motion` | ^14.9.0 |
| `jest` | ^30.3.0 |
| `stylelint` | ^17.14.1 |
| `dependency-cruiser` | ^18.2.0 |
| `@playwright/test` | ^1.64.1 |

---

## Environment

See `.env.example`. All values are read at build time.

```
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api/v1  # backend API base; /api/v1 is appended if missing
# API_PROXY_TARGET=https://api.example.com             # optional same-origin proxy (hosted only)
NEXT_PUBLIC_USE_MOCK=false                             # true = runs list from a local fixture
NEXT_PUBLIC_DEV_QUICK_LOGIN=false                      # local dev only; backend needs DEV_QUICK_LOGIN=true
ALPHACI_BUILD_PROFILE=enterprise                       # hosted | enterprise
ALPHACI_EDITION=enterprise                             # saas | edu | enterprise
```

`NEXT_PUBLIC_API_URL` is a legacy alias for the API base.

---

## Docker

Four-stage `Dockerfile` on `node:26-alpine` (`base` → `deps` → `builder` →
`runner`). `base` runs `apk upgrade --no-cache`. `builder` takes build args
`NEXT_PUBLIC_API_BASE_URL`, `ALPHACI_BUILD_PROFILE` and `ALPHACI_EDITION`, and
pins `NEXT_PUBLIC_USE_MOCK=false` and `NEXT_PUBLIC_DEV_QUICK_LOGIN=false`.
`runner` installs with `--omit=dev`, removes npm/npx, copies `.next`, `public`
and the `next.config.ts` closure (`next start` loads it again), and starts
`node node_modules/next/dist/bin/next start -p 3000`. Exposes 3000. A
`HEALTHCHECK` calls `GET /healthz` with Node's `fetch` every 30 s.
`.dockerignore` excludes `node_modules`, `.next`, `.capability-stubs`,
`coverage`, `.git`, `.github`, `npm-debug.log*`, and local settings and
credentials: `.env*` (except `.env.example`), `*.pem`, `.claude`,
`.worktrees`, `.temp`, `.tmp`, `.cache`, `.pnpm-store`.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
