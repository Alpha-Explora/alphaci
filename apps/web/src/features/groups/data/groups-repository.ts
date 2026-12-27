import {
  addGroupMember,
  archiveGroup,
  getDeliveryProject,
  getDeliveryProjectRepositories,
  getGroup,
  getGroupActivity,
  getGroupMembers,
  getRepository,
  getRepositoryAccessStatus,
  getRepositoryAssignments,
  getSystem,
  getSystemDeliveryProjects,
  reopenGroup,
  archiveDeliveryProject,
  archiveRepository,
  renameRepository,
  reopenDeliveryProject,
  restoreRepository,
  updateDeliveryProject,
  searchEligibleGroupUsers,
  updateGroup,
} from '@/features/groups/data/hierarchy-api';
import { getTeamProjectChoices } from '@/features/groups/data/team-project-choices-api';

import type {
  AddGroupMemberRequest,
  DeliveryProject,
  GroupActivityQuery,
  GroupActivityResponse,
  GroupMember,
  GroupSummary,
  HierarchyRepository,
  HierarchySystem,
  InternalUserDirectoryEntry,
  RepositoryAccessStatusResponse,
  RepositoryAssignment,
  TeamProjectChoice,
  UpdateGroupRequest,
} from '../model/groups-types';

export const groupsRepository = {
  group(groupId: string): Promise<GroupSummary> {
    return getGroup(groupId);
  },

  updateGroup(
    groupId: string,
    payload: UpdateGroupRequest,
  ): Promise<GroupSummary> {
    return updateGroup(groupId, payload);
  },

  archiveGroup(groupId: string): Promise<GroupSummary> {
    return archiveGroup(groupId);
  },

  reopenGroup(groupId: string): Promise<GroupSummary> {
    return reopenGroup(groupId);
  },

  activity(
    groupId: string,
    query: GroupActivityQuery = {},
  ): Promise<GroupActivityResponse> {
    return getGroupActivity(groupId, query);
  },

  members(groupId: string): Promise<GroupMember[]> {
    return getGroupMembers(groupId);
  },

  eligibleMembers(
    groupId: string,
    search: string,
  ): Promise<InternalUserDirectoryEntry[]> {
    return searchEligibleGroupUsers(groupId, search);
  },

  addMember(
    groupId: string,
    payload: AddGroupMemberRequest,
  ): Promise<GroupMember> {
    return addGroupMember(groupId, payload);
  },

  projectChoices(groupId: string): Promise<TeamProjectChoice[]> {
    return getTeamProjectChoices(groupId);
  },

  system(systemId: string): Promise<HierarchySystem> {
    return getSystem(systemId);
  },

  systemDeliveryProjects(systemId: string): Promise<DeliveryProject[]> {
    return getSystemDeliveryProjects(systemId);
  },

  deliveryProject(deliveryProjectId: string): Promise<DeliveryProject> {
    return getDeliveryProject(deliveryProjectId);
  },

  archiveDeliveryProject,
  archiveRepository,
  renameRepository,
  restoreRepository,
  updateDeliveryProject,

  reopenDeliveryProject(deliveryProjectId: string): Promise<DeliveryProject> {
    return reopenDeliveryProject(deliveryProjectId);
  },

  deliveryProjectRepositories(
    deliveryProjectId: string,
  ): Promise<HierarchyRepository[]> {
    return getDeliveryProjectRepositories(deliveryProjectId);
  },

  repository(repositoryId: string): Promise<HierarchyRepository> {
    return getRepository(repositoryId);
  },

  repositoryAssignments(repositoryId: string): Promise<RepositoryAssignment[]> {
    return getRepositoryAssignments(repositoryId);
  },

  repositoryAccessStatus(
    repositoryId: string,
  ): Promise<RepositoryAccessStatusResponse> {
    return getRepositoryAccessStatus(repositoryId);
  },
};
