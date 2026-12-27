import type { QaChecklistRow } from '../../infrastructure/qa-checklists.repository';

export const REQUIREMENT_EVENTS = {
  created: 'qa.requirement.created',
  updated: 'qa.requirement.updated',
  archived: 'qa.requirement.archived',
  progressChanged: 'qa.requirement.progress_changed',
} as const;

export function requirementEvent(
  eventCode: string,
  row: QaChecklistRow,
  actorUserId: string,
  metadata: Record<string, unknown>,
) {
  return {
    workspaceId: row.workspace_id,
    actorUserId,
    eventCode,
    message: `QA requirement "${row.name}" ${eventCode.split('.').pop()}`,
    metadata: {
      requirementId: row.id,
      deliveryProjectId: row.delivery_project_id,
      ...metadata,
    },
  };
}
