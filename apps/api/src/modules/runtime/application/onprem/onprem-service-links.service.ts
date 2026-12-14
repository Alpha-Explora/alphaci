import { Inject, Injectable } from '@nestjs/common';
import {
  DEPLOYMENT_PROJECT_REFERENCE_LOOKUP,
  type DeploymentProjectReferenceLookup,
} from '#kernel/ports/deployment-runtime.port';
import {
  PROJECT_LINK_PORT,
  type ProjectLinkPort,
} from '#kernel/ports/project-link.port';
import {
  deriveServiceLink,
  type ServiceLink,
  type ServiceLinkCandidate,
} from '../../domain/onprem-service-link';
import type { MachineBinding } from '../../infrastructure/repositories/onprem-assignments.repository';

@Injectable()
export class OnpremServiceLinksService {
  constructor(
    @Inject(PROJECT_LINK_PORT) private readonly folders: ProjectLinkPort,
    @Inject(DEPLOYMENT_PROJECT_REFERENCE_LOOKUP)
    private readonly projects: DeploymentProjectReferenceLookup,
  ) {}

  async linksFor(
    bindings: ReadonlyArray<MachineBinding>,
    wanted: ReadonlySet<string>,
  ): Promise<Map<string, ServiceLink>> {
    const links = new Map<string, ServiceLink>();
    const onMachine = bindings.filter(
      (item): item is MachineBinding & { machine: object } =>
        item.machine !== null,
    );
    if (onMachine.length < 2) return links;
    const folderProjects = new Map<string, Set<string> | null>();
    const slugs = new Map<string, string | null>();
    const slugOf = async (binding: MachineBinding) => {
      if (!slugs.has(binding.environmentId))
        slugs.set(
          binding.environmentId,
          (
            await this.projects.findProjectEnvironment(
              binding.projectId,
              binding.environmentId,
            )
          )?.slug ?? null,
        );
      return slugs.get(binding.environmentId) ?? null;
    };
    for (const self of onMachine) {
      if (!wanted.has(self.id) || self.machine.config.ports.length !== 1)
        continue;
      if (!folderProjects.has(self.projectId)) {
        const folder = await this.folders.getProjectFolder(self.projectId);
        folderProjects.set(
          self.projectId,
          folder
            ? new Set(
                folder.repositories.flatMap((repository) =>
                  repository.projectId ? [repository.projectId] : [],
                ),
              )
            : null,
        );
      }
      const projects = folderProjects.get(self.projectId);
      if (!projects) continue;
      const folderBindings = onMachine.filter(
        (item) =>
          item.machine.config.ports.length === 1 &&
          (item.projectId === self.projectId || projects.has(item.projectId)),
      );
      if (folderBindings.length < 2) continue;
      const candidates: ServiceLinkCandidate[] = [];
      for (const item of folderBindings) {
        const slug = await slugOf(item);
        if (slug === null) continue;
        candidates.push({
          projectId: item.projectId,
          environmentId: item.environmentId,
          slug,
          ports: item.machine.config.ports,
          publicAddress: item.publicAddress,
        });
      }
      const candidate = candidates.find(
        (item) => item.environmentId === self.environmentId,
      );
      const link = candidate && deriveServiceLink(candidate, candidates);
      if (link) links.set(self.id, link);
    }
    return links;
  }
}
