---
type: "Runbook"
title: "GitHub organizations"
description: "The GitHub organizations an admin approves for an AlphaCI instance, what each access status means, and how to turn the list on."
tags: [github, organizations, admin, operations]
status: draft
sources:
  - id: github-organizations-service
    resource: "apps/api/src/modules/identity-access/github-organizations/application/github-organizations.service.ts"
    title: "GitHub organizations service"
  - id: admin-organizations-view
    resource: "apps/web/src/features/admin/organizations/views/admin-organizations-view.tsx"
    title: "Organizations page"
---

# GitHub organizations

Admins see **Organizations** in the Admin console. It lists the GitHub organizations this AlphaCI instance may use. `GITHUB_ENFORCED_ORG` names the main one, which is always on the list and cannot be removed.

The list changes nothing else. Repositories are created and imported in the main organization, and sign-in and roles follow it.

## Add an organization

1. An owner of the organization installs the AlphaCI GitHub App on it, with access to all repositories. The app must be public to be installed outside the account that owns it.
2. An admin enters the name of the organization on the page. AlphaCI asks GitHub for it, and refuses a name without the app.

Use each organization in one AlphaCI instance only. Instances do not see the lists of other instances, so AlphaCI cannot check this.

Removing an organization takes it off the list and changes nothing on GitHub. Adding and removing are in the admin access log.

## Access statuses

| Status | Meaning |
|---|---|
| Connected | The app is installed with access to all repositories |
| Limited access | The app opens only some repositories |
| Suspended | The app is suspended on the organization |
| No access | The app is not installed, or GitHub has no organization with this name |
| Not checked | GitHub has not answered for the main organization yet |

**Check again** reads the status from GitHub. When GitHub does not answer, the saved status stays. AlphaCI keeps the GitHub ID of each organization, so another organization that takes over a name is not accepted in its place.

## Turn it on

1. Apply `20270104000000_github_organizations.sql`.
2. Set `MULTIPLE_GITHUB_ORGANIZATIONS_ENABLED=true` on the API. It is off by default. The capability `identity.github-organizations` belongs to the Enterprise edition.
