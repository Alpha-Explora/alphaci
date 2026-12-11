import { configureRepositoryReleaseSigning } from '#kernel/config/release-signing-provisioning';
import type { ProjectProvisioningSupport } from './project-provisioning.support';

export function configureReleaseSigning(
  support: Pick<
    ProjectProvisioningSupport,
    'githubService' | 'configService' | 'workflowFragmentRegistry'
  >,
  input: {
    accessToken: string;
    owner: string;
    repo: string;
    targets: readonly { provider: string }[];
  },
): Promise<string | undefined> {
  return configureRepositoryReleaseSigning({
    github: support.githubService,
    read: (key) => support.configService?.get<string>(key),
    deliveredByHost: (provider) =>
      support.workflowFragmentRegistry?.deliveredByHost(provider) ?? false,
    accessToken: input.accessToken,
    owner: input.owner,
    repo: input.repo,
    targets: input.targets,
    untrusted: 'write-and-warn',
  });
}

export function withReleaseSigningWarning<T extends object>(
  response: T,
  warning: string | undefined,
): T {
  return warning === undefined
    ? response
    : { ...response, releaseSigningWarning: warning };
}
