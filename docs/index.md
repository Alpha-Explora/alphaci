---
okf_version: "0.2"
---
# AlphaCI knowledge bundle

This bundle describes AlphaCI as it is today: a NestJS API (`apps/api`) and a Next.js web app (`apps/web`) that run as a managed service or as a self-hosted appliance on the customer's server. Start with the [constitution](constitution.md), then use the architecture, capability, pack, and runbook sections. Product-wide concepts have one document; a concept that belongs to one app sits under that app's folder.

## Foundations

* [Executive and implementation report](executive/) - self-contained current position and Enterprise-first implementation program.
* [Constitution](constitution.md) - executable current-state invariants for both apps.
* [Architecture](architecture/) - API context ownership, contracts, events, providers, routes and schemas; web feature ownership and routes; decisions.
* [Capabilities](capabilities/) - capability contract, generated matrix, surface matrix, and ledger.
* [Packs](packs/) - comparable SaaS, EDU, and Enterprise composition references.
* [Project requirements design](design/project-requirements.md) - Project requirements, Iterations, QA runs, test cases, acceptance, and the merge-to-main gate.
* [Persona workflow design](design/persona-workflow.md) - what Product owners, QA and Developers may each do, branch visibility, pull request routing, and notification fan-out.
* [Visual identity](design/visual-identity.md) - colour roles, status colours, contrast rules, the logo and the instance label.
* [Runbooks](runbooks/) - verification, self-hosted install, migrations, outbox, provisioning, on-prem hosts, sessions, authentication, and performance procedures.
* [Workspace member notifications](operations/workspace-member-notifications.md) - live delivery, settings, and recipient verification.
* [Mobile builds](operations/mobile-builds.md) - signed Android builds on the project page, repository setup, and how to turn it on.
* [GitHub organizations](operations/github-organizations.md) - the list of organizations an admin approves, what each access status means, and how to turn it on.
* [Instances overview](operations/instances.md) - how a super admin sees whether each AlphaCI instance works, and how to turn it on.

## Maintenance

* [Bundle update log](log.md) - OKF documentation-bundle history.
* Notable product changes are recorded in the root `CHANGELOG.md`, one line each.
* `npm run check:documentation` at the repository root validates this bundle; each app's `generate:architecture-maps` writes its generated maps here.
* [Feature composition improvements](plans/2026-11-05-feature-composition-improvements.md) - delivered authoring and inventory repairs, industry comparison, and remaining proposals.
* [Mobile builds: remaining work](plans/2026-12-30-mobile-builds.md) - internal first, the next steps, and the settings form that is on hold.
* [Several GitHub organizations in one workspace](plans/2027-01-03-github-organizations.md) - how it works, what the code needs, the build order, and open questions.
* [See every AlphaCI instance and switch its features](plans/2027-01-03-instance-overview.md) - the overview, the on and off switches, starting a new instance on-prem, on Google Cloud or on Vercel and Render, and the build order.

The bundle uses OKF v0.2 Markdown and YAML frontmatter. `index.md` files are directory listings and `log.md` is update history; all other Markdown files are typed concepts. `plans/` and `specs/` hold dated plans and designs that are not built yet; they are not current-state concepts and the bundle checks skip them.
