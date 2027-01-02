import { z } from 'zod';

import {
  AuthMeResponseSchema,
  SubscriptionResponseSchema,
  UsageMeResponseSchema,
  WorkspaceMemberSummarySchema,
  WorkspacesMeResponseSchema,
} from './account';
import { ProjectCiRunsResponseSchema, RunsResponseSchema } from './ci-runs';
import {
  ImportableRepositoriesSchema,
  ImportRepositoriesSchema,
} from './repository-imports';
import { DeploymentProvidersResponseSchema } from './deployment-providers';
import { GithubOrganizationsResponseSchema } from './github-organizations';
import { InstancesResponseSchema } from './instances';
import {
  DeliveryProjectSchema,
  GroupMemberSchema,
  GroupSchema,
} from './hierarchy';
import {
  ProjectBoardSchema,
  ProjectSemanticCoverageSchema,
  ProjectTodoListSchema,
  ProjectTodoSchema,
  QaHistoryPageSchema,
  QaImportPreviewSchema,
  SpecialAccessResponseSchema,
  StoryCommentListSchema,
  StoryCommentSchema,
  StoryImageListSchema,
  StoryImageSchema,
  StoryImportResultSchema,
} from './qa-tracker';

export const HIERARCHY_CONTRACTS = {
  'POST /api/v1/groups': GroupSchema,
  'GET /api/v1/groups': z.array(GroupSchema),
  'GET /api/v1/groups/{groupId}': GroupSchema,
  'PATCH /api/v1/groups/{groupId}': GroupSchema,
  'POST /api/v1/groups/{groupId}/archive': GroupSchema,
  'POST /api/v1/groups/{groupId}/reopen': GroupSchema,
  'GET /api/v1/groups/{groupId}/members': z.array(GroupMemberSchema),
  'POST /api/v1/systems/{systemId}/delivery-projects': DeliveryProjectSchema,
  'GET /api/v1/systems/{systemId}/delivery-projects': z.array(
    DeliveryProjectSchema,
  ),
  'GET /api/v1/delivery-projects/{deliveryProjectId}': DeliveryProjectSchema,
  'PATCH /api/v1/delivery-projects/{deliveryProjectId}': DeliveryProjectSchema,
  'POST /api/v1/delivery-projects/{deliveryProjectId}/archive':
    DeliveryProjectSchema,
} as const;

export const QA_TRACKER_CONTRACTS = {
  'GET /api/v1/delivery-projects/{deliveryProjectId}/todos':
    ProjectTodoListSchema,
  'POST /api/v1/delivery-projects/{deliveryProjectId}/todos': ProjectTodoSchema,
  'PATCH /api/v1/delivery-projects/{deliveryProjectId}/todos/{todoId}':
    ProjectTodoSchema,
  'GET /api/v1/delivery-projects/{deliveryProjectId}/board': ProjectBoardSchema,
  'PUT /api/v1/delivery-projects/{deliveryProjectId}/board/columns':
    ProjectBoardSchema,
  'GET /api/v1/delivery-projects/{deliveryProjectId}/qa-history':
    QaHistoryPageSchema,
  'GET /api/v1/delivery-projects/{deliveryProjectId}/semantic-coverage':
    ProjectSemanticCoverageSchema,
  'POST /api/v1/delivery-projects/{deliveryProjectId}/qa-import-preview':
    QaImportPreviewSchema,
  'POST /api/v1/delivery-projects/{deliveryProjectId}/requirements/import':
    StoryImportResultSchema,
  'GET /api/v1/requirements/{id}/items/{itemId}/images': StoryImageListSchema,
  'POST /api/v1/requirements/{id}/items/{itemId}/images': StoryImageSchema,
  'GET /api/v1/requirements/{id}/items/{itemId}/comments':
    StoryCommentListSchema,
  'POST /api/v1/requirements/{id}/items/{itemId}/comments': StoryCommentSchema,
  'PATCH /api/v1/admin/users/{id}/special-access': SpecialAccessResponseSchema,
} as const;

export const REPOSITORY_IMPORT_CONTRACTS = {
  'GET /api/v1/repository-imports/repositories': ImportableRepositoriesSchema,
  'POST /api/v1/repository-imports': ImportRepositoriesSchema,
} as const;

export const ACCOUNT_CONTRACTS = {
  'GET /api/v1/auth/me': AuthMeResponseSchema,
  'GET /api/v1/subscription/me': SubscriptionResponseSchema,
  'GET /api/v1/usage/me': UsageMeResponseSchema,
  'GET /api/v1/workspaces/me': WorkspacesMeResponseSchema,
  'GET /api/v1/workspaces/{workspaceId}/members': z.array(
    WorkspaceMemberSummarySchema,
  ),
} as const;

export const CI_RUNS_CONTRACTS = {
  'GET /api/v1/ci/runs': RunsResponseSchema,
  'GET /api/v1/projects/{id}/ci-runs': ProjectCiRunsResponseSchema,
} as const;

export const DEPLOYMENT_PROVIDER_CONTRACTS = {
  'GET /api/v1/deployment-providers': DeploymentProvidersResponseSchema,
} as const;

export const GITHUB_ORGANIZATION_CONTRACTS = {
  'GET /api/v1/admin/github-organizations': GithubOrganizationsResponseSchema,
} as const;

export const INSTANCE_CONTRACTS = {
  'GET /api/v1/admin/instances': InstancesResponseSchema,
} as const;

export const ROUTE_CONTRACTS = {
  ...HIERARCHY_CONTRACTS,
  ...QA_TRACKER_CONTRACTS,
  ...REPOSITORY_IMPORT_CONTRACTS,
  ...ACCOUNT_CONTRACTS,
  ...CI_RUNS_CONTRACTS,
  ...DEPLOYMENT_PROVIDER_CONTRACTS,
  ...GITHUB_ORGANIZATION_CONTRACTS,
  ...INSTANCE_CONTRACTS,
} as const;

export type ContractRoute = keyof typeof ROUTE_CONTRACTS;
