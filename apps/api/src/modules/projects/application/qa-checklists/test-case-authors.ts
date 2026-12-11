import type { CapabilityOptionsPort } from '#kernel/composition/capability-options.port.js';
import type { TestCaseAuthors } from '../../domain/qa-run-access.rules';

export function testCaseAuthorsOf(
  options: CapabilityOptionsPort,
): TestCaseAuthors {
  return options.value('projects.qa-checklists', 'testCaseAuthors');
}
