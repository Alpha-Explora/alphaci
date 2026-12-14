import { request } from '@/shared/api/request';

import type { SetScheduleInput } from '../model/backlog-schedule-rules';
import {
  normalizeProgressResult,
  normalizeProjectRequirements,
  normalizeRequirement,
  normalizeRequirementItem,
  requirementCountsByProject,
} from '../model/requirement-rules';
import { normalizeTeamQaOverview } from '../model/team-qa-overview-rules';
import type { TeamQaOverview } from '../model/team-qa-overview-types';
import { records, record } from '../model/wire-readers';
import type {
  CreateRequirementBatchInput,
  CreateRequirementInput,
  ProjectRequirements,
  Requirement,
  RequirementItem,
  RequirementItemInput,
  SetProgressInput,
  SetProgressResult,
  UpdateRequirementInput,
  UpdateRequirementItemInput,
} from '../model/requirement-types';

const enc = encodeURIComponent;

function send(method: 'POST' | 'PATCH' | 'PUT', body?: unknown): RequestInit {
  return body === undefined
    ? { method }
    : { method, body: JSON.stringify(body) };
}

function requirementOrThrow(value: unknown): Requirement {
  const requirement = normalizeRequirement(value);
  if (!requirement)
    throw new Error('The server did not return the requirement.');
  return requirement;
}

function requirementsOrThrow(value: unknown): Requirement[] {
  const created = records(record(value)?.requirements)
    .map(normalizeRequirement)
    .filter((requirement): requirement is Requirement => requirement !== null);
  if (created.length === 0)
    throw new Error('The server did not return the requirements.');
  return created;
}

function itemOrThrow(value: unknown, requirementId: string): RequirementItem {
  const item = normalizeRequirementItem(value, requirementId);
  if (!item) throw new Error('The server did not return the item.');
  return item;
}

export const requirementsRepository = {
  async listForProject(
    deliveryProjectId: string,
  ): Promise<ProjectRequirements> {
    const raw = await request<unknown>(
      `/delivery-projects/${enc(deliveryProjectId)}/requirements`,
    );
    return normalizeProjectRequirements(raw);
  },

  async create(
    deliveryProjectId: string,
    input: CreateRequirementInput,
  ): Promise<Requirement> {
    const raw = await request<unknown>(
      `/delivery-projects/${enc(deliveryProjectId)}/requirements`,
      send('POST', input),
    );
    return requirementOrThrow(raw);
  },

  async createBatch(
    deliveryProjectId: string,
    input: CreateRequirementBatchInput,
  ): Promise<Requirement[]> {
    const raw = await request<unknown>(
      `/delivery-projects/${enc(deliveryProjectId)}/requirements/batch`,
      send('POST', input),
    );
    return requirementsOrThrow(raw);
  },

  async update(
    requirementId: string,
    input: UpdateRequirementInput,
  ): Promise<Requirement> {
    const raw = await request<unknown>(
      `/requirements/${enc(requirementId)}`,
      send('PATCH', input),
    );
    return requirementOrThrow(raw);
  },

  async archive(requirementId: string): Promise<Requirement> {
    const raw = await request<unknown>(
      `/requirements/${enc(requirementId)}/archive`,
      send('POST'),
    );
    return requirementOrThrow(raw);
  },

  async addItem(
    requirementId: string,
    input: RequirementItemInput,
  ): Promise<RequirementItem> {
    const raw = await request<unknown>(
      `/requirements/${enc(requirementId)}/items`,
      send('POST', input),
    );
    return itemOrThrow(raw, requirementId);
  },

  async updateItem(
    requirementId: string,
    itemId: string,
    input: UpdateRequirementItemInput,
  ): Promise<RequirementItem> {
    const raw = await request<unknown>(
      `/requirements/${enc(requirementId)}/items/${enc(itemId)}`,
      send('PATCH', input),
    );
    return itemOrThrow(raw, requirementId);
  },

  async deleteItem(requirementId: string, itemId: string): Promise<void> {
    await request<unknown>(
      `/requirements/${enc(requirementId)}/items/${enc(itemId)}`,
      { method: 'DELETE' },
    );
  },

  async reorderItems(requirementId: string, itemIds: string[]): Promise<void> {
    await request<unknown>(
      `/requirements/${enc(requirementId)}/items/order`,
      send('PUT', { itemIds }),
    );
  },

  async setProgress(
    previous: RequirementItem,
    input: SetProgressInput,
  ): Promise<SetProgressResult> {
    const raw = await request<unknown>(
      `/requirements/${enc(previous.requirementId)}/items/${enc(previous.id)}/progress`,
      send('PATCH', input),
    );
    return normalizeProgressResult(raw, previous);
  },

  async setSchedule(
    item: Pick<RequirementItem, 'id' | 'requirementId'>,
    input: SetScheduleInput,
  ): Promise<RequirementItem> {
    const raw = await request<unknown>(
      `/requirements/${enc(item.requirementId)}/items/${enc(item.id)}/schedule`,
      send('PATCH', input),
    );
    return itemOrThrow(raw, item.requirementId);
  },

  async countsByProject(workspaceId: string): Promise<Record<string, number>> {
    const raw = await request<unknown>(
      `/workspaces/${enc(workspaceId)}/qa-requirements/overview`,
    );
    return requirementCountsByProject(raw);
  },

  async teamOverview(workspaceId: string): Promise<TeamQaOverview> {
    const raw = await request<unknown>(
      `/workspaces/${enc(workspaceId)}/qa-requirements/overview`,
    );
    return normalizeTeamQaOverview(raw);
  },
};
