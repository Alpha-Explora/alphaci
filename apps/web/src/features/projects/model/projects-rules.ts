import { ApiError } from '@/shared/api/request';

import type {
  ProjectBranchPreview,
  ProjectBranchPreviewSurface,
  ProjectPreviewsResponse,
} from './projects-types';

export function projectStatusLabel(status: string): string {
  return status === 'connected' ? 'Pipeline not set up' : status;
}

export function projectStatusVariant(status: string): string {
  if (status === 'connected') return 'connected';
  if (status === 'provisioned') return 'provisioned';
  if (status === 'provisioning' || status === 'pending') return 'provisioning';
  return 'failed';
}

export function isExternalRepo(
  repoFullName: string,
  enforcedOrg?: string,
): boolean {
  if (!enforcedOrg) return false;
  return (
    repoFullName.split('/')[0]?.toLowerCase() !== enforcedOrg.toLowerCase()
  );
}

export function toOverviewError(cause: unknown): string {
  if (cause instanceof ApiError && cause.status === 404) {
    return 'This project could not be found. It may have been disconnected.';
  }
  return 'Could not load this project. Please retry.';
}

export function routeProjectId(
  params: { projectId?: string } | null | undefined,
): string {
  return params?.projectId ?? '';
}

export function overviewProject<T>(
  overview: { project: T } | null | undefined,
): T | null {
  return overview?.project ?? null;
}

export function projectRepoFullName(
  project: { repoFullName?: string } | null,
): string | null {
  return project?.repoFullName ?? null;
}

export function isSignedInMember(status: string, guest: boolean): boolean {
  return status === 'signed-in' && !guest;
}

export type PreviewStatusTone = 'ok' | 'pending' | 'danger';

const PREVIEW_STATUS_LABELS: Record<ProjectBranchPreview['status'], string> = {
  queued: 'Queued',
  building: 'Building',
  ready: 'Live',
  failed: 'Failed',
  canceled: 'Canceled',
  superseded: 'Replaced',
  unknown: 'Unknown',
  not_deployed: 'Not deployed yet',
  suspended: 'Suspended',
};

export function previewStatusLabel(
  status: ProjectBranchPreview['status'],
): string {
  return PREVIEW_STATUS_LABELS[status];
}

const DANGER_STATUSES: ReadonlySet<ProjectBranchPreview['status']> = new Set([
  'failed',
  'canceled',
  'suspended',
]);

export function previewStatusTone(
  status: ProjectBranchPreview['status'],
): PreviewStatusTone {
  if (DANGER_STATUSES.has(status)) return 'danger';
  if (status === 'ready') return 'ok';
  return 'pending';
}

export function canFramePreview(preview: ProjectBranchPreview): boolean {
  return (
    preview.embeddable === true &&
    preview.status === 'ready' &&
    Boolean(preview.previewUrl)
  );
}

export function isPreviewReachable(
  preview: Pick<ProjectBranchPreview, 'status' | 'previewUrl'>,
): boolean {
  return (
    Boolean(preview.previewUrl) &&
    preview.status !== 'not_deployed' &&
    preview.status !== 'suspended'
  );
}

export function suspensionNotice(
  preview: Pick<
    ProjectBranchPreview,
    'status' | 'suspendedBy' | 'provider' | 'providerLabel'
  >,
): string | null {
  if (preview.status !== 'suspended') return null;
  const host = previewHostLabel(preview);
  if (preview.suspendedBy === 'billing') {
    return `${host} suspended this service because of a billing or usage limit. It stays offline until the limit resets or the plan changes.`;
  }
  if (preview.suspendedBy === 'user') {
    return `Someone suspended this service on ${host}. It stays offline until it is resumed there.`;
  }
  return `${host} suspended this service, so it is offline.`;
}

export function previewUnavailableReason(
  preview: ProjectBranchPreview,
): string {
  const suspended = suspensionNotice(preview);
  if (suspended) return suspended;
  if (preview.status === 'not_deployed') {
    return preview.previewUrl
      ? `Nothing has been deployed here yet. The first release to ${preview.branch} appears at this address.`
      : `Nothing has been deployed here yet. The first release to ${preview.branch} appears here.`;
  }
  if (preview.status === 'queued' || preview.status === 'building') {
    return 'This branch is still deploying. The preview appears once it is live.';
  }
  if (preview.status === 'failed' || preview.status === 'canceled') {
    return 'The last deployment for this branch did not finish, so there is nothing to preview yet.';
  }
  if (!preview.previewUrl) {
    return 'This deployment did not report a URL to preview.';
  }
  return (
    preview.embedBlockedReason ??
    'This deployment cannot be shown inline. Open it in a new tab to view it.'
  );
}

export function previewKey(preview: ProjectBranchPreview): string {
  return `${preview.targetId}:${preview.branch}`;
}

export function shortCommitSha(commitSha: string | null): string | null {
  return commitSha ? commitSha.slice(0, 7) : null;
}

export const PREVIEW_FRAME_SANDBOX = 'allow-scripts allow-forms allow-popups';

