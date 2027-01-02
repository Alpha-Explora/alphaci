---
type: "Capability Map"
title: "Capability ledger"
description: "Generated history of capability lifecycle changes recorded against the application capability catalog."
tags: [capabilities, map, packs]
status: stable
sources:
  - id: "capability-ledger"
    resource: "apps/api/capabilities/ledger.json"
    title: "Capability ledger entries"
  - id: "capability-registry"
    resource: "apps/api/src/kernel/composition/capability-registry.ts"
    title: "Application capability registry"
  - id: "ledger-gate"
    resource: "apps/api/scripts/check-capability-ledger.cjs"
    title: "Capability ledger gate"
---

# Capability ledger

This ledger records how the capability catalog reached its current shape. The [capability matrix](capability-matrix.generated.md) describes the catalog as it stands; this file describes what changed, when, and under which record.

Entries are newest first. A ledger entry is required whenever a capability key, maturity, dependency edge, configuration flag, or edition membership changes. Wording and description edits do not require one.

| Date | Change | Keys | Summary | Reference |
|---|---|---|---|---|
| 2027-01-03 | added | `platform.instances` | Add the overview of AlphaCI instances, off by default. | CHANGELOG.md |
| 2027-01-03 | added | `identity.github-organizations` | Add the list of approved GitHub organizations, off by default. | CHANGELOG.md |
| 2026-12-30 | added | `projects.mobile-builds` | Add mobile builds, off by default. | CHANGELOG.md |
| 2026-11-05 | added | `runtime.managed-host-delivery`, `projects.release-governance` | Separate managed-host and governed release controls; preserve shared edition access and default enablement. | docs/capabilities/capability-contract.md |
| 2026-09-25 | added | `projects.qa-checklists` | Added the projects.qa-checklists capability for QA checklist definitions, items, and per-project sharing (Slice 2). | CHANGELOG.md |
| 2026-09-15 | added | `platform.public-site` | Declared the SaaS-only public marketing site; EDU and Enterprise deployments go straight to login. | CHANGELOG.md |
| 2026-09-15 | added | `runtime.client-composition` | Enterprise client composition is now a real pack-owned deny-only surface with backend-owned frontend surface metadata | adr-0009-client-capability-policies.md |
| 2026-09-15 | baseline | catalog | Baseline of the kernel-owned capability catalog: 29 keys across six contexts, with SaaS, EDU, and Enterprise manifests, dependency edges, and configuration-flag bindings as they stand after the catalog moved into src/kernel/composition. | adr-0007-runtime-composition-resolution.md |

## Current catalog

- Capabilities: **37**
- Composition hash: `sha256:f51b779cd0ed625eb7456ea653231a823307d67a181b424e00dfe9f7eac89bb7`

The hash covers every capability key, maturity, dependency edge, configuration flag, and edition membership in registry order. `npm run check:capability-ledger` recomputes it and rejects a catalog that moved without a ledger entry. `npm run ledger:record` appends an entry with the correct hash.
