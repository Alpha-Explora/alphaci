import type { CapabilityOptionValue } from '#kernel/composition/capability-options';
import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';

export { canManageRequirements } from '#kernel/rules/persona-access.rules';

export function canSetProgress(role: PlatformAppRole): boolean {
  return role === 'member' || role === 'lead' || role === 'admin';
}

export function canSetVerification(role: PlatformAppRole): boolean {
  return role === 'qa' || role === 'lead' || role === 'admin';
}

export type TestCaseAuthors = CapabilityOptionValue<
  'projects.qa-checklists',
  'testCaseAuthors'
>;

function isTestCaseAuthor(
  role: PlatformAppRole,
  authors: TestCaseAuthors,
): boolean {
  if (role === 'qa' || role === 'admin') return true;
  return role === 'lead' && authors === 'qa-team-and-leads';
}

export function canManageTestCases(
  role: PlatformAppRole,
  authors: TestCaseAuthors,
): boolean {
  return isTestCaseAuthor(role, authors);
}

export function canRecordTestCaseResults(
  role: PlatformAppRole,
  authors: TestCaseAuthors,
): boolean {
  return isTestCaseAuthor(role, authors);
}

export function canAcceptRunItems(role: PlatformAppRole): boolean {
  return role === 'lead' || role === 'admin';
}

export function canCreateRun(role: PlatformAppRole): boolean {
  return role === 'qa' || role === 'lead' || role === 'admin';
}

export function canSetReturnedToDev(role: PlatformAppRole): boolean {
  return role === 'qa' || role === 'lead' || role === 'admin';
}

export function canRequestRetest(role: PlatformAppRole): boolean {
  return role === 'member' || role === 'lead' || role === 'admin';
}

export function canSignOff(role: PlatformAppRole): boolean {
  return role === 'qa' || role === 'lead' || role === 'admin';
}

export function canReopenRun(role: PlatformAppRole): boolean {
  return role === 'lead' || role === 'admin';
}

export function canDispatchAutomation(role: PlatformAppRole): boolean {
  return role === 'qa' || role === 'lead' || role === 'admin';
}

export function canMergeQaPromotion(role: PlatformAppRole): boolean {
  return (
    role === 'lead' || role === 'admin' || role === 'qa' || role === 'member'
  );
}

export function canAddEvidence(role: PlatformAppRole): boolean {
  return role === 'qa' || role === 'lead' || role === 'admin';
}

export function canRemoveAnyAttachment(role: PlatformAppRole): boolean {
  return role === 'lead' || role === 'admin';
}
