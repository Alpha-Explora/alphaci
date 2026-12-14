import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';

import {
  DELIVERY_PROJECT_OVERVIEW_QUERY,
  type DeliveryProjectOverviewFacts,
  type DeliveryProjectOverviewQuery,
} from '#kernel/ports/delivery-project-overview.port';
import {
  DEPLOYMENT_TARGETS_QUERY,
  type DeploymentTargetsQuery,
} from '#kernel/ports/deployment-runtime.port';
import {
  PROJECT_LINK_PORT,
  type ProjectFolderLink,
  type ProjectLinkPort,
} from '#kernel/ports/project-link.port';
import { QaAccessService } from './qa-access.service';

export interface QaProjectRepository {
  projectId: string;
  name: string;
  repoFullName: string;
}

export interface QaProjectContext {
  deliveryProjectId: string;
  groupId: string;
  name: string;
  repositories: QaProjectRepository[];
}

@Injectable()
export class QaProjectContextService {
  private readonly logger = new Logger(QaProjectContextService.name);

  constructor(
    private readonly access: QaAccessService,
    @Inject(PROJECT_LINK_PORT)
    private readonly projectLink: ProjectLinkPort,
    @Inject(DEPLOYMENT_TARGETS_QUERY)
    private readonly deploymentTargets: DeploymentTargetsQuery,
    @Inject(DELIVERY_PROJECT_OVERVIEW_QUERY)
    private readonly overviewQuery: DeliveryProjectOverviewQuery,
  ) {}

  async requireProject(
    deliveryProjectId: string,
    userId: string,
  ): Promise<QaProjectContext> {
    const folder = await this.projectLink.getDeliveryProject(deliveryProjectId);
    if (
      !folder ||
      !(await this.access.canAccessProject(
        userId,
        folder.groupId,
        deliveryProjectId,
      ))
    ) {
      throw new NotFoundException('Project not found');
    }
    return this.toContext(folder);
  }

  async findProject(
    deliveryProjectId: string,
  ): Promise<QaProjectContext | null> {
    const folder = await this.projectLink.getDeliveryProject(deliveryProjectId);
    return folder ? this.toContext(folder) : null;
  }

  async findProjectOfRepository(
    projectId: string,
  ): Promise<QaProjectContext | null> {
    const folder = await this.projectLink.getProjectFolder(projectId);
    return folder ? this.toContext(folder) : null;
  }

  listGroupProjects(
    groupId: string,
  ): Promise<Array<{ id: string; name: string }>> {
    return this.projectLink.listDeliveryProjectsForGroup(groupId);
  }

  listOverviewFacts(
    deliveryProjectIds: readonly string[],
    viewerUserId: string,
  ): Promise<Map<string, DeliveryProjectOverviewFacts>> {
    return this.overviewQuery.getOverviewFacts(
      deliveryProjectIds,
      viewerUserId,
    );
  }

  async anchorProjectId(project: QaProjectContext): Promise<string | null> {
    if (project.repositories.length === 0) {
      return null;
    }
    const slots = await Promise.all(
      project.repositories.map(async (repository) => {
        try {
          const targets = await this.deploymentTargets.listDeploymentTargets(
            repository.projectId,
          );
          return targets.some((target) => target.slot === 'frontend');
        } catch (error) {
          this.logger.debug(
            `Could not read deployment targets of ${repository.repoFullName}: ${String(error)}`,
          );
          return false;
        }
      }),
    );
    const frontend = project.repositories.find((_, index) => slots[index]);
    return (frontend ?? project.repositories[0])?.projectId ?? null;
  }

  private toContext(folder: ProjectFolderLink): QaProjectContext {
    return {
      deliveryProjectId: folder.deliveryProjectId,
      groupId: folder.groupId,
      name: folder.name,
      repositories: folder.repositories.flatMap((repository) =>
        repository.projectId && repository.repoFullName
          ? [
              {
                projectId: repository.projectId,
                name: repository.name,
                repoFullName: repository.repoFullName,
              },
            ]
          : [],
      ),
    };
  }
}
