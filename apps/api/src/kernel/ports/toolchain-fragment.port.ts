export interface ToolchainFragmentContext {
  readonly serviceName: string;
  readonly servicePath: string;
  readonly runtimeVersion: string;
  readonly centralWorkflowRef: string;
  readonly checkoutRef: string;
  readonly hasTestsDirectory: boolean | undefined;
  readonly hasApiTestCollection: boolean | undefined;
  readonly buildBranchCondition: string;
  readonly policyJobId: string;
  readonly accessJobId: string;
}

export interface ToolchainFragmentResult {
  readonly qualityJobs: Record<string, unknown>;
  readonly qualityJobIds: string[];
  readonly testJobId: string;
  readonly packageBuildJob: Record<string, unknown>;
  readonly sonar: ToolchainSonarConfig;
  readonly apiVerification?: ToolchainApiVerification;
  readonly uiVerification?: ToolchainUiVerification;
}

export interface ToolchainUiVerification {
  readonly testsDirectory: string;
  readonly browsers: string;
}

export interface ToolchainApiVerification {
  readonly collectionPath: string;
  readonly smokeFolder: string;
  readonly schemaUrlPath?: string;
}

export interface ToolchainSonarConfig {
  readonly workflow: string;
  readonly sourcesPath: string;
  readonly testsPath: string;
  readonly coverageReportPath: string;
  readonly extraWith?: Record<string, unknown>;
}

export interface ToolchainFragment {
  readonly stack: string;
  build(context: ToolchainFragmentContext): ToolchainFragmentResult;
}

export const TOOLCHAIN_FRAGMENTS = Symbol('ToolchainFragments');

export class ToolchainFragmentRegistry {
  private readonly fragmentsByStack = new Map<string, ToolchainFragment>();

  constructor(fragments: readonly ToolchainFragment[] = []) {
    fragments.forEach((fragment) => this.register(fragment));
  }

  register(fragment: ToolchainFragment): void {
    if (!fragment.stack.trim()) {
      throw new Error('Toolchain fragments must register a non-empty stack');
    }
    if (this.fragmentsByStack.has(fragment.stack)) {
      throw new Error(`Duplicate toolchain fragment stack: ${fragment.stack}`);
    }
    this.fragmentsByStack.set(fragment.stack, fragment);
  }

  get(stack: string): ToolchainFragment | undefined {
    return this.fragmentsByStack.get(stack);
  }

  build(
    stack: string,
    context: ToolchainFragmentContext,
  ): ToolchainFragmentResult {
    const fragment = this.fragmentsByStack.get(stack);
    if (!fragment) {
      throw new Error(
        `No toolchain registered for stack '${stack}'. Registered: ${[...this.fragmentsByStack.keys()].join(', ') || 'none'}.`,
      );
    }

    return fragment.build(context);
  }
}
