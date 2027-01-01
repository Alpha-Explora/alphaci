import type { ProjectAuditEvent } from '@/shared/api/contracts';

import {
  auditEventLabel,
  metaNumber,
  metaText,
  type AuditMetadata,
} from './audit-label-rules';

export type AuditTone = 'good' | 'bad' | 'code' | 'progress' | 'plain';

export interface AuditAction {
  action: string;
  tone: AuditTone;
  title: string | null;
  detail: string | null;
}

type Described = Pick<
  ProjectAuditEvent,
  'eventCode' | 'message' | 'metadata' | 'subject' | 'repository'
>;

const PROGRESS: Readonly<Record<string, string>> = {
  todo: 'To do',
  in_progress: 'In progress',
  done: 'In QA',
};

const RESULTS: Readonly<Record<string, string>> = {
  pending: 'Not tested',
  passed: 'Passed',
  failed: 'Failed',
  blocked: 'Blocked',
};

function pair(
  from: unknown,
  to: unknown,
  labels: Readonly<Record<string, string>> = {},
): string | null {
  const [before, after] = [metaText(from), metaText(to)];
  if (!before || !after) return null;
  return `${labels[before] ?? before} to ${labels[after] ?? after}`;
}

function assignment(meta: AuditMetadata): string | null {
  if (meta.toAssignee === undefined) return null;
  const login = metaText(meta.toAssignee);
  return login ? `to ${login}` : 'to nobody';
}

function schedule(meta: AuditMetadata): string | null {
  const parts: string[] = [];
  if (meta.dueDate !== undefined)
    parts.push(meta.dueDate ? `due ${metaText(meta.dueDate)}` : 'no due date');
  if (meta.priority !== undefined)
    parts.push(
      meta.priority ? `${metaText(meta.priority)} priority` : 'no priority',
    );
  return parts.length > 0 ? parts.join(', ') : null;
}

function reasonOf(meta: AuditMetadata): string | null {
  const reason = metaText(meta.reason);
  return reason && /\s/.test(reason) ? `Reason: ${reason}` : null;
}

function changeOf(meta: AuditMetadata): string | null {
  const change =
    pair(meta.from, meta.to, PROGRESS) ??
    pair(meta.fromStatus, meta.toStatus, RESULTS) ??
    pair(meta.fromColumn, meta.toColumn) ??
    assignment(meta) ??
    schedule(meta);
  const parts = [change, reasonOf(meta)].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
}

const FEATURE_MESSAGE = /^QA requirement "(.+)"/;

function featureOf({ message, metadata }: Described): string | null {
  return (
    metaText(metadata.featureName) ?? FEATURE_MESSAGE.exec(message)?.[1] ?? null
  );
}

function storyOf({ subject, metadata }: Described): string | null {
  return subject ?? metaText(metadata.itemTitle);
}

function titleOf(event: Described, action: string): string | null {
  const named = storyOf(event) ?? featureOf(event);
  if (named) return named;
  const said = event.message.trim();
  if (!said || said.startsWith('QA run ')) return null;
  return said.toLowerCase() === action.toLowerCase() ? null : said;
}

type Wording = readonly [action: string, tone: AuditTone];
type Rule = (event: Described) => AuditAction;

function worded(
  wording: Wording,
  title: string | null,
  detail: string | null,
): AuditAction {
  return { action: wording[0], tone: wording[1], title, detail };
}

function named(action: string, tone: AuditTone = 'plain'): Rule {
  return (event) =>
    worded([action, tone], titleOf(event, action), changeOf(event.metadata));
}

function byValue(
  key: string,
  wordings: Readonly<Record<string, Wording>>,
  otherwise: Wording,
): Rule {
  return (event) => {
    const value = metaText(event.metadata[key]) ?? '';
    const [action, tone] = wordings[value] ?? otherwise;
    return named(action, tone)(event);
  };
}

const signedOff: Rule = ({ metadata }) => {
  const verdicts: Readonly<Record<string, Wording>> = {
    APPROVED: ['Approved', 'good'],
    CONDITIONAL: ['Approved with conditions', 'good'],
    REJECTED: ['Rejected', 'bad'],
  };
  const verdict = metaText(metadata.verdict)?.toUpperCase() ?? '';
  return worded(
    verdicts[verdict] ?? ['Signed off', 'plain'],
    'QA testing',
    changeOf(metadata),
  );
};

function pushTitle(meta: AuditMetadata): string | null {
  const listed = Array.isArray(meta.commits) ? meta.commits.length : 0;
  const size = metaNumber(meta.size) ?? listed;
  const branch = metaText(meta.branch);
  const commits =
    size > 0 ? `${String(size)} commit${size === 1 ? '' : 's'}` : null;
  if (commits && branch) return `${commits} to ${branch}`;
  return commits ?? branch;
}

