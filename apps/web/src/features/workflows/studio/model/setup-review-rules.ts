import {
  multiRepoRepositoryNames,
  normalizeRepoName,
} from './create-project-payload';
import {
  catalogTypeLabel,
  selectedShapeLabel,
  stackRuntimeLabel,
} from './setup-tab-rules';

export function runtimeLabel(
  projectType: Parameters<typeof stackRuntimeLabel>[0],
  nodeVersion: string,
): string {
  if ((projectType?.runtime ?? 'node') !== 'node') {
    return stackRuntimeLabel(projectType);
  }
  return `Node ${nodeVersion || 'default'}`;
}

export function pipelineSummary(input: {
  recipe: string | undefined;
  runtime: string;
  coverage: string;
}): string {
  const coverage =
    Number(input.coverage) > 0
      ? `${input.coverage}% coverage`
      : 'no coverage minimum';
  return [input.recipe, input.runtime, coverage].filter(Boolean).join(' · ');
}

export function repositoryAddressHint(input: {
  owner: string;
  repoName: string;
  isMultiRepoShape: boolean;
}): string {
  const name = normalizeRepoName(input.repoName);
  if (!name) return `Created in the ${input.owner} organization on GitHub.`;
  if (input.isMultiRepoShape) {
    const names = multiRepoRepositoryNames(input.repoName);
    return `Creates ${input.owner}/${names.backend} and ${input.owner}/${names.frontend} on GitHub.`;
  }
  return `Creates ${input.owner}/${name} on GitHub.`;
}

interface StackCatalog {
  allRepoShapes: readonly { id: string; label: string }[];
  selectedRepoShapeId: string;
  isMicroservicesShape: boolean;
  isMultiRepoShape: boolean;
  selectedProjectType: { label: string } | null | undefined;
  backendProjectTypes: readonly { id: string; label: string }[];
  frontendProjectTypes: readonly { id: string; label: string }[];
}

export function reviewStackLines(
  catalog: StackCatalog,
  form: { backendProjectTypeId: string; frontendProjectTypeId: string },
): string[] {
  if (!catalog.isMicroservicesShape && !catalog.isMultiRepoShape) {
    return [catalog.selectedProjectType?.label ?? 'Not chosen'];
  }
  const backend = catalogTypeLabel(
    catalog.backendProjectTypes,
    form.backendProjectTypeId,
  );
  const frontend = catalogTypeLabel(
    catalog.frontendProjectTypes,
    form.frontendProjectTypeId,
  );
  return [
    selectedShapeLabel(catalog.allRepoShapes, catalog.selectedRepoShapeId),
    `Backend · ${backend ?? form.backendProjectTypeId}`,
    `Frontend · ${frontend ?? form.frontendProjectTypeId}`,
  ];
}
