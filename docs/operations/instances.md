---
type: "Runbook"
title: "Instances overview"
description: "How a super admin sees whether each AlphaCI instance works and when it was down, and how to turn the page on."
tags: [instances, admin, operations, monitoring]
status: draft
sources:
  - id: instances-service
    resource: "apps/api/src/modules/platform-ops/instances/application/instances.service.ts"
    title: "Instances service"
  - id: instance-health-rules
    resource: "apps/api/src/modules/platform-ops/instances/domain/instance-health.rules.ts"
    title: "Instance health rules"
  - id: admin-instances-view
    resource: "apps/web/src/features/admin/instances/views/admin-instances-view.tsx"
    title: "Instances page"
---

# Instances overview

A super admin sees **Instances** in Admin. It lists the AlphaCI instances they added and whether each one works. Admins do not see the page.

The page reads only `GET /api/v1/health`, which every instance answers in public. It gives no access to an instance, and nothing needs to change there.

## What it shows

| State | Meaning |
|---|---|
| Working | It answers, and its database works |
| Has a problem | It answers, and reports a problem |
| Not answering | It gives no answer, or one that is not from AlphaCI |
| Not checked | Its first check is not done |

Each row also has the last answer, the share of the last 30 days it was up, how long it has been running, and its version. Only an instance on Render reports a version today.

## How it checks

- Internal asks every instance once a minute. One slow instance does not delay the others.
- An instance that works counts as down after three failed checks in a row. Its down time then starts at the first of them.
- Each down time is one row, kept for 90 days after it ends. A check that works adds no row.
- A check waits 10 seconds at most, does not follow redirects, and reads at most 64 KB.
- An address must use HTTPS and lead to a public address. This is checked again at every request.

Adding, changing and removing an instance are in the admin access log. Removing one takes it off the list and changes nothing on the instance.

## Limits

- This instance cannot report that it is down itself. Use an outside monitor for that.
- Time when this instance was down counts as up for the others, because nothing checked them.
- Not answering can also mean a network problem between the two servers.

## Turn it on

1. Apply `20270105000000_instances.sql`.
2. Set `INSTANCE_OVERVIEW_ENABLED=true` on the API, on one instance only. It is off by default. The capability `platform.instances` belongs to the Enterprise edition.

A super admin gives the role to someone else on that person's page in Admin. The first one comes from `alphaci-ctl admin-grant`.
