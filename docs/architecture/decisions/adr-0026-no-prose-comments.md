---
type: "Decision"
title: "No prose comments in code"
description: "Source code carries no prose comments: names, types and tests say what code does, ADRs say why. A per-file ratchet stops new comments while existing ones are swept, and this ADR registers the decisions moved out of code that no other ADR owns."
tags: [architecture, decision, code-quality, tooling]
status: stable
timestamp: "2026-12-11T00:00:00Z"
sources:
  - id: comment-scan
    resource: "scripts/comments/comment-scan.mjs"
    title: "What counts as a prose comment"
  - id: comment-ratchet
    resource: "scripts/comments/check-comments.mjs"
    title: "check:comments, the per-file ratchet"
  - id: delete-comment-skill
    resource: ".claude/skills/delete-comment/SKILL.md"
    title: "The /delete-comment sweep"
---
# ADR-0026: No prose comments in code

**Decision date:** 2026-12-11
**Decision status:** Accepted
**Scope:** Every tracked `.ts`, `.tsx`, `.js`, `.jsx`, `.cjs` and `.mjs` file outside `docs/`.

## Context

The code base held about 11,900 prose comment blocks, about 7.4% of its source lines. Read one by one they fall into four kinds. A tautology repeats the name, signature or next line. A stale comment describes code, routes or designs that no longer exist. An excuse justifies a shortcut ("for now", "an older client still sends", "kept for historical rows"), and the next change copies the shortcut along with the comment. A decision record states a non-obvious why that the code cannot show. Only the last kind is worth keeping, and a comment is the wrong place for it: it is not reviewed as a decision, is not found when the area is redesigned, and decays with the line it sits on.

## Decisions

1. **New code adds no prose comments.** A name, a type or a test carries what a comment would have said. A decision goes in the ADR that owns its area, or in this ADR's register when none does. A shortcut gets a GitHub issue, not a comment.
2. **Directives are not prose** and stay: lint and TypeScript pragmas (`eslint-disable…`, `oxlint-disable…`, `@ts-expect-error`), `prettier-ignore`, coverage pragmas, `@jest-environment`, bundler hints, triple-slash references, JSDoc type annotations in JavaScript files that TypeScript reads, and generated-file markers.
3. **A per-file ratchet.** `scripts/comments/comments.baseline.json` records how many prose comments each file may still hold; a file not listed may hold none. `npm run check:comments` (CI) fails when a file holds more than its count, and when it holds fewer without the reduction banked (`npm run check:comments -- --update`, which only lowers counts). The ESLint rule `alphaci/no-comments`, in both apps, reads the same baseline and reports each comment in a file allowed none.
4. **Sweeps** follow the `/delete-comment` skill: classify each comment in a slice, delete tautologies and stale comments, delete excuses and file an issue for each shortcut, move decisions into an ADR, then bank the reduction.

## Consequences

- The baseline is empty: no file holds a prose comment, so any new one fails `check:comments` and ESLint. Removing them shed about 36,000 lines, 7.4% of the source lines. An empty `catch` is not left behind: the code says what the failure means (a fallback value, a log line, a rethrow).
- A rename keeps its comments out of the baseline: the moved file starts at zero, so a file is renamed after its comments are swept, or the baseline entry moves with it.
- Domain rules that a reader used to find next to the code are found here or in the owning ADR.

## Register

Decisions moved out of code that no other ADR owns. Each is stated as it holds today.

### Wire contracts (`packages/api-contracts`)

