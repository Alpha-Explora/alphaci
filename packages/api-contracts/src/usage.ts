/**
 * The caller's plan usage against its limits.
 *
 * GET /usage/me returns UsageMeResponse. `enabled` is false when limits are
 * not enforced for the caller (quotas off, or an internal user); `items`
 * still lists every limit with its current count.
 */

export type UsageLimitCode =
  | 'projects'
  | 'managed_render_services'
  | 'managed_vercel_projects'
  | 'deployment_targets'
  | 'env_keys'
  | 'workflow_prs';

export interface UsageLimitItem {
  code: UsageLimitCode;
  current: number;
  limit: number;
  upgradeRequired: boolean;
}

export interface UsageMeResponse {
  enabled: boolean;
  plan: 'free' | 'pro';
  items: UsageLimitItem[];
}
