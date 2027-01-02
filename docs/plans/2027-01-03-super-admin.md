# One super admin for every AlphaCI instance

Date: 2027-01-03. Planned. Nothing here is built.

## Goal

Alpha Explora runs or supports several AlphaCI instances, such as internal, enterprise and St. Peter. A super admin looks after all of them from one place. Each instance keeps its own admins, who manage that instance only.

## Roles

| Can | Super admin | Admin | Product owner |
|---|---|---|---|
| See every instance, its health and its version | Yes | No | No |
| Open any connected instance and manage it | Yes | Own instance | No |
| Approve GitHub organizations | Every instance | Own instance | No |
| Create and import repositories | Every instance | Own instance | No |
| Manage users and roles | Every instance | Own instance, except Admins | Members of their workspaces |
| Make someone an Admin | Every instance | No | No |
| Make someone a super admin | Yes | No | No |
| Connect or disconnect an instance | Yes | Can switch off access to their own instance | No |

Developers and QA keep what they have today.

## What exists today

Checked on `main` at `c6c6716e`.

- A super admin role exists, stored in `identity.platform_admins`. It works inside one instance only. It can change Admin roles and grant the deployment override, and everything else is open to Admins too.
- `alphaci-ctl admin-grant` gives the role from the server's command line. No page does it.
- Each instance has its own database, sign-in, GitHub App and settings. Nothing connects them.
- Sign-in can require membership of one GitHub organization. A super admin outside the client's organization could not sign in to an instance that requires it.
- `GET /api/v1/health` is public and says whether an instance and its database work. It knows its version only on Render.
- Most features are turned on with server settings, so no page can switch them.
- The organization list knows only its own instance, so nothing stops two instances from approving the same GitHub organization.

## Options

| Option | For | Against |
|---|---|---|
| A. Give our people the super admin role on each instance | Works today, with almost nothing to build | Separate sign-in for each, no overview, and access must be removed in each place |
| B. An Instances page on internal that connects to the others | One place to look after everything. Data stays in each instance, and a client can switch us off | Each instance must be updated and connected |
| C. Move every client into one large instance | One system to run | Mixes client data, needs a rebuild of sign-in, GitHub access and hosting, and one outage stops everyone |

**Recommended: B, starting with A.** Option C gives up the separation clients have now.

## How it works

The Instances page lives on the internal instance and only super admins see it.

1. **Overview.** One card for each instance with its health, version, last contact, and number of users, projects and GitHub organizations. It warns when a version is old or two instances use the same GitHub organization.
2. **Open.** A button opens the real instance, signed in as the same person with the super admin role. Repository creation, existing systems, workspaces and GitHub organizations are used there, on the pages that exist. They need that instance's GitHub access, hosting and data, so a copy of each page on internal would be a second product to maintain.
3. **Actions across instances.** A few tasks worth doing from one place: make or remove an Admin, approve a GitHub organization, and turn notifications on or off. Each shows which instance it changes and asks for confirmation.

If internal is down, the other instances keep working. Only the overview is missing.

## Connection and security

This account would reach every client, so it is the most valuable one to attack.

- Internal signs each request with a private key. Each instance holds only the public key, so a leaked instance cannot control another.
- A request names one instance, one person and one action, works once, and expires after a minute.
- Opening an instance uses the same kind of signed pass. The person's GitHub ID must be on that instance's list of super admins. This replaces the organization check for them only.
- The connection is off by default. A client can turn it off in their own settings, without asking us.
- The overview receives counts and states. It never receives code, secrets, names of users or test data.
- Every visit and change is recorded in the instance's own audit log and on internal, with the person's name. The client's Admins can read theirs.
- Two super admins at least, so one lost account locks nobody out. GitHub two-factor sign-in is required. Sessions are short, and risky actions ask again.
- GitHub team sync never gives or removes this role.

## Build order

Each step is its own pull request. Steps 2 to 6 stay off until their setting is on, and run on internal first.

1. **Roles.** A page where a super admin gives and removes the super admin role, with protection for the last one. The name "Super admin" shows beside the person. The role table above goes into the persona guide.
2. **Version and summary.** Every instance reports its version and the counts for the overview, only to a signed request.
3. **Instances page.** Add an instance, check it, and see the overview. Read only.
4. **Open an instance.** The signed pass, the list of super admins on each instance, and the audit records.
5. **Actions.** Admin roles, GitHub organizations and notifications from one place, and the warning about a shared GitHub organization.
6. **Feature switches.** Move chosen features from server settings to a page. Each one is a separate decision.
7. **Roll out.** Enterprise after its deployments work again. St. Peter through a release, after the client agrees.

Steps 1 to 3 are useful alone. Step 4 is the one that needs a security review before it ships.

## With the GitHub organizations plan

The [GitHub organizations plan](2027-01-03-github-organizations.md) stays as it is. Its steps build what a super admin later uses in each instance. Step 1 here can be built at any time. Finish the project picker there before step 5 here.

## Good and bad

**Good**

- One place to see what is broken or out of date.
- One removal takes a person's access away from every connected instance.
- Clients keep their own data, admins and switch.

**Bad**

- One account reaches everything, so a mistake or a stolen account costs more.
- A new connection to secure and maintain in every instance.
- Instances on old versions lack the connection until they are updated.
- A client may refuse, and their instance then stays outside.

## Done when

- A super admin sees every connected instance and opens it without a second account.
- An Admin of one instance cannot see or change another, which tests prove from both sides.
- A used, expired, changed or misdirected pass is refused.
- Switching the connection off in an instance stops access at once.
- Both audit logs name the person, the instance and the change.

## Open questions

1. Who are the super admins? The plan needs at least two names.
2. Does St. Peter agree to access by Alpha Explora, and may we change things there or only look?
3. Is opening the instance enough for repository creation, or must it happen on the Instances page itself?
4. Which features should a page turn on and off in place of server settings?