const pushed: Rule = ({ metadata }) =>
  worded(
    metadata.forced === true ? ['Force-pushed', 'bad'] : ['Pushed', 'plain'],
    pushTitle(metadata),
    null,
  );

function pullRequest(action: string, tone: AuditTone = 'plain'): Rule {
  return ({ metadata }) => {
    const base = metaText(metadata.base);
    const state = metaText(metadata.state)?.replace(/[_-]+/g, ' ');
    const review = action === 'Reviewed' ? state?.toLowerCase() : undefined;
    return worded(
      [action, tone],
      metaText(metadata.title) ?? 'Pull request',
      review ?? (base ? `into ${base}` : null),
    );
  };
}

function gitRef(action: string): Rule {
  return ({ metadata, message }) => {
    const name = [
      metadata.ref,
      metadata.branch,
      metadata.branchName,
      metadata.tag,
      metadata.name,
    ]
      .map(metaText)
      .find((value) => value !== null);
    return worded(
      [action, 'plain'],
      name?.replace(/^refs\/(?:heads|tags)\//, '') ?? (message.trim() || null),
      null,
    );
  };
}

const RULES: Readonly<Record<string, Rule>> = {
  'qa.requirement.progress_changed': byValue(
    'to',
    {
      done: ['Sent to QA', 'progress'],
      in_progress: ['In progress', 'progress'],
    },
    ['Moved', 'plain'],
  ),
  'qa.requirement.updated': byValue(
    'change',
    {
      added: ['Story added', 'plain'],
      imported: ['Stories imported', 'plain'],
      edited: ['Story edited', 'plain'],
      scheduled: ['Rescheduled', 'plain'],
      deleted: ['Story deleted', 'plain'],
      image_added: ['Image added', 'plain'],
      image_removed: ['Image removed', 'plain'],
    },
    ['Requirement updated', 'plain'],
  ),
  'project.story.assigned': named('Assigned'),
  'project.story.moved': named('Moved'),
  'project.story.commented': named('Commented'),
  'project.story.comment_removed': named('Comment deleted'),
  'qa.item.status_changed': byValue(
    'toStatus',
    {
      passed: ['QA passed', 'good'],
      failed: ['QA failed', 'bad'],
      blocked: ['QA blocked', 'bad'],
      pending: ['QA result cleared', 'plain'],
    },
    ['QA result changed', 'plain'],
  ),
  'qa.item.po_accepted': named('Accepted', 'good'),
  'qa.item.po_rejected': named('Sent back', 'bad'),
  'qa.run.signed_off': signedOff,
  'qa.iteration.delivered': named('Delivered', 'good'),
  'qa.promotion.merged': named('Released', 'good'),
  'qa.promotion.override_merged': named('Released, checks skipped', 'bad'),
  'github.push': pushed,
  'github.pull_request.opened': pullRequest('Opened'),
  'github.pull_request.merged': pullRequest('Merged', 'code'),
  'github.pull_request.closed': pullRequest('Closed'),
  'github.pull_request.reopened': pullRequest('Reopened'),
  'github.pull_request.reviewed': pullRequest('Reviewed'),
  pull_request_created: pullRequest('Opened'),
  pull_request_merged: pullRequest('Merged', 'code'),
  'github.branch.created': gitRef('Branch created'),
  'github.branch.deleted': gitRef('Branch deleted'),
  'github.tag.created': gitRef('Tag created'),
  'github.tag.deleted': gitRef('Tag deleted'),
  repository_branch_created: gitRef('Branch created'),
};

const TROUBLE = /(?:_failed|_rejected|^drift_detected|^quota_blocked)$/;

export function auditAction(event: Described): AuditAction {
  const rule = RULES[event.eventCode];
  if (rule) return rule(event);
  const label = auditEventLabel(event.eventCode, event.message);
  return named(label, TROUBLE.test(event.eventCode) ? 'bad' : 'plain')(event);
}

function pullNumber({ eventCode, metadata }: Described): number | null {
  const own = metaNumber(metadata.pullRequestNumber);
  if (own !== null) return own;
  return eventCode.startsWith('github.pull_request.')
    ? metaNumber(metadata.number)
    : null;
}

export function auditReference(event: Described): string | null {
  if (storyOf(event)) {
    const feature = featureOf(event);
    if (feature) return feature;
  }
  const number = pullNumber(event);
  const repository = event.repository ?? null;
  if (number !== null)
    return [repository, `#${String(number)}`].filter(Boolean).join(' ');
  const version = metaText(event.metadata.version);
  return version ? `Version ${version.replace(/^v/i, '')}` : repository;
}
