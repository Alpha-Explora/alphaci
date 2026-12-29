import {
  PIPELINE_OWNERS_TEAM_SLUG,
  type GithubPipelineOwnersTeamOutcome,
  type GithubBranchesPort,
  type GithubGovernancePort,
  type GithubRulesetOutcome,
} from '#kernel/ports/github.port';

export const CODEOWNERS_PATH = '.github/CODEOWNERS';
const CODEOWNERS_COMMIT_MESSAGE = 'ci: add ALPHACI CODEOWNERS';

export function buildPipelineCodeowners(org: string): string {
  const owner = `@${org}/${PIPELINE_OWNERS_TEAM_SLUG}`;
  return [
    '# Managed by ALPHACI. A change to the pipeline needs a review from a',
    '# pipeline owner (the ALPHACI admins). Change workflows through ALPHACI.',
    `/.github/workflows/ ${owner}`,
    `/.github/CODEOWNERS ${owner}`,
    '',
  ].join('\n');
}

export interface CodeownersBranchResult {
  branch: string;
  status: 'committed' | 'fast-forwarded' | 'failed';
  error?: string;
}

export interface PipelineOwnersPreparation {
  team: GithubPipelineOwnersTeamOutcome;
  codeowners: CodeownersBranchResult[];
}

export interface PipelineOwnersResult extends PipelineOwnersPreparation {
  ruleset: GithubRulesetOutcome;
}

export class PipelineOwners {
  constructor(
    private readonly github: GithubBranchesPort & GithubGovernancePort,
    private readonly adminLogins: () => Promise<string[]>,
    private readonly bypassAppId: number | null,
  ) {}

  async prepare(input: {
    token: string;
    owner: string;
    repo: string;
    branches: readonly string[];
    writeCodeowners: boolean;
  }): Promise<PipelineOwnersPreparation> {
    let logins: string[];
    try {
      logins = await this.adminLogins();
    } catch {
      logins = [];
    }
    const team = await this.github.ensurePipelineOwnersTeam(
      input.token,
      input.owner,
      input.repo,
      logins,
    );
    if (!input.writeCodeowners || team.status === 'unavailable') {
      return { team, codeowners: [] };
    }
    return {
      team,
      codeowners: await this.writeCodeowners(input),
    };
  }

  async ruleset(input: {
    token: string;
    owner: string;
    repo: string;
    branches: readonly string[];
    team: GithubPipelineOwnersTeamOutcome;
  }): Promise<GithubRulesetOutcome> {
    if (input.team.status === 'unavailable') {
      return { status: 'unavailable', error: input.team.error };
    }
    return this.github.ensurePipelineOwnersRuleset(
      input.token,
      input.owner,
      input.repo,
      { branches: input.branches, bypassAppId: this.bypassAppId },
    );
  }

  private async writeCodeowners(input: {
    token: string;
    owner: string;
    repo: string;
    branches: readonly string[];
  }): Promise<CodeownersBranchResult[]> {
    const content = buildPipelineCodeowners(input.owner);
    const ordered = input.branches.includes('main')
      ? ['main', ...input.branches.filter((branch) => branch !== 'main')]
      : [...input.branches];
    const results: CodeownersBranchResult[] = [];
    let firstSha: string | null = null;

    for (const branch of ordered) {
      try {
        if (
          firstSha &&
          (await this.github.fastForwardBranch(
            input.token,
            input.owner,
            input.repo,
            branch,
            firstSha,
          ))
        ) {
          results.push({ branch, status: 'fast-forwarded' });
          continue;
        }
        const commit = await this.github.putFileContent(
          input.token,
          input.owner,
          input.repo,
          CODEOWNERS_PATH,
          content,
          branch,
          CODEOWNERS_COMMIT_MESSAGE,
        );
        firstSha ??= commit.commitSha;
        results.push({ branch, status: 'committed' });
      } catch (error) {
        results.push({
          branch,
          status: 'failed',
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return results;
  }
}

export function pipelineOwnersBypassAppId(
  appId: string | undefined,
): number | null {
  const parsed = Number(appId);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function describePipelineOwners(result: PipelineOwnersResult): {
  eventCode:
    | 'project_pipeline_owners_applied'
    | 'project_pipeline_owners_failed'
    | 'project_pipeline_owners_unavailable';
  message: string;
} {
  const problems: string[] = [];
  if (result.team.status === 'failed')
    problems.push(`team: ${result.team.error}`);
  for (const branch of result.codeowners) {
    if (branch.status === 'failed') {
      problems.push(
        `CODEOWNERS on ${branch.branch}: ${branch.error ?? 'failed'}`,
      );
    }
  }
  if (result.ruleset.status === 'failed') {
    problems.push(`ruleset: ${result.ruleset.error ?? 'failed'}`);
  }
  if (problems.length > 0) {
    return {
      eventCode: 'project_pipeline_owners_failed',
      message: `Pipeline owners could not be fully applied (${problems.join('; ')})`,
    };
  }
  if (result.ruleset.status === 'unavailable') {
    return {
      eventCode: 'project_pipeline_owners_unavailable',
      message: `Workflow changes do not need a review: ${result.ruleset.error ?? 'rulesets are unavailable for this repository'}`,
    };
  }
  return {
    eventCode: 'project_pipeline_owners_applied',
    message: 'Workflow changes now need a pipeline owner review',
  };
}
