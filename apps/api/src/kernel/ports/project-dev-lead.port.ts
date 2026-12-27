export interface ProjectDevLead {
  userId: string;
  login: string | null;
  name: string | null;
  deliveryProjectId: string;
  projectName: string;
  groupId: string;
}

export interface LedRepository {
  projectId: string;
  name: string;
  repoFullName: string;
  projectName: string;
}

export interface ProjectDevLeadPort {
  findForRepository(projectId: string): Promise<ProjectDevLead | null>;
  listRepositoriesLedBy(
    userId: string,
    groupId: string | null,
  ): Promise<LedRepository[]>;
}

export const PROJECT_DEV_LEADS = Symbol('ProjectDevLeadPort');
