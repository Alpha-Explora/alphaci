import { ForbiddenException, NotFoundException } from '@nestjs/common';

import { WorkspaceAccessService } from './workspace-access.service';
import type { WorkspacesRepository } from '../infrastructure/workspaces.repository';
import type { ProjectOwnershipLookup } from '#kernel/ports/project-ownership.port';

describe('WorkspaceAccessService', () => {
  const repository = {
    findMembership: jest.fn(),
    isTeam: jest.fn(),
  } as unknown as jest.Mocked<WorkspacesRepository>;
  const projectOwnership: jest.Mocked<ProjectOwnershipLookup> = {
    findOwnership: jest.fn(),
  };
  const directory = { resolveAccessScope: jest.fn() };
  const asPlatformAdmin = (platformAdmin: boolean) =>
    directory.resolveAccessScope.mockResolvedValue({
      userId: 'user-1',
      platformAdmin,
      memberships: [],
      assignedProjectIds: [],
    });

  let service: WorkspaceAccessService;

  beforeEach(() => {
    jest.resetAllMocks();
    asPlatformAdmin(false);
    service = new WorkspaceAccessService(
      repository,
      projectOwnership,
      directory,
    );
  });

  it('allows owners to manage members', async () => {
    repository.findMembership.mockResolvedValue({
      workspaceId: 'workspace-1',
      userId: 'user-1',
      role: 'admin',
    });

    await expect(
      service.assertWorkspaceRole('workspace-1', 'user-1', [
        'admin',
        'delegated_lead',
      ]),
    ).resolves.toEqual({
      workspaceId: 'workspace-1',
      userId: 'user-1',
      role: 'admin',
    });
  });

  it('blocks developers from managing members', async () => {
    repository.findMembership.mockResolvedValue({
      workspaceId: 'workspace-1',
      userId: 'user-1',
      role: 'member',
    });

    await expect(
      service.assertWorkspaceRole('workspace-1', 'user-1', [
        'admin',
        'delegated_lead',
      ]),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('throws not found when the user is not a workspace member', async () => {
    repository.findMembership.mockResolvedValue(null);

    await expect(
      service.assertWorkspaceRole('workspace-1', 'user-1', ['viewer']),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lets a platform admin into a team they are not a member of', async () => {
    repository.findMembership.mockResolvedValue(null);
    repository.isTeam.mockResolvedValue(true);
    asPlatformAdmin(true);

    await expect(
      service.assertWorkspaceRole('workspace-1', 'admin-1', ['admin']),
    ).resolves.toEqual({
      workspaceId: 'workspace-1',
      userId: 'admin-1',
      role: 'admin',
    });
  });

  it('answers not found to a platform admin when there is no such team', async () => {
    repository.findMembership.mockResolvedValue(null);
    repository.isTeam.mockResolvedValue(false);
    asPlatformAdmin(true);

    await expect(
      service.assertWorkspaceRole('missing', 'admin-1', ['viewer']),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns null for legacy projects without a workspace', async () => {
    projectOwnership.findOwnership.mockResolvedValue({
      projectId: 'project-1',
      ownerId: 'owner-1',
      workspaceId: null,
      repoFullName: null,
      status: 'provisioned',
    });

    await expect(
      service.assertProjectRole('project-1', 'user-1', ['viewer']),
    ).resolves.toBeNull();
    expect(repository.findMembership).not.toHaveBeenCalled();
  });

  it('checks the role held in the project workspace', async () => {
    projectOwnership.findOwnership.mockResolvedValue({
      projectId: 'project-1',
      ownerId: 'owner-1',
      workspaceId: 'workspace-1',
      repoFullName: null,
      status: 'provisioned',
    });
    repository.findMembership.mockResolvedValue({
      workspaceId: 'workspace-1',
      userId: 'user-1',
      role: 'viewer',
    });

    await expect(
      service.assertProjectRole('project-1', 'user-1', ['member']),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(repository.findMembership).toHaveBeenCalledWith(
      'workspace-1',
      'user-1',
    );
  });
});
