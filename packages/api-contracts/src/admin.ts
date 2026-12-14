import type { AppRole, AppRoleSource, PlatformRole } from './session.js';
import type { SpecialAccess } from './special-access.js';

export interface AdminUserListItem {
  id: string;
  login: string;
  displayName: string | null;
  email: string | null;
  avatarUrl: string | null;
  provider: string;
  createdAt: string;
  lastLoginAt: string | null;
  archivedAt: string | null;
  onboardingCompleted: boolean;
  appRole: AppRole;
  appRoleSource: AppRoleSource;
  specialAccess: SpecialAccess[];
  projectCount: number;
  errorCount: number;
}

export interface AdminUsersPage {
  items: AdminUserListItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface AdminUserProject {
  id: string;
  repo_full_name: string;
  service_name: string | null;
  status: string;
  is_example: boolean;
  created_at: string;
}

export interface AdminUserWorkflow {
  id: string;
  template_name: string;
  stack: string;
  service_name: string;
  created_at: string;
}

export interface AdminUserError {
  id: string;
  repo_full_name: string;
  branch: string;
  run_id: string;
  stage: string;
  status: string;
  friendly_messages: unknown;
  created_at: string;
}

export interface AdminUserActivity {
  id: string;
  event_code: string;
  message: string;
  created_at: string;
}

export interface AdminUserSubscription {
  plan: string;
  planCode: string;
  status: string;
  currentPeriodEnd: string | null;
}

export interface AdminUserDetail extends AdminUserListItem {
  subscription: AdminUserSubscription | null;
  projects: AdminUserProject[];
  workflows: AdminUserWorkflow[];
  recentErrors: AdminUserError[];
  recentActivity: AdminUserActivity[];
}

export interface AdminUserErrorsResponse {
  items: AdminUserError[];
}

export interface AdminAccessLogResponse {
  items: AdminUserActivity[];
}

export interface PlatformAdminRecord {
  userId: string;
  login: string;
  displayName: string | null;
  role: PlatformRole;
  grantedBy: string | null;
  grantedAt: string;
}

export type FeedbackStatus = 'open' | 'in_review' | 'resolved' | 'dismissed';

export type FeedbackCategory =
  'general' | 'bug' | 'feature_request' | 'billing' | 'other';

export interface FeedbackRecord {
  id: string;
  userId: string;
  userLogin: string | null;
  category: FeedbackCategory;
  subject: string;
  body: string;
  status: FeedbackStatus;
  adminResponse: string | null;
  respondedBy: string | null;
  respondedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
