import type {
  MobileApp,
  MobileBuild,
  MobileBuildBranch,
  MobileBuildRun,
  MobileFramework,
} from '@alphaci/api-contracts';

import { parseJson } from '#kernel/text/json';
import { z } from 'zod';

export const MOBILE_WORKFLOW_PATH = '.github/workflows/alphaci-mobile.yml';
export const MOBILE_SETUP_BRANCH = 'alphaci/mobile-builds';
export const MOBILE_RELEASE_WORKFLOW = 'mobile-release-publish.yml';
export const MOBILE_APP_PATH_VARIABLE = 'MOBILE_APP_PATH';

export const MOBILE_TEMPLATES: Readonly<Record<MobileFramework, string>> = {
  expo: 'expo-service-pipeline',
  'react-native': 'react-native-service-pipeline',
};

const BRANCHES: readonly MobileBuildBranch[] = ['uat', 'dev', 'main'];
const BUILD_TAG = /-(dev|uat|main)-v(.+)-(\d{1,10})$/;
const RELEASE_EVENTS: readonly string[] = ['push', 'workflow_dispatch'];

const PackageJsonSchema = z.object({
  dependencies: z.record(z.string(), z.unknown()).optional(),
});

export interface MobileRelease {
  tagName: string;
  publishedAt: string | null;
  assets: ReadonlyArray<{ id: number; name: string; size: number }>;
}

export interface MobileWorkflowRun {
  headBranch: string;
  workflowPath: string | null;
  event: string;
  status: string;
  conclusion: string | null;
  createdAt: string;
  updatedAt: string;
}

export function isMobileTemplate(templateId: string | null | undefined) {
  return frameworkOfTemplate(templateId) !== null;
}

export function frameworkOfTemplate(
  templateId: string | null | undefined,
): MobileFramework | null {
  if (templateId === MOBILE_TEMPLATES.expo) return 'expo';
  return templateId === MOBILE_TEMPLATES['react-native']
    ? 'react-native'
    : null;
}

function isBuildBranch(value: string | undefined): value is MobileBuildBranch {
  return BRANCHES.some((branch) => branch === value);
}

export function detectMobileFramework(
  packageJsonRaw: string | null,
): MobileFramework | null {
  if (!packageJsonRaw) return null;
  try {
    const { dependencies = {} } = parseJson(
      PackageJsonSchema,
      packageJsonRaw,
      'package.json',
    );
    if (dependencies['next']) return null;
    if (dependencies['expo']) return 'expo';
    if (dependencies['react-native']) return 'react-native';
    return null;
  } catch {
    return null;
  }
}

function buildOf(release: MobileRelease): MobileBuild | null {
  const [, branch, versionName, versionCode] =
    BUILD_TAG.exec(release.tagName) ?? [];
  const apk = release.assets.find((asset) => asset.name.endsWith('.apk'));
  if (!isBuildBranch(branch) || !versionName || !apk || !release.publishedAt) {
    return null;
  }
  return {
    branch,
    versionName,
    versionCode: Number(versionCode),
    assetId: apk.id,
    sizeBytes: apk.size,
    publishedAt: release.publishedAt,
  };
}

export function newestBuilds(
  releases: readonly MobileRelease[],
): MobileBuild[] {
  const builds = releases
    .map(buildOf)
    .filter((build): build is MobileBuild => build !== null)
    .sort((left, right) => right.publishedAt.localeCompare(left.publishedAt));
  return BRANCHES.flatMap(
    (branch) => builds.find((build) => build.branch === branch) ?? [],
  );
}

function runStatus(run: MobileWorkflowRun): MobileBuildRun['status'] {
  if (run.status !== 'completed') return 'running';
  if (run.conclusion === 'success') return 'passed';
  return run.conclusion === 'cancelled' ? 'cancelled' : 'failed';
}

function isReleaseRun(run: MobileWorkflowRun): boolean {
  return isBuildBranch(run.headBranch) && RELEASE_EVENTS.includes(run.event);
}

export function hasMobileRun(runs: readonly MobileWorkflowRun[]): boolean {
  return runs.some(
    (run) => isReleaseRun(run) && run.workflowPath === MOBILE_WORKFLOW_PATH,
  );
}

export function latestMobileRun(
  runs: readonly MobileWorkflowRun[],
): MobileBuildRun | null {
  const candidates = runs.filter(isReleaseRun);
  const run =
    candidates.find((entry) => entry.workflowPath === MOBILE_WORKFLOW_PATH) ??
    candidates[0];
  if (!run || !isBuildBranch(run.headBranch)) return null;
  const status = runStatus(run);
  return {
    branch: run.headBranch,
    status,
    startedAt: run.createdAt,
    finishedAt: status === 'running' ? null : run.updatedAt,
  };
}

export function setupPullRequestBody(
  app: MobileApp,
  otherWorkflows: readonly string[],
): string {
  const where = app.path === '.' ? '' : ` in \`${app.path}\``;
  return [
    `Adds the AlphaCI workflow that checks, builds and signs the ${app.framework === 'expo' ? 'Expo' : 'React Native'} app${where} for Android.`,
    '',
    ...(app.problems.length > 0
      ? [
          'Change these in the app before the first APK. Without them the release fails:',
          '',
          ...app.problems.map((problem) => `- [ ] ${problem}`),
          '',
        ]
      : []),
    ...(otherWorkflows.length > 0
      ? [
          'These workflows also run mobile jobs. Remove or disable them, or both will run:',
          '',
          ...otherWorkflows.map((path) => `- \`${path}\``),
          '',
        ]
      : []),
    'Checks run as soon as this is merged. Set these under Settings, Secrets and variables, Actions to get an APK:',
    '',
    '- Variable `ANDROID_APPLICATION_ID`, for example `com.company.app`',
    '- Variables `MOBILE_API_URL_DEV`, `MOBILE_API_URL_UAT` and `MOBILE_API_URL_MAIN`',
    '- Secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS`',
    '- Variable `ANDROID_RELEASE_ENABLED` set to `true`',
    '',
    ...(app.settings.length > 0
      ? [
          `The app also reads ${app.settings.map((name) => `\`${name}\``).join(', ')}. Set them in the variables \`MOBILE_ENV_DEV\`, \`MOBILE_ENV_UAT\` and \`MOBILE_ENV_MAIN\`, one \`NAME=value\` a line. Anyone can read them in the app, so use public values only.`,
          '',
        ]
      : []),
    'Keep a backup of the keystore. Without it, a new APK cannot update an installed one.',
  ].join('\n');
}
