# Mobile builds: remaining work

Date: 2026-12-30. The card, its API and the setup pull request are described in [Mobile builds](../operations/mobile-builds.md). This plan holds what is left.

## Turn it on for the internal instance

- Build the internal API image with `TEMPLATE_REPO_REF=internal-v1` and set `MOBILE_BUILDS_ENABLED=true`.
- Leave `CENTRAL_WORKFLOW_REF` on `v1`, so web and API pipelines do not move.
- Import `alphaci-mobile-expo-test`, open its Overview and install the APK on a real phone.
- Run **Set up builds** once on a mobile repository that has no pipeline.

## Later

- A form for the app ID, API addresses and signing key, for Developers and admins.
- Production approval by a Product owner. Merging to `main` builds the production APK straight away.
- Google Play upload. Needs the developer account and the first release of the app.
- Older versions, a QR code and iOS.
- Creating new mobile repositories from AlphaCI.

## Risks

- The internal image takes its whole template catalog from `internal-v1`, so that branch must keep receiving updates from `main`.
- Downloads are wider than GitHub's own access, because everyone in the project can take an APK.