- The package does not depend on `@alphaci/capability-catalog`. Each app passes the catalog's `CapabilityKey` and `Edition` to the capability types as type parameters.
- The pipeline's stages run in the order `access`, `quality`, `package`, `verify`. Only `verify` needs a running service; the first three read source. The API's `STAGE_ORDER` fails to compile when it differs from `StageId`, and `workflow.ci_run_reports.stage` has a CHECK constraint with the same values.
- A stage is `pending` when it is not reached yet and will be; `blocked` when an earlier stage did not pass, so it never ran; `stalled` when the stage before it succeeded and nothing arrived, so the workflow did not start and never will; `not_applicable` when the pipeline does not run it on that branch by design (`verify` on `dev`, where nothing is hosted).
- Gate findings that do not fail a stage (secrets, licenses) are advisory on `dev` and blocking on `uat` and `main`. A secret finding carries its rule and location, never the secret value.
- Deployment logs: `simulated` only when live providers are off platform-wide. A provider call that fails is `unavailable` with a reason and no lines, never sample data. Lines are always oldest to newest, whatever direction was queried, and a client renders only the filters the provider reports.
- A deployment provider id is an open string: providers are runtime plugins, so the API does not promise a closed list, and a client that labels providers needs a fallback. The same holds for deployment strategies and for the provider settings a target keeps in `providerMetadata`, such as Render's `renderServiceType` and `renderRuntime`, which belong to the provider plugin. Which create combinations a provider accepts is the plugin's to decide; an unknown provider is a 400.
- Deployment history mode `unavailable` means a provider was asked and did not answer; `local_mock` means there was nothing to ask.
- `RenderEnvironmentName` is not `EnvLane`: it is Render's setting stored on a deployment target, with its own database constraint.
- `EnvLane` mirrors what a provider has, not a promotion ladder. `production` is the lane the provider's production branch deploys to and carries no branch (Vercel resolves it from the project's production-branch setting). `preview` is always scoped to one branch, which gives every branch its own values. So `gitBranch` is null if and only if the lane is `production`.
- AlphaCI never stores or returns an environment variable's value, only metadata about the keys it wrote. A secrets reinstall returns the names it wrote, never the values. A provider connection's token is checked with the provider and never returned.
- A custom domain's DNS challenges are passed through from the provider verbatim, never generated locally: the provider is the authority and changes its instructions without notice. `misconfigured` is reported apart from `verified`, because a domain can be verified as owned while not pointed at the deployment.
- A Vercel rollback holds new production deploys off the domain until it is resumed; the hold is kept on the target's `providerMetadata.rollback`.
- Previews are per branch, not per deployment: a branch's preview is its newest deployment, which is what Vercel's branch alias resolves to, so a push updates that branch's card in place. `not_deployed` is not a deployment status: nothing ran, but the branch is a real environment with a real address. `previewUrl` is the environment's stable address where it has one, otherwise the deployment's own. A Vercel deployment URL sits behind deployment protection, so it is linked, never framed. `embeddable: null` means undetermined: the UI links it but does not frame it, because a browser fires no error for an X-Frame-Options refusal and the frame would stay blank without explanation. A response that could not reach a provider says so in `providerError`, so an empty list is not read as "nothing deployed".
- The effective `appRole` of any platform admin is `admin`, whatever their stored role, because every API gate treats them as one. `appRole` is the single source of truth for create capabilities. `appRoleSource: github_team` follows the GitHub organization's teams and can change at the next sign-in; `manual` was pinned by an admin, and automatic sync skips that user. A member of the internal company GitHub organization bypasses the subscription gate and plan limits (`/usage/me` answers `enabled: false` for them, still listing every limit).
- A group member's tier `admin` is the top tier, labelled "Lead". It is unrelated to the platform admin tier and to the app role of the same name. A group's `role` on the wire is the caller's role in it, and every group route sends it, so a client that replaces its copy of a group with a response reads its permissions from that response.
- `isOwner` on a project is viewer-relative: true only when the caller created it, not when an admin or manager merely sees it.
- Disconnecting a project deletes nothing extra unless asked; each deletion is owner or admin only. When one fails the project is kept and the request fails with 409 and the reason.
- An audit page whose GitHub activity could not be refreshed still returns the stored events, with the sync marked `stale` (GitHub was too slow and the sync continues in the background) or `failed`.
- Setting up an existing repository reports what it will and will not do (a protected branch that will refuse the push, a SonarCloud configuration it leaves alone) before anything is written.
- The server allocates every host port of an on-prem assignment; a client does not choose them.
- A team to-do's details can be edited or deleted by its creator, a Product owner or an admin; anyone may tick it done. A QA import preview is read in memory and stores nothing.

