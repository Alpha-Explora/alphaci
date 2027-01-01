export type AuditMetadata = Readonly<Record<string, unknown>>;

export function metaText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function metaNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? value
    : null;
}

const EVENT_LABELS: Readonly<Record<string, string>> = {
  project_created: 'Repository created',
  'project.updated': 'Repository settings updated',
  project_deleted_webhook: 'Repository removed on GitHub',
  project_deleted_reconciliation: 'Repository removed',
  project_sync_completed: 'Snapshot synced',
  project_snapshot_synced: 'Snapshot synced',
  project_github_repo_deleted: 'GitHub repository deleted',
  project_github_repo_delete_failed: 'GitHub repository could not be deleted',
  project_github_repo_delete_rejected: 'GitHub repository delete refused',
  project_github_repo_delete_missing_scope:
    'GitHub repository delete needs more access',
  project_sonar_project_deleted: 'SonarCloud project deleted',
  project_sonar_project_delete_failed:
    'SonarCloud project could not be deleted',
  deployment_target_created: 'Hosting service added',
  deployment_target_failed: 'Hosting service setup failed',
  deployment_target_updated: 'Hosting service updated',
  deployment_target_synced: 'Hosting service synced',
  deployment_target_detached: 'Hosting service detached',
  deployment_target_ci_secrets_reinstalled: 'Deployment secrets reinstalled',
  deployment_target_rolled_back: 'Deployment rolled back',
  deployment_target_rollback_resumed: 'Deploys resumed after a rollback',
  deployment_provider_resources_deleted: 'Hosting resources deleted',
  env_vars_provisioned: 'Environment variables set',
  env_var_removed: 'Environment variable removed',
  ci_token_rotated: 'CI token rotated',
  drift_detected: 'Drift detected',
  project_branch_protection_applied: 'Branches protected',
  project_branch_protection_failed: 'Branch protection failed',
  project_pipeline_owners_applied: 'Pipeline review turned on',
  project_pipeline_owners_failed: 'Pipeline review failed',
  project_pipeline_owners_unavailable: 'Pipeline review not available',
  drift_repair_completed: 'Drift repaired',
  quota_blocked: 'Blocked by a usage limit',
  repository_branch_created: 'Branch created',
  project_disconnected: 'Repository disconnected',
  deployment_release_failed: 'Release failed',
  visual_baselines_approved: 'Reference screenshots approved',
  browser_tests_pull_request_created: 'Browser tests pull request opened',
  pull_request_created: 'Pull request opened',
  pull_request_merged: 'Pull request merged',
  pull_request_approval_overridden: 'Merged without dev lead approval',
  workflow_pr_created: 'Workflow update pull request opened',
  'qa.run.created': 'QA testing started',
  'qa.run.signed_off': 'QA testing signed off',
  'qa.run.reopened': 'QA testing reopened',
  'qa.item.status_changed': 'QA result changed',
  'qa.item.failed': 'QA failed a story',
  'qa.item.po_accepted': 'Product owner accepted a story',
  'qa.item.po_rejected': 'Product owner sent a story back',
  'qa.item.attachment_added': 'Screenshot added',
  'qa.item.attachment_removed': 'Screenshot removed',
  'qa.iteration.started': 'Version started',
  'qa.iteration.delivered': 'Version delivered',
  'project.story.assigned': 'Story assigned',
  'project.story.moved': 'Story moved',
  'project.story.commented': 'Comment added',
  'project.story.comment_removed': 'Comment deleted',
  'project.board.columns_changed': 'Board columns changed',
  'qa.item.returned_to_dev': 'QA item returned to development',
  'qa.item.blocked': 'QA item blocked',
  'qa.item.retest_requested': 'Re-test requested',
  'qa.automation.dispatched': 'Automated tests started',
  'qa.promotion.merged': 'Merged to main',
  'qa.promotion.override_merged': 'Merged to main without every check',
  'qa.requirement.created': 'Requirement added',
  'qa.requirement.updated': 'Requirement updated',
  'qa.requirement.archived': 'Requirement archived',
  'qa.requirement.progress_changed': 'Story progress changed',
  'qa.requirement.test_cases_changed': 'Test cases changed',
  'qa.checklist.created': 'Checklist created',
  'qa.checklist.updated': 'Checklist updated',
  'qa.checklist.shared': 'Checklist shared',
  'qa.checklist.archived': 'Checklist archived',
  'hierarchy.delivery_project.created': 'Project created',
  'hierarchy.delivery_project.updated': 'Project updated',
  'hierarchy.delivery_project.archived': 'Project archived',
  'hierarchy.delivery_project.reopened': 'Project reopened',
  'hierarchy.delivery_project.deleted': 'Project deleted',
  'hierarchy.delivery_project.dev_lead_changed': 'Dev lead changed',
  'hierarchy.delivery_project.member_added': 'Person added to the Project',
  'hierarchy.delivery_project.member_removed':
    'Person removed from the Project',
  'hierarchy.repository.created': 'Repository added to the team',
  'hierarchy.repository.renamed': 'Repository renamed',
  'hierarchy.repository.archived': 'Repository archived',
  'hierarchy.repository.restored': 'Repository restored',
  'hierarchy.repository.moved': 'Repository moved to another Project',
  'hierarchy.configuration.variable_written': 'Repository variable saved',
  'hierarchy.configuration.variable_deleted': 'Repository variable deleted',
  'hierarchy.configuration.secret_written': 'Repository secret saved',
  'hierarchy.configuration.secret_deleted': 'Repository secret deleted',
};

const FAMILY_LABELS: ReadonlyArray<readonly [prefix: string, label: string]> = [
  ['qa.checklist.', 'Checklist changed'],
  ['qa.requirement.', 'Requirement changed'],
  ['qa.run.', 'QA testing changed'],
  ['qa.item.', 'QA item changed'],
  ['hierarchy.delivery_project.', 'Project changed'],
  ['hierarchy.repository.', 'Repository changed'],
  ['hierarchy.group.', 'Team changed'],
  ['hierarchy.assignment.', 'Developer access changed'],
  ['hierarchy.configuration.', 'Repository configuration changed'],
  ['deployment_target_', 'Hosting service changed'],
  ['github.pull_request.', 'Pull request activity on GitHub'],
  ['github.', 'GitHub activity'],
];

function humanizeCode(code: string): string {
  const words = code.replace(/[._]+/g, ' ').trim();
  if (!words) return 'Activity';
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const RECORDED_AS_APPLIED = /^Workflow changes are not review-gated/;

function actualCode(
  eventCode: string,
  message: string | null | undefined,
): string {
  return eventCode === 'project_pipeline_owners_applied' &&
    RECORDED_AS_APPLIED.test(message ?? '')
    ? 'project_pipeline_owners_unavailable'
    : eventCode;
}

export function auditEventLabel(
  eventCode: string,
  message: string | null | undefined,
): string {
  const known = EVENT_LABELS[actualCode(eventCode, message)];
  if (known) return known;
  const family = FAMILY_LABELS.find(([prefix]) => eventCode.startsWith(prefix));
  if (family) return family[1];
  const text = message?.trim();
  return text || humanizeCode(eventCode);
}
