# Changelog

Notable changes to AlphaCI, both images. One line per change, written for the people who run and use AlphaCI; the pull request holds the detail.

## [Unreleased]

### Added

- **Projects:** Import stories from the Board or its list. A file can add to Features that already exist, carries priority and due date, and skips stories that are already there.
- **Projects:** The Audit tab is a table of who did what, to which story, across every repository of the Project, with search, filters and an export. Assigning a story and moving it between columns are now recorded.
- **Projects:** The Board has a cleaner layout: Search, Filter and View replace the row of boxes, cards show one line of details, and urgent stories have a red flag. Stories group into rows, and columns fold.
- **Projects:** The Board also shows as a list by Feature, where a Product owner adds, edits, imports and archives Features. A story's panel edits it and shows QA's findings, test cases and history.
- **Projects:** A story's panel reads as plain text. Click a detail, the title or the acceptance criteria to change it in place. Test case results and recent activity stay in view.
- **Projects:** Every Project has a Board: drag stories between columns, assign people, and let the Product owner add, rename, recolour and delete columns. Apply `20261225000000_project_board.sql` before deploying.
- **Projects:** New NestJS services ship a Bruno API suite (`tests/api`) that checks `/health` answers as that service, and their verify stage runs it on uat and its smoke folder on main. Existing repositories keep their current pipeline.
- **QA:** Iterations carry a release version (v1.0.0), and starting the next asks for a patch, minor or major revision. Apply `20261028020000_iteration_versions.sql` then `20261029000000_iteration_version_patch.sql`.
- **QA:** Product owners and QA import Feature checklists and story test cases from Excel, CSV, TSV or Playwright files, with column mapping and a preview first.
- **QA:** Paged progress and QA history on checklist items, QA items and Release history; the Dev and QA audit trail downloads as Excel. Apply `20261027000000_qa_progress_history.sql`.
- **QA:** A Semantic test coverage card lists which acceptance outcomes the test cases cover, by shared words. Read-only.
- **Admin:** Special access: QA release (a Developer acts as QA) and deployment override (granted by the super-admin), which merges past a blocked gate with an audited reason. Apply `20261028000000_app_user_special_access.sql`.
- **Projects:** Stories carry a due date and priority, and every Project has Team to-dos with an assignee. Apply `20261028030000_backlog_schedule.sql` and `20261028040000_project_todos.sql`.
- **Pipeline:** Commits sit at the left with a mark per workflow, and the chosen commit lists every workflow with its result, including those with no run. A commit no longer reads Passed when one of its workflows failed.
- **Pull requests:** Diffs switch between unified and side by side, and a conflicting pull request lists the files both sides changed.
- **Inbox:** Notifications filter by kind: QA and defects, pull requests and merges, pipelines and deploys, team and to-dos.
- **Projects:** Existing-repository setup detects .NET repositories and files the repository into the chosen Project.
- **Projects:** A change to a generated repository's workflows needs an ALPHACI admin's review: an `alphaci-pipeline-owners` team owns them through CODEOWNERS, and a ruleset on dev, uat and main enforces it (ADR-0025).
- **Composition:** Independent governance and managed-host controls preserve existing edition access; `alphaci-ctl composition` explains local capability availability and exclusions.
- **Capabilities:** Contributors can preview new assignments without writes; a generated feature inventory links built behavior to existing capabilities, authorization code, and evidence.
- **Self-hosted:** AlphaCI runs on one server as a Docker Compose appliance (Caddy, API, web, migrator, Postgres 16), managed with `alphaci-ctl init | admin-grant | doctor`.
- **Self-hosted:** Runs without Supabase: `ALPHACI_DEPLOYMENT_MODE=selfhosted`, `DATABASE_URL`, Postgres sessions, and QA screenshots stored in Postgres.
- **Self-hosted:** `npm run db:migrate:selfhost` applies migrations with a ledger and refuses to run when an applied migration changed.
- **Self-hosted:** `ALPHACI_RELEASE_SIGNER=file` signs releases with a key held on the server, so no signing secret reaches GitHub.
- **Self-hosted:** One web image serves every customer, built with `NEXT_PUBLIC_API_BASE_URL=/api/v1`, with a `/healthz` liveness route.
- **Self-hosted:** `ALPHACI_BIND_ADDRESS` limits the appliance proxy to one IPv4 address.
- **Self-hosted:** App addresses can sit under a shared domain (`ONPREM_APPS_LABEL_SUFFIX`); `ALPHACI_TLS_DIRECTIVE=internal` gives app sites Caddy's private CA.
- **On-prem:** Serve an environment under your own hostname, listen address and uploaded .pfx or automatic certificate, like an IIS binding (agent 0.5.0).
- **On-prem:** A Hosts page to enroll machines, see their status, and assign them to environments with ports, health path and ingress.
- **On-prem:** Signed releases, promotion and rollback on customer machines, with per-environment workers and readiness checks.
- **On-prem:** Both halves of a two-repository project on one machine share a network and each other's address (agent 0.4.0 or newer).
- **On-prem:** Container ports and health paths default to the scaffolded app's own, such as .NET on 8080 with `/health`.
- **Projects:** Ordered, renameable environments per project, each with its own targets, and promotion of a release from one environment to the next.
- **Projects:** Two-repository projects get per-environment pipelines and on-prem hosting.
- **Projects:** A Projects explorer with a Members action; Developers add repositories once the Product owner has written a Feature.
- **Teams:** Add member can also add the person to the team's Projects, so a Developer gets GitHub write access to those Projects' repositories in the same step.
- **Hosting:** Roll back a Render or Vercel deployment from ALPHACI, with the reason recorded in the Audit trail.
- **Hosting:** Live deployment logs with filters and a live tail; Vercel deploy history includes production.
- **Hosting:** Render deploys show their commit, trigger and duration, and a deploy a newer one replaced reads "Replaced".
- **QA:** Project requirements: Features with User stories and system requirements; Developers report Progress and QA verifies once per Project.
- **QA:** QA Studio verifies a deployed branch beside a checklist, with results, severity and sign-off; checklists are shared across a team's projects.
- **QA:** Test cases under each User story; a story cannot pass while one of its test cases is open.
- **QA:** Evidence screenshots on run items (capture, paste or upload), also in the printable report.
- **Iterations:** Merging to main delivers the iteration (Merge all repositories for multi-repository Projects); the Product owner then starts the next and picks what carries over.
- **Code:** The Code tab shows each file's last commit, and the Commits tab can browse files at any commit.
- **Audit:** Repository GitHub activity (pushes, pull requests, reviews, branches, tags) appears in the Audit trail, which is now readable and paged.
- **Home:** Laid out per role, with its own blocks and shortcuts for Developers, the QA Team, Product owners and admins.
- **Notifications:** Live workspace member alerts; the Inbox and badge update without reloading.
- **Branches:** `dev`, `uat` and `main` require a pull request on new projects, and admins can apply this to existing repositories.
- **Editions:** Build profiles (hosted, enterprise), per-client capability policies, and the Enterprise client-composition settings page.
- **Editions:** The `alphaexplora-internal` client policy for Alpha Explora's own Render and Vercel deployment, selected with `ALPHACI_CLIENT` (preset `deploy/env/enterprise-internal.env`).
- **QA:** `QA_TEST_CASE_AUTHORS=qa-team-and-leads` lets Product owners write test cases and record their results on a deployment without a QA Team; the default keeps them QA-only.

