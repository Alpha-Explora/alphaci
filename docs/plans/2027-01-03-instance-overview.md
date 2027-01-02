# See every AlphaCI instance in one place

Date: 2027-01-03. Planned. Nothing here is built. This replaces the earlier super admin plan, which went further than what was asked.

## Goal

Alpha Explora has several AlphaCI instances, such as internal, enterprise and St. Peter. A super admin sees on one page whether each one works, which version it runs and what needs attention.

The instances stay separate. Each keeps its own database, users, GitHub access and admins, as today.

## Scope

| Part of this plan | Left out |
|---|---|
| See every instance on one page | Joining clients into one instance |
| A history of when each was down | Changing anything in another instance |
| An alert when one stops working | Signing in to another instance from the page |
| | Reading a client's code, secrets, names or test data |

A super admin views every instance. An Admin manages their own instance and does not see this page.

## What the page shows

It lives on the internal instance, in the Admin pages, as an **Instances** tab. Each instance is one row, with problems first. Opening a row shows its history and details.

| Information | Needs a change in the other instance |
|---|---|
| Working, has a problem, or not answering | No |
| Whether its database works | No |
| How long it has been running | No |
| Down time over the last 30 days | No |
| Which version it runs, and how far behind it is | Yes. Only an instance on Render reports it today |
| Failed pipelines and deployments in the last day | Yes |
| Background work that is stuck or failed | Yes |
| Number of users, Projects and repositories | Yes |
| GitHub organizations and whether their access works | Yes |

The first four use `GET /api/v1/health`, which every instance already answers. So the first version can work without updating the others.

An instance that is stopped on purpose, such as the enterprise server at night, can be marked **Turned off**. It then raises no alert.

## How it works

1. A super admin adds an instance by its name and address.
2. Internal asks each instance for its health every minute and keeps the answers for 90 days.
3. After three failed checks in a row the instance counts as not answering. Super admins get a notification, and another when it works again.
4. For the details, an instance has a read key. Internal sends it with its request, and gets back counts and states.

## Security

- The read key opens one summary and nothing else. It cannot change anything or sign anyone in.
- Each instance has its own key, stored encrypted on internal. A client can remove it at any time, and the basic health stays visible as it is today.
- The summary has numbers and states. Names of people, Projects and repositories stay in the instance.
- Only a super admin adds an instance. The address must be public and use HTTPS, and the request has a short time limit and a size limit.

## Limits

- Internal cannot report that internal itself is down. A free outside monitor on its health address covers that.
- Not answering can also mean a network problem between the two servers. The page says when the last answer came.
- An instance on an old version shows its health only, until it is updated.

## What exists today

Checked on `main` at `9ac98b3c`.

- `GET /api/v1/health` is public on every instance.
- The super admin role exists in `identity.platform_admins`. It is given from the command line or by an API call, and no page does it.
- Notifications and the Admin tabs exist and can be used here.
- Nothing stores health over time, and no instance knows about another.

## Build order

Each step is its own pull request, off by default, and on internal first.

1. **Instances page.** Add, edit and remove an instance, check its health every minute, and show the history. Visible to super admins only. A super admin can also give that role from a person's page.
2. **Alerts.** Notifications when an instance stops and when it works again, and the Turned off mark.
3. **Version.** Every build carries its version, and the page shows which instances are behind.
4. **Details.** The read key and the summary of pipelines, deployments, background work, counts and GitHub organizations.
5. **Roll out the details.** Enterprise after its deployments work again. St. Peter through a release, after the client agrees.

Steps 1 and 2 already answer "is every instance working?" for all of them.

## Done when

- A super admin sees all instances on one page, and an Admin does not.
- Stopping a test instance shows within five minutes and sends one notification.
- One slow or broken instance does not delay the checks of the others.
- A removed or wrong read key hides the details and keeps the health.
- The summary holds no names, code or secrets, which a test checks.

## Open questions

1. Who are the super admins?
2. What is the address of the St. Peter instance, and does the client agree to share the details in step 4?
3. Is a notification in AlphaCI enough, or should alerts also go to email or chat?
