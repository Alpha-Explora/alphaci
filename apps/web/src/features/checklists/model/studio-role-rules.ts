import type { AppRole } from '@/shared/api/contracts';

import type { QaAutomationStage } from './qa-automation-types';
import { repoShortName } from './project-run-rules';
import type {
  PlaywrightItemRow,
  PlaywrightRepository,
  PlaywrightResults,
} from './playwright-tab-rules';
import type { RepositoryRole, RepositoryRoles } from './qa-scope';

export type { RepositoryRole, RepositoryRoles };

export function showsRepositories(role: AppRole | null | undefined): boolean {
  return role !== 'lead' && role !== 'qa';
}

export interface StudioColumnRules {
  tabs: boolean;
  playwright: boolean;
  browserOnly: boolean;
}

const FULL: StudioColumnRules = {
  tabs: true,
  playwright: true,
  browserOnly: false,
};

const RULES: Partial<Record<AppRole, StudioColumnRules>> = {
  lead: { tabs: false, playwright: false, browserOnly: false },
  qa: { tabs: true, playwright: true, browserOnly: true },
  admin: FULL,
};

export function studioColumnRules(
  role: AppRole | null | undefined,
): StudioColumnRules {
  return (role ? RULES[role] : undefined) ?? FULL;
}

export function visibleStages(
  rules: StudioColumnRules,
): ReadonlyArray<QaAutomationStage> {
  return rules.browserOnly ? ['verify'] : ['verify', 'quality'];
}

export function runsBrowserTests(
  role: RepositoryRole | null | undefined,
): boolean {
  return role !== 'backend';
}

function browserRepository(
  repository: PlaywrightRepository,
  roles: RepositoryRoles,
): boolean {
  if (repository.projectId === null) return true;
  return runsBrowserTests(roles[repository.projectId]);
}

function browserOnlyRepository(
  repository: PlaywrightRepository,
  roles: RepositoryRoles,
): PlaywrightRepository {
  return {
    ...repository,
    automation: { verify: repository.automation.verify, quality: null },
    checks: repository.checks.filter((ref) =>
      runsBrowserTests(roles[ref.projectId]),
    ),
  };
}

function browserItem(row: PlaywrightItemRow): boolean {
  if (row.source === 'unit_test' || row.source === 'bruno') return false;
  return row.stage !== 'quality';
}

export function scopePlaywrightResults(
  results: PlaywrightResults | null,
  rules: StudioColumnRules,
  roles: RepositoryRoles,
): PlaywrightResults | null {
  if (!results || !rules.browserOnly) return results;
  return {
    ...results,
    repositories: results.repositories
      .filter((repository) => browserRepository(repository, roles))
      .map((repository) => browserOnlyRepository(repository, roles)),
    items: results.items.filter(browserItem),
  };
}

export function liveRepositories(
  repositories: ReadonlyArray<PlaywrightRepository>,
  roles: RepositoryRoles,
): Array<{ projectId: string; name: string }> {
  const seen = new Set<string>();
  const out: Array<{ projectId: string; name: string }> = [];
  for (const repository of repositories) {
    for (const ref of repository.checks) {
      if (seen.has(ref.projectId) || !runsBrowserTests(roles[ref.projectId]))
        continue;
      seen.add(ref.projectId);
      out.push({
        projectId: ref.projectId,
        name: repoShortName(ref.repoFullName),
      });
    }
  }
  return out;
}

export const NO_BROWSER_REPOSITORIES_TITLE = 'No browser tests here';

export const NO_BROWSER_REPOSITORIES_TEXT =
  "None of this Project's repositories run Playwright browser tests. API and unit tests are for developers and admins.";