### Persona rules (`packages/persona-rules`)

- One copy of who may do what, by global app role: the API enforces it (403) and the web app uses the same functions to decide which controls to offer, so a role added to a list reaches the gate and the button in one change. The package is plain CommonJS with a hand-written `index.d.ts`, so neither app builds it. The product rules are in `docs/design/persona-workflow.md` §3.
- Every list is an allow-list. A role added later, or a session whose role has not loaded, is refused until a list names it.
- Product owners create a Project; Developers fill it with repositories; QA never creates repositories. Only admins may create a repository without naming an existing Project.
- The production branch is never the base of a workspace pull request: it is reached only through promotion.
- Special access is granted per person on top of their role. `qa_release` lets a Developer act as the QA Team in QA runs and merge to main; QA-track checks then read the person as QA while Developer-track checks keep their real role. It is never a Product owner power. `deployment_override` merges to main while the promotion gate is blocked, with a written reason that is audited and announced; admins always hold it.

### Repository tooling

- knip cannot see some uses, so `knip.ts` names them: system binaries the specs and packaging scripts call (`jq`, `openssl`, `dpkg-deb`); packages imported only from CSS (`@import "tailwindcss"`), which a CSS compiler follows; dated planning scripts under `docs/plans`; module and feature `index.ts` barrels, which are public boundaries; the API e2e specs and support files, which `tests/e2e/jest-e2e.json` loads; `@alphaci/capability-catalog`, which the API generates and does not import, declared so Turbo builds the two together; `oxlint-tsgolint`, which `oxlint --type-aware` loads; the full-stack suite's own Playwright config; the k6 scripts, which run in k6 where `k6/*` is built in; and the web's Jest entries and `jest-environment-jsdom`, because knip cannot load a `jest.config.js` that loads `next.config.ts` through Next's loader.
- `check:dependabot` exists because Dependabot gives an update to the most specific matching group and ranks `dependency-type` above a wildcard pattern: a wildcard the catch-all groups do not exclude never reaches its named group. Exact names need no exclusion.
- `check:documentation` runs at the root on every CI event, because a docs-only change affects neither app; each app's own check covers files inside it. Dated plans and specs are not current-state concepts and are skipped. Every `npm run <script>` a document names must exist in a workspace manifest. The product has one changelog because both images ship from one release tag; an entry is one line, at most 40 words, of what changed for the people who run and use AlphaCI, and the pull request holds the detail.
- `check:versions` keeps one version range per dependency across workspaces, so the root `node_modules` holds a single copy. A deliberate difference goes in `ALLOWED_DIFFERENCES` with its reason, and an entry whose ranges agree again fails the check.

### Security and access (API)

- Every role gate is an allow-list on the global `app_role`, and an unresolved role is refused. Visibility comes first: a project the caller cannot see answers 404 before any role check, and that check sits outside every `try`/`catch`, so a failure cannot be swallowed into "allowed". A missing membership row never means "allowed".
- A gate's lookup is a required constructor dependency, never `@Optional`, so a missing provider fails the boot instead of turning the gate into a no-op. `tests/architecture/http-boot.spec.ts` proves each gate receives its real provider.
- Promoting a user to Admin or demoting one from it, and granting or removing `deployment_override`, are super-admin only; any admin may change the Lead and Member tiers and grant `qa_release`. Admin Console access rests on `identity.platform_admins`, not on `app_role`.
- Admin views have no field for a secret: the admin queries never select secret-bearing columns, and the view types cannot carry one.
- The repository configuration broker is write-only. Secret values are sealed with libsodium before they leave the process and are never read back, and `hierarchy.repository_configuration_changes` has no value column. The web panel never holds a value after sending it, and production scope is refused.
- Helmet and CORS settings live in `security.config.ts`, which holds no application logic. The OAuth `returnTo` allow-list uses the same exact origins and `ALLOWED_ORIGIN_PATTERNS` as CORS; a pattern matches HTTPS origins only, and an invalid pattern is skipped by both.
- Local Quick login needs the development flag, a development process and a loopback request together, and signs in one fixed identity that a request cannot change.
- `SESSION_SECRET` (with a minimum length) and the GitHub OAuth credentials are required in every environment, so a misconfigured process fails at startup. A secret may come from `X_FILE` only for an explicit list of names, and a file-supplied value wins over any `.env` file.
- There is no default GitHub organization: repositories are created only in `GITHUB_ENFORCED_ORG`, and creation fails, naming the variable, when it is unset.
- A first-login role is seeded once; a later login never rewrites it. A role set in the Admin Console is pinned (`app_role_source = 'manual'`) until reset. Only membership changes in the configured role teams re-derive a role, and a removal is applied as promptly as an addition; the web re-reads the session when a tab regains focus for the same reason.
- GitHub access is granted through one dedicated team per repository, never through organization base permissions or a team shared between repositories. A failed revoke stays `revoking` until GitHub confirms it.
- Writes to a repository on a person's behalf use that person's token, so GitHub records them as the author; there is no installation-token fallback for writes. An installation token used for a repair is narrowed to the permissions the repair needs.
- A provider's error text is logged, not shown: it can hold a URL or a token fragment. Users see which providers failed, and the rate-limit error carries no response body.

