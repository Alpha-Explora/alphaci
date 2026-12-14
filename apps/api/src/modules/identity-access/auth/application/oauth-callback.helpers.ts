export type UnauthorizedAuthReason =
  'not_member' | 'invitation_pending' | 'verification_failed';

export type OrgMembershipCheck = 'member' | UnauthorizedAuthReason;

export type InternalMembershipGateResult =
  | {
      kind: 'unauthorized';
      login: string;
      reason: UnauthorizedAuthReason;
    }
  | { kind: 'ok'; isInternal: true | null };

const AUTH_CODE_BY_REASON = {
  not_member: 'not_authorized',
  invitation_pending: 'org_invite_pending',
  verification_failed: 'org_verification_failed',
} as const;

type QueryAppender = (url: string, key: string, value: string) => string;

export function unauthorizedAuthRedirect(args: {
  returnTo: string;
  reason: UnauthorizedAuthReason;
  internalOrg: string;
  withQuery: QueryAppender;
}): string {
  let redirect = args.withQuery(
    args.returnTo,
    'auth',
    AUTH_CODE_BY_REASON[args.reason],
  );
  if (args.reason === 'invitation_pending') {
    redirect = args.withQuery(redirect, 'org', args.internalOrg);
  }
  return redirect;
}

export function resolveInternalMembershipGate(args: {
  internalOrg: string;
  membership: OrgMembershipCheck;
  login: string;
}): InternalMembershipGateResult {
  if (!args.internalOrg) {
    return { kind: 'ok', isInternal: null };
  }

  if (args.membership !== 'member') {
    return {
      kind: 'unauthorized',
      login: args.login,
      reason: args.membership,
    };
  }

  return { kind: 'ok', isInternal: true };
}
