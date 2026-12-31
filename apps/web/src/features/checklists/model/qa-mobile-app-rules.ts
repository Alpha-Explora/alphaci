import type { QaMobileApp } from '@/shared/api/contracts';

export type StudioContent = 'page' | 'apps';

export interface MobileAppStatus {
  tone: 'ok' | 'warn' | 'danger';
  label: string;
  note: string | null;
  downloadLabel: string;
}

const OLDER = 'Download older APK';

export function mobileAppStatus(app: QaMobileApp): MobileAppStatus {
  if (app.state === 'ready') {
    return {
      tone: 'ok',
      label: 'This is the build you are testing',
      note:
        app.build?.commitSha === app.commitSha
          ? null
          : 'The app has not changed since this APK was built.',
      downloadLabel: 'Download APK',
    };
  }
  if (app.state === 'building') {
    return {
      tone: 'warn',
      label: app.build ? 'A newer build is running' : 'The build is running',
      note: app.build
        ? 'The code changed after this APK was built. Wait for the new one before you approve.'
        : 'The APK shows here when it is ready.',
      downloadLabel: OLDER,
    };
  }
  if (app.state === 'failed') {
    return {
      tone: 'danger',
      label: 'The newest build did not finish',
      note: 'A Developer can see why in Pipeline. Approval waits for a working build.',
      downloadLabel: OLDER,
    };
  }
  return {
    tone: 'warn',
    label: 'No APK of this version',
    note: 'Its pipeline has to run on uat first. Approval waits for the APK.',
    downloadLabel: OLDER,
  };
}

export function appName(app: Pick<QaMobileApp, 'repoFullName'>): string {
  return app.repoFullName.split('/').pop() ?? app.repoFullName;
}

export function appsInOrder(
  apps: readonly QaMobileApp[],
  projectId: string,
): QaMobileApp[] {
  return [...apps].sort(
    (left, right) =>
      Number(right.projectId === projectId) -
      Number(left.projectId === projectId),
  );
}

export function waitsForBuild(apps: readonly QaMobileApp[]): boolean {
  return apps.some((app) => app.state !== 'ready');
}

export function studioContent(input: {
  hasPage: boolean;
  hasApps: boolean;
  chosen: StudioContent | null;
}): StudioContent {
  if (!input.hasApps) return 'page';
  return input.hasPage ? (input.chosen ?? 'page') : 'apps';
}
