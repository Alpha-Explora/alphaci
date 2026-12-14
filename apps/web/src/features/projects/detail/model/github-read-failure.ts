import { reinstallSecretsSignInHref } from './project-detail-tab-rules';

export type GithubReadFailureKind = 'reauth' | 'not-found' | 'error';

export interface GithubReadFailure {
  kind: GithubReadFailureKind;
  message: string;
  signInHref: string | null;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function failureStatus(cause: unknown): number | null {
  const status = record(cause)?.status;
  return typeof status === 'number' ? status : null;
}

function failureCode(cause: unknown): string {
  const details = record(record(cause)?.details);
  const code = details?.code ?? record(details?.error)?.code;
  return typeof code === 'string' ? code.toUpperCase() : '';
}

export function needsGithubSignIn(cause: unknown): boolean {
  return failureCode(cause) === 'GITHUB_REAUTH' || failureStatus(cause) === 401;
}

export function githubReadFailure(
  cause: unknown,
  input: Readonly<{
    projectId: string;
    subject: string;
    notFound: string;
    fallback: string;
  }>,
): GithubReadFailure {
  if (needsGithubSignIn(cause)) {
    return {
      kind: 'reauth',
      message: `GitHub needs you to sign in again before ALPHACI can ${input.subject}.`,
      signInHref: reinstallSecretsSignInHref(input.projectId),
    };
  }
  if (failureStatus(cause) === 404) {
    return { kind: 'not-found', message: input.notFound, signInHref: null };
  }
  return { kind: 'error', message: input.fallback, signInHref: null };
}
