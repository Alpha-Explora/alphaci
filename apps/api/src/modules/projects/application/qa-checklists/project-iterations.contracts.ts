import type {
  DeliveredRepository,
  ProjectIteration,
} from '@alphaci/api-contracts';

export type {
  CoveredRepository,
  DeliveredRepository,
  DeliveryHow,
  ProjectIteration,
  ProjectIterationCurrent,
  ProjectIterationList,
  ProjectIterationRef,
  ProjectIterationStatus,
  StartedIteration,
} from '@alphaci/api-contracts';

export interface IterationDeliveryJson {
  repositories: DeliveredRepository[];
}

export interface ProjectIterationCurrentBase {
  iteration: ProjectIteration;
  canStartNext: boolean;
  deliveredRepositories: DeliveredRepository[];
}
