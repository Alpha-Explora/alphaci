import type {
  AuthMeResponse,
  SubscriptionResponse,
  UsageMeResponse,
  WorkspaceMemberSummary,
  WorkspacesMeResponse,
} from '@alphaci/api-contracts';
import { z } from 'zod';

/*
 * Runtime schemas for the account responses declared in @alphaci/api-contracts:
 * the session, the caller's plan and its usage, workspaces and workspace
 * members. As in
 * hierarchy.ts, strictObject fails a response that sends an undeclared field,
 * and Matches fails the compile when a schema and its type stop describing the
 * same shape.
 */

type Matches<Schema extends z.ZodType, Contract> =
  z.output<Schema> extends Contract
    ? Contract extends z.output<Schema>
      ? true
      : never
    : never;

const timestamp = z.iso.datetime({ offset: true });
const WorkspaceRoleSchema = z.enum([
  'admin',
  'delegated_lead',
  'member',
  'viewer',
]);

const SubscriptionInfoSchema = z.strictObject({
  plan: z.enum(['free', 'pro']),
  status: z.enum(['inactive', 'active', 'canceled']),
  provider: z.enum(['mock', 'supabase', 'manual', 'paymongo']),
  updatedAt: timestamp,
  planCode: z.string().exactOptional(),
  currentPeriodStart: timestamp.nullable().exactOptional(),
  currentPeriodEnd: timestamp.nullable().exactOptional(),
  cancelAtPeriodEnd: z.boolean().exactOptional(),
  amountPhp: z.number().exactOptional(),
  interval: z.enum(['month', 'year']).exactOptional(),
});

export const SubscriptionResponseSchema = z.strictObject({
  subscription: SubscriptionInfoSchema,
});

export const AuthMeResponseSchema = z.strictObject({
  authenticated: z.literal(true),
  user: z.strictObject({
    id: z.uuid(),
    login: z.string(),
    name: z.string().exactOptional(),
    avatarUrl: z.string().exactOptional(),
    email: z.string().exactOptional(),
    onboardingCompleted: z.boolean(),
    isInternal: z.boolean(),
  }),
  subscription: SubscriptionInfoSchema,
  platformRole: z.literal('super_admin').nullable(),
  appRole: z.enum(['admin', 'lead', 'qa', 'member']),
  appRoleSource: z.enum(['github_team', 'manual']),
  specialAccess: z.array(z.enum(['qa_release', 'deployment_override'])),
});

const UsageLimitItemSchema = z.strictObject({
  code: z.enum([
    'projects',
    'managed_render_services',
    'managed_vercel_projects',
    'deployment_targets',
    'env_keys',
    'workflow_prs',
  ]),
  current: z.number().int().nonnegative(),
  limit: z.number().int().nonnegative(),
  upgradeRequired: z.boolean(),
});

export const UsageMeResponseSchema = z.strictObject({
  enabled: z.boolean(),
  plan: z.enum(['free', 'pro']),
  items: z.array(UsageLimitItemSchema),
});

export const WorkspacesMeResponseSchema = z.strictObject({
  enabled: z.literal(true),
  items: z.array(
    z.strictObject({
      id: z.uuid(),
      name: z.string(),
      kind: z.literal('team'),
      role: WorkspaceRoleSchema,
    }),
  ),
});

export const WorkspaceMemberSummarySchema = z.strictObject({
  id: z.uuid(),
  workspaceId: z.uuid(),
  userId: z.uuid(),
  role: WorkspaceRoleSchema,
  login: z.string(),
  name: z.string(),
  email: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  createdAt: timestamp,
});

export const _authMe: Matches<typeof AuthMeResponseSchema, AuthMeResponse> =
  true;
export const _subscription: Matches<
  typeof SubscriptionResponseSchema,
  SubscriptionResponse
> = true;
export const _usageMe: Matches<typeof UsageMeResponseSchema, UsageMeResponse> =
  true;
export const _workspacesMe: Matches<
  typeof WorkspacesMeResponseSchema,
  WorkspacesMeResponse
> = true;
export const _workspaceMember: Matches<
  typeof WorkspaceMemberSummarySchema,
  WorkspaceMemberSummary
> = true;
