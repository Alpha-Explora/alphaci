export type ProjectIterationStatus = 'active' | 'delivered';

export type IterationRevisionType = 'major' | 'minor' | 'patch';

export interface IterationVersion {
  major: number;
  minor: number;
  patch: number;
  label: string;
}

export interface IterationActor {
  id: string | null;
  login: string | null;
}

export interface ProjectIterationRef {
  id: string;
  number: number;
  status: ProjectIterationStatus;
  versionLabel: string;
}

export interface ProjectIteration extends ProjectIterationRef {
  deliveryProjectId: string;
  goal: string | null;
  version: IterationVersion;
  revisionType: IterationRevisionType;
  startedAt: string;
  startedBy: IterationActor | null;
  deliveredAt: string | null;
  deliveredBy: IterationActor | null;
  signoffRunId: string | null;
}

export type DeliveryHow = 'merged' | 'already_in_main';

export interface DeliveredRepository {
  projectId: string;
  repoFullName: string;
  uatHeadSha: string;
  mergeSha: string | null;
  prNumber: number | null;
  how: DeliveryHow;
  at: string;
}

export interface CoveredRepository {
  projectId: string;
  repoFullName: string;
  delivered: boolean;
  how: DeliveryHow | null;
}

export interface ProjectIterationList {
  iterations: ProjectIteration[];
}

export interface ProjectIterationCurrent {
  iteration: ProjectIteration;
  canStartNext: boolean;
  deliveredRepositories: DeliveredRepository[];
  coveredRepositories: CoveredRepository[];
  canMergeAll: boolean;
}

export interface StartedIteration {
  iteration: ProjectIteration;
}
