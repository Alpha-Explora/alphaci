---
type: "Architecture Contract Register"
title: "Current context contracts"
description: "Current public indexes, serialisable ports, and directional edges between AlphaCI bounded contexts."
tags: [architecture, contracts, boundaries]
status: stable
sources:
  - id: context-ports
    resource: "apps/api/src/kernel/ports"
    title: "Focused kernel ports"
  - id: boundary-gate
    resource: "apps/api/scripts/check-application-boundaries.cjs"
    title: "Application boundary checker"
  - id: dependency-graph
    resource: "apps/api/.dependency-cruiser.cjs"
    title: "Dependency graph configuration"
---
# Current context contracts

This register describes the current in-process boundaries. A context index or port is a dependency-inversion surface inside the one deployable; it is not a network endpoint.

## Contract rules

- `contracts/` and port files contain serialisable types and do not import Nest, database clients, or vendor SDKs.
- Production context code does not import another context's concrete service, repository, DTO, or provider implementation.
- A focused port is used for a real inversion or optional integration. Same-process reads may use the owning context's public index.
- Nest feature-module imports belong to composition roots and are not application-level contracts.
- Provider contracts and registries belong to Runtime. Provider adapters are not context boundaries.
- HTTP response shapes that the web app also reads are defined once in the types-only workspace package `@alphaci/api-contracts` (`packages/api-contracts`) and re-exported, with `export type`, from the port or `*.types.ts` file that owned them. Today these are deployment history and drift (`deployment-runtime.port.ts`) and previews (`project-previews.types.ts`). Change those shapes in the package. Groups, group members and delivery projects (`groups.ts`, `delivery-projects.ts`) are the first routes whose responses are also checked against the running API: Zod schemas in `tests/e2e/support/contracts/`, exercised by `tests/e2e/hierarchy-contracts.e2e-spec.ts`, and `tests/architecture/route-contracts.spec.ts` requires every route to declare a contract or sit in `route-contracts.baseline.txt`.
- Who may do what by app role is defined once in the workspace package `@alphaci/persona-rules` (`packages/persona-rules`), with the pipeline branch names its pull-request route rule reads. `kernel/rules/persona-access.rules.ts` re-exports the shared rules beside the API-only ones, `kernel/config/pipeline-branches.ts` derives from the package, and the web app calls the same functions to decide which controls to offer. Unlike `@alphaci/api-contracts` it has runtime code, so it is a runtime dependency of both apps.

## Current directional edges

| Source | Target | Current contract surface | Current use |
|---|---|---|---|
| `identity-access` | `projects` | `ProjectLookupPort`, project-link composition | hierarchy authorization and project references |
| `identity-access` | `pipelines` | public index and GitHub/CI contracts | repository access and CI composition |
| `identity-access` | `billing` | billing public index | subscription and quota checks |
| `identity-access` | `platform-ops` | kernel audit and notification publishers | observability and user notifications |
| `identity-access` | `runtime` | Runtime public index and catalog port | capability and target composition |
| `projects` | `pipelines` | public index and CI contracts | workflow and CI composition |
| `projects` | `runtime` | deployment runtime contracts and focused tokens | provisioning, history, drift, and targets |
| `projects` | `billing` | billing public index | quota checks |
| `projects` | `platform-ops` | kernel audit and notification publishers | observability and notifications |
| `projects` | `identity-access` | public indexes and project-link contract | authorization and references |
| `runtime` | `identity-access` | workspace contract | workspace access checks |
| `runtime` | `pipelines` | public index | GitHub and CI composition |
| `runtime` | `billing` | public index and quota port | usage and quota policy |
| `runtime` | `platform-ops` | kernel audit and notification publishers | observability and notifications |
| `pipelines` | `platform-ops` | kernel audit publisher | observability |

The current source metric reports 15 directional pairs. The generated [context map](/architecture/api/context-map.generated.md) records file-level counts; the dependency graph gate is authoritative for violations.

## Focused ports

The reusable ports in `src/kernel/ports/` cover GitHub, GitHub team roles, and CI stage results; workspaces, app roles, platform administration, and the access directory (users, access scope, and project placement); project ownership and environments; project lookup, links, lifecycle, visibility, and requirements readiness; delivery-project overview, repository provisioning, and data cleanup; quota and subscription bootstrap; workflow generation, workflow and toolchain fragments; Playwright live runs and visual regression; audit, activity logs, and feedback; per-user footprints (owned projects, failed CI runs, subscription, runtime usage); and the provider catalog, deployment runtime, and on-prem host assignment. They keep consumers dependent on serialisable inputs and outputs while the current module graph remains in-process.

## Current event contract

The kernel owns the outbox topic registry and serialisable event payload validation. Producers write to `platform.outbox_events`; context-owned handlers register with `OutboxDispatcher`. The [event map](/architecture/api/events-map.generated.md) is the source for current topics, owners, and delivery semantics.

## Reading another context's data

No source file reads another context's tables. A consumer asks the owning context through a port and filters in its own SQL by the IDs it gets back:

- Identity-access owns users, app roles, workspace memberships, and hierarchy assignments. `ACCESS_DIRECTORY` resolves a user's `AccessScope` (platform admin, active memberships, assigned projects), user logins, and a project's delivery project and group. It also backs `APP_ROLE_LOOKUP`.
- Projects owns project ownership. `PROJECT_OWNERSHIP` returns a project's owner, workspace, repository, and status, and `canManageProject` decides manage access from an `AccessScope`. `PROJECT_ENVIRONMENT_LOOKUP` and `USER_PROJECT_FOOTPRINT` cover environments, owned projects, and generated workflows.
- Pipelines (`USER_PIPELINE_FOOTPRINT`), billing (`USER_SUBSCRIPTION_LOOKUP`), runtime (`RUNTIME_USAGE_LOOKUP`), and platform-ops (`USER_ACTIVITY_LOG`, `GROUP_ACTIVITY_LOG`) answer the per-user and per-group reads the admin console, quotas, and CI token checks need.

The [schema ownership map](/architecture/api/schema-ownership.generated.md) lists the remaining allowances, which belong only to applied migrations.

## Verification

Run `npm run boundaries`, `npm run check:application-boundaries`, `npm run check:schema-ownership`, and `npm run report:architecture-metrics -- --json` when reviewing a boundary change. The [architecture check map](/architecture/api/architecture-checks.generated.md) links the complete gate set.
