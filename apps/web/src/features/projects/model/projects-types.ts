export type {
  AddCustomDomainRequest,
  CustomDomain,
  DomainVerificationChallenge,
  ProjectBranchPreview,
  ProjectBranchPreviewSurface,
  ProjectOverviewResponse,
  ProjectPreviewsResponse,
  ProvisionedProject,
  RemoveCustomDomainResponse,
} from '@/shared/api/contracts';

export type ProjectStatus = 'loading' | 'ready' | 'error';