### Changed

- **Projects:** The Board replaces the Checklists tab, and old Checklists links open it. Team to-dos are gone from the web app, their saved data stays. Test coverage is in QA Studio and PO Studio.
- **Projects:** A Project's repositories are a dropdown beside its name, with full names and a search for long lists, so every tab fits. Tabs about the whole Project do not show it.
- **Web:** New terracotta theme in dark and light, and the AlphaCI logo replaces the Alphaexplora one. An optional build setting labels the internal instance.
- **Web:** The login page is now a single centred sign-in card without the animated dot background, which is also gone from loading screens.
- **Web:** The light theme is less bright. Pages, panels and cards use softer paper tones, and pale labels are deeper to match.
- **Web:** New layout: teams sit in a column on the far left, the side panel is thinner and resizable, page titles move to a slim top strip, and Sign out opens from your avatar. Home drops its welcome banner.
- **Projects:** The Projects page shows cards, with a switch to the list. Add repository is now only inside a Project, so the menu beside Create project is gone.
- **Web:** The logo mark moves to the top of the team column, without the AlphaCI wordmark.
- **Projects:** The create wizard tells you to assign an enrolled machine on the Hosting tab for on-prem environments, since hosts are no longer registered per environment.
- **Access:** Workspace members reach a Project's deployment targets and environment variables only while their membership is active. Suspended or removed members lose that access.
- **Hosting:** A deployment target's Render service type, plan, region, environment and Docker paths move into its provider metadata; the API no longer returns them as separate fields. Apply `20261214010000_deployment_target_provider_settings.sql`, then deploy API and web together.
- **QA:** Stored "Returned to dev" results become Failed and "In progress" results become Pending, and the database refuses both values. Apply `20261212020000_fold_retired_run_statuses.sql`.
- **QA:** Requirements, My items and the team overview use the server's permissions and counts as sent. The role-based guesses for a server that left a flag out are gone.
- **QA:** A sign-off's stored report opens with today's run fields filled in. The QA run, its automated results and the Project report use the server's answer as sent, and the "doesn't report automated results" note is gone.
- **QA:** Screenshots, Run Playwright and the live Playwright progress use the server's answer as sent. A test status the server never sends no longer shows as "In progress" or "Finished".
- **Projects:** The repository switch and the QA scope read a Project's repositories in the server's order and with the server's names. A malformed reply is no longer quietly read as "no Project".
- **Projects:** The Code, Pipeline and Pull requests tabs use the server's reply types, shared with the API. A failed run always lists its failed jobs; the single-job layout for older servers is gone.
- **Teams:** The Projects explorer reads the server's folder, move and delete replies as sent. With QA checklists off, a Developer is no longer told to wait for a Feature before adding a repository.
- **Projects:** The Commits tab and the Project to-do list read the server's replies as sent, using the types shared with the API.
- **Notifications:** The Inbox, its live stream and the preferences use the reply types shared with the API. A live snapshot is no longer checked field by field.
- **Admin:** The user list, user detail, platform admins, feedback and access log use the reply types shared with the API.
- **Projects:** Pull-request checks, the audit trail and the browser-tests status read the server's replies as sent. A repository the server marks as not a frontend hides the browser-tests card.
- **Teams:** Systems, repositories, access, configuration and activity use the reply types shared with the API. Member access on a repository names each person instead of showing their user id.
- **QA:** A delivered QA run and the waiting note always name the version by its number, such as Version 1.2.0. Merge to main stays off after a merge because the server reports the repository is in main.
- **Home:** Ready for re-test, open defects and Awaiting promotion always show counts. The "Needs a newer backend" notes and the run-state-only production list for older servers are gone.
- **Hosting:** Deployment logs over a fixed time range show the provider's rate-limit countdown and then a Retry button. The log stream always sends a snapshot followed by new lines; the older full-page stream is gone.
- **QA:** When a Project is gone or you lost access, its QA testing, requirements, my items, readiness, to-dos, coverage and versions show an error you can retry instead of disappearing.
- **QA:** QA Studio, My QA items and Merge to main work only through a Project. A repository outside a Project shows a notice, and the per-repository run report page is gone.
- **QA:** Older repository QA runs appear in their Project's QA history once the API restarts. The `/projects/:id/qa-runs`, `qa-my-items` and `qa-returned-items` API routes are removed.
- **QA:** Team checklists with no Project are archived and read-only; create, edit, share and archive are gone, and requirements are written on a Project. Apply `20261212010000_archive_unassigned_checklists.sql`.
- **Hosts:** Host-token registration and hand-made on-prem targets are retired. Existing token hosts keep working and are listed under Legacy hosts; assign an enrolled machine to replace one.
- **Projects:** Project names are unique per team. Team repository creation must name or choose a Project (400 `PROJECT_NAME_REQUIRED`), and `POST /groups/{groupId}/systems` is gone. Apply `20261212000000_unique_project_names.sql`, which renames duplicates to "Name (2)", audited.
- **Projects:** Repository shapes and project types have one id each, the catalog's (`mono`, `multi`, `nestjs`, `react` …); `monorepo`, `multi-repo` and ids such as `nestjs-api` are no longer accepted. Apply `20261211000000_one_repo_shape_and_stack_vocabulary.sql` to rewrite stored values.
- **Configuration (breaking):** Rename `SUPABASE_DB_URL` to `DATABASE_URL`, `SUPABASE_DB_CA_CERT` to `DATABASE_CA_CERT`, `GITHUB_APP` to `GITHUB_APP_ID`, `GITHUB_PRIVATE_KEY` to `GITHUB_APP_PRIVATE_KEY` and (web build) `NEXT_PUBLIC_API_URL` to `NEXT_PUBLIC_API_BASE_URL` before upgrading; the old names are ignored. Self-hosted now honours `DATABASE_CA_CERT`.
- **Projects:** Select and add multiple team accounts from Project members. Any accounts that fail stay selected for retry.
- **Projects:** Removed the access explainer from the Project members section.
- **Projects:** Hide the disabled Add repository button and its waiting message on Project cards before the first Feature.
- **Teams:** Add several organization members at once, optionally assigning them to the same Projects. If any additions fail, only those members stay selected for retry.
- **Projects:** An open Project heads its own screen without the list's Create project and Show guide, asks once for its first Feature, and shows Features first with Team to-dos beside them.
- **Projects:** A Project's members are on its screen, and Members jumps to them instead of opening a second page for the same Project.
- **QA:** QA and Developers may merge an approved release to main, behind the same current-head, Iteration and Product owner acceptance gates.
- **Projects:** Nobody, organization owners included, can push straight to dev, uat or main of a generated organization repository; only the ALPHACI GitHub App bypasses the pipeline owners ruleset.
- **Documentation:** Clarified editions, personas, internal access, and capability inventory gaps; added a contributor guide for assigning features.
- **Roles:** `lead` is shown as Product owner; Developers and admins manage hosting and environment variables, Product owners no longer do.
- **Roles:** Repository tabs follow the viewer's role.
- **QA:** Verification is Pending, Passed or Failed, and Failed sends the story back to the Developers.
- **QA:** Merge to main needs every item of the iteration passed in an Approved run.
- **Repository page:** Hosting and Environment are one Hosting tab, Pipeline runs and Workflow one Pipeline tab, and the Overview is the same for everyone.
- **Create project:** One Hosting choice (Vercel / Render, On-prem host, or None) and fewer fields to fill in.
- **Navigation:** The header's team picker is the only team selector; Teams, Checklists and Team settings are pages of their own.
- **Navigation:** Nothing inside a project links to ALPHACI's own Vercel or Render dashboards or to GitHub.
- **Pipelines:** Generated pipelines use the Project's one coverage threshold on `dev`, `uat` and `main`.
- **Self-hosted:** Workspaces and notifications are on by default; existing installs add `WORKSPACES_ENABLED=true` and `NOTIFICATIONS_ENABLED=true` when they upgrade.
- **On-prem:** Enrollment offers the current agent when `ONPREM_INSTALLER_VERSION` is unset, and new frontend environments default to an automatic HTTPS address.

