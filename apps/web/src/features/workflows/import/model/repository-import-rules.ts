import type {
  ImportableRepository,
  ImportRepositoriesRequest,
  ImportedRepository,
} from '@/shared/api/contracts';

import { isProjectNameValid } from '../../studio/model/project-name-rules';

export const NEW_PROJECT = 'new';
export const MAX_IMPORT_SELECTION = 20;

const ROLE_SUFFIX =
  /[-_.](fe|be|frontend|backend|web|api|app|mobile|server|client|ui)$/i;

export function filterRepositories(
  items: readonly ImportableRepository[],
  query: string,
): ImportableRepository[] {
  const wanted = query.trim().toLowerCase();
  return items.filter((item) => item.name.toLowerCase().includes(wanted));
}

export function repositoryNote(item: ImportableRepository): string | null {
  if (item.tracked) return 'Already in AlphaCI';
  return item.empty ? 'Empty' : null;
}

export function toggleSelection(
  selected: readonly string[],
  repoFullName: string,
): string[] {
  if (selected.includes(repoFullName)) {
    return selected.filter((name) => name !== repoFullName);
  }
  if (selected.length >= MAX_IMPORT_SELECTION) return [...selected];
  return [...selected, repoFullName];
}

function baseName(repoFullName: string): string {
  const name = repoFullName.split('/').at(-1) ?? repoFullName;
  return name.replace(ROLE_SUFFIX, '');
}

export function suggestProjectName(selected: readonly string[]): string {
  const names = new Set(selected.map((name) => baseName(name).toLowerCase()));
  const [only] = names;
  if (names.size !== 1 || !only) return '';
  return baseName(selected[0])
    .split(/[-_.]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function addButtonLabel(count: number, adding: boolean): string {
  if (adding) return 'Adding…';
  if (count === 0) return 'Add repositories';
  return `Add ${count} ${count === 1 ? 'repository' : 'repositories'}`;
}

export interface ImportDestination {
  destination: string;
  projectName: string;
  complete: boolean;
}

export function importDestination(input: {
  picked: string | null;
  typedName: string | null;
  selected: readonly string[];
  canStartProject: boolean;
}): ImportDestination {
  const destination =
    input.picked ?? (input.canStartProject ? NEW_PROJECT : '');
  const projectName = input.typedName ?? suggestProjectName(input.selected);
  return {
    destination,
    projectName,
    complete:
      input.selected.length > 0 &&
      (destination === NEW_PROJECT
        ? isProjectNameValid(projectName)
        : destination !== ''),
  };
}

export interface RepositoryListing {
  owner: string | null;
  truncated: boolean;
  items: ImportableRepository[];
}

export const EMPTY_LISTING: RepositoryListing = {
  owner: null,
  truncated: false,
  items: [],
};

export function importRequest(input: {
  selected: readonly string[];
  workspaceId: string;
  destination: string;
  projectName: string;
}): ImportRepositoriesRequest {
  return {
    repoFullNames: [...input.selected],
    workspaceId: input.workspaceId,
    ...(input.destination === NEW_PROJECT
      ? { projectName: input.projectName.trim() }
      : { deliveryProjectId: input.destination }),
  };
}

export function notAdded(
  items: readonly ImportedRepository[],
): ImportedRepository[] {
  return items.filter((item) => item.error !== null);
}

export function projectFolderHref(
  groupId: string,
  deliveryProjectId: string | null,
): string {
  const params = new URLSearchParams({ group: groupId });
  if (deliveryProjectId) params.set('project', deliveryProjectId);
  return `/workflows?${params.toString()}`;
}
