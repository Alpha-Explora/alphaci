# Directory Update Log

## 2027-01-03

- **Creation**: [Instances overview](operations/instances.md) describes the page that shows whether each instance works, and the setting that turns it on.
- **Update**: [Visual identity](design/visual-identity.md) describes the Admin pages, which now use the shared page frame.
- **Creation**: [GitHub organizations](operations/github-organizations.md) describes the list an admin approves and the setting that turns it on.
- **Update**: [Project requirements](design/project-requirements.md) describes the comments of a story, their three routes and who is told about a new one.

## 2027-01-02

- **Update**: [Project requirements](design/project-requirements.md) describes the images of a story, its three routes, and how Add story asks for the Feature. The [checklist import](runbooks/runbook-qa-checklist-imports.md) runbook describes the dates and CSV files the story import reads.

## 2027-01-01

- **Update**: [On-prem host enrollment and assignment](architecture/web/onprem-hosts.md) says that a platform admin manages the hosts of every team without being a member.
- **Update**: [Mobile builds](operations/mobile-builds.md) describes testing the UAT APK in QA Studio and PO Studio, and when approval waits for it.

## 2026-12-31

- **Update**: [Mobile builds](operations/mobile-builds.md) describes the branch `dev` starts from, app settings for each branch, and the check of lockfiles and security issues.

## 2026-12-30

- **Update**: [Mobile builds](operations/mobile-builds.md) describes choosing an app, and the check of an existing app before setup.
- **Creation**: [Mobile builds](operations/mobile-builds.md) describes the Android builds on the project page, the setup pull request, and the setting that turns them on.

## 2026-12-29

- **Update**: [Workspace member notifications](operations/workspace-member-notifications.md) describes how a page that reconnects says which list it holds.
- **Update**: The [persona workflow](design/persona-workflow.md) describes chosen names, and where the GitHub username still shows.
- **Update**: [Project requirements](design/project-requirements.md) describes creating Features from both Board views, and the details a new story takes.

## 2026-12-28

- **Update**: The [persona workflow](design/persona-workflow.md) and [ADR-0025](architecture/decisions/adr-0025-pipeline-owners.md) describe what AlphaCI records when GitHub's plan does not include branch protection or rulesets.
- **Update**: [Visual identity](design/visual-identity.md) describes the repositories with a health problem in Needs attention.
- **Update**: [Workspace member notifications](operations/workspace-member-notifications.md) describes the admin switch, the five-second check and the pause in hidden tabs.
- **Update**: [Visual identity](design/visual-identity.md) describes the pull request list and the page of one pull request.
- **Update**: The [persona workflow](design/persona-workflow.md) describes the dev lead of a Project: who holds the role, who gives it, and what waits for their approval.

## 2026-12-27

- **Update**: [Visual identity](design/visual-identity.md) describes Home: no cards, icons and Board bars in place of text, and how the page fits the window.
- **Update**: [Project requirements](design/project-requirements.md) section 2.6: the team overview returns `counts.board`, the stories of each Project by Board stage.
- **Update**: 11 routes no screen used are retired, with the reason for each in the route inventory. [Project requirements](design/project-requirements.md), the [persona workflow](design/persona-workflow.md) and the [backlog runbook](runbooks/runbook-backlog-todos-and-versions.md) name the routes that remain.
- **Update**: [Project requirements](design/project-requirements.md) section 2.2 describes the one route that changes any part of a story, and its refusals.
- **Update**: The [persona workflow](design/persona-workflow.md) lists the codes a repository import answers with. The API documentation page lists the fields of every request.
- **Update**: The [persona workflow](design/persona-workflow.md) describes how a repository keeps its name and archived state in step with GitHub, and who renames, archives and restores repositories and Projects.
- **Update**: [Visual identity](design/visual-identity.md) describes the Create repository wizard and the form that adds hosting to a repository.
- **Update**: The signed-in Guide has steps for each role and short topics. The product tours and the Guide tab in Settings are removed, so the feature map changes.

## 2026-12-26

- **Update**: The [persona workflow](design/persona-workflow.md) says who may add existing repositories to a Project, and what the `connected` status means. Two routes join the route inventory.
- **Update**: [Visual identity](design/visual-identity.md) describes how Overview shows a service its host has suspended.

## 2026-12-25

- **Update**: [Project requirements](design/project-requirements.md) section 2.2 describes the story import: it adds to Features that exist, skips stories already there, and reads a priority and a due date. The [checklist import](runbooks/runbook-qa-checklist-imports.md) and [import and history](runbooks/runbook-qa-import-and-history.md) runbooks follow it. One route joins the route inventory.
- **Update**: [Project requirements](design/project-requirements.md) section 2.8 describes how a story looks while it is dragged, and [Visual identity](design/visual-identity.md) describes the scrollbars.
- **Update**: [Project requirements](design/project-requirements.md) section 2.9 describes the Audit tab: what it covers, its filters and its export. The [persona workflow](design/persona-workflow.md) says the tab covers the Project.
- **Update**: [Project requirements](design/project-requirements.md) section 2.8 describes the board's Filter and View menus, its rows and folded columns, and what a card shows. [Visual identity](design/visual-identity.md) describes the Project tabs.
- **Update**: The Board replaces the Checklists tab ([project requirements](design/project-requirements.md) section 2.8). The [backlog runbook](runbooks/runbook-backlog-todos-and-versions.md) says the web app no longer shows Team to-dos.
- **Update**: [Project requirements](design/project-requirements.md) section 2.8 describes the board's list view and the story panel.
- **Update**: [Visual identity](design/visual-identity.md) places the repository picker in the strip, beside the Project's name.
- **Update**: [Visual identity](design/visual-identity.md) puts the environments and the Clone box in Overview's first row. The repository, status and version line above the tabs is gone.
- **Addition**: [Project requirements](design/project-requirements.md) describes the Project board (section 2.8): its stages, columns, routes and rules. The [persona workflow](design/persona-workflow.md) says who may move, assign and edit columns, and the [backlog runbook](runbooks/runbook-backlog-todos-and-versions.md) covers its migration. Three routes join the route inventory.
- **Update**: [Project requirements](design/project-requirements.md) section 2.8 describes the story panel: its details, editing in place, its menu, test results and activity.
- **Update**: [Visual identity](design/visual-identity.md) describes the Pipeline tab: commits at the left, the chosen commit with every workflow at the right. Workflow runs carry their workflow file (`workflowPath`).
- **Update**: [Visual identity](design/visual-identity.md) describes the New pull request page: the branch list, the branch row and the two columns.

## 2026-12-24

- **Update**: [Visual identity](design/visual-identity.md) describes the page frame: the team column, the left panel, the strip and the page panel.
- **Addition**: [Visual identity](design/visual-identity.md) records the terracotta palette, the status colours, the contrast rules, the AlphaCI logo and the optional instance label (NEXT_PUBLIC_ALPHACI_INSTANCE_LABEL).

## 2026-12-15

