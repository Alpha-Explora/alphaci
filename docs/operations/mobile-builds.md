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

For an imported repository with a `package.json` that lists `expo` or `react-native`, at its root or up to three folders deep, Overview shows a **Mobile builds** card in place of the web environments. A `package.json` that also lists `next` counts as a web app. A repository with a web or API pipeline keeps its Overview, and AlphaCI does not look for mobile apps in it.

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
2. On Overview, a Developer or admin chooses where `dev` starts from, when the repository has no `dev` branch, and the app, when there are several. AlphaCI suggests the default branch, or the first of five other branches that holds a mobile app.
3. They select **Set up builds**. AlphaCI creates `dev` and `uat` when they are missing, installs the secrets its access check needs, saves the folder in the `MOBILE_APP_PATH` variable, and opens a pull request into `dev` that adds `.github/workflows/alphaci-mobile.yml`.
4. Change what the card and the pull request list for the app (see below).
5. In the GitHub repository, set `ANDROID_APPLICATION_ID`, the three `MOBILE_API_URL_*` addresses, the signing key secrets and `ANDROID_RELEASE_ENABLED=true`. Put other public settings of the app, such as a Supabase address, in `MOBILE_ENV_DEV`, `MOBILE_ENV_UAT` and `MOBILE_ENV_MAIN`, one `EXPO_PUBLIC_NAME=value` a line. Anyone can read them in the app.
6. Merge the pull request.

Keep a backup of the signing key. An APK signed with another key cannot update an installed one.

### What the check covers

- Settings that `app.config.ts` or `android/app/build.gradle` does not read, and a missing lockfile.
- A `package-lock.json` that does not match `package.json`, or that leaves out packages for other systems. npm on Windows can write such a file, and `npm ci` then fails on Linux.
- Packages with high or critical security issues, which the security check fails on. AlphaCI sends the names and versions of packages from the public npm registry to npm, and none from a private registry. When npm does not answer in 8 seconds, the card says that this was not checked. Yarn and pnpm lockfiles are not checked.
- Other mobile workflows that would run too, and other public settings the app reads.

The check reads files as text, so it can miss a setting that the app reads in an unusual way. It does not run the app's tests. The pull request does. It never stops the setup.

One repository builds one app. To build another one of its apps, change `MOBILE_APP_PATH`.

A repository that already saves signed APKs with its own workflow needs only the import. Its builds and runs show at once, although AlphaCI added no pipeline.

The web and API pipeline tools answer `409 MOBILE_PIPELINE` for these repositories, and Pipeline shows only the runs.

## API

| Route | Answer |
|---|---|
| `GET /api/v1/projects/:projectId/mobile-builds` | Framework, setup state, newest build of each branch, latest run. Before setup, also the branches to start from, each app with what it must change, and other mobile workflows. Takes `?branch=` |
| `GET /api/v1/projects/:projectId/mobile-builds/:assetId/download-link` | A temporary GitHub address for one listed build |
| `POST /api/v1/projects/:projectId/mobile-builds/setup` | The number of the setup pull request. Takes `appPath`, needed when there are several apps, and `sourceBranch` |

Access to the project is checked on every request. What GitHub answered is kept in memory for 60 seconds per repository. The APK goes from GitHub to the browser and does not pass through the API.
