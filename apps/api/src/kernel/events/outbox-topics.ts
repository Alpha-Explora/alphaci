export const OUTBOX_TOPICS = {
  platformAuditRecorded: 'platform.audit.recorded',
  platformNotificationRequested: 'platform.notification.requested',
  hierarchyAssignmentGrant: 'hierarchy.repository_assignment.grant',
  hierarchyAssignmentRevoke: 'hierarchy.repository_assignment.revoke',
} as const;

export type OutboxTopic = (typeof OUTBOX_TOPICS)[keyof typeof OUTBOX_TOPICS];

export const OUTBOX_TOPIC_OWNERS: Readonly<Record<OutboxTopic, string>> = {
  [OUTBOX_TOPICS.platformAuditRecorded]: 'platform-ops',
  [OUTBOX_TOPICS.platformNotificationRequested]: 'platform-ops',
  [OUTBOX_TOPICS.hierarchyAssignmentGrant]: 'identity-access',
  [OUTBOX_TOPICS.hierarchyAssignmentRevoke]: 'identity-access',
};

export function isRegisteredOutboxTopic(topic: string): topic is OutboxTopic {
  return Object.prototype.hasOwnProperty.call(OUTBOX_TOPIC_OWNERS, topic);
}
