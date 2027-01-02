# Several GitHub organizations in one workspace

Date: 2027-01-03. Status is planned. Only step 1, the role fix, is approved to start alongside this document.

## Goal

One workspace can use several GitHub organizations inside one AlphaCI instance. Today every instance works with exactly one, set in `GITHUB_ENFORCED_ORG`.

Internal, St. Peter and enterprise each get the same feature. Each instance keeps its own list, and no instance sees the list of another.

## How it works for people

- An admin approves organizations for the instance on an Admin page. One of them is the main organization.
- Each workspace has a list of approved organizations and a default.
- A Project picks one organization from its workspace's list. Its repositories are created and imported there.
- Existing workspaces and Projects stay on the main organization.

## Rules

- A Project cannot change organization once it has repositories.
- A repository moves only between Projects of the same organization. Moves are already limited to one workspace.
- An organization cannot be removed from a workspace or the instance while Projects use it.
- AlphaCI does not transfer repositories between GitHub organizations.
- One GitHub organization belongs to one instance. AlphaCI cannot see other instances, so the Admin page reminds the admin and the runbook says it.
- Roles come from the teams of the main organization only. Being an owner of another organization never makes someone an AlphaCI admin.
- In the first version, sign-in also stays on the main organization.

## What the code does today

Checked on `main` at `59f49b46`.

| Area | Today | Change |
|---|---|---|
| GitHub access | `getInstallationForOrg` and `getRepoInstallationAccessToken` work for any organization that has the GitHub App | Allow only approved organizations |
| Access tokens | The same single-organization check is repeated in `github-app-tokens.ts`, `project-github-token.resolver.ts`, `qa-uat-heads.service.ts`, `qa-commit-resolution.service.ts` and `project-workspace.service.ts` | One shared resolver, chosen by the repository's owner |
| Create and import | The provisioners, `provisioning-token.service.ts`, `repository-import.service.ts` and the catalog use or require the single organization | Use the Project's organization |
| Sync | `repository-sync.service.ts` checks one organization, and a transfer to another owner keeps the old name | Check each approved organization on its own |
| Cleanup | `project-reconciliation.service.ts` deletes records of repositories it cannot find, and skips other organizations | Act only after the right organization confirms the repository is gone |
| Roles | A `membership` webhook is handled without checking which organization sent it | Step 1 below |
| Member list | `github-org.directory-source.ts` reads one organization into one shared cache | Cache by organization, and warn when a person is missing from the Project's organization |
| SonarCloud | One token and one SonarCloud organization are copied into repositories as secrets | Separate settings for each organization |
| Render and Vercel | One account for the instance | Check that their GitHub apps can reach the organization |

Project teams, pipeline owners, branch protection, repository secrets and CI reports already follow the repository's full name. `alphaci-workflow` is public, so repositories in any organization can call it.

## Data

- `orgs.github_organizations` holds the GitHub organization ID, login, installation ID, status and whether it is the main one. The ID is the key because a login can change.
- `orgs.workspace_github_organizations` links workspaces to organizations and marks the default.
- `hierarchy.delivery_projects` gets a `github_organization_id` column.
- The API fills the main organization from `GITHUB_ENFORCED_ORG`, and existing workspaces and Projects are linked to it.
- New tables deny access by default through row level security.

Table and column names can still change during the build.

## Build order

Each step is its own pull request. Everything after step 1 sits behind `MULTIPLE_GITHUB_ORGANIZATIONS_ENABLED`, which is off by default.

1. Ignore role changes that come from another organization.
2. Add the organization list and the Admin page.
3. Replace the repeated access checks with one resolver. Behaviour stays the same with one organization.
4. Add the workspace list, the Project's organization, and the move and removal rules.
5. Create and import repositories in the Project's organization.
6. Sync, renames, transfers and cleanup for each organization.
7. Member list, hosting and SonarCloud checks for each organization, with clear messages when access is missing.
8. Tests with two organizations, a decision record, a runbook and the internal trial.

## Before adding an organization

- The instance's GitHub App must be public to be installed outside the account that owns it. It is installed on all repositories of the new organization.
- The Render and Vercel GitHub apps are installed there when its Projects are hosted on them.
- On GitHub Free, private repositories have no branch protection. AlphaCI creates private repositories, so a paid plan is recommended.
- On GitHub Team, a person in two organizations uses a seat in each. GitHub Enterprise Cloud counts the person once within one enterprise.

## Risks

| Risk | Protection |
|---|---|
| Work lands in the wrong organization | The server takes the organization from the Project and refuses a repository with another owner |
| Lost access is read as deleted repositories | Cleanup needs a confirmed answer from that organization, and stops when access fails |
| A role changes because of another organization | Step 1, with tests |
| People with write access to a client's repository can use a shared SonarCloud token | A separate token for each client organization |
| One organization's outage affects all | Each organization is checked separately |

## Turning it off

With the setting off, nobody can add or choose another organization. Projects already in another organization keep working, because their access depends on the stored list. Undoing the database change is possible only while no Project uses another organization.

## Trial on internal

Use a new, empty GitHub organization. `Alphaexplora-Sandbox` belongs to the enterprise instance and must stay out of the trial.

The trial passes when

- a Project in the second organization can create and import a repository, run its pipeline, deploy and go through QA
- Projects in the main organization behave as before
- removing the GitHub App from the second organization shows a clear message and deletes nothing
- team changes in the second organization change no roles in AlphaCI.

St. Peter follows through a release. Enterprise follows once its deployments work again.

## Open questions

- Is the main reason client ownership, handover or billing?
- Does one Project ever need repositories in different organizations? This plan allows one organization for each Project.
- Do client staff outside the main organization need to sign in? If so, sign-in becomes an extra step, and those people must not get the internal billing exemption automatically.
