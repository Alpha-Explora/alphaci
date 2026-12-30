import type {
  AppRole,
  MobileApp,
  MobileBuild,
  MobileBuildBranch,
  MobileBuildRun,
  MobileBuildsResponse,
  MobileFramework,
} from '@/shared/api/contracts';

export interface MobileEnvironment {
  branch: MobileBuildBranch;
  name: string;
  playTrack: string;
}

export interface MobileBuildRow extends MobileEnvironment {
  build: MobileBuild | null;
}

const ENVIRONMENTS: readonly MobileEnvironment[] = [
  { branch: 'uat', name: 'UAT', playTrack: 'Closed testing' },
  { branch: 'dev', name: 'Development', playTrack: 'Internal testing' },
  { branch: 'main', name: 'Production', playTrack: 'Production' },
];

const MOBILE_TEMPLATES: readonly string[] = [
  'expo-service-pipeline',
  'react-native-service-pipeline',
];

export const RELEASE_SETTINGS: ReadonlyArray<{ label: string; names: string }> =
  [
    { label: 'App ID', names: 'ANDROID_APPLICATION_ID' },
    {
      label: 'API addresses',
      names: 'MOBILE_API_URL_DEV, MOBILE_API_URL_UAT, MOBILE_API_URL_MAIN',
    },
    {
      label: 'Signing key',
      names:
        'ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS',
    },
    { label: 'Turn APKs on', names: 'ANDROID_RELEASE_ENABLED = true' },
  ];

export function isMobileTemplate(
  templateId: string | null | undefined,
): boolean {
  return templateId != null && MOBILE_TEMPLATES.includes(templateId);
}

export function frameworkLabel(framework: MobileFramework): string {
  return framework === 'expo' ? 'Expo' : 'React Native';
}

export function hasMobilePipeline(
  mobile: MobileBuildsResponse | null,
): boolean {
  return Boolean(mobile?.framework) && mobile?.setup === 'ready';
}

export function appLabel(app: MobileApp): string {
  const folder = app.path === '.' ? 'Main folder' : app.path;
  return `${folder} (${frameworkLabel(app.framework)})`;
}

export function platformLabel(mobile: MobileBuildsResponse | null): string {
  if (!mobile?.framework) return 'Android';
  return mobile.apps.length > 1
    ? `Android, ${String(mobile.apps.length)} apps`
    : `Android, ${frameworkLabel(mobile.framework)}`;
}

export function workflowName(path: string): string {
  return path.split('/').pop() ?? path;
}

export function mobileBuildRows(
  builds: readonly MobileBuild[],
  appRole: AppRole | null | undefined,
): MobileBuildRow[] {
  const first: MobileBuildBranch = appRole === 'member' ? 'dev' : 'uat';
  return [...ENVIRONMENTS]
    .sort(
      (left, right) =>
        Number(right.branch === first) - Number(left.branch === first),
    )
    .map((environment) => ({
      ...environment,
      build:
        builds.find((build) => build.branch === environment.branch) ?? null,
    }));
}

export function versionLabel(build: MobileBuild): string {
  return `${build.versionName} (${String(build.versionCode)})`;
}

export function sizeLabel(bytes: number): string {
  return `${String(Math.max(1, Math.round(bytes / 1_048_576)))} MB`;
}

export function latestRunLabel(run: MobileBuildRun): string {
  const where = `on ${run.branch}`;
  if (run.status === 'running') return `Pipeline running ${where}`;
  if (run.status === 'passed') return `Latest pipeline passed ${where}`;
  if (run.status === 'cancelled') return `Latest pipeline cancelled ${where}`;
  return `Latest pipeline failed ${where}`;
}

export function latestRunTone(
  run: MobileBuildRun,
): 'ok' | 'pending' | 'danger' | 'idle' {
  if (run.status === 'running') return 'pending';
  if (run.status === 'passed') return 'ok';
  return run.status === 'failed' ? 'danger' : 'idle';
}
