export type ProjectIterationStatus = 'active' | 'delivered';

export interface ProjectIterationRef {
  id: string;
  number: number;
  status: ProjectIterationStatus;
  versionLabel?: string;
}

export interface ProjectIteration extends ProjectIterationRef {
  deliveryProjectId: string;
  goal: string | null;
  version: { major: number; minor: number; patch: number; label: string };
  revisionType: 'major' | 'minor' | 'patch';
  startedAt: string;
  startedBy: { id: string | null; login: string | null } | null;
  deliveredAt: string | null;
  deliveredBy: { id: string | null; login: string | null } | null;
  signoffRunId: string | null;
}

export interface DeliveredRepository {
  projectId: string;
  repoFullName: string;
  uatHeadSha: string;
  mergeSha: string | null;
  prNumber: number | null;
  how: DeliveryHow;
  at: string;
}

export type DeliveryHow = 'merged' | 'already_in_main';

export interface IterationDeliveryJson {
  repositories: DeliveredRepository[];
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

export interface ProjectIterationCurrentBase {
  iteration: ProjectIteration;
  canStartNext: boolean;
  deliveredRepositories: DeliveredRepository[];
}

export interface ProjectIterationCurrent extends ProjectIterationCurrentBase {
  iteration: ProjectIteration;
  canStartNext: boolean;
  deliveredRepositories: DeliveredRepository[];
  coveredRepositories: CoveredRepository[];
  canMergeAll: boolean;
}

export interface StartedIteration {
  iteration: ProjectIteration;
}
