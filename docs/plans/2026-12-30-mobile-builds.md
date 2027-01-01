# Mobile builds: remaining work

Date: 2026-12-30, last changed 2027-01-01. The card, its API, the setup pull request and testing in QA Studio are described in [Mobile builds](../operations/mobile-builds.md). This plan holds what is left.

## Scope: internal first

Mobile builds run on the internal instance only. Everything below is built and tried there first.

- The mobile workflows stay on `internal-v1`. `main` and `v1` of the workflow repository do not change, so web, API and .NET projects keep their pipelines.
- `MOBILE_BUILDS_ENABLED` stays off on every other instance.
- Moving to other instances is a separate decision, after a real app has gone from `dev` to `main` on internal and its APK has been installed on a phone.

## Next

- Install a UAT APK on a real Android phone. So far the app has only run on an emulator.
- Take one real app through the whole flow, for example PakiPark. Its test copy builds. The real repository still needs small code fixes, an Expo upgrade and a restricted or new Google Maps key.

## On hold: a form for the mobile settings

Decided on 2027-01-01 to wait. Only test apps exist, and the values are entered once for each app.

Today a Developer or admin enters eight values in the GitHub repository, under Settings, Secrets and variables, Actions:

| Setting | GitHub name | Kind |
|---|---|---|
| App ID | `ANDROID_APPLICATION_ID` | Variable |
| API addresses | `MOBILE_API_URL_DEV`, `MOBILE_API_URL_UAT`, `MOBILE_API_URL_MAIN` | Variables |
| Signing key | `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` | Secrets |
| Turn APKs on | `ANDROID_RELEASE_ENABLED` | Variable |

The form would sit on the Mobile builds card and save the same values to GitHub.

**Build it when** one of these is true:

- Real apps are set up regularly.
- The people who set them up cannot open the GitHub settings.
- Wrong values keep failing builds.

**What it must do:**

- Only Developers and admins can open it, the same rule as **Set up builds**.
- Check the App ID and the addresses before saving. The App ID cannot change once the app is on Google Play.
- Send the signing key straight to GitHub secrets. AlphaCI does not store it, log it or show it again.
- Say which values are set, without showing the secret ones.
- Warn before replacing a signing key. An APK signed with another key cannot update an installed one.
- Optional: the public settings in `MOBILE_ENV_DEV`, `MOBILE_ENV_UAT` and `MOBILE_ENV_MAIN`.

## Later

- Production approval by a Product owner. Merging to `main` builds the production APK straight away.
- Google Play upload. Needs the developer account and the first release of the app.
- Older versions and iOS.
- Creating new mobile repositories from AlphaCI.

## Risks

- The internal image takes its whole template catalog from `internal-v1`, so that branch must keep receiving updates from `main`.
- Downloads are wider than GitHub's own access, because everyone in the project can take an APK.
