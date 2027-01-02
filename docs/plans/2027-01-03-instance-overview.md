# See every AlphaCI instance and switch its features

Date: 2027-01-03. Planned. Nothing here is built.

## Goal

Alpha Explora has several AlphaCI instances, such as internal, enterprise and St. Peter. A super admin gets one page that

- shows whether each instance works, and
- turns features on or off for each instance. A company that does not need the kanban board does not get it.

The instances stay separate. Each keeps its own database, users, GitHub access and admins, as today.

## Scope

| Part of this plan | Left out |
|---|---|
| An overview of every instance | Joining companies into one instance |
| On and off switches for features, for each instance | Access to any repository, code or pipeline of an instance |
| A history of when each was down, and alerts | Signing in to another instance from the page |
| | Names of people, Projects or repositories |

## Roles

| Can | Super admin | Admin of one instance |
|---|---|---|
| See every instance | Yes | No |
| Turn features on or off | Every instance | No, but sees what is on in their own |
| Manage users, teams and GitHub organizations | Not from this page | Own instance |
| Open repositories | Not from this page | Own instance |

A super admin who also has an account in an instance keeps the access that account has there. This page adds none.

## What the page shows

It is an **Instances** tab in the Admin pages of the internal instance. Each instance is one row, with problems first.

- **Overview.** Working, has a problem, not answering or turned off, its version, its last answer, its down time over 30 days, and the number of users and Projects.
- **Features.** Opening a row lists the features with a switch each. Every switch says what people lose when it is off.

A switch has four states:

| State | Meaning |
|---|---|
| On | People can use it |
| Off | Its pages are hidden and its requests are refused. Its data is kept |
| Waiting | The change is saved, and the instance has not confirmed it yet |
| Needs setup | The server lacks a setting, such as a key. It cannot be turned on from here |

## Features that can have a switch

| Feature | Today | When it is off |
|---|---|---|
| Kanban board | **Cannot be switched alone.** It shares one setting with stories, QA Studio, PO Studio and Release | The columns are hidden. The list of Features and stories stays, because QA and repository creation need it |
| Stories and QA, as a whole | Ready | The board, stories, QA Studio, PO Studio and Release are hidden. Nobody signs off a build before production |
| Release approval | Ready | The Product owner's acceptance and the controlled production merge are gone |
| Mobile builds | Ready | The Android builds and their setup are hidden |
| Notifications | Ready. Admins have their own switch too | The Inbox and alerts stop |
| Hosting | Ready | Setting up and changing hosting is hidden. Running services stay up |
| Company servers (Hosts) | Ready. Needs Hosting | Machines cannot be added or deployed to |
| Preview deployments, deployment history | Ready | Their lists are hidden |
| Health checks of repositories | Ready | Problems stop showing on Home |
| Several GitHub organizations | Ready | Nobody can add or choose another organization |

Sign-in, teams, roles, the audit log and the security checks have no switch. An instance is not safe without them.

Turning off a feature that others need also turns those off, and the page says so first. Turning off QA or release approval asks for confirmation, because work can then reach production with fewer checks.

## How the switches work

AlphaCI already has a list of features for each client that are turned off (ADR-0009). It is read from a file when the server starts. That decision allows a list from the database in its place, and the checks on pages and requests already follow the list.

1. The list moves to the database of the instance, and the server reads it again every minute. No restart is needed.
2. Each instance asks internal for its own switches once a minute and confirms what it applied. Internal never connects into an instance to change it, so a company does not open anything to us.
3. If internal is down, each instance keeps its last switches.
4. Server settings stay the upper limit. A switch can turn off what the server has, and turn it back on. It cannot add what the server lacks.

## How the overview works

1. Internal asks for the public health of each instance every minute and keeps the answers for 90 days. Every instance already answers this, so it works without updating them.
2. The version and the counts arrive with the request for the switches, so they need an updated instance.
3. After three failed checks the instance counts as not answering, and super admins get a notification. They get another when it works again.

An instance that is stopped on purpose can be marked **Turned off** and raises no alert.

## Security

- Each instance has its own key. It can read its own switches and send its own numbers, and nothing else.
- Someone who took over this page could turn features off and on. They could not read code, sign in or reach a repository.
- Every change is recorded with the person, the instance, the feature and the time, on internal and in the instance.
- Only a super admin adds an instance. Its address must be public and use HTTPS, and requests have a time limit and a size limit.
- At least two people should be super admins.

## Limits

- Internal cannot report that internal itself is down. A free outside monitor covers that.
- Not answering can also mean a network problem between the servers. The page says when the last answer came.
- An instance on an old version shows its health, and its switches show Waiting, until it is updated.
- People with a page open see a change after they reload it.

## Build order

Each step is its own pull request, off by default, and on internal first.

1. **Overview.** The Instances page with the health and history of each instance, for super admins only. A super admin can also give that role from a person's page, which no page does today.
2. **Switches on internal.** The list in the database, the switches on the page, and the audit records. Internal is the only instance that obeys them in this step.
3. **The board on its own.** Split the kanban board from stories and QA, so it gets its own switch.
4. **Switches for the others.** The key, the request once a minute, the confirmation, the version and the counts.
5. **Alerts.** Notifications, and the Turned off mark.
6. **Roll out.** Enterprise after it is reachable and its deployments work. St. Peter through a release, after the company agrees.

## Done when

- A super admin sees all instances on one page, and an Admin does not.
- Turning the board off in one test instance hides it there within two minutes, and the other instances keep it.
- Turning it on again brings back the same stories.
- An instance keeps its switches while internal is down.
- A key of one instance cannot read or change another.
- The page and its requests hold no repository, code or name, which a test checks.

## Open questions

1. Who are the super admins?
2. When a company does not want the kanban board, should the list of stories stay? This plan keeps it, because QA uses it.
3. What is the address of the St. Peter instance, and does the company agree to be switched from here?
4. Is a notification in AlphaCI enough for alerts, or should they also go to email or chat?
