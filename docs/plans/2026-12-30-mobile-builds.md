# Mobile builds in AlphaCI

Date: 2026-12-30. Status: proposed, not built. Baseline: `529afaef`.

Show the signed APK of each branch on the project page, for the internal instance only. The build itself exists: `Alpha-Explora/alphaci-workflow` at `internal-v1` builds, signs and saves APKs for Expo and React Native apps in GitHub Releases.

## What people see

A **Mobile builds** card on Overview, the one tab every role can open. For a mobile project it takes the place of the web deployment preview.

- One row each for UAT, Development and Production, with the version, build date, size and **Download APK**.
- UAT is first for QA, Product owners and admins. Development is first for Developers.
- One line with the latest run. **View pipeline** shows only for roles that have the Pipeline tab.
- States: loading, no build yet, building, failed, and GitHub not reachable. A failed run keeps the last good APK available.
- Web and API projects never show the card.

## Decisions

| Topic | Decision | Reason |
|---|---|---|
| Source | Read GitHub Releases, no new table | Each release already holds the version, branch and APK. |
| Download | The API checks project access, then redirects to GitHub's temporary link | Tested on 2026-12-30. The APK does not pass through Render. |
| Who can download | Everyone with access to the project | QA does not need a GitHub account. This is wider than GitHub's own access. |
| Switch | New capability, off by default, set in `enterprise-internal.env` | The internal instance is an Enterprise edition, so an edition grant alone would reach other customers. |
| Setup | Pull request with the mobile workflow | The current setup commits the web and API pipeline. |

## Steps

### 1. Accept mobile repositories

- Detect `expo` and `react-native` before `react` in `detectNodeProjectType`.
- For those types, register the project and open a pull request with the mobile template. Do not commit the staged web pipeline.
- Install `CI_TOKEN` and `ALPHACI_VALIDATE_URL`, which the template's access check needs.
- List what the Developer still has to set: app ID, API addresses and signing key.
- Build the internal API image with `TEMPLATE_REPO_REF=internal-v1`, because the `v1` mobile templates have no signed release. Only the two mobile templates differ between the refs today.
- Leave `CENTRAL_WORKFLOW_REF` on `v1`. The mobile templates name `internal-v1` themselves, so web and API pipelines do not move.

### 2. API

- `GET /projects/:id/mobile-builds` returns the newest build of each branch and the latest run.
- `GET /projects/:id/mobile-builds/:assetId/download` returns the redirect. The link is never logged or cached.
- Keep the list for 60 seconds, so open pages do not use up the GitHub rate limit.
- Both routes refuse when the capability is off.
- In `mobile-release-publish.yml`, add one machine-readable line to the release notes, so the API does not parse titles.

### 3. Card

- New slice `features/projects/mobile-builds` with `model`, `data`, `view-models` and `views`.
- Reuse the existing `deploy-card` styles.

### 4. Prove it

- Unit tests for the build list, access checks and each state.
- A browser test for each role, on desktop and phone width.
- Link `alphaci-mobile-expo-test` on the internal instance and install the APK on a real phone.
- Then turn the capability on for the internal instance.

## Later

- A form for the app ID, API addresses and signing key, for Developers and admins.
- Production approval by a Product owner. Merging to `main` builds the production APK straight away today.
- Older versions, a QR code, Google Play and iOS.
- Creating new mobile repositories from AlphaCI.

## Risks

- The internal image takes its whole template catalog from `internal-v1`, so that branch must keep receiving updates from `main`.
- The GitHub App must be installed on the app's repository.
