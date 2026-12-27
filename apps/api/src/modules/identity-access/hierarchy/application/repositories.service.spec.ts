import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import type { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import type {
  DeliveryProjectRecord,
  DeliveryProjectsRepository,
} from '../infrastructure/delivery-projects.repository';
import type {
  RepositoriesRepository,
  RepositoryRecord,
} from '../infrastructure/repositories.repository';
import type { HierarchyAccessService } from './hierarchy-access.service';
import { RepositoriesService } from './repositories.service';

const repository: RepositoryRecord = {
  id: 'repo-be',
  deliveryProjectId: 'dp-source',
  groupId: 'group-1',
  name: 'testfinals-backend',
  repoFullName: 'Alphaexplora-Sandbox/testfinals-be',
  githubRepoId: null,
  visibility: 'private',
  createdBy: 'lead-1',
  status: 'active',
  archivedAt: null,
  provisionedProjectId: 'project-be',
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-01T00:00:00Z',
  assignmentCount: 2,
  htmlUrl: 'https://github.com/Alphaexplora-Sandbox/testfinals-be',
};

const target: DeliveryProjectRecord = {
  id: 'dp-target',
  systemId: 'system-target',
  groupId: 'group-1',
  name: 'testfinals',
  description: null,
  managerId: 'lead-1',
  status: 'active',
  archivedAt: null,
  createdAt: '2026-08-31T00:00:00Z',
  updatedAt: '2026-08-31T00:00:00Z',
  repositoryCount: 1,
};

function setup() {
  const repositoriesRepository = {
    findById: jest.fn().mockResolvedValue(repository),
    moveToDeliveryProject: jest
      .fn()
      .mockResolvedValue({ ...repository, deliveryProjectId: target.id }),
    countActiveInDeliveryProject: jest.fn().mockResolvedValue(0),
  };
  const deliveryProjectsRepository = {
    findById: jest.fn().mockResolvedValue(target),
  };
  const accessService = {
    assertRepositoryManagerOrPlatformAdmin: jest
      .fn()
      .mockResolvedValue({ groupId: 'group-1', viaPlatformAdmin: false }),
  };
  const auditEventsService = { recordBestEffort: jest.fn() };
  const membersService = {
    grantForNewRepositoryBestEffort: jest.fn().mockResolvedValue(undefined),
    listAccessLostOnMove: jest.fn().mockResolvedValue([]),
    moveRepositoryRevokingAccess: jest.fn().mockResolvedValue(true),
  };
  const service = new RepositoriesService(
    repositoriesRepository as unknown as RepositoriesRepository,
    deliveryProjectsRepository as unknown as DeliveryProjectsRepository,
    accessService as unknown as HierarchyAccessService,
    auditEventsService as unknown as AuditEventPublisher,
    membersService as never,
  );
  return {
    membersService,
    service,
    repositoriesRepository,
    deliveryProjectsRepository,
    accessService,
    auditEventsService,
  };
}

describe('RepositoriesService.moveRepository', () => {
  it('moves the repository, reports the emptied source and records an audit event', async () => {
    const { service, repositoriesRepository, auditEventsService } = setup();

    const result = await service.moveRepository(
      'repo-be',
      'lead-1',
      'dp-target',
    );

    expect(repositoriesRepository.moveToDeliveryProject).toHaveBeenCalledWith(
      'repo-be',
      'dp-source',
      'dp-target',
    );
    expect(result).toEqual({
      repository: expect.objectContaining({ deliveryProjectId: 'dp-target' }),
      moved: true,
      sourceDeliveryProjectId: 'dp-source',
      sourceDeliveryProjectEmpty: true,
    });
    expect(auditEventsService.recordBestEffort).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: 'group-1',
        actorUserId: 'lead-1',
        eventCode: 'hierarchy.repository.moved',
        projectId: 'project-be',
        metadata: {
          groupId: 'group-1',
          repositoryId: 'repo-be',
          fromDeliveryProjectId: 'dp-source',
          toDeliveryProjectId: 'dp-target',
          accessRevokedUserIds: [],
        },
      }),
    );
  });

  it('reports a source that still holds repositories as not empty', async () => {
    const { service, repositoriesRepository } = setup();
    repositoriesRepository.countActiveInDeliveryProject.mockResolvedValue(1);

    const result = await service.moveRepository(
      'repo-be',
      'lead-1',
      'dp-target',
    );

    expect(result.sourceDeliveryProjectEmpty).toBe(false);
  });

  it('omits projectId from the audit event when the repository has no provisioned project', async () => {
    const { service, repositoriesRepository, auditEventsService } = setup();
    repositoriesRepository.moveToDeliveryProject.mockResolvedValue({
      ...repository,
      deliveryProjectId: target.id,
      provisionedProjectId: null,
    });

    await service.moveRepository('repo-be', 'lead-1', 'dp-target');

    const event = auditEventsService.recordBestEffort.mock.calls[0][0];
    expect(event).not.toHaveProperty('projectId');
  });

  it('rejects a caller who does not manage the team before reading anything else', async () => {
    const {
      service,
      accessService,
      deliveryProjectsRepository,
      repositoriesRepository,
    } = setup();
    accessService.assertRepositoryManagerOrPlatformAdmin.mockRejectedValue(
      new ForbiddenException(),
    );

    await expect(
      service.moveRepository('repo-be', 'dev-1', 'dp-target'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(deliveryProjectsRepository.findById).not.toHaveBeenCalled();
    expect(repositoriesRepository.moveToDeliveryProject).not.toHaveBeenCalled();
  });

  it('answers a project from another team exactly like a missing one', async () => {
    const { service, deliveryProjectsRepository, repositoriesRepository } =
      setup();
    deliveryProjectsRepository.findById.mockResolvedValue({
      ...target,
      groupId: 'group-2',
    });

    await expect(
      service.moveRepository('repo-be', 'lead-1', 'dp-target'),
    ).rejects.toThrow(new NotFoundException('Delivery project not found'));
    expect(repositoriesRepository.moveToDeliveryProject).not.toHaveBeenCalled();
  });

  it('404s when the target project does not exist', async () => {
    const { service, deliveryProjectsRepository } = setup();
    deliveryProjectsRepository.findById.mockResolvedValue(null);

    await expect(
      service.moveRepository('repo-be', 'lead-1', 'dp-missing'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('refuses to move into an archived project', async () => {
    const { service, deliveryProjectsRepository } = setup();
    deliveryProjectsRepository.findById.mockResolvedValue({
      ...target,
      status: 'archived',
    });

    await expect(
      service.moveRepository('repo-be', 'lead-1', 'dp-target'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses to move an archived repository', async () => {
    const { service, repositoriesRepository } = setup();
    repositoriesRepository.findById.mockResolvedValue({
      ...repository,
      status: 'archived',
    });

    await expect(
      service.moveRepository('repo-be', 'lead-1', 'dp-target'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repositoriesRepository.moveToDeliveryProject).not.toHaveBeenCalled();
  });

  it('is a no-op when the repository is already in the target project', async () => {
    const { service, repositoriesRepository, auditEventsService } = setup();
    repositoriesRepository.findById.mockResolvedValue({
      ...repository,
      deliveryProjectId: 'dp-target',
    });

    const result = await service.moveRepository(
      'repo-be',
      'lead-1',
      'dp-target',
    );

    expect(result).toMatchObject({
      moved: false,
      sourceDeliveryProjectEmpty: false,
    });
    expect(repositoriesRepository.moveToDeliveryProject).not.toHaveBeenCalled();
    expect(auditEventsService.recordBestEffort).not.toHaveBeenCalled();
  });

  it('409s when a concurrent move changed the repository first', async () => {
    const { service, repositoriesRepository, auditEventsService } = setup();
    repositoriesRepository.moveToDeliveryProject.mockResolvedValue(null);

    await expect(
      service.moveRepository('repo-be', 'lead-1', 'dp-target'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(auditEventsService.recordBestEffort).not.toHaveBeenCalled();
  });
});

describe('RepositoriesService.moveRepository access', () => {
  const people = [
    { assignmentId: 'asg-1', userId: 'dev-a', login: 'dev-a', name: 'Dev A' },
    { assignmentId: 'asg-2', userId: 'dev-b', login: 'dev-b', name: null },
  ];

  it("grants the destination Project's members (the grant itself refuses an attached repository)", async () => {
    const { service, membersService } = setup();
    await service.moveRepository('repo-be', 'lead-1', 'dp-target');
    expect(membersService.grantForNewRepositoryBestEffort).toHaveBeenCalledWith(
      {
        repositoryId: 'repo-be',
        deliveryProjectId: 'dp-target',
        assignedBy: 'lead-1',
      },
    );
  });

  it('asks who would lose access, for the destination Project and the creator', async () => {
    const { service, membersService } = setup();
    await service.moveRepository('repo-be', 'lead-1', 'dp-target');
    expect(membersService.listAccessLostOnMove).toHaveBeenCalledWith({
      repositoryId: 'repo-be',
      createdBy: repository.createdBy,
      targetDeliveryProjectId: 'dp-target',
    });
  });

  it('does nothing about access for a no-op move', async () => {
    const { service, membersService, repositoriesRepository } = setup();
    repositoriesRepository.findById.mockResolvedValue({
      ...repository,
      deliveryProjectId: 'dp-target',
    });
    await service.moveRepository('repo-be', 'lead-1', 'dp-target');
    expect(membersService.listAccessLostOnMove).not.toHaveBeenCalled();
    expect(
      membersService.grantForNewRepositoryBestEffort,
    ).not.toHaveBeenCalled();
  });

  it('refuses a move that would remove access until the lead confirms, naming who loses it', async () => {
    const { service, membersService, repositoriesRepository } = setup();
    membersService.listAccessLostOnMove.mockResolvedValue(people);

    const refusal = await service
      .moveRepository('repo-be', 'lead-1', 'dp-target')
      .catch((error: unknown) => error);

    expect(refusal).toBeInstanceOf(ConflictException);
    expect((refusal as ConflictException).getResponse()).toMatchObject({
      statusCode: 409,
      code: 'MOVE_REVOKES_ACCESS',
      message: expect.stringContaining('2 people'),
      people: [
        { userId: 'dev-a', login: 'dev-a', name: 'Dev A' },
        { userId: 'dev-b', login: 'dev-b', name: null },
      ],
    });
    expect(repositoriesRepository.moveToDeliveryProject).not.toHaveBeenCalled();
    expect(membersService.moveRepositoryRevokingAccess).not.toHaveBeenCalled();
    expect(
      membersService.grantForNewRepositoryBestEffort,
    ).not.toHaveBeenCalled();
  });

  it('moves and revokes in one step once confirmed, then grants the destination', async () => {
    const {
      service,
      membersService,
      repositoriesRepository,
      auditEventsService,
    } = setup();
    membersService.listAccessLostOnMove.mockResolvedValue(people);
    repositoriesRepository.findById.mockResolvedValueOnce(repository);
    repositoriesRepository.findById.mockResolvedValue({
      ...repository,
      deliveryProjectId: 'dp-target',
    });

    const result = await service.moveRepository(
      'repo-be',
      'lead-1',
      'dp-target',
      true,
    );

    expect(membersService.moveRepositoryRevokingAccess).toHaveBeenCalledWith({
      repositoryId: 'repo-be',
      fromDeliveryProjectId: 'dp-source',
      toDeliveryProjectId: 'dp-target',
      revoke: people,
      actingUserId: 'lead-1',
    });
    expect(repositoriesRepository.moveToDeliveryProject).not.toHaveBeenCalled();
    expect(result.moved).toBe(true);
    expect(result.repository.deliveryProjectId).toBe('dp-target');
    expect(auditEventsService.recordBestEffort).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({
          accessRevokedUserIds: ['dev-a', 'dev-b'],
        }),
      }),
    );
    expect(membersService.grantForNewRepositoryBestEffort).toHaveBeenCalled();
  });

  it('409s, granting nobody, when someone else moved it while the revokes were queued', async () => {
    const { service, membersService, auditEventsService } = setup();
    membersService.listAccessLostOnMove.mockResolvedValue(people);
    membersService.moveRepositoryRevokingAccess.mockResolvedValue(false);

    await expect(
      service.moveRepository('repo-be', 'lead-1', 'dp-target', true),
    ).rejects.toThrow('moved by someone else');
    expect(auditEventsService.recordBestEffort).not.toHaveBeenCalled();
    expect(
      membersService.grantForNewRepositoryBestEffort,
    ).not.toHaveBeenCalled();
  });
});
