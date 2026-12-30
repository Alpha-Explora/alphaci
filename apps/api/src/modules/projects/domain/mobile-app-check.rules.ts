import type { MobileApp, MobileFramework } from '@alphaci/api-contracts';

import { MOBILE_WORKFLOW_PATH } from './mobile-builds.rules';

type RepoFiles = Readonly<Record<string, string | null>>;

const MAX_APP_DEPTH = 3;
const MAX_PACKAGES = 12;
const MAX_SOURCES = 10;
const MAX_WORKFLOWS = 10;
const LOCKFILES = ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml'];
const APP_CONFIGS = ['ts', 'js', 'mjs', 'cjs'].map(
  (ext) => `app.config.${ext}`,
);
const GRADLE_FILES = [
  'android/app/build.gradle',
  'android/app/build.gradle.kts',
];
const SKIPPED_FOLDER =
  /(^|\/)(node_modules|android|ios|dist|build|coverage|__tests__|tests?|\.[^/]+)\//;
const SETTINGS_SOURCE =
  /(^|\/)[^/]*(config|env|constant|api|client|http|url)[^/]*\.(ts|tsx|js|mjs)$/i;
const WORKFLOW_FILE = /^\.github\/workflows\/[^/]+\.ya?ml$/;
const MOBILE_WORKFLOW =
  /\bexpo\b|react-native|gradlew|maestro|pipeline-mobile|mobile-pipeline/i;
const AUTOMATIC_TRIGGER =
  /^\s*(push|pull_request)\s*:|^on:.*(push|pull_request)/m;

const EXPO_SETTINGS = [
  'ALPHACI_APPLICATION_ID',
  'ALPHACI_VERSION_CODE',
  'ALPHACI_VERSION_NAME',
];
const GRADLE_SETTINGS = [
  'alphaciApplicationId',
  'alphaciVersionCode',
  'alphaciVersionName',
];
const API_ADDRESS: Readonly<Record<MobileFramework, string>> = {
  expo: 'EXPO_PUBLIC_API_BASE_URL',
  'react-native': 'RN_PUBLIC_API_BASE_URL',
};

function inApp(appPath: string, file: string): string {
  return appPath === '.' ? file : `${appPath}/${file}`;
}

function depth(path: string): number {
  return path.split('/').length;
}

function byDepth(left: string, right: string): number {
  return depth(left) - depth(right) || left.localeCompare(right);
}

export function packageFiles(paths: readonly string[]): string[] {
  return paths
    .filter(
      (path) =>
        (path === 'package.json' || path.endsWith('/package.json')) &&
        depth(path) <= MAX_APP_DEPTH + 1 &&
        !SKIPPED_FOLDER.test(path),
    )
    .sort(byDepth)
    .slice(0, MAX_PACKAGES);
}

export function appPathOf(packageFile: string): string {
  return packageFile === 'package.json'
    ? '.'
    : packageFile.slice(0, -'/package.json'.length);
}

export function appFilesToRead(
  appPath: string,
  paths: readonly string[],
): string[] {
  const known = new Set(paths);
  const settings = [...APP_CONFIGS, ...GRADLE_FILES, 'babel.config.js']
    .map((file) => inApp(appPath, file))
    .filter((file) => known.has(file));
  const prefix = appPath === '.' ? '' : `${appPath}/`;
  const sources = paths
    .filter(
      (path) =>
        path.startsWith(prefix) &&
        !settings.includes(path) &&
        !SKIPPED_FOLDER.test(path) &&
        SETTINGS_SOURCE.test(path),
    )
    .sort(byDepth)
    .slice(0, MAX_SOURCES);
  return [...settings, ...sources];
}

export function workflowFilesToRead(paths: readonly string[]): string[] {
  return paths
    .filter((path) => WORKFLOW_FILE.test(path) && path !== MOBILE_WORKFLOW_PATH)
    .slice(0, MAX_WORKFLOWS);
}

export function otherMobileWorkflows(files: RepoFiles): string[] {
  return Object.entries(files)
    .filter(
      ([path, content]) =>
        WORKFLOW_FILE.test(path) &&
        content !== null &&
        MOBILE_WORKFLOW.test(content) &&
        AUTOMATIC_TRIGGER.test(content),
    )
    .map(([path]) => path);
}

function settingsProblem(
  file: string,
  content: string | null | undefined,
  settings: readonly string[],
): string[] {
  const missing = settings.filter((name) => !content?.includes(name));
  return missing.length > 0 ? [`${file} must read ${missing.join(', ')}.`] : [];
}

function releaseProblems(
  appPath: string,
  framework: MobileFramework,
  known: ReadonlySet<string>,
  files: RepoFiles,
): string[] {
  const gradle = GRADLE_FILES.map((file) => inApp(appPath, file)).find((file) =>
    known.has(file),
  );
  if (gradle) {
    return settingsProblem(gradle, files[gradle], [
      ...GRADLE_SETTINGS,
      ...(framework === 'react-native' ? ['alphaciUnsigned'] : []),
    ]);
  }
  if (framework === 'react-native') {
    return [
      `Commit the ${inApp(appPath, 'android')} folder. React Native needs it to build.`,
    ];
  }
  const config = APP_CONFIGS.map((file) => inApp(appPath, file)).find((file) =>
    known.has(file),
  );
  return config
    ? settingsProblem(config, files[config], EXPO_SETTINGS)
    : [
        `Add ${inApp(appPath, 'app.config.ts')} that reads ${EXPO_SETTINGS.join(', ')}. app.json cannot read them.`,
      ];
}

export function checkMobileApp(
  app: Pick<MobileApp, 'path' | 'framework'>,
  paths: readonly string[],
  files: RepoFiles,
): MobileApp {
  const known = new Set(paths);
  const problems = releaseProblems(app.path, app.framework, known, files);
  const address = API_ADDRESS[app.framework];
  const reads = appFilesToRead(app.path, paths);
  if (!reads.some((file) => files[file]?.includes(address))) {
    problems.push(
      `No use of ${address} was found. The app must take its API address from it.`,
    );
  }
  if (!LOCKFILES.some((file) => known.has(inApp(app.path, file)))) {
    problems.push(
      `Commit a lockfile, such as ${inApp(app.path, 'package-lock.json')}.`,
    );
  }
  return { ...app, problems };
}
