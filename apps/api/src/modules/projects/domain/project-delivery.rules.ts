import type {
  CoveredRepository,
  DeliveredRepository,
  ProjectIterationStatus,
} from '../application/qa-checklists/project-iterations.contracts';

export interface RunCoverageRepository {
  projectId: string;
  repoFullName: string;
  headSha: string;
}

export function coveredRepositoriesOf(
  coverage: readonly RunCoverageRepository[],
  currentProjectIds: ReadonlySet<string>,
): RunCoverageRepository[] {
  return coverage
    .filter((row) => currentProjectIds.has(row.projectId))
    .slice()
    .sort((a, b) => a.repoFullName.localeCompare(b.repoFullName));
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function parseDeliveryEntries(json: unknown): DeliveredRepository[] {
  const list = Array.isArray(json)
    ? json
    : json && typeof json === 'object'
      ? (json as { repositories?: unknown }).repositories
      : null;
  if (!Array.isArray(list)) {
    return [];
  }
  return list
    .filter(
      (entry): entry is Record<string, unknown> =>
        !!entry && typeof entry === 'object',
    )
    .map((entry) => ({
      projectId: str(entry.projectId),
      repoFullName: str(entry.repoFullName),
      uatHeadSha: str(entry.uatHeadSha),
      mergeSha: typeof entry.mergeSha === 'string' ? entry.mergeSha : null,
      prNumber: typeof entry.prNumber === 'number' ? entry.prNumber : null,
      how: entry.how === 'already_in_main' ? 'already_in_main' : 'merged',
      at: typeof entry.at === 'string' ? entry.at : '',
    }));
}

export function deliveryEntryFor(
  entries: readonly DeliveredRepository[],
  repository: { projectId: string; headSha: string | null },
  iterationStatus: ProjectIterationStatus,
): DeliveredRepository | null {
  return (
    entries.find(
      (entry) =>
        entry.projectId === repository.projectId &&
        (iterationStatus === 'delivered' ||
          repository.headSha === null ||
          entry.uatHeadSha === repository.headSha),
    ) ?? null
  );
}

export function describeCovered(
  covered: readonly RunCoverageRepository[],
  entries: readonly DeliveredRepository[],
  iterationStatus: ProjectIterationStatus,
): CoveredRepository[] {
  return covered.map((repository) => {
    const entry = deliveryEntryFor(entries, repository, iterationStatus);
    return {
      projectId: repository.projectId,
      repoFullName: repository.repoFullName,
      delivered: entry !== null,
      how: entry?.how ?? null,
    };
  });
}

export function isDeliveryComplete(
  covered: readonly RunCoverageRepository[],
  entries: readonly DeliveredRepository[],
  iterationStatus: ProjectIterationStatus,
): boolean {
  return (
    covered.length > 0 &&
    covered.every(
      (repository) =>
        deliveryEntryFor(entries, repository, iterationStatus) !== null,
    )
  );
}

export function mainContainsHead(
  status: 'ahead' | 'behind' | 'diverged' | 'identical' | null,
): boolean {
  return status === 'ahead' || status === 'identical';
}
