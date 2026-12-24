import { AUDIT_CATEGORIES, auditCodeFilter } from './audit-category.rules';

function matches(code: string, patterns: readonly string[]): boolean {
  return patterns.some((pattern) =>
    new RegExp(
      `^${pattern.replace(/\./g, '\\.').replace(/_/g, '.').replace(/%/g, '.*')}$`,
    ).test(code),
  );
}

function categoriesOf(code: string): string[] {
  return AUDIT_CATEGORIES.filter((category) => {
    const { like, notLike } = auditCodeFilter(category);
    return like ? matches(code, like) : !matches(code, notLike ?? []);
  });
}

describe('audit categories', () => {
  it.each([
    ['qa.requirement.progress_changed', 'stories'],
    ['project.story.assigned', 'stories'],
    ['project.board.columns_changed', 'stories'],
    ['qa.run.signed_off', 'qa'],
    ['qa.item.status_changed', 'qa'],
    ['qa.promotion.override_merged', 'release'],
    ['qa.iteration.delivered', 'release'],
    ['deployment_target_rolled_back', 'release'],
    ['github.push', 'code'],
    ['pull_request_merged', 'code'],
    ['workflow_pr_created', 'code'],
    ['deployment_target_created', 'settings'],
    ['hierarchy.configuration.secret_written', 'settings'],
    ['project_created', 'settings'],
    ['a_code_nobody_listed', 'settings'],
  ])('files %s under %s only', (code, category) => {
    expect(categoriesOf(code)).toEqual([category]);
  });

  it('leaves the codes alone without a category', () => {
    expect(auditCodeFilter(null)).toEqual({ like: null, notLike: null });
  });
});
