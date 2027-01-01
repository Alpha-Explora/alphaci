import type { AppRole } from '@/shared/api/contracts';
import { studioTabFor } from '@/features/projects/detail';

import {
  isQaRefusal,
  qaRefusalHref,
  isMembershipNotification,
} from './notifications-rules';
import type { NotificationItem } from './notifications-types';

const QA_STUDIO_DEEP_LINK_EVENTS: ReadonlySet<string> = new Set([
  'qa.run.signed_off',
  'qa.item.retest_requested',
  'qa.promotion.merged',
  'qa.promotion.override_merged',
  'qa.iteration.started',
  'qa.iteration.delivered',
]);

function projectPath(projectId: string): string {
  return `/projects/${encodeURIComponent(projectId)}`;
}

const PROJECT_TAB_EVENTS: Readonly<Record<string, string>> = {
  'project.todo.assigned': 'board',
  'project.story.assigned': 'board',
  'project.story.commented': 'board',
  'pull_request.review_requested': 'pulls',
  'pull_request.approved': 'pulls',
  'pull_request.changes_requested': 'pulls',
};

function projectEventHref(projectId: string, eventCode: string): string {
  const tab = PROJECT_TAB_EVENTS[eventCode];
  return tab ? `${projectPath(projectId)}#${tab}` : projectPath(projectId);
}

function projectCreatedHref(input: {
  projectId: string | null;
  groupId: string | null;
  deliveryProjectId: string | null;
}): string | null {
  if (input.groupId && input.deliveryProjectId) {
    return `/groups/${encodeURIComponent(input.groupId)}/delivery-projects/${encodeURIComponent(input.deliveryProjectId)}`;
  }
  if (!input.projectId) return null;
  return projectPath(input.projectId);
}

function qaStudioDeepLinkHref(
  projectId: string | null,
  appRole: AppRole | null | undefined,
): string | null {
  if (!projectId) return null;
  return `${projectPath(projectId)}#${studioTabFor(appRole) ?? 'overview'}`;
}

export function notificationHref(
  item: Pick<
    NotificationItem,
    'eventCode' | 'projectId' | 'groupId' | 'deliveryProjectId'
  >,
  appRole: AppRole | null | undefined,
): string | null {
  const { projectId } = item;

  if (isMembershipNotification(item)) {
    return item.groupId ? `/groups/${encodeURIComponent(item.groupId)}` : null;
  }

  if (isQaRefusal(item)) {
    return qaRefusalHref(item);
  }
  if (item.eventCode === 'project_created') {
    return projectCreatedHref({
      projectId,
      groupId: item.groupId,
      deliveryProjectId: item.deliveryProjectId,
    });
  }
  if (QA_STUDIO_DEEP_LINK_EVENTS.has(item.eventCode)) {
    return qaStudioDeepLinkHref(projectId, appRole);
  }
  if (!projectId) return null;
  return projectEventHref(projectId, item.eventCode);
}