### Fixed

- **Hosting:** Editing or syncing a hosting target keeps its site link instead of falling back to the provider's default address.
- **Pipelines:** A stage the pipeline does not run on a branch shows as not applicable and muted, instead of an unstyled status.
- **Billing:** `GET /subscription/me` returns the plan amount as a number; it came back as text.
- **Repositories:** Creating a repository without a GitHub token now fails with 400 `GITHUB_TOKEN_MISSING` instead of succeeding with an error in the body.
- **Projects:** A Project created without hosting targets gets each repository's default frontend or backend target again; the defaults were never wired into provisioning.
- **QA:** Developers and QA Team members need active Project membership to access QA and team to-dos. Developers with QA release access need another verifier for stories they marked Done.
- **Projects:** Duplicate story titles within a Feature and identical open to-dos from the same creator return a conflict. Team names are unique per owner.
- **Pipelines:** CI reports stay with their original Project record when a repository reconnects.
- **On-prem:** A rollback report with no healthy release recorded for the environment is recorded as a failed deployment.
- **Setup:** Repository creation validates GitHub names and explains when the destination organization or selected group access is missing. Feedback requires a subject and message with visible text.
- **API:** Malformed request bodies return validation errors, and existing CI workflows can validate access using only the repository name.
- **QA:** CSV and TSV imports preserve values such as `007` and `1.10`, and requirement descriptions are limited to 4,000 characters.
- **Project drift:** Ignored findings stay ignored when the same project or target is scanned again.
- **QA:** Deleting a requirement item referenced by an open Project QA run is blocked so the run can still be approved.
- **QA:** An open Project QA run stays visible during temporary GitHub read failures when no readable branch head has moved.
- **QA:** Rejecting an item and reopening its run happen together. Stale feedback preserves the existing sign-off.
- **QA:** Moving a story to Done notifies QA even when its Project has no repository yet.
- **Projects:** Admins can disconnect repositories they manage, and successful disconnects are recorded in the audit trail.
- **Groups:** The Projects tab shows Projects immediately after creation, including those that have no repositories yet.
- **Groups:** Archived Groups reject renames, new members, and new Projects. Archived accounts no longer appear as active members. Group, System, Project, and repository names require a visible character.
- **Pipelines:** Project Pipeline tabs show the same reported runs as the Runs page, and environment setup rejects source branches that generated workflows cannot use.
- **On-prem:** Assign a host before registering or promoting a release to an on-prem environment. The same request can be retried once a host is assigned.
- **On-prem:** Unassigning a host or revoking it without a replacement ends in-flight deployments. Upgrading clears deployments already stuck without an assignment.
- **Groups:** Removing a member now requires confirmation.
- **Groups:** Repeated membership requests avoid duplicate audit entries. Add and remove entries identify the person when their login is available.
- **Groups:** Member pickers refresh when a concurrent roster change makes a selected person ineligible.
- **Groups:** Repository name edits appear in the team's activity feed.
- **Catalog:** Category names that differ only by capitalization appear once.
- **Integrations:** GitHub and hosting connection requests report connectivity failures. Providers that lack account connections are refused before validation.
- **Projects:** Leads and admins can reopen archived Projects when their original name is available.
- **Pipelines:** Switch between Runs and Configuration from the Pipeline tab. Reports explain access denials, and workflow updates explain when GitHub reauthentication is required.
- **QA:** The checklist list identifies Project requirements correctly, the audit workbook labels Product Owner acceptance, and Markdown reports escape embedded HTML.
- **Admin:** Signed-out visitors are sent to sign-in and returned to their requested admin page.
- **Billing:** When subscription gating is off, enabled usage quotas apply the same Pro plan shown in the account.
- **On-prem:** Host names are validated before enrollment setup, the Windows install command uses the system tar, and on-prem targets no longer report a missing provider connection.

