import { NotFoundException } from '@nestjs/common';

import type { ProjectLinkPort } from '#kernel/ports/project-link.port';
import { fakeIterations } from '../../__fixtures__/project-iterations';
import { QaChecklistsService } from './qa-checklists.service';
import type { QaAccessService } from './qa-access.service';
import type {
  QaChecklistItemRow,
  QaChecklistRow,
  QaChecklistsRepository,
} from '../../infrastructure/qa-checklists.repository';

const projectLink = {
  getProjectFolder: jest.fn().mockResolvedValue(null),
} as unknown as ProjectLinkPort;

const { service: iterations } = fakeIterations();

const checklistRow = (
  overrides: Partial<QaChecklistRow> = {},
): QaChecklistRow => ({
  id: 'checklist-1',
  workspace_id: 'workspace-1',
  name: 'Release checklist',
  description: null,
  version: 1,
  archived_at: null,
  created_by: 'lead-1',
  updated_by: null,
  created_at: '2026-09-25T00:00:00.000Z',
  updated_at: '2026-09-25T00:00:00.000Z',
  kind: 'system',
  delivery_project_id: 'dp-1',
  iteration_id: 'it-1',
  legacy_checklist_id: null,
  ...overrides,
});

const itemRow = (
  overrides: Partial<QaChecklistItemRow> = {},
): QaChecklistItemRow => ({
  id: 'item-1',
  checklist_id: 'checklist-1',
  position: 0,
  title: 'Smoke test login',
  description: null,
  target_persona: 'qa',
  verification_type: 'manual',
  test_identifier: null,
  acceptance_criteria: null,
  progress: 'todo',
  progress_by: null,
  progress_by_login: null,
  progress_at: null,
  row_version: 1,
  updated_at: '2026-09-25T00:00:00.000Z',
  ...overrides,
});

const makeRepository = (
  overrides: Partial<jest.Mocked<QaChecklistsRepository>> = {},
) =>
  ({
    findById: jest.fn(),
    listByWorkspace: jest.fn().mockResolvedValue([]),
    listByIteration: jest.fn().mockResolvedValue([]),
    listItemsByChecklistIds: jest.fn().mockResolvedValue(new Map()),
    ...overrides,
  }) as unknown as jest.Mocked<QaChecklistsRepository>;

const makeAccess = (overrides: Partial<jest.Mocked<QaAccessService>> = {}) =>
  ({
    canAccessWorkspace: jest.fn().mockResolvedValue(true),
    canAccessProject: jest.fn().mockResolvedValue(true),
    canManage: jest.fn().mockResolvedValue(true),
    listMemberProjectIds: jest.fn().mockResolvedValue(new Set()),
    findVisibleProjectWorkspace: jest.fn(),
    ...overrides,
  }) as unknown as jest.Mocked<QaAccessService>;

const build = (
  repository: jest.Mocked<QaChecklistsRepository>,
  access: jest.Mocked<QaAccessService>,
  link: ProjectLinkPort = projectLink,
) => new QaChecklistsService(repository, access, link, iterations);

describe('QaChecklistsService — workspace read', () => {
  it('a non-member of the workspace gets 404, before any role check', async () => {
    const access = makeAccess({
      canAccessWorkspace: jest.fn().mockResolvedValue(false),
    });
    const service = build(makeRepository(), access);

    await expect(
      service.listForWorkspace('workspace-1', 'stranger', false),
    ).rejects.toThrow(NotFoundException);
    expect(access.canManage).not.toHaveBeenCalled();
  });

  it('shows a non-manager only the checklists of their Projects', async () => {
    const repository = makeRepository({
      listByWorkspace: jest
        .fn()
        .mockResolvedValue([
          checklistRow({ id: 'mine', delivery_project_id: 'dp-mine' }),
          checklistRow({ id: 'other', delivery_project_id: 'dp-other' }),
        ]),
    });
    const access = makeAccess({
      canManage: jest.fn().mockResolvedValue(false),
      listMemberProjectIds: jest.fn().mockResolvedValue(new Set(['dp-mine'])),
    });

    const result = await build(repository, access).listForWorkspace(
      'workspace-1',
      'member-1',
      false,
    );

    expect(result.canManage).toBe(false);
    expect(result.items.map((item) => item.id)).toEqual(['mine']);
  });

  it('returns the checklist with its items and no sharing field', async () => {
    const repository = makeRepository({
      findById: jest.fn().mockResolvedValue(checklistRow()),
      listItemsByChecklistIds: jest
        .fn()
        .mockResolvedValue(new Map([['checklist-1', [itemRow()]]])),
    });

    const checklist = await build(repository, makeAccess()).getById(
      'checklist-1',
      'member-1',
    );

    expect(checklist).toMatchObject({
      id: 'checklist-1',
      deliveryProjectId: 'dp-1',
      items: [{ id: 'item-1', title: 'Smoke test login' }],
    });
    expect(checklist).not.toHaveProperty('sharedProjectIds');
  });

  it('404s a checklist the caller cannot reach', async () => {
    const repository = makeRepository({
      findById: jest.fn().mockResolvedValue(checklistRow()),
    });
    const access = makeAccess({
      canAccessProject: jest.fn().mockResolvedValue(false),
    });

    await expect(
      build(repository, access).getById('checklist-1', 'stranger'),
    ).rejects.toMatchObject({ response: { code: 'QA_CHECKLIST_NOT_FOUND' } });
  });
});

describe('QaChecklistsService — project-scoped read', () => {
  it('404s when the project is not visible to the caller', async () => {
    const access = makeAccess({
      findVisibleProjectWorkspace: jest.fn().mockResolvedValue(null),
    });

    await expect(
      build(makeRepository(), access).listForProject('project-1', 'stranger'),
    ).rejects.toThrow(NotFoundException);
  });

  it('canManage is false for a detached project with no workspace', async () => {
    const access = makeAccess({
      findVisibleProjectWorkspace: jest
        .fn()
        .mockResolvedValue({ workspaceId: null }),
    });

    const result = await build(makeRepository(), access).listForProject(
      'project-1',
      'member-1',
    );

    expect(result.canManage).toBe(false);
    expect(access.canManage).not.toHaveBeenCalled();
  });

  it('returns nothing for a repository outside any Project', async () => {
    const repository = makeRepository();
    const access = makeAccess({
      findVisibleProjectWorkspace: jest
        .fn()
        .mockResolvedValue({ workspaceId: 'workspace-1' }),
    });

    const result = await build(repository, access).listForProject(
      'project-1',
      'lead-1',
    );

    expect(result).toEqual({ items: [], canManage: true });
    expect(repository.listByIteration).not.toHaveBeenCalled();
  });

  it('returns the requirements of the repository Project', async () => {
    const repository = makeRepository({
      listByIteration: jest.fn().mockResolvedValue([checklistRow()]),
    });
    const access = makeAccess({
      findVisibleProjectWorkspace: jest
        .fn()
        .mockResolvedValue({ workspaceId: 'workspace-1' }),
    });
    const link = {
      getProjectFolder: jest.fn().mockResolvedValue({
        groupId: 'workspace-1',
        deliveryProjectId: 'dp-1',
      }),
    } as unknown as ProjectLinkPort;

    const result = await build(repository, access, link).listForProject(
      'project-1',
      'lead-1',
    );

    expect(repository.listByIteration).toHaveBeenCalledWith('it-1', {
      includeArchived: false,
    });
    expect(result.items[0]).toMatchObject({
      kind: 'system',
      deliveryProjectId: 'dp-1',
      legacyChecklistId: null,
    });
  });
});
