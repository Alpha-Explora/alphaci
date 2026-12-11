export interface GithubActionsSecretsPort {
  setActionsSecretStrict(
    accessToken: string,
    owner: string,
    repo: string,
    secretName: string,
    secretValue: string,
  ): Promise<void>;
  setActionsVariableStrict(
    accessToken: string,
    owner: string,
    repo: string,
    variableName: string,
    variableValue: string,
  ): Promise<void>;
  ensureDeploymentEnvironment(input: {
    userId: string;
    repoFullName: string;
    environmentName: string;
    sourceBranch: string;
  }): Promise<void>;
  dispatchWorkflow(input: {
    userId: string;
    repoFullName: string;
    workflowFile: string;
    ref: string;
    inputs: Record<string, string>;
  }): Promise<void>;
}

export const GITHUB_ACTIONS_SECRETS = Symbol('GithubActionsSecrets');
