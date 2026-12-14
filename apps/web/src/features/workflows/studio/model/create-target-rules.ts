import {
  PROJECT_FEATURES_REQUIRED_MESSAGE,
  PROJECT_REQUIRED_MESSAGE,
  repositoryBlockedByFeatures,
} from '@/features/groups';
import type { AppRole } from '@/shared/api/contracts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SAFE_ID = /^[A-Za-z0-9_-]{1,100}$/;

export interface CreateTargetParams {
  groupId: string | null;
  deliveryProjectId: string | null;
}

export interface ResolvedTargetProject {
  id: string;
  name: string;
  groupId: string;
}

export function parseCreateTargetParams(params: {
  get: (key: string) => string | null;
}): CreateTargetParams {
  const group = params.get('group')?.trim() ?? '';
  const project = params.get('project')?.trim() ?? '';
  return {
    groupId: SAFE_ID.test(group) ? group : null,
    deliveryProjectId: UUID.test(project) ? project : null,
  };
}

export function preselectedWorkspaceId(
  current: string | null,
  linkedGroupId: string | null,
  workspaces: ReadonlyArray<{ id: string }>,
): string | null {
  if (current) return current;
  if (
    linkedGroupId &&
    workspaces.some((workspace) => workspace.id === linkedGroupId)
  ) {
    return linkedGroupId;
  }
  return workspaces.length === 1 ? workspaces[0].id : null;
}

export function effectiveDeliveryProjectId(
  target: ResolvedTargetProject | null,
  workspaceId: string | null | undefined,
): string | undefined {
  if (!target || !workspaceId) return undefined;
  return target.groupId === workspaceId ? target.id : undefined;
}

export function targetProjectLabel(
  target: ResolvedTargetProject | null,
  workspaceId: string | null | undefined,
  workspaces: ReadonlyArray<{ id: string; name: string }> | null,
): string | null {
  if (!effectiveDeliveryProjectId(target, workspaceId) || !target) return null;
  const team = workspaces?.find((workspace) => workspace.id === target.groupId);
  return `${team?.name ?? 'Team'} / ${target.name}`;
}

export function joinedProjectName(
  target: ResolvedTargetProject | null,
  workspaceId: string | null | undefined,
): string | null {
  if (!effectiveDeliveryProjectId(target, workspaceId) || !target) return null;
  return target.name;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function readTargetProject(
  value: unknown,
  requestedId: string,
): ResolvedTargetProject | null {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Record<string, unknown>;
  const groupId = text(raw.groupId);
  if (!groupId || raw.status === 'archived') return null;
  return {
    id: text(raw.id) || requestedId,
    name: text(raw.name) || 'Project',
    groupId,
  };
}

export {
  NO_PROJECT_YET_MESSAGE,
  PROJECT_FEATURES_REQUIRED_MESSAGE,
  PROJECT_REQUIRED_MESSAGE,
} from '@/features/groups';

export const RENDER_VARIABLES_MISSING_MESSAGE =
  'Add at least one Render environment variable before creating the repository.';

export function createRepositoryBlocker(input: {
  renderVariablesMissing: boolean;
  requiresProject: boolean;
  deliveryProjectId: string | undefined;
  featuresBlocker?: string | null;
}): string | null {
  if (input.renderVariablesMissing) return RENDER_VARIABLES_MISSING_MESSAGE;
  if (input.requiresProject && !input.deliveryProjectId)
    return PROJECT_REQUIRED_MESSAGE;
  return input.featuresBlocker ?? null;
}

export interface ProjectChoiceOption {
  id: string;
  name: string;
  featureCount: number | null;
}

export function projectChoiceOptions(
  folders: ReadonlyArray<{
    deliveryProjectId: string;
    name: string;
    featureCount: number;
  }>,
  featureRuleOn: boolean,
): ProjectChoiceOption[] {
  return folders.map((folder) => ({
    id: folder.deliveryProjectId,
    name: folder.name,
    featureCount: featureRuleOn ? folder.featureCount : null,
  }));
}

export interface ProjectChoiceEntry {
  id: string;
  label: string;
  disabled: boolean;
}

export const NO_FEATURES_SUFFIX = '(no Features yet)';

export function projectChoiceEntries(
  options: ReadonlyArray<ProjectChoiceOption>,
  appRole: AppRole | null | undefined,
): ProjectChoiceEntry[] {
  return options.map((option) => {
    const disabled = repositoryBlockedByFeatures(appRole, option.featureCount);
    return {
      id: option.id,
      label: disabled ? `${option.name} ${NO_FEATURES_SUFFIX}` : option.name,
      disabled,
    };
  });
}

export function projectFeaturesBlocker(
  targetId: string | undefined,
  options: ReadonlyArray<ProjectChoiceOption>,
  appRole: AppRole | null | undefined,
): string | null {
  if (!targetId) return null;
  const featureCount =
    options.find((option) => option.id === targetId)?.featureCount ?? null;
  return repositoryBlockedByFeatures(appRole, featureCount)
    ? PROJECT_FEATURES_REQUIRED_MESSAGE
    : null;
}

export function chosenTargetProject(
  option: ProjectChoiceOption | null | undefined,
  workspaceId: string | null | undefined,
): ResolvedTargetProject | null {
  if (!option || !workspaceId) return null;
  return { id: option.id, name: option.name, groupId: workspaceId };
}

export function applicableTargetProject(
  linked: ResolvedTargetProject | null,
  chosen: ResolvedTargetProject | null,
  workspaceId: string | null | undefined,
): ResolvedTargetProject | null {
  if (effectiveDeliveryProjectId(linked, workspaceId)) return linked;
  if (effectiveDeliveryProjectId(chosen, workspaceId)) return chosen;
  return null;
}

export function createWorkspaceId(
  linked: ResolvedTargetProject | null,
  chosen: ResolvedTargetProject | null,
  selectedWorkspaceId: string | null,
): string | null {
  return linked?.groupId ?? chosen?.groupId ?? selectedWorkspaceId;
}

export interface CreateTargetView {
  workspaceId: string | null;
  projectKnown: boolean;
  projectChosen: boolean;
  label: string | null;
  linkedProjectName: string | null;
  joinedProjectName: string | null;
  chosenProjectId: string | null;
}

export function createTargetView(input: {
  linked: ResolvedTargetProject | null;
  chosen: ResolvedTargetProject | null;
  selectedWorkspaceId: string | null;
  workspaces: ReadonlyArray<{ id: string; name: string }> | null;
}): CreateTargetView {
  const { linked, chosen, workspaces } = input;
  const workspaceId = createWorkspaceId(
    linked,
    chosen,
    input.selectedWorkspaceId,
  );
  const applicable = applicableTargetProject(linked, chosen, workspaceId);
  return {
    workspaceId,
    projectKnown: applicable !== null,
    projectChosen: applicable !== null && applicable === chosen,
    label: targetProjectLabel(applicable, workspaceId, workspaces),
    linkedProjectName: joinedProjectName(linked, workspaceId),
    joinedProjectName: joinedProjectName(applicable, workspaceId),
    chosenProjectId: effectiveDeliveryProjectId(chosen, workspaceId) ?? null,
  };
}

export function scopeCreatePayload<T extends object>(
  payload: T,
  workspaceId: string | undefined,
  deliveryProjectId: string | undefined,
): T & { workspaceId?: string; deliveryProjectId?: string } {
  return {
    ...payload,
    ...(workspaceId ? { workspaceId } : {}),
    ...(deliveryProjectId ? { deliveryProjectId } : {}),
  };
}
