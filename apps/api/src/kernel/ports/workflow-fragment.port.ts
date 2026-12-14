export type WorkflowFragmentBranch = 'dev' | 'uat' | 'main';

export interface WorkflowFragmentTarget {
  readonly provider: string;
  readonly slot: string;
  readonly branchName?: string;
  readonly deploymentStrategy: string;
  readonly rootDirectory?: string;
  readonly dockerContext?: string | null;
  readonly dockerfilePath?: string | null;
  readonly imageName?: string | null;
  readonly secretNames?: Readonly<Record<string, string>>;
}

export interface WorkflowTargetExpansionInput {
  readonly provider: string;
  readonly slot: string;
  readonly ownershipMode?: string;
  readonly branchName?: string;
  readonly projectName?: string;
  readonly rootDirectory?: string;
  readonly dockerContext?: string;
  readonly dockerfilePath?: string;
  readonly providerData?: Readonly<Record<string, unknown>>;
}

export interface WorkflowTargetExpansionContext {
  readonly fallbackRootDirectory?: string;
}

export interface WorkflowFragmentContext {
  readonly serviceName: string;
  readonly servicePath: string;
  readonly centralWorkflowRef: string;
}

export interface WorkflowFragmentResult {
  readonly jobs: Record<string, unknown>;
  readonly jobIds: string[];
  readonly promotionNeeds: string[];
}
export function vercelCiSecretNames(
  slot: string,
  environmentSlug?: string | null,
): { token: string; orgId: string; projectId: string } {
  const scope = environmentSlug ? slot + '_' + environmentSlug : slot;
  const prefix = 'VERCEL_' + scope.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
  return {
    token: prefix + '_TOKEN',
    orgId: prefix + '_ORG_ID',
    projectId: prefix + '_PROJECT_ID',
  };
}

export interface EnvironmentDeployInput {
  readonly environment: {
    readonly id: string;
    readonly slug: string;
    readonly sourceBranch: string;
    readonly role: 'production' | 'non_production';
  };
  readonly targetId: string;
  readonly target?: {
    readonly slot: string;
    readonly ownershipMode?: string | undefined;
    readonly deploymentStrategy?: string | undefined;
  };
  readonly needs: string[];
  readonly if: string;
  readonly commitSha: string;
  readonly artifact: string | undefined;
}

export function legacyEnvironmentLabel(
  role: EnvironmentDeployInput['environment']['role'],
): 'production' | 'uat' {
  return role === 'production' ? 'production' : 'uat';
}

export interface WorkflowFragment {
  readonly provider: string;
  readonly deploysBuiltImage?: boolean;
  readonly deliveredByHost?: boolean;
  expandTargets?(
    target: WorkflowTargetExpansionInput,
    context: WorkflowTargetExpansionContext,
  ): readonly WorkflowFragmentTarget[];
  build(
    target: WorkflowFragmentTarget,
    branch: WorkflowFragmentBranch,
    context: WorkflowFragmentContext,
  ): WorkflowFragmentResult | undefined;
  environmentDeployJob?(
    input: EnvironmentDeployInput,
    context: WorkflowFragmentContext,
  ): Record<string, unknown>;
}

export const WORKFLOW_FRAGMENTS = Symbol('WorkflowFragments');

export class WorkflowFragmentRegistry {
  private readonly fragmentsByProvider = new Map<string, WorkflowFragment>();

  constructor(fragments: readonly WorkflowFragment[] = []) {
    fragments.forEach((fragment) => this.register(fragment));
  }

  register(fragment: WorkflowFragment): void {
    if (!fragment.provider.trim()) {
      throw new Error('Workflow fragments must register a non-empty provider');
    }
    if (this.fragmentsByProvider.has(fragment.provider)) {
      throw new Error(
        `Duplicate workflow fragment provider: ${fragment.provider}`,
      );
    }
    this.fragmentsByProvider.set(fragment.provider, fragment);
  }

  get(provider: string): WorkflowFragment | undefined {
    return this.fragmentsByProvider.get(provider);
  }

  expandTargets(
    target: WorkflowTargetExpansionInput,
    context: WorkflowTargetExpansionContext,
  ): WorkflowFragmentTarget[] {
    const fragment = this.fragmentsByProvider.get(target.provider);
    if (!fragment) {
      throw new Error(
        `No workflow fragment registered for provider: ${target.provider}`,
      );
    }
    if (!fragment.expandTargets) {
      throw new Error(
        `Workflow fragment for provider '${target.provider}' does not implement target expansion`,
      );
    }

    return [...fragment.expandTargets(target, context)];
  }

  build(
    target: WorkflowFragmentTarget,
    branch: WorkflowFragmentBranch,
    context: WorkflowFragmentContext,
  ): WorkflowFragmentResult | undefined {
    return this.fragmentsByProvider
      .get(target.provider)
      ?.build(target, branch, context);
  }

  list(): WorkflowFragment[] {
    return [...this.fragmentsByProvider.values()];
  }

  deploysBuiltImage(provider: string): boolean {
    return this.fragmentsByProvider.get(provider)?.deploysBuiltImage === true;
  }

  deliveredByHost(provider: string): boolean {
    return this.fragmentsByProvider.get(provider)?.deliveredByHost === true;
  }

  environmentDeployJob(
    provider: string,
    input: EnvironmentDeployInput,
    context: WorkflowFragmentContext,
  ): Record<string, unknown> {
    const fragment = this.fragmentsByProvider.get(provider);
    if (!fragment?.environmentDeployJob) {
      throw new Error(
        `No environment deploy job is registered for provider: ${provider}`,
      );
    }
    return fragment.environmentDeployJob(input, context);
  }
}

export const VERCEL_ALIAS_VARIABLE = 'VERCEL_ALIAS';

export function vercelAliasHost(projectName: string): string {
  return `${projectName.trim()}.vercel.app`;
}

export function vercelBranchAlias(branch: string, aliasStem: string): string {
  return branch === 'main' ? aliasStem : `${branch}-${aliasStem}`;
}

export function vercelAutomationBypassSecretName(slot: string): string {
  return `VERCEL_${slot.toUpperCase()}_AUTOMATION_BYPASS_SECRET`;
}
