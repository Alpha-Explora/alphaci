---
type: "Runbook"
title: "Mobile builds"
description: "How a project shows, sets up and downloads the signed Android builds of an Expo or React Native repository, and how to turn it on."
tags: [mobile, android, projects, operations]
status: draft
sources:
  - id: mobile-builds-service
    resource: "apps/api/src/modules/projects/application/mobile-builds/mobile-builds.service.ts"
    title: "Mobile builds service"
  - id: mobile-builds-card
    resource: "apps/web/src/features/projects/mobile-builds/views/mobile-builds-card.tsx"
    title: "Mobile builds card"
---

# Mobile builds

For a repository whose root `package.json` lists `expo` or `react-native`, Overview shows a **Mobile builds** card in place of the web environments. A repository that also lists `next` counts as a web app. Every other repository keeps its Overview.

The workflow in the repository builds and signs the APK and saves it in GitHub Releases. AlphaCI reads those releases and stores no builds of its own.

## What the card shows

- One row for each of UAT, Development and Production: the newest version, its build time, the Google Play track and **Download APK**. Development is first for Developers, UAT for everyone else.
- Google Play reads "Not connected". AlphaCI does not upload to Google Play.
- The latest pipeline run. A failed run leaves the last good APK in place.

Everyone who can open the project can download its APKs, without a GitHub account.

## Turn on

1. Build the API image with `TEMPLATE_REPO_REF=internal-v1`. The mobile templates on `v1` have no signed release, and setup answers `409 MOBILE_TEMPLATES_MISSING` without them. Leave `CENTRAL_WORKFLOW_REF` as it is: the mobile templates name their own ref.
2. Set `MOBILE_BUILDS_ENABLED=true` on the API. It is off by default. The capability `projects.mobile-builds` belongs to the Enterprise edition.
3. Install the GitHub App on the repository.

## Set up a repository

1. Import the repository. It joins the project without a pipeline.
2. On Overview, a Developer or admin selects **Set up builds**. AlphaCI creates `dev` and `uat` when they are missing, installs the secrets its access check needs, and opens a pull request into `dev` that adds `.github/workflows/alphaci-mobile.yml`.
3. In the GitHub repository, set `ANDROID_APPLICATION_ID`, the three `MOBILE_API_URL_*` addresses, the signing key secrets and `ANDROID_RELEASE_ENABLED=true`. The card and the pull request list them.
4. Merge the pull request.

Keep a backup of the signing key. An APK signed with another key cannot update an installed one.

A repository that already saves signed APKs with its own workflow needs only the import. Its builds and runs show at once, although AlphaCI added no pipeline.

The web and API pipeline tools answer `409 MOBILE_PIPELINE` for these repositories, and Pipeline shows only the runs.

## API

| Route | Answer |
|---|---|
| `GET /api/v1/projects/:projectId/mobile-builds` | Framework, setup state, newest build of each branch, latest run |
| `GET /api/v1/projects/:projectId/mobile-builds/:assetId/download-link` | A temporary GitHub address for one listed build |
| `POST /api/v1/projects/:projectId/mobile-builds/setup` | The number of the setup pull request |

Access to the project is checked on every request. What GitHub answered is kept in memory for 60 seconds per repository. The APK goes from GitHub to the browser and does not pass through the API.