- **Projects:** Developers get GitHub Write on repositories whose names GitHub rewrites for team names, such as `web.app`; before this, only the first person granted got it. Each new grant or revoke request gets its full retry budget again.
- **Teams:** Saving a team's details no longer hides its manage controls until the page is reloaded.
- **Projects:** Several Projects created at once no longer stall the API for everyone; a taken name answers 409 at once, also when creating under a System or renaming.
- **Teams:** A team always keeps a Lead or Admin: the last one cannot be removed. Team roles come only from the AlphaCI role, so the unused role picker and role-change route are gone.
- **Teams:** Adding several people with a Project ticked no longer fails for the Leads and Admins in the batch; they join the team only.
- **API:** A malformed id, cursor, number or out-of-range value in a request answers 400 `INVALID_INPUT` instead of 500.
- **Teams:** Archiving or reopening a team no longer fails with a server error.
- **API:** Error responses keep their `code` and details, so the web app can tell "moving removes access", quota limits and other coded refusals from a plain failure; they were dropped before.
- **Capabilities:** Unknown, duplicate, or empty edition selections fail before catalog writes. Hosting metadata includes the Hosts page, and capability descriptions cover the current QA and delivery workflows.
- **On-prem:** The Windows host install file now runs from an elevated PowerShell 7 window, where it stopped with `Get-FileHash` not recognized.
- **Hosting:** Saving or deleting a Render environment variable keeps the service's other variables when it has more than 20; before, the rest were erased.
- **Hosting:** A project's environments can deploy to Vercel: each environment's deploy job uses its own Vercel project and credentials, where before it could not find the credentials the workflow requires.
- **Self-hosted:** A first install no longer risks `migrate` failing: the database counts as healthy only once it accepts TCP connections, not during its one-time setup.
- **Access:** One refused GitHub team-roster read no longer demotes every lead to Developer in the scheduled role sync; the sweep now skips when the lead or developer roster can't be read.
- **QA:** Report and CI results tables escape backslashes, so a cell ending in `\` no longer breaks the table.
- **QA:** QA finds `uat` in repositories with more than 100 branches; the branch list used to stop at the first 100.
- **Pipelines:** A new project starts one pipeline per branch, not one per generated file.
- **Pipelines:** An existing repository set up in ALPHACI now gets the `ALPHACI_API_URL` secret, so its managed Render releases no longer stop with "No AlphaCI URL".
- **Pipelines:** New projects' pipelines pass from creation: images are named after the repository and installs skip npm releases younger than a day.
- **Pipelines:** A commit runs one pipeline chain while a pipeline-branch pull request is open; `uat` used to deploy twice.
- **QA:** QA Studio shows `uat` previews of ALPHACI-managed Vercel projects, which Vercel Authentication used to block.
- **Access:** Adding a project member grants their GitHub access again.
- **Projects:** Moving an ALPHACI-created repository to another Project asks first, then removes GitHub Write from people outside the destination and grants its Developers Write.
- **Runs:** A running job's log says it is not ready yet instead of reporting missing access; `startup_failure` runs show as failed.
- **Projects:** Deleting a project with its GitHub repository keeps the audit entry and sends the notification; both used to be lost when the project row was already gone.
- **Runs:** Terminal colour codes no longer appear in test output, and SonarCloud percentages show one decimal.
- **Hosting:** A managed Render service in a project's environments is released through AlphaCI, which finds it by its ID; before, its deploy job needed a deploy hook that cannot exist.
- **UI:** Secondary buttons are visible in the dark theme, and preview cards name the host when the API sends no label.
- **Runs:** A stalled or blocked pipeline stage now shows an icon in the run graph; before, those two stages, the ones that explain a broken pipeline, had an empty icon slot.
- **Audit:** The repository Audit tab no longer skips events that share a timestamp at a page boundary; imported GitHub events often do.
- **UI:** Signed-in pages no longer call workspace and notification endpoints that are turned off.
- **Hosting:** With backend release signing, a malformed `ALPHACI_RELEASE_TRUST_KEYS_JSON` now refuses a release before it is stored; before, it left an unsigned release that re-running CI could not replace.
- **API:** Query parameters are read as single values: a repeated or nested one counts as absent instead of being joined, and an unknown feedback `status` filter returns 400.

### Security

- **API:** A crafted `Authorization` header or service path can no longer stall the API: CI token parsing and path trimming run in linear time.
- **Sign-in:** The GitHub callback accepts its `code` and `state` only as single values.
- **Pipelines:** Generated workflows no longer run stages chained off a fork's code, and write permissions sit only on the jobs that use them.
- **On-prem:** Replacing a host revokes its previous credentials.
- **On-prem:** A person removed from a team can no longer assign their project to the team's machines or deploy to them.
- **Sign-in:** Deleting an account signs out all of its sessions, not only the one that deleted it.
- **Admin:** The Admin tier is the Admin role everywhere; legacy platform-admin grants become it, Console included. Apply `20261120000000_platform_admin_super_only.sql`.

### Development

- **Repository:** The API and web app live in one Turborepo monorepo with one documentation bundle in `docs/`.
- **Capabilities:** One authoring source, a catalog package with provenance, a capability ledger, and checks that keep packs and docs in step.
- **CI:** The API's database integration specs run against a disposable Postgres on every API change.
- **API:** Team and Project responses are declared once and checked against the running API; a new route declares its response or is listed as not yet declared.
- **API:** Refusals carry a stable `code` built by shared factories; a check stops new uncoded ones, and the Teams and Projects services already comply.
- **Rules:** Who may create a Project or repository, manage hosting, or open a pull request is one shared package, so the API gate and the web button cannot disagree.
- **Deploy:** A green CI run on `main` deploys the enterprise instance and its settings, kept in the `enterprise-gce` GitHub environment, to its Compute Engine VM; migration changes stop for review.
- **Deploy:** The Enterprise VM power workflow starts, stops or reports the enterprise VM by hand; automatic deploys skip while it is stopped.