- **Update**: Deployment log pages and stream frames, and the deployment provider list, are read as the API sends them: `log-normalize` is gone, `GET /deployment-providers` has package types (a disabled provider always carries its reason), and the create wizard says to assign an enrolled machine rather than register a host (#128).

## 2026-12-14

- **Update**: The admin console reads project counts, failed CI runs, the subscription and user activity through the owning contexts' ports. The schema gate has no source exception list: a context reads another's tables only through a port, applied migrations keep their exact allowances, and Postgres system catalogs are open to every owner. The provider gate's workflow-DTO exception and the team-setup preflight's one-off hierarchy backfill check are gone (#144).
- **Update**: CI token validation reads the project through `PROJECT_OWNERSHIP`, the owner's internal flag through `ACCESS_DIRECTORY` and the latest subscription through `USER_SUBSCRIPTION_LOOKUP`; CI report ingestion and run grouping read ownership and environments through projects' ports. Pipelines serves per-user failed runs as `USER_PIPELINE_FOOTPRINT` (#144, part 4).
- **Update**: Usage quotas count projects, deployment targets, env keys and workflow PRs through `USER_PROJECT_FOOTPRINT` and `RUNTIME_USAGE_LOOKUP`, and read a user's internal flag through `ACCESS_DIRECTORY`; billing serves the latest subscription to other contexts as `USER_SUBSCRIPTION_LOOKUP` (#144, part 3).
- **Update**: Platform-ops reads actor logins, feedback authors and a notification's delivery project and group through `ACCESS_DIRECTORY` instead of joining identity and hierarchy tables. Group activity and per-user audit reads move into platform-ops as `GROUP_ACTIVITY_LOG` and `USER_ACTIVITY_LOG` (#144, part 2).
- **Update**: Identity-access owns user, role and membership reads through `ACCESS_DIRECTORY` (an `AccessScope` per user), and projects owns project ownership through `PROJECT_OWNERSHIP`. Projects, runtime deployment targets and env vars, and workspace project roles no longer read another context's tables; project sync findings moved into projects. Deployment-target and env-var access now needs an active workspace membership (#144, part 1).
- **Update**: Deployment targets keep Render and Docker settings in provider metadata; the runtime compatibility re-exports are gone (#134).
- **Update**: #128 slice 15: team hierarchy reply types (systems, repositories, assignments, access, configuration, members, activity, directory) moved to @alphaci/api-contracts; member access names people from the access-status row.
- **Update**: Removed the e2e mock's older-backend QA mode and the remaining older-backend fallbacks: PR checks, audit rows, browser-tests status (#128).
- **Update**: Admin reply types (users, detail, platform admins, feedback, access log) moved to @alphaci/api-contracts (#128).
- **Update**: Notification list, stream snapshot and preferences types moved to @alphaci/api-contracts; the list's userId is required (#128).
- **Update**: Commits and Project to-do readers typed from @alphaci/api-contracts; their row-dropping fallbacks are gone (#128).
- **Update**: Team Project folders, move and delete replies typed from @alphaci/api-contracts; the Features rule applies only with QA checklists on (#128).
- **Update**: Share the Code, Pipeline and Pull requests reply types between the API and the web through the package (#128).
- **Update**: Read a Project's folder (its repositories and QA access) as the API sends it; the folder type moves into the shared package (#128).
- **Update**: Read QA screenshots, the Playwright dispatch reply and Playwright live progress as the API sends them; their types move into the shared package (#128).
- **Update**: Read the QA run, its automation and the Project report as the API sends them; the API fills a stored sign-off report with today's run fields (#128).
- **Update**: Typed the QA requirements, My items, team overview and run item wires from @alphaci/api-contracts (#128, slice 5).
- **Update**: Moved the QA iteration and promotion wire types into @alphaci/api-contracts with the fields the API always sends as required, and deleted the web's older-backend readers for them (#128).
- **Update**: Web reads capabilities and the team QA overview as the API sends them: no optional capability flags, no supports probe, no older-server Home modes (#128, slice 3).
- **Update**: Deployment logs drop the pre-append log stream and the reason-text 429 sniffing; the REST read reports rateLimited and retryAfterMs in the shared contract (#128, slice 2).
- **Update**: QA view models read a 404 as a Project that is gone or no longer reachable, and show an error to retry instead of hiding the card (#128, slice 1).
- **Update**: #129: integration specs for run filing and the status fold now seed a real project row, so they pass on Postgres as well as PGlite.
- **Update**: `20261212020000_fold_retired_run_statuses.sql` turns stored run item and event `returned_to_dev` into `failed` and `in_progress` into `pending`, and narrows the status, severity and verifier checks to `pending`, `passed`, `failed` and `blocked`. The API and web run item types, verification counts and report summaries drop both values (ADR-0014 amendment 19). The home "Returned by QA" count now counts `failed`.

## 2026-12-12

- **Update**: The repository-scope QA run API is gone: `/projects/:id/qa-runs` and every route under it, `qa-my-items`, `qa-returned-items`, `QA_RUN_LEGACY_READONLY` and the promotion status's `checklists`. At startup the API files each repository's older runs under its Project's Iteration 1, and the Project's `qa-history` lists them (ADR-0014 amendment 18, `docs/design/project-requirements.md`).
- **Update**: Team QA checklists that belong to no Project are archived by `20261212010000_archive_unassigned_checklists.sql`, which also adds `qa_checklists_live_owner_chk` (a live checklist needs a Project) and drops `projects.qa_checklist_projects`. The create, edit, item-replace, archive and share routes are gone; `/checklists` shows older checklists read-only, and the team overview has no `unassigned` list.
- **Update**: Retired legacy on-prem host registration and hand-made on-prem targets (#143). Existing token hosts keep working and are listed on the Hosts page.
- **Update**: A Project name is unique per team and `hierarchy.delivery_projects` holds the rule: a partial unique index on (group_id, lower(btrim(name))) for live Projects. Every provisioning path names its Project or joins one: the link takes `projectName` (always locked and checked) instead of `chainName` plus `enforceUniqueChainName`, the repository-name fallback for multi-repository and multi-service Projects is gone, and a team create or setup without `projectName` or `deliveryProjectId` answers 400 `PROJECT_NAME_REQUIRED` before any GitHub call. `POST /groups/{groupId}/systems`, `createBareRepository`, `createHierarchyManagedProject` and `assertCanCreateInGroup` are removed. `20261212000000_unique_project_names.sql` renames later duplicates to "Name (2)" and so on into `hierarchy.delivery_project_renames`; `ProjectRenameAuditRelay` publishes each as an audit event when the API starts, since the migration may not write the audit schema.
- **Update**: New NestJS scaffolds (standalone, one repository per service, and the multi-service backend) ship a Bruno collection in `tests/api` whose smoke request checks `/health` returns `status: ok` and the service's own name; the health controller now reports `service`. The Bruno builders moved from the .NET scaffold to `scaffolds/api-test-starter.ts`. Provisioning passes `hasApiTestCollection` for the backends it scaffolds, and the NestJS toolchain declares the API suite only then, so repositories without a collection do not get a failing job. The verify stage adds the Schemathesis contract scan only for a toolchain that publishes an OpenAPI path (.NET today).

## 2026-12-11

- **Update**: Repository shapes and project types have one id each end to end (the catalog's repository-shape and stack keys); a migration rewrites stored `monorepo`/`multi-repo` and legacy project type ids, and a template's kind comes from the catalog or a typed stack table instead of a name comparison (#136, part).
- **Update**: CI run stages come from the `stage` the workflow generator stores with each workflow file, not from the workflow display name; `ProjectCiRunStage` is the generator's `WorkflowStage` plus `unknown` (#137).
- **Update**: Environment variable aliases are gone: DATABASE_URL, DATABASE_CA_CERT, GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY and NEXT_PUBLIC_API_BASE_URL are the only names read, and the API config slice is `database: { url, caCert }` (#131).
- **Update**: HIERARCHY_GITHUB_SYNC_MODE has no default: the API refuses to start without live or stub, doctor reports it, and in stub mode the repository Access tab shows assignments as not granted (#140).
- **Update**: Settled the "for now" switches (#141): the Requirements tab shows System requirements again (SHOWN_REQUIREMENT_KINDS is gone), and the hidden team Activity sidebar entry and Home Activity rail are deleted, with the Home fetch that only fed the rail; the landing roster keeps its letter chips as the design.
- **Update**: Made the optional seams required (#139): GithubService and its collaborators take a non-null config and installations repository, DeploymentHistoryQuery.listEnvironments is required, the previews service drops its commit-message guard, and the unused composition subject is gone, so one singleton CapabilityResolverService answers both resolver tokens.
- **Update**: Removed the getLogs compatibility wrappers from the Render and Vercel clients and the runtime provider port; queryLogs is the only log read (#135).
- **Update**: Renamed the refusal codes HOSTING_LEAD_ONLY and ENV_VARS_LEAD_ONLY to HOSTING_ROLE_FORBIDDEN and ENV_VARS_ROLE_FORBIDDEN in the API and web, renamed the matching web notes, and renamed recordProjectEvent to recordBestEffort (#132).
- **Update**: The web runs list always reads `/ci/runs`: the local mock fixture and `NEXT_PUBLIC_USE_MOCK` are gone, from `.env.example`, the Dockerfile and the test configs too.
- **Update**: `@alphaci/api-contracts` declares the remaining web wire types: the session and pending account, capabilities (generic over the catalog's keys and editions), the catalog, creation-time provisioning, deployment targets and their actions, deployment logs, the GitHub App, on-prem configuration, projects (list, create, set-up, disconnect, overview, sync, audit, commits), provider connections, repositories and workflows. The API re-exports them where it owned the shape, its controllers return them, and its request DTOs `implements` the package request types. `apps/web/src/shared/api/contracts.ts` keeps only web-only types and the requests it narrows with `Omit` (a provider it offers, its project options).
- **Update**: `POST /github/repos` without a GitHub token answers 400 `GITHUB_TOKEN_MISSING` instead of a 200 with `{ error }`.
- **Update**: The API's largest classes are split by concern, with no change in behaviour. `GithubProjectPort` extends seven role ports (repositories, access, branches, pull requests, Actions, governance, activity), and its consumers depend on the roles they call. `GithubService` delegates to an App-token class and clients for the organization, repositories, branches, pull requests, Actions configuration and workflow runs. `staged-workflow.builder.ts` assembles the bundle from `workflows/staged-workflow/` (constants, context, shared jobs, the reporting job, the stage, verify, env-guard and environment workflows). `DeploymentTargetsService` delegates to support, reads, provisioning, operations, actions and logs collaborators.
- **Update**: ADR-0026: code carries no prose comments. `npm run check:comments` (CI) and ESLint's `alphaci/no-comments` hold every file to `scripts/comments/comments.baseline.json`, which only goes down; `/delete-comment` (`.claude/skills/delete-comment`) sweeps a slice. `packages/`, the root scripts and `knip.ts` are swept: their decisions are in ADR-0026's register and their shortcuts are issues #116 to #126.
- **Update**: Every prose comment in `apps/` is gone (about 36,000 lines) and `scripts/comments/comments.baseline.json` is empty, so a new comment anywhere fails CI. The decisions they held are in ADR-0026's register (security and access, provisioning, generated pipelines, concurrency, web) and ADR-0014; the shortcuts they excused are issues #128 to #145. The 14 empty `catch` blocks left behind now name their fallback, log, or assert the failure. `apps/web/CLAUDE.md` carries the stylelint override reasons that lived in `stylelint.config.mjs`.

## 2026-12-10

- **Update**: The web's `apps/web/CLAUDE.md` records that each feature's I/O has a public entry, `data/index.ts`, and that a feature's `index.ts` re-exports its `data/` modules as types only, so `views-must-not-fetch` catches a view that fetches through another feature's barrel.
- **Update**: The API's `ProjectsService` facade is gone; callers inject the Projects application services directly, and the repository-deleted cleanup is `RepositoryDeletedListener`. `tests/architecture/optional-dependencies.spec.ts` boots the app and fails when an `@Optional()` dependency is always bound, so `@Optional()` is left only on tokens no module provides.
- **Update**: Web view-models guard async results with `useLatestRequestSequence()` instead of hand-counted `useRef(0)` counters, and `apps/web/CLAUDE.md` says so; an ESLint `no-restricted-syntax` rule rejects a new counter.
- **Update**: `@alphaci/api-contracts` declares the usage and workspace responses (`usage.ts`, `workspaces.ts`). The API and web drop their copies (the web had two, one still allowing the removed `personal` kind); the web's client-only empty list is `WorkspaceList`. `account-contracts.e2e-spec.ts` checks `GET /usage/me`, `GET /workspaces/me` and `GET /workspaces/{workspaceId}/members` against Zod schemas, and the three routes leave the route-contracts baseline.
- **Update**: The API checks JSON where it enters with Zod, now a runtime dependency: `#kernel/text/json` (`parseJson`, `jsonColumn`) reads the json columns of sync findings, audit and group activity metadata, workflow settings and update requests, dashboard snapshots and GitHub access sync, plus `SUBSCRIPTION_MOCK_MAP_JSON`, a repository's `package.json`, GitHub's 422 body and the on-prem installer release metadata. Coded refusals use the `#kernel/http/coded-errors` factories instead of hand-built envelopes, repositories pass `DatabaseService` as a `SqlExecutor` without a cast, and adding a member to several Projects reads them in one query.

## 2026-11-20

- **Update**: QA and team to-dos require active Project membership for Developers and QA Team members. A Developer with QA release access can pass stories marked Done by someone else.
- **Update**: Project views use the viewer’s QA access to show navigation and request QA data.
- **Update**: Concurrent duplicate submissions return conflicts for Feature stories, identical open to-dos from one creator, and team names belonging to one owner.
- **Update**: CI reporting scopes reads and writes to the original Project record. Host rollbacks without a recorded healthy release appear as failed deployments.
- **Update**: GitHub repository names and feedback text are validated before submission. Repository creation reports missing group access and destination organization configuration.
- **Update**: Ending a host assignment without replacement fails its in-flight deployments. The upgrade reconciles existing in-flight host deployments with no active assignment.
- **Update**: Membership retries avoid duplicate events. Provider connections require catalog support, and upstream connection failures return a coded 502.
- **Update**: An unreadable UAT head no longer hides the latest open QA run while other readable heads match its snapshot.
- **Update**: Product Owner rejection reopens the run, supersedes sign-off, and updates the item in one transaction.
- **Update**: Ready for QA notifications use the workspace when a Project has no repository. Catalog category counts combine case variants, and repository name edits produce an activity event.
- **Update**: The API validates typed JSON request bodies. CI access validation defaults an omitted stage to `access`. QA spreadsheet previews preserve delimited values as text, and requirement descriptions are limited to 4,000 characters.
- **Update**: Open Project QA runs protect their source items from deletion. Project drift scans preserve ignored findings. The persona matrix reflects the existing gated production merge permissions.
- **Update**: Disconnect uses project visibility and the lead or admin persona rule, and publishes a workspace audit event.
- **Update**: The deployment runbook records the host assignment prerequisite. The frontend architecture records the Project folders and CI reports used by the Group and Pipeline tabs.
- **Update**: The deployment runbook documents source branch validation and legacy branch repair. The API architecture records Pro quota limits when subscription gating is disabled.
- **Update**: Archived Projects can be reopened under the existing team name rule. The Pipeline tab provides controls for Runs and Configuration.

- **Update**: Team roles come only from the app role. `PATCH /groups/{groupId}/members/{memberId}` is retired and `POST /groups/{groupId}/members` no longer takes `role`; the last-manager guard (`GROUP_LAST_OWNER`) counts active, non-archived members whose app role is lead or admin, the same rule the permission checks use. Lead transfer moves only the team's owner and requires a lead or admin (`GROUP_MANAGER_NOT_LEAD`). Adding a lead or admin with Projects picked adds them to the team and skips the Project join.
- **Update**: `identity.platform_admins` holds only `super_admin`; the Admin tier is `app_role = 'admin'`. Migration `20261120000000_platform_admin_super_only.sql` turns each bare `admin` row into a pinned (`manual`) Admin app role, deletes the row, and narrows the check. `POST /admin/users/{id}/role` accepts only `super_admin`.
- **Update**: The session guard reads the account on every request and refuses an archived one, so deleting an account ends all of its sessions.
- **Update**: The API's Error responses section documents `INVALID_INPUT`: `AllExceptionsFilter` answers Postgres errors caused by a request value with 400 instead of 500.

## 2026-11-13

- **Update**: The enterprise GCE deploy runbook has a "Stop and start the VM" section for the new `enterprise-gce-power.yml` workflow (`status`, `start` with a health check, `stop`), which shares the deploy's concurrency group. `alphaci-deployer` holds the custom role `alphaciVmPower` on the instance, and the external IP is the reserved address `alphaci-enterprise-ip`. While the VM is not running, an automatic deploy skips with a notice and a manual one fails.

## 2026-11-11

- **Update**: `@alphaci/api-contracts` declares the QA release-tracker responses (`project-todos.ts`, `qa-history.ts`, `semantic-coverage.ts`, `qa-imports.ts`, `special-access.ts`); the API and web use them, and `qa-tracker-contracts.e2e-spec.ts` checks seven routes against Zod schemas. The route-contracts baseline keeps the to-do delete (204), the history export (a file), and the schedule and test-case import routes, which answer the requirement shapes that have no contract yet.
- **Creation**: ADR-0025 records pipeline owners: a per-organization `alphaci-pipeline-owners` team of ALPHACI admins owns `.github/workflows` through CODEOWNERS, and the "ALPHACI pipeline owners" ruleset on dev, uat and main requires its review, bypassable only by the ALPHACI GitHub App. Provisioning and the branch-protection retrofit apply it; no migration.

## 2026-11-10

- **Creation**: `docs/plans/2026-11-10-qa-release-tracker-port.md` plans the QA release-tracker port in phases, starting with reconciling the hosted migration ledger.
- **Creation**: Five runbooks for the QA release-tracker work: QA imports and progress history, checklist imports, backlog deadlines with team to-dos and release versions, semantic coverage, and special access. The runbook index lists them.
- **Update**: Eleven routes join the route inventory (team to-dos, QA history and export, import preview, test-case import, story schedule, semantic coverage, special access) and the route-contracts baseline. Special access rules live in `@alphaci/persona-rules`.
- **Creation**: `@alphaci/api-contracts` declares `Group`, `GroupMember` and `DeliveryProject` and their vocabularies (`groups.ts`, `delivery-projects.ts`). The API's repositories and `GroupsService` use them, the web names them `HierarchyGroup`, `HierarchyGroupMember` and `HierarchyDeliveryProject`, and `hierarchy-contracts.e2e-spec.ts` checks the real responses of twelve routes against Zod schemas (`tests/e2e/support/contracts/`). `tests/architecture/route-contracts.spec.ts` ratchets the rest: every route in the inventory declares a contract or is listed in `route-contracts.baseline.txt` (263 at the start). The update, archive, reopen and transfer responses of a group now carry the caller's `role`, as `Group` requires; `archived_by` is cast to uuid so archiving and reopening a group no longer fail.
- **Update**: The API architecture doc has an Error responses section: the response envelope and forwarded extras, the `src/kernel/http/coded-errors.ts` factories, and the ratchet `tests/architecture/coded-errors.spec.ts` with its baseline. The hierarchy application layer throws only coded errors (`GROUP_NOT_FOUND`, `MEMBER_NOT_FOUND`, `GITHUB_SYNC_DISABLED`, `GROUP_LAST_OWNER` and others).
- **Creation**: `@alphaci/persona-rules` (`packages/persona-rules`) holds the role rules the API enforces and the web app mirrored: Project and repository creation, hosting and environment variables, requirements, pull-request routes, and the pipeline branch names. `kernel/rules/persona-access.rules.ts`, `kernel/config/pipeline-branches.ts` and the web `shared/api/pipeline-branches.ts` plus the five web role-rule files now derive from it. One behavior change: the API refuses a Developer's pull request with an empty head, as the web already did. The context-contracts concept and the web guide name the package.
- **Update**: `AllExceptionsFilter` forwards the extra fields of an exception thrown with an object body (`code`, `people`, `limitCode`, `deliveryProjectId` and so on) beside `statusCode`, `message`, `error`, `correlationId`, `timestamp` and `path`; the envelope fields win over a same-named extra. Before, only `message` and `error` reached the wire, so every `code` the web app switches on was dropped.
- **Update**: An environment's Vercel deploy job maps `VERCEL_<SLOT>_<ENVIRONMENT>_TOKEN`, `_ORG_ID` and `_PROJECT_ID` onto the names `vercel-deploy.yml` requires instead of inheriting the repository's secrets, and the installer writes those names. The names come from one function, `vercelCiSecretNames`. Legacy branch targets keep the slot-only names. The environments concept documents it.
- **Update**: `POST /repositories/:id/move` follows Project membership for a repository ALPHACI created. A move that would remove GitHub Write from people outside the destination Project (neither the creator nor a Developer member of it) answers `409 MOVE_REVOKES_ACCESS` naming them; the body's optional `confirmAccessChange: true` agrees, and the move and the revokes commit together. The destination's Developers get Write afterwards. Attached repositories and moves while `HIERARCHY_GITHUB_SYNC_MODE=stub` are unchanged.
- **Update**: A managed Render service in an environment is released through AlphaCI: its deploy job calls `release.yml` with the environment and target IDs, and `POST /ci/releases` accepts optional `environmentId`, `environmentName` and `targetId`, releasing exactly that target (404 when it is not the project's, 400 when it is another slot or environment). A release with a target takes any branch name; one without keeps the pipeline branches. A customer-owned Render service still uses `render-deploy.yml`.

## 2026-11-08

- **Creation**: ADR-0023 records bound addresses: ingress mode `bound` serves an on-prem environment under the customer's hostname, optional listen address and certificate (acme, an uploaded workspace certificate, or internal outside production), like an IIS binding. Migration `20261108010000` adds `onprem_certificates`, the binding report columns, and the unique hostname index.
- **Update**: The release registry documents `bound` ingress, the workspace certificate routes, the machine certificate download, and the `bindings` lists in the heartbeat request and reply. Readiness checks the new migration.
- **Update**: The on-prem host setup runbook has a "Your own address" section (the IIS binding mapped to Hosting, certificate upload and renewal, DNS, the `alphaci-edge` proxy, WSL forwarding of 443 and 80). The install runbook covers bound addresses on the AlphaCI server (`/opt/alphaci/edge-mode`, the `/bindings` mount) and `ALPHACI_BIND_ADDRESS`. The web Hosts concept lists the new mode and the Certificates panel.
- **Update**: The current agent is 0.5.0 in the host setup, install and self-enrolling image runbooks.
- **Update**: Regenerated the API and web architecture maps for the certificate and binding modules.

## 2026-11-07

- **Update**: ADR-0014 amendment 15 and the persona workflow: the first capability option, `projects.qa-checklists` `testCaseAuthors` (`QA_TEST_CASE_AUTHORS`), decides who writes test cases and records their results. `qa-team` (default) keeps them QA-only; `qa-team-and-leads` adds the Product owner. The `alphaexplora-internal` preset sets `qa-team-and-leads`.
- **Deletion**: Removed `plans/2026-11-07-internal-client-and-capability-options.md`. Its three steps are built: the `alphaexplora-internal` client policy, capability options (ADR-0024, the capability contract) and the test case authors option (ADR-0014 amendment 15). Release timing for Enterprise GCE was left as is: it still deploys every green push to `main` (runbook-enterprise-gce-deploy).
- **Creation**: ADR-0024 defines capability options: a setting declared on a capability record in `catalog.source.json`, with closed values and a default equal to current behavior, read at boot into `AppConfig['composition'].options`, served through the `CAPABILITY_OPTIONS` token, and added to the capability's block in `/api/v1/capabilities` while it is enabled. No option is declared yet, so no response changes. The capability contract describes the `options` field. `check-capabilities` requires every option variable in `apps/api/.env.example` with its default, and both documentation checks also reject client-id comparisons against literals.
- **Update**: `alphaexplora-internal` is a declared Enterprise client policy beside `st-peter`, for Alpha Explora's own hosted deployment (Render API, Vercel web). It narrows nothing yet. `apps/api/deploy/env/enterprise-internal.env` holds its non-secret settings and `npm run start:enterprise-internal` runs it locally. The environment reference names the real policy folder, `src/packs/enterprise/clients`.
- **Creation**: Added a dated composition improvement proposal, persona and product feature maps, and first-party industry research under `plans/`; proposed tier changes remain unimplemented. Screenshot galleries stay out of the repository.
- **Update**: ADR-0006 says `normalizeProjectStack` accepts `dotnet` and that `scaffolds/dotnet-scaffold.ts` is the starter for a new standalone .NET repository. It still said the stack was rejected.
- **Update**: Regenerated the architecture maps for the moved repo-shape and runtime-contract modules and the new web request sequence.

## 2026-11-05

- **Update**: Split shared release governance and managed-host delivery into independent, default-on capability controls. Preserved SaaS/EDU/Enterprise access, shared QA and provisioning, persona rules and release safety. Added user/machine gates and preflight denial for explicit host provisioning. Added `alphaci-ctl composition` with local exclusion reasons and explicit authorization/readiness limits. Documented one edition per deployment, upgrade behavior and operator diagnosis; reconciled historical EDU and unmerged SaaS work separately from the built inventory.
- **Update**: Capability authoring rejects unknown, duplicate, and empty edition selections before writes and supports a validated `--dry-run`. The source now validates descriptive feature entries and their repository references. API architecture-map generation writes and checks the built feature inventory, with membership inherited from the owning capability and deployment or web-only behavior identified separately. Reconciled QA, provisioning, notification, and Hosts metadata; regenerated registry, catalog provenance, matrices and pack profiles without changing runtime composition.
- **Update**: Clarified edition, build, deployment, client-policy, persona, and internal-organization controls in the capability and pack contracts. Recorded broad QA and provisioning capability mappings, the missing Hosts metadata, the public-site maturity mismatch, and the absence of a tenant-backed composition source. Corrected the executive report's public-site claim.
- **Creation**: Added the feature assignment runbook for new capabilities, membership changes, persona enforcement, generated artifacts, and verification. Recorded the current invalid-edition validation limit.
- **Creation**: `runbooks/runbook-enterprise-gce-deploy.md` describes the `Deploy enterprise (GCE)` workflow. A green CI run on `main` builds both images, pushes them to GHCR, and rolls `api` and `web` on `alphaci-enterprise-01` through IAP. Each deploy also renders `alphaci.env` and the secret files from the `enterprise-gce` GitHub environment through `deploy/enterprise-gce/alphaci.env.template` and `secret-files`. A gate stops the deploy when migrations changed. `release.yml` can now be called with `push` and `ref` inputs.

## 2026-11-02

- **Update**: The local verification runbook describes `npm run test:integration`, which runs the API integration specs against the disposable PostgreSQL fixture locally and in CI.
- **Deletion**: Removed `plans/2026-11-01-monorepo-improvements.md`. All eight steps landed (#2 to #26). Its lasting decisions are in the root `README.md` (TypeScript 6 and 7, Oxlint before ESLint), `.github/workflows/ci.yml` and `.github/dependabot.yml`; moving the remaining web wire types into `@alphaci/api-contracts` follows `packages/api-contracts/README.md`.
- **Creation**: ADR-0022 supersedes ADR-0021: the API's `check:capability-package` is the only integrity check on the catalog package, and the web app keeps no copies of it (no snapshot, expected provenance record, or generated surface registry). The capability contract, constitution, capabilities index, local verification and self-hosted web image runbooks, executive report, and ADR-0010, ADR-0017 to ADR-0020 no longer mention the web snapshot or expected provenance record. The package provenance names `github.com/Alpha-Explora/alphaci` and `apps/api/src/kernel/composition/catalog.source.json`.
- **Update**: Merged the API and web bundles into this one. Each concept the two bundles both had (index, constitution, executive report, capability contract, pack contract and template, packs, local verification runbook, indexes, and this log) is one document that covers both apps. API-only architecture and generated maps are under `architecture/api/`, web-only ones under `architecture/web/`. The web ADRs are ADR-0016 to ADR-0021, and the log entries that named them use those numbers. The web surface matrix is `capabilities/surface-matrix.generated.md`, and the self-hosted web image runbook is `runbook-selfhost-web-image.md`. The egress-only design moved to `specs/`. Frontmatter sources are repository-relative. The web map generator writes the pack profiles with the API facts each profile carried. ADR-0010, ADR-0018 to ADR-0021 and the web image runbook describe the `@alphaci/capability-catalog` workspace package instead of a vendored copy. The root `npm run check:documentation` validates the bundle and the generated maps, and fails when an app or package has its own `docs/` folder.
- **Update**: The self-hosted install runbook and the workspace member notifications procedure say the appliance turns on `WORKSPACES_ENABLED` and `NOTIFICATIONS_ENABLED` by default, and that an install from before needs both lines added on upgrade.

- **Update**: `current-architecture.md` says the workspace list and the notification feed start only once `/capabilities` reports them enabled.

## 2026-10-20

- **Update**: An unset `ONPREM_INSTALLER_VERSION` now means the agent this backend ships (`deploy/onprem/agent/release-manifest.json`, 0.4.3), not 0.2.0. Updated the on-prem host setup runbook and both env examples. Regenerated the architecture maps for the new runtime file.

- **Deletion**: Removed the dated plans, specs and review report under `docs/superpowers/` (12 files). Each was implemented, superseded or abandoned. Their lasting contracts are in ADR-0007 to ADR-0010, ADR-0012, `capabilities/capability-contract.md`, `architecture/project-environments.md`, `architecture/release-registry.md` and the on-prem host setup runbook. The one design not yet built is kept: `docs/superpowers/specs/2026-10-18-egress-only-self-hosted-alphaci-design.md`.
- **Deletion**: Removed `docs/operations/onprem-local-acceptance.md`, a dated evidence log rather than a procedure. Its lasting points are in the on-prem host setup runbook.
- **Update**: Brought the current-state docs in line with the code. `current-architecture.md` gained the deployment modes, both release signer modes, the self-host migration runner and rollback, and has the current route and provider counts. The constitution, event map and ADR-0005 record the in-process `OutboxRelayWorker` and `NotificationRelayWorker` beside the Render cron. ADR-0008 records that the edition always comes from `ALPHACI_EDITION`. ADR-0012 is accepted for `onprem-compose` and self-managed Compose, and its body no longer claims a Supabase Auth dependency. ADR-0013 lists the Excel report. ADR-0014 gained amendments 13 and 14. `PERSONA_WORKFLOW_SPEC.md` and `design/project-requirements.md` describe the current state only. `capability-contract.md` gained the composition variables and resolution rules.
- **Update**: Rewrote the operator runbooks against the code. The on-prem host setup runbook is reorganised and covers apps-domain addresses, unique host ports (8080–8999 across all machines), the registry pull credential and agent 0.4.3. The self-hosted install runbook gained the `alphaci-ctl` command table, the doctor checks, `registry-token`, `server-host` and an upgrade step that reruns `init`. The migrations, provisioning, outbox, local verification, performance smoke and auth cutover runbooks were corrected. `runbooks/index.md` lists the self-hosted operator path in order. `deploy/selfhost/alphaci.env.example` gained `ONPREM_REGISTRY_TOKEN_FILE`, `ONPREM_REGISTRY_USERNAME`, `ONPREM_INSTALLER_PATH` and `NOTIFICATIONS_ENABLED`.
- **Update**: `scripts/generate-architecture-maps.mjs` describes the outbox relays and context ownership as they are. Regenerated the architecture maps.

- **Update**: On-prem default container ports and health paths come from the scaffolded app's runtime contract (`SCAFFOLD_RUNTIME_CONTRACTS`), with the 3000/4000 and `/` fallback kept for repositories AlphaCI did not scaffold. Recorded in the release registry contract and the on-prem host setup runbook ("Default container ports", including how to fix an existing environment). Route inventory gained `GET .../host-assignment/defaults`; the generated maps were regenerated. See CHANGELOG.

- **Update**: Brought the bundle and `CLAUDE.md` in line with the code. The backend origin setting is `ALLOWED_ORIGINS`, not `CORS_ORIGINS`. The self-host install is not egress-only, because runners call `/api/v1/ci/*`. The self-host runbook matches the backend Caddyfile and compose file, and pins the image by digest. Corrected the coverage floors, stylelint ceiling, feature domains, routes and test baseline. `onprem-hosts.md` says AlphaCI allocates host ports. The executive report lists the current hosting options and QA, PO Studio, promotion and rollback.
- **Deletion**: Removed the completed MVVM alignment plan (`docs/superpowers/plans/2026-08-25-next-feature-mvvm-alignment.md`). Its lasting rules are in ADR-0001.
- **Update**: The feature map generator lists the `hosts` and `public-site` domains and no longer repeats a source. Regenerated the architecture maps.

- **Update**: On-prem host assignments in the create wizard and in Hosting pre-fill each slot's container port and health path from the backend (catalog `serviceRuntime`, `GET .../host-assignment/defaults`) instead of frontend constants. See CHANGELOG.

## 2026-10-19

- **Update**: Generated workflow files land in one commit per branch, and the React scaffold no longer adds its own container publish workflow. See CHANGELOG.
- **Update**: Generated pipelines name images after the repository, and every lockfile-less install the generator emits resolves as of one day ago (`--before`). The React Dockerfile installs without a lockfile. See CHANGELOG.
- **Update**: Recorded ADR-0014 amendment 11: Verification and test case results are Pending, Passed or Failed, and Failed returns the story to development. Updated the persona matrix and section 7.2 of `docs/design/project-requirements.md`.

- **Update**: Two-repository (`multi-repo`) projects accept an `environments` list at creation. Each repository gets the environment pipeline of a single-repository project for its own slot, and host assignment runs for both rows with each row's part of the config. A project with both services in one repository still rejects the list. Recorded in `docs/architecture/project-environments.md`.
- **Update**: Recorded on-prem service links in the release registry contract and the host setup runbook. The backend and frontend environments of a two-repository project on one machine share a Docker network and get `API_URL`, `FRONTEND_URL` and `CORS_ORIGINS` through an unsigned `assignment.link` derived on each read and sent only to agents that reported 0.4.0 or newer. Agent 0.4.0 applies it; readiness reports it as `service-link`. Generated architecture maps gained the new runtime files.
- **Update**: Recorded QA test cases under a User story as ADR-0014 amendment 10 and section 7 of `docs/design/project-requirements.md`: categories and test cases written by QA and admins, a per-run copy with QA's result, the strict pass and APPROVED rules, and the open-run sync. Route inventory gained seven routes; the generated maps were regenerated.

- **Update**: Added the self-hosted install runbook section "Switching an existing host to the install's signing key": when a host needs it, how to replace its credential, the manual `trust.json` entry, and how to verify the switch. The on-prem host setup runbook now links to it and states that `enroll.sh --replace` handles an address change.
- **Update**: Added the optional on-prem block to `deploy/selfhost/alphaci.env.example` and the on-prem checks to `alphaci-ctl doctor`, which run only while `ONPREM_RELEASES_ENABLED=true`.
- **Update**: Documented backend release signing (`ALPHACI_RELEASE_SIGNER=file`) in the release registry contract. The runner signing default is unchanged.

- **Update**: The QA screenshot content route has its own throttle (300 requests a minute per client address, the route-level override of the 60 a minute default) and answers `ETag` and `If-None-Match` with `304`. Orphaned bytes in `projects.qa_attachment_objects` are swept on a 15-minute timer when `STORAGE_DRIVER=postgres`: unreferenced objects older than one hour, 500 per batch, one replica at a time through a transaction advisory lock. Migration `20261019020000` adds the `created_at` index the sweep reads.

- **Update**: Recorded the Supabase-free runtime (self-hosted phase 1, WP-A). Database health is a `SELECT 1` on the app pool; the Supabase client is an optional storage dependency; `ALPHACI_DEPLOYMENT_MODE` and `STORAGE_DRIVER` choose the deployment rules and where QA screenshot bytes live; the postgres driver serves bytes through HMAC-signed links at `GET /api/v1/qa-attachments/content`. Route inventory and the capability route baseline gained that one route.

- **Update**: The Inbox and navigation now share recipient-scoped live notification snapshots. Workspace member alerts include Open workspace links and refresh the picker; periodic fetches recover when streams are unavailable.

- **Creation**: Added the self-hosted frontend image runbook (`runbook-selfhost.md`), covering the fixed build arguments, the same-origin reverse-proxy contract and the `/healthz` liveness route. The Dockerfile gained a `HEALTHCHECK`, and the generated architecture counts include the new route.

## 2026-10-15

- **Creation**: Recorded local on-prem acceptance, targeted remote schema verification, temporary tunnel/installer checks, the read-only eatta workflow preview, real Docker two-project rollback evidence, and the remaining GitHub permissions and Windows runtime checks in `docs/operations/onprem-local-acceptance.md`.

- **Creation**: Added Runtime-owned workspace machine enrollment, heartbeat, explicit credential replacement/revocation, serialized environment assignment and port reservations, and workspace offboarding cleanup. Added a versioned local installer, resumable Windows setup, isolated assignment workers, Hosts and Hosting contracts, and project-creation assignment failure results. The release registry contract and host runbook distinguish tested code from host/runner/ingress acceptance.

- **Update**: Added read-only on-prem readiness checks, public-runner API URL preflight, and environment/target preservation during workflow regeneration. The shared target summary includes its environment association.

- **Update**: Runtime provider packs now contribute local deployment history sources. On-prem Hosting and previews read target-scoped release registry history without requiring a cloud provider client; empty and unavailable results remain distinct.

- **Update**: Documented unsigned on-prem signing-failure cleanup, serialization against late signing, one active host token per environment, replacement and migration revocation rules, and restored-release health checks in the release registry contract and host setup runbook. Generated architecture maps retain the same routes and ownership; the documentation gate verifies their current output.

- **Creation**: Added the workspace Hosts route and lean MVVM feature, checksum-verifying installer instructions, explicit Hosting assignments, readiness reasons, and optional project setup selections. Added the on-prem Hosts contract and preserved existing normal sign-in and promotion rules.

## 2026-10-14

- **Creation**: Added the on-prem host setup runbook. It takes a fresh Windows PC (WSL Ubuntu) or Ubuntu machine to a verified production host: Docker Engine, the release agent and its pinned signing key, the backend settings and migrations that enable on-prem releases, a project whose production environment is on-prem, host registration, Windows startup and port forwarding, and the first promoted release. It also covers adding hosts and projects, troubleshooting, and removing a host.

## 2026-10-02

- **Creation**: Recorded GitHub activity ingest and pull-request-only branches (ADR-0015). `dev` is no longer left unprotected: every pipeline branch requires a pull request (zero approvals), the rule merges into existing protection, provisioning applies it last and best effort, and admins retrofit existing repositories. Repository GitHub activity is polled from the Events API into the Audit trail (migration `20261002020000_audit_github_activity.sql`), because webhooks do not reach the backend.

## 2026-10-01

- **Creation**: Recorded Project requirements (ADR-0014). Requirements move from the workspace-and-repository checklist model to the Project: a Product owner defines Features with User stories and System requirements, developers report Progress, QA verifies once per Project against the `uat` head of every repository, and the merge-to-main gate is per Project with strict staleness. The migration is additive and idempotent and is applied before the backend deploys; `PROJECT_LINK_PORT` gained the reverse Project lookup and a `DELIVERY_PROJECT_DATA_CLEANUP` port removes a deleted Project's requirements, so the schema-ownership gate gains only the one-time backfill pairs.

## 2026-09-15

- **Update**: Added deterministic provenance to the generated `@alphaci/capability-catalog` package. `provenance.json` binds the backend source digest and package identity to a canonical generated-file digest, and the package checker now rejects stale or tampered output.
- **Creation**: Made `catalog.source.json` the authoring source for composition (ADR-0010). One record now carries the capability, its pack membership, and its frontend surface, and the registry, manifests, pack rows, maps, and ledger entry are derived by `npm run capability:new`. The generated files stay checked in because the literal key union is what makes an unknown capability a compile error. Source validation rejects a dependency that is absent from a pack its dependant belongs to, which previously resolved to a capability that silently did not work.
- **Creation**: Added the capability ledger. The generated matrix says what the catalog contains; the ledger says when each key, maturity, dependency edge, configuration flag, or edition membership changed and under which record. The gate compares a composition hash rather than a Git diff, so an edit without an entry fails from the working tree alone, and the summary stays hand-written because a record derived from history can say what changed but not why. Description and wording edits do not move the hash and need no entry.
- **Creation**: Recorded client capability policies (ADR-0009). A client is not an edition; it is a deny-only policy that narrows one edition manifest for one deployment, so the Enterprise manifest becomes the union of what any Enterprise client may run and each client removes the remainder. Allowing a policy to enable a capability was rejected because the build profile would stop being a ceiling the compiled-artifact scan can describe.
- **Update**: Added the client policy port with a declared in-repository source and a deployment-supplied JSON source, selected by `ALPHACI_CLIENT` and `ALPHACI_CLIENT_CONFIG`. Selection fails closed on an unknown client, an unreadable or malformed document, an unknown field, an unknown capability key, a key outside the edition, or a policy declaring a different edition. A store-backed source can replace either without touching the resolver, the guard, or a controller.
- **Update**: Documented the composition variables in the environment reference and added `deploy/env` combinations for hosted SaaS, hosted EDU, Enterprise, and Enterprise dedicated to one client.
- **Update**: Narrowed the edition-branch rule in the documentation gate to comparisons against an edition literal in either operand order. Comparing two edition values remains allowed so a policy written for another edition can be rejected at boot; the rule still forbids the product branch it was written for.
- **Creation**: Promoted the real Enterprise client-policy composition path to the limited `runtime.client-composition` capability. The parser, registry, and source factory now live under `src/packs/enterprise` behind a profile-keyed loader; hosted output excludes the pack source and the frontend consumes the backend-owned API/configuration and artifact-symbol contract.

* **Creation**: Added the real Enterprise client-composition settings surface. It is gated by the backend-owned `runtime.client-composition` capability and `clientComposition.enabled` projection, while hosted/EDU profile stubs and artifact scans fail closed on the exported `EnterpriseClientCompositionSettingsView` symbol.

## 2026-09-11

- **Update**: Kept application services on the deployment-scoped resolver binding so Nest request scope stays at the HTTP boundary, and added a live guard-pipeline test for 404-before-Billing plus preserved Billing 402 behavior. Invalid `ALPHACI_EDITION` now fails closed while an unset value still defaults to Enterprise.
- **Update**: Kept request-scoped capability resolution at the HTTP boundary and added an explicit deployment-scoped resolver for background consumers. Platform outbox handlers therefore register during boot while request guards can still forward tenant subjects through the same composition contract.
- **Update**: Added the generated `@alphaci/capability-catalog` package artifact and parity gate. The frontend's local fixture can consume the public keys, maturity, edition membership, and dependency edges without reading a sibling checkout; package publication remains a separate release operation.
- **Update**: Added typed `hosted` and `enterprise` build profiles, boot-time profile/edition ceiling validation, and fail-closed profile-specific compiled-output exclusion scanning. The hosted profile excludes the Enterprise client-policy implementation root and symbol; `check:composition-profiles` compiles each profile in isolation and validates hosted SaaS, hosted EDU, and Enterprise resolution without writing the normal `dist` directory.
- **Update**: Classified optional provider and live-adapter toggles as explicit non-capability configuration flags. Base capabilities now resolve from their primary `*.enabled` flag, so local snapshot/history behavior remains available when an optional live mode is disabled.
- **Update**: Added the request-scoped composition resolver and static manifest-source seam. `ALPHACI_EDITION` now selects the deployment manifest, defaulting to Enterprise, and `/api/v1/capabilities` projects its resolved deployment set into the existing compatibility fields while exposing `edition` and `capabilityKeys`. The subject resolver path is wired for future tenant narrowing; licensing, persistence, and build profiles remain out of scope.
- **Update**: Moved capability catalog authority into the application kernel, with edition applicability declared by pack manifests. PR 1 adds a behavior-neutral pure resolver; no request endpoint or build artifact changed.
- **Update**: Added the kernel-owned `@RequiresCapability(...)` decorator and
  `CapabilityGuard`. The four runtime environment-provisioning controllers now
  resolve declared capabilities subject-scoped before Billing's subscription
  check, returning a generic 404 when composition is absent. No service-level
  enabled reads, tenant persistence, provider DTO behavior, or build artifact
  status changed.
- **Creation**: Recorded the runtime composition resolution decision (ADR-0007). Capability resolution moves into the kernel and narrows through build profile, edition manifest, deployment configuration and tenant override, with the `requires` closure applied last. Subscription entitlement is deliberately excluded from that chain: it answers whether a caller has bought access, not what the product offers, so it stays owned by Billing and runs after resolution. The composition check runs first so an unentitled caller cannot learn that an out-of-pack capability exists.
- **Creation**: Recorded the build profile and artifact exclusion decision (ADR-0008). A profile is a declared set of packs compiled into one artifact, which is what lets a hosted deployment carry SaaS and EDU and resolve the edition per tenant while an Enterprise artifact carries neither. Exclusion is derived from composition data and applied by build configuration, never by an edition comparison in source.
- **Update**: Linked ADR-0002 and ADR-0003 forward to the two new records rather than rewriting them. Both remain accurate accounts of what was decided at the time; ADR-0003 had already required any runtime pack-selection feature to be a separate decision, and ADR-0007 is that decision.
- **Update**: Moved the SaaS-to-Enterprise review out of `docs/architecture/`. It is a dated report naming local checkout paths, so it failed the bundle gate that canonical current-state documentation must pass, and it blocked every other documentation check.
- **Update**: Made the documentation bundle gate skip the `superpowers` directory, matching the frontend, so dated specs and plans stop being validated as canonical current-state documents.

- **Update**: Stopped the pipeline reporting a stage that never ran as a success. The stage conclusion was derived from `needs.*.result` by testing for `failure` and then `cancelled`, and `skipped` is neither, so a stage whose jobs all skipped fell through to the final `else`. Every `package` report the platform had ever stored — 24 of 24 — said `success` with an empty payload, while the quality stage gating it had never once passed, so not one of those successes described a build that happened. The stage now reports nothing when its work did not run. Where an earlier stage failed, that resolves on read as `blocked` against the stage that stopped it; where the gate passed and only the branch scope skipped the work, it reads as `pending`, which is imprecise but not the false success it replaces.
- **Update**: Made "did this stage run" read the stage's own work rather than any job in `needs`. `validate-access` is in every stage's `needs`, so a signal spanning all of them went true as soon as the gate passed — which also graded a pull request into `dev` a successful package, because `build` is branch-scoped and skips when the head branch is the PR branch. The package stage now reads `build`, and the quality stage reads its toolchain's checks, excluding the gate, the branch-policy job and the secret-gated Sonar job.
- **Creation**: Added the .NET secret, licence and SBOM quality slots, calling `gitleaks-scan.yml`, `dotnet-license-scan.yml` and `dotnet-sbom.yml`. All three key their strictness off the single `fail-on-warning` branch-policy output rather than inventing a per-gate policy, so a branch is not strict about licences and lax about secrets for reasons nobody remembers.
- **Update**: Gave the .NET scaffold the seam its test libraries need. `NSubstitute` and `NetArchTest.Rules` were declared as package references with nothing exercising them, and the architecture test as first written both failed to compile against a global-namespace `Program` and asserted over an empty type set, which NetArchTest reports as a pass. The scaffold now ships an `IServiceStatus` domain seam, a substituted-dependency test, and an architecture test guarded against a vacuous match.

* **Update**: Added the backend package's deterministic provenance artifact to the frontend vendor fixture, checked it against `docs/capabilities/catalog.provenance.json`, and made package drift checks recompute the canonical artifact digest without requiring a sibling checkout.
* **Creation**: Recorded ADR-0006. The frontend treats the backend-generated provenance as the package integrity boundary; the expected release record and documentation snapshot remain verification inputs rather than catalog owners.
* **Update**: Re-vendored `@alphaci/capability-catalog@0.2.0` with backend-owned capability surfaces, regenerated the catalog snapshot and surface view, and added package/snapshot/generated-file drift checks.
* **Creation**: Recorded ADR-0005. The frontend profile resolver consumes surface data from the versioned package; `docs/capabilities/surface-registry.ts` remains only as a generated OKF documentation view.

* **Update**: Updated the local `@alphaci/capability-catalog` fixture to the release package shape and added a package metadata/version gate; CommonJS build helpers are explicitly lint-scoped.
* **Update**: Kept catalog snapshot synchronization as a documentation helper; active frontend checks consume the local versioned package fixture.
* **Update**: Replaced sibling-checkout catalog consumption with the versioned `@alphaci/capability-catalog` contract. The local vendor directory is a release fixture for profile resolution and build exclusion checks; no package publication occurs in this local implementation.
* **Creation**: Recorded the build profile exclusion decision (ADR-0004). This frontend stays one codebase with one route tree and begins producing more than one artifact, each excluding feature source for packs outside its profile. Exclusion is derived from package-owned capability surfaces, so no route tree is duplicated. The capability catalog becomes a published versioned dependency, because a sibling checkout cannot be verified by continuous integration.
* **Update**: Made ADR-0003's rejected alternative precise. It rejected pack-specific route trees and edition folders, which reads as a ban on build-time exclusion; the intent was to reject duplication, so the bullet now separates duplicated screens from removing a pack's source from an artifact.

## 2026-09-08

- **Update**: Gave frontend project types a default hosting target. A backend created without touching the wizard's hosting step got Render automatically; a frontend got nothing, so its pipeline built, tested and deployed nowhere. `vercel` was already named the default frontend provider but nothing read it.
- **Update**: Made the provisioning defaults port resolve by role rather than assuming backend, so both defaults come from one call and a provider that declares none returns undefined instead of throwing.

- **Creation**: Added `ToolchainFragment` and `ToolchainFragmentRegistry` in `kernel/ports`, mirroring the deployment provider contract, so the quality stage's stack-specific jobs resolve by lookup instead of an `isBackend` conditional.
- **Creation**: Added the Node toolchain fragment covering `nextjs`, `react`, `nestjs`, `nodejs`, `react-native` and `expo`, and moved the test, lint, typecheck and security jobs into it from the staged workflow builder.
- **Update**: Recorded the stack-as-a-declared-axis decision (ADR-0006) and the migration's verification result: 312 reachable bundle combinations byte-identical, with the 168 differing ones proven unreachable because `kind` is read from the catalog row the stack keys.
- **Update**: Made an unsupported stack raise instead of emitting a quality stage without its toolchain jobs, and made an _absent_ stack keep its previous classification, so the two cases stop sharing one silent default.
- **Update**: Named the access and branch-policy job ids so a fragment's `needs:` and the workflow's job keys cannot drift apart.
- **Creation**: Added the .NET toolchain fragment and registered `dotnet`, so the generator emits `dotnet-test`, `dotnet-format`, `dotnet-analyze` and `dotnet-audit` instead of the Node quality workflows.
- **Update**: Moved the package stage's `build` job into the toolchain contract. It was written against `setup-node` and `npm ci`, which a .NET repository has no answer for, and every provider deploy job depends on it.
- **Update**: Declared the runtime version per stack in the catalog. The generate DTO only carries `nodeVersion`, which would have asked `setup-dotnet` for an SDK numbered 24.
- **Update**: Taught `inferStack` to return `dotnet` and sourced the project-type `language` from the catalog, which was hardcoded to TypeScript for every stack.
- **Update**: Fixed the branch the promotion flow starts on. Provisioning created `develop` on every new repository while the generated pipelines listened on `dev`, so the dev tier never ran and `promote-to-uat` could never fire. Both halves now derive from one declaration in `kernel/config/pipeline-branches.ts`.
- **Creation**: Added a branch-model guard asserting that every branch the pipeline triggers on is a branch provisioning creates, that no generated trigger names a branch outside the flow, and that the working tier stays unprotected.
- **Creation**: Added the .NET standalone scaffold, so a .NET project can be created rather than only connected. Verified by generating the tree and running the pipeline it ships with: restore, a `-warnaserror` build, the tests, the coverage gate at 100%, `dotnet format --severity warn`, and the NuGet audit all pass.
- **Update**: Declared `serviceTemplate` and `repoShapes` per stack. The pipeline template was reconstructed from a hardcoded map plus a filename convention, so a new stack resolved to a template nobody had written; repo shapes were derived from `kind`, so a stack was offered shapes its scaffold could not build.
- **Update**: Returned `branchesCreated` from project creation and rendered it in the frontend, which had hardcoded `["main", "uat", "develop"]` and told users a branch was created that was not.
- **Update**: Made the generated README describe the stack it was generated for. It printed `npm install` for every stack and named `uat` as the first promotion target.

## 2026-09-03

- **Update**: Recorded that the frontend repository keeps a matching current-state bundle that snapshots this catalog.
- **Update**: Recorded pack-specific target capabilities as `not-implemented` registry keys, with `not-applicable` pack status when a pack does not include the capability.
- **Update**: Allowed empty `configurationFlags` on `not-implemented` records so absent product areas do not invent AppConfig flags.
- **Update**: Made the SaaS, EDU, and Enterprise pack profiles list every current registry capability in registry order, with status derived from maturity and edition applicability.
- **Update**: Added pack catalog completeness to `check:capabilities` so sampled or reordered pack tables fail the documentation gate.

* **Creation**: Established the current-state OKF v0.2 documentation bundle for the frontend.
* **Update**: Snapshotted the shared backend capability catalog and mapped compatibility fields, view flags, routes, and feature domains.
* **Update**: Added comparable SaaS, EDU, and Enterprise pack profiles derived from the shared snapshot.
* **Update**: Consolidated the root README and feature/shared notes so architecture and product status live in this bundle.

## 2026-09-02

- **Update**: Bound the capability registry to real application configuration with `configurationFlags` and `requires`, so a renamed `AppConfig` flag can no longer leave the registry and generated matrix silently green.
- **Update**: Added the `check:capabilities` gate covering flag existence, two-way flag ownership, dependency resolution, acyclicity, and edition-narrowing of dependencies.
- **Update**: Pinned `*.txt` to LF so the generated route-inventory baseline hash is stable on Windows checkouts.

## 2026-09-01

- **Update**: Documented the current leased PostgreSQL outbox relay, explicit hierarchy sync mode, topic ownership, and recovery procedures.
- **Update**: Recorded provider-pack composition as the current Runtime boundary without changing provider behavior or public compatibility fields.
- **Update**: Added rollback-safety guidance for branch-scoped environment data and aligned the architecture references with the active migration and transaction behavior.
- **Update**: Tightened rollback preflight to reject any preview data whose branch identity cannot survive the legacy schema, and made outbox topic filtering fail closed for unregistered strings.

## 2026-08-28

- **Creation**: Established the current-state OKF v0.2 documentation bundle.
- **Update**: Added architecture, capability, pack, and operational navigation.
- **Update**: Added generated maps and repository validation for documentation drift.
- **Update**: Added the executive report with Enterprise-first priorities, parallel workstreams, delivery gates, and evidence requirements.
- **Update**: Reworked the executive report into plain language and added the relationship between detailed documentation, capabilities, packs, runbooks, evidence, and leadership reporting.
- **Update**: Made the executive report self-contained so readers can understand the current position and implementation approach without opening other documents.
- **Update**: Made the report context-independent and drop-in ready by putting the complete explanation, current status, pack relationship, priorities, and parallel delivery model in one document.
