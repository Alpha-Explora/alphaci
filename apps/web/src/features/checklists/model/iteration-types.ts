export type IterationStatus = 'active' | 'delivered';

export type RevisionType = 'major' | 'minor' | 'patch';

export interface IterationVersion {
  major: number;
  minor: number;
  patch: number;
  label: string;
}

export type VersionNumbers = Pick<IterationVersion, 'major' | 'minor'> & {
  patch?: number;
};

export interface IterationRef {
  id: string;
  number: number;
  status: IterationStatus;
  versionLabel?: string;
}

export interface ProjectIteration extends IterationRef {
  goal: string | null;
  deliveredAt: string | null;
  deliveredByLogin: string | null;
  version?: IterationVersion | null;
  revisionType?: RevisionType | null;
}

export interface HistoryIteration extends ProjectIteration {
  startedAt: string | null;
  startedByLogin: string | null;
  signoffRunId: string | null;
}

export type DeliveryHow = 'merged' | 'already_in_main';

export interface DeliveredRepository {
  projectId: string;
  repoFullName: string;
  how: DeliveryHow;
  mergeSha: string | null;
  prNumber: number | null;
}

export interface CoveredRepository {
  projectId: string;
  repoFullName: string;
  delivered: boolean;
  how: DeliveryHow | null;
}

export interface CurrentIteration {
  iteration: ProjectIteration;
  deliveredRepositories: DeliveredRepository[];
  coveredRepositories: CoveredRepository[];
  canMergeAll: boolean;
  canStartNext: boolean | null;
}

export interface StartIterationInput {
  goal?: string;
  revisionType?: RevisionType;
}

export interface StartedIteration {
  iteration: ProjectIteration | null;
}

export type IterationNextStep =
  | { kind: 'none' }
  | { kind: 'waiting'; text: string }
  | { kind: 'start'; nextNumber: number; text: string };

export interface MergeAllRepositoryResult {
  projectId: string;
  repoFullName: string;
  merged: boolean;
  how: DeliveryHow | null;
  message: string | null;
}

export interface MergeAllResult {
  repositories: MergeAllRepositoryResult[];
  delivered: boolean;
  iteration: ProjectIteration | null;
}

export type MergeAllErrorKind =
  | 'delivered'
  | 'blocked'
  | 'no_repositories'
  | 'forbidden'
  | 'reauth'
  | 'not_found'
  | 'failed';

export interface MergeAllError {
  kind: MergeAllErrorKind;
  message: string;
  reasons: string[];
  signIn: boolean;
}