export function previewFrameSandbox(
  frameUrl: string,
  dashboardOrigin: string | null,
): string {
  if (!dashboardOrigin) return PREVIEW_FRAME_SANDBOX;
  let frame: URL;
  try {
    frame = new URL(frameUrl);
  } catch {
    return PREVIEW_FRAME_SANDBOX;
  }
  const isWeb = frame.protocol === 'https:' || frame.protocol === 'http:';
  if (!isWeb || frame.origin === dashboardOrigin) return PREVIEW_FRAME_SANDBOX;
  return `${PREVIEW_FRAME_SANDBOX} allow-same-origin`;
}

export type OverviewPreviews = {
  production: ProjectBranchPreview[];
  environments: ProjectBranchPreview[];
  branches: ProjectBranchPreview[];
};

const ENVIRONMENT_CARD_BRANCHES = new Set(['uat']);

function isEnvironmentCard(preview: ProjectBranchPreview): boolean {
  return (
    previewSurface(preview) === 'logs' &&
    ENVIRONMENT_CARD_BRANCHES.has(preview.branch.toLowerCase())
  );
}

export function splitOverviewPreviews(
  previews: ProjectPreviewsResponse | null,
): OverviewPreviews {
  const production: ProjectBranchPreview[] = [];
  const environments: ProjectBranchPreview[] = [];
  const branches: ProjectBranchPreview[] = [];
  const carded = new Set<string>();

  for (const preview of previews?.branches ?? []) {
    if (preview.isProduction && !carded.has(preview.targetId)) {
      carded.add(preview.targetId);
      production.push(preview);
    } else if (!preview.isProduction && isEnvironmentCard(preview)) {
      environments.push(preview);
    } else {
      branches.push(preview);
    }
  }

  return { production, environments, branches };
}

export function deploymentCardTitle(
  preview: Pick<ProjectBranchPreview, 'isProduction' | 'branch'>,
): string {
  return `${environmentName(preview)} Deployment`;
}

export function environmentName(
  preview: Pick<ProjectBranchPreview, 'isProduction' | 'branch'>,
): string {
  if (preview.isProduction) return 'Production';
  const branch = preview.branch.trim();
  return branch.length <= 3
    ? branch.toUpperCase()
    : `${branch.slice(0, 1).toUpperCase()}${branch.slice(1)}`;
}

export function environmentTabLine(
  preview: Pick<ProjectBranchPreview, 'branch' | 'status'>,
): string {
  return `${preview.branch} · ${previewStatusLabel(preview.status).toLowerCase()}`;
}

const TAB_STEPS: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

export function nextTabIndex(
  key: string,
  index: number,
  count: number,
): number | null {
  if (count <= 0) return null;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  const step = TAB_STEPS[key];
  if (step === undefined) return null;
  return (index + step + count) % count;
}

export function displayHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export function deployedAgo(iso: string, now: number = Date.now()): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function createdLabel(
  preview: Pick<ProjectBranchPreview, 'createdAt' | 'createdBy'>,
  now: number = Date.now(),
): string {
  if (!preview.createdAt) return 'Nothing deployed yet';
  const ago = deployedAgo(preview.createdAt, now);
  return preview.createdBy ? `${ago} by ${preview.createdBy}` : ago;
}

const KNOWN_PROVIDER_LABELS: Readonly<Record<string, string>> = {
  vercel: 'Vercel',
  render: 'Render',
  gcp: 'Google Cloud Platform',
  'onprem-compose': 'On-prem host (Docker Compose)',
};

export function previewProviderLabel(
  provider: ProjectBranchPreview['provider'],
): string {
  const known = KNOWN_PROVIDER_LABELS[provider];
  if (known) return known;
  const words = provider.split(/[-_\s]+/).filter(Boolean);
  if (words.length === 0) return 'Hosting provider';
  return words.map((word) => word[0].toUpperCase() + word.slice(1)).join(' ');
}

export function previewHostLabel(
  preview: Pick<ProjectBranchPreview, 'provider' | 'providerLabel'>,
): string {
  return preview.providerLabel || previewProviderLabel(preview.provider);
}

export function previewSurface(
  preview: Pick<ProjectBranchPreview, 'surface'>,
): ProjectBranchPreviewSurface {
  return preview.surface === 'logs' ? 'logs' : 'page';
}

export type DomainStatusTone = 'ok' | 'pending' | 'danger';

export function domainStatus(domain: {
  verified: boolean;
  misconfigured: boolean | null;
  lastErrorSafeMessage: string | null;
}): { label: string; tone: DomainStatusTone } {
  if (!domain.verified) {
    return { label: 'Pending verification', tone: 'pending' };
  }
  if (domain.misconfigured === true) {
    return { label: 'DNS not pointed here', tone: 'danger' };
  }
  if (domain.misconfigured === null) {
    return { label: 'Verified', tone: 'pending' };
  }
  return { label: 'Live', tone: 'ok' };
}

export function domainNextStep(domain: {
  verified: boolean;
  misconfigured: boolean | null;
  verification: Array<{ type: string; domain: string; value: string }>;
}): string | null {
  if (!domain.verified && domain.verification.length > 0) {
    return 'Add the record below at your DNS provider, then check again.';
  }
  if (!domain.verified) {
    return 'Waiting on the provider to confirm ownership. Check again shortly.';
  }
  if (domain.misconfigured === true) {
    return 'Ownership is confirmed, but DNS still points elsewhere. Update the record, then check again.';
  }
  return null;
}

export function domainScopeLabel(gitBranch: string | null): string {
  return gitBranch ? `branch: ${gitBranch}` : 'production';
}