### Provisioning

- A new repository's row, CI token and Actions secrets exist before any workflow file is pushed, because the access-gate workflow runs the moment a workflow file lands. Branch protection comes after the last initial commit (ADR-0015).
- Files are committed as blobs, tree, commit, then ref. The ref is created last, so a failure leaves the repository unchanged.
- An existing repository is onboarded on its own default branch. Its own SonarCloud secrets are kept, and a failed onboarding removes only the secrets AlphaCI wrote; the repository is never deleted.
- Provider variables are written before the GitHub secrets, and a refused variable is recorded rather than thrown, so the later steps still run. A target that could not be provisioned is recorded on the same channel as one that was.
- SonarCloud Automatic Analysis is turned off when a SonarCloud project is created, because SonarCloud refuses CI scans while it is on.
- A Vercel automation bypass secret is reused, preferring the one AlphaCI generated, rather than minted again on every reinstall.
- Generated Dockerfiles upgrade the base image's packages at build time: base tags lag security fixes, and the release scan blocks fixable HIGH and CRITICAL findings.

### Generated pipelines

- `dev` has no hosted tier; only the promotion branches get a service, a deploy job and an address.
- Verify runs only when there is both an API suite and a deployment to test. Contract tests, which send malformed payloads, run on `uat` only; production runs the read-only smoke requests.
- A stage that leaves its work out on purpose reports success with `results.skipped.reason` and is read back as not run, never as a pass.
- The chained stages carry no `concurrency` block. The env-guard workflow is emitted once per repository and serializes its runs per ref.
- One coverage threshold applies on every branch; strictness (`fail-on-warning`) is the only per-branch signal.
- gitleaks scans the working tree, not history. A licence that could not be read is reported apart from forbidden licences.
- Reusable workflows receive secrets by name through `secrets:`, never `inherit`, and deployment addresses through `vars` republished as job outputs, because `secrets` is not allowed inside `with:`.

### Concurrency and idempotency

- The outbox relay claims one row at a time under a lease, and the claim commits before any handler runs (ADR-0005).
- A create that two requests can race is `INSERT … ON CONFLICT DO NOTHING` followed by `SELECT`, so both converge on one row; a unique violation from a concurrent start becomes a 409.
- `provider_metadata` is merged in SQL, never read, modified and written whole. On-prem host ports are allocated under a `FOR UPDATE` lock on the machine row, and two machines are always locked in the same order.
- The "keep at least one manager" rule and the attachment limit are checked under a row lock.

### Web

- The site opens in dark mode every time; the light theme lasts for the session.
- `/healthz` does not call the backend, so a backend outage does not mark the web container unhealthy.
- Screenshots served by the API are plain `<img>` elements: `next/image` would fetch them without the session cookie and resample diff evidence.