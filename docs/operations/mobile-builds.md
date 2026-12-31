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
  - id: qa-mobile-apps-service
    resource: "apps/api/src/modules/projects/application/qa-runs/qa-mobile-apps.service.ts"
    title: "Mobile apps under test"
---

# Mobile builds

For an imported repository with a `package.json` that lists `expo` or `react-native`, at its root or up to three folders deep, Overview shows a **Mobile builds** card in place of the web environments. A `package.json` that also lists `next` counts as a web app. A repository with a web or API pipeline keeps its Overview, and AlphaCI does not look for mobile apps in it.

The workflow in the repository builds and signs the APK and saves it in GitHub Releases. AlphaCI reads those releases and stores no builds of its own.

## What the card shows

- One row for each of UAT, Development and Production: the newest version, its build time, the Google Play track and **Download APK**. Development is first for Developers, UAT for everyone else.
- Google Play reads "Not connected". AlphaCI does not upload to Google Play.
- The latest pipeline run. A failed run leaves the last good APK in place.

Everyone who can open the project can download its APKs, without a GitHub account.

Hosting offers no web service for these repositories. It points to Mobile builds.

## Testing an app in QA Studio

QA Studio and PO Studio show the UAT APK of each mobile app of the Project where a website shows its page. A Project with both has a switch between **Website** and **Mobile app**. On a computer, a QR code opens the page on a phone, which asks to sign in.

AlphaCI compares the commit an APK was built from with the `uat` commit of the QA run, or with the newest `uat` commit before a run starts:

| The page says | When |
|---|---|
| This is the build you are testing | The APK was built from that commit, or the pipeline passed on it and had nothing to build |
| A newer build is running | The pipeline still runs on that commit. The page looks again every 30 seconds |
| The newest build did not finish | The pipeline failed or was cancelled on that commit |
| No APK of this version | The pipeline did not run on that commit, or saved no APK |

QA can sign off **Approved** only when every mobile app of the run is in the first state. Other verdicts do not wait. The API checks this again when QA signs off and answers `409 QA_MOBILE_BUILD_NOT_READY`, or `503 QA_MOBILE_BUILDS_UNREADABLE` when GitHub does not answer. Merging to `main` needs that approval, and an admin can still merge without it by recording a reason.

A mobile repository without a pipeline is not shown there and does not hold the approval.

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
| `GET /api/v1/delivery-projects/:deliveryProjectId/mobile-apps` | The UAT APK of each mobile app of a Project, its state, and what holds the approval. Takes `?runId=` |

Access to the project is checked on every request. What GitHub answered is kept in memory for 60 seconds per repository. The APK goes from GitHub to the browser and does not pass through the API.
