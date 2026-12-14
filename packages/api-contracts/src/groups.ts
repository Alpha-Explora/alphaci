export type GroupRole = 'admin' | 'delegated_lead' | 'member' | 'viewer';

export type LifecycleStatus = 'active' | 'archived';

export type MemberStatus = 'invited' | 'active' | 'removed';

export type MemberAppRole = 'admin' | 'lead' | 'qa' | 'member';

export interface Group {
  id: string;
  name: string;
  description: string | null;
  businessUnit: string | null;
  status: LifecycleStatus;
  archivedAt: string | null;
  archivedBy: string | null;
  createdAt: string;
  role: GroupRole;
  memberCount: number;
  systemCount: number;
}

export interface GroupMember {
  id: string;
  groupId: string;
  userId: string;
  role: GroupRole;
  appRole: MemberAppRole | null;
  memberStatus: MemberStatus;
  login: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  invitedBy: string | null;
  invitedAt: string | null;
  removedAt: string | null;
  removedBy: string | null;
  removalReason: string | null;
  createdAt: string;
}
