import type { WorkspaceSummary } from './workspace-types';

export const OWN_TEAMS_HEADING = 'Your teams';

export interface SwitcherOptionGroup {
  key: 'own';
  label: string;
  options: readonly WorkspaceSummary[];
}

export function switcherOptionGroups(
  own: readonly WorkspaceSummary[],
  other: readonly WorkspaceSummary[],
): SwitcherOptionGroup[] {
  const options = [...own, ...other].sort(
    (a, b) =>
      a.name.localeCompare(b.name, undefined, {
        sensitivity: 'base',
        numeric: true,
      }) || a.id.localeCompare(b.id),
  );
  return options.length > 0
    ? [{ key: 'own', label: OWN_TEAMS_HEADING, options }]
    : [];
}

export function pageWorkspaceToSelect(input: {
  pageWorkspaceId: string | null | undefined;
  appliedFor: string | null;
  members: { items: readonly Pick<WorkspaceSummary, 'id'>[] } | null;
  others: readonly Pick<WorkspaceSummary, 'id'>[];
}): string | null {
  const { pageWorkspaceId, appliedFor, members, others } = input;
  if (!pageWorkspaceId || !members || pageWorkspaceId === appliedFor)
    return null;
  const listed = [...members.items, ...others].some(
    (team) => team.id === pageWorkspaceId,
  );
  return listed ? pageWorkspaceId : null;
}

export function flattenSwitcherOptions(
  groups: readonly SwitcherOptionGroup[],
): WorkspaceSummary[] {
  return groups.flatMap((group) => [...group.options]);
}

export function openingSwitcherIndex(
  options: readonly Pick<WorkspaceSummary, 'id'>[],
  currentId: string | null,
): number {
  const index = options.findIndex((option) => option.id === currentId);
  return index >= 0 ? index : 0;
}

export function nextSwitcherIndex(
  key: string,
  index: number,
  count: number,
): number | null {
  if (count <= 0) return null;
  switch (key) {
    case 'ArrowDown':
      return index < 0 || index >= count - 1 ? 0 : index + 1;
    case 'ArrowUp':
      return index <= 0 ? count - 1 : index - 1;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

export type PanelTabAction = 'to-create' | 'to-list' | 'close';

export function panelTabAction(
  shiftKey: boolean,
  onCreateButton: boolean,
  canCreate: boolean,
): PanelTabAction {
  if (onCreateButton) return shiftKey ? 'to-list' : 'close';
  return !shiftKey && canCreate ? 'to-create' : 'close';
}

export function switcherPanelShift(
  panelLeft: number,
  panelRight: number,
  viewportWidth: number,
  margin = 8,
): number {
  let shift = 0;
  if (panelRight > viewportWidth - margin)
    shift = viewportWidth - margin - panelRight;
  if (panelLeft + shift < margin) shift = margin - panelLeft;
  return Math.round(shift);
}
