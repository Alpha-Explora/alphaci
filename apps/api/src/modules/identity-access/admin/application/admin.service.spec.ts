import { BadRequestException, ForbiddenException } from '@nestjs/common';

import { AdminService } from './admin.service';
import type { AdminRepository } from '../infrastructure/admin.repository';
import type { FeedbackService } from '#modules/platform-ops/feedback/application/feedback.service';
import type {
  AppRole,
  PlatformAdminsRepository,
  PlatformRole,
} from '../infrastructure/platform-admins.repository';

const SUPER = 'super-admin-id';
const TARGET = 'target-id';

function build(options: {
  platformRoles?: Record<string, PlatformRole>;
  targetAppRole?: AppRole;
  targetSpecialAccess?: string[];
}) {
  const platformRoles = options.platformRoles ?? {};
  const setAppRole = jest.fn(() => Promise.resolve());
  const setAppRoleSource = jest.fn(() => Promise.resolve());
  const setSpecialAccess = jest.fn(() => Promise.resolve());

  const platformAdminsRepository = {
    findRole: jest.fn((userId: string) =>
      Promise.resolve(platformRoles[userId] ?? null),
    ),
    findAppRole: jest.fn(() =>
      Promise.resolve(options.targetAppRole ?? 'member'),
    ),
    setAppRole,
    setAppRoleSource,
    findSpecialAccess: jest.fn(() =>
      Promise.resolve(options.targetSpecialAccess ?? []),
    ),
    setSpecialAccess,
  } as unknown as PlatformAdminsRepository;

  const adminRepository = {
    findUserById: jest.fn(() =>
      Promise.resolve({ id: TARGET, login: 'target' }),
    ),
    listUsers: jest.fn(() =>
      Promise.resolve([{ id: TARGET, login: 'target', special_access: [] }]),
    ),
    countUsers: jest.fn(() => Promise.resolve(1)),
  } as unknown as AdminRepository;
  const projectFootprint = {
    countOwnedProjects: jest.fn((ids: string[]) =>
      Promise.resolve(new Map(ids.map((id) => [id, 3]))),
    ),
    listOwnedProjects: jest.fn(() => Promise.resolve([])),
    listGeneratedWorkflows: jest.fn(() => Promise.resolve([])),
  };
  const pipelineFootprint = {
    countFailedRuns: jest.fn(() => Promise.resolve(new Map())),
    listFailedRuns: jest.fn(() => Promise.resolve([])),
  };
  const subscriptions = {
    findLatestSubscription: jest.fn(() =>
      Promise.resolve({
        plan: 'Pro',
        planCode: 'pro_monthly',
        status: 'active',
        currentPeriodEnd: null,
      }),
    ),
  };
  const activityLog = {
    listActorEvents: jest.fn(() => Promise.resolve([])),
    listEventsByCodePrefix: jest.fn(() => Promise.resolve([])),
  };
  const recordAlwaysOn = jest.fn(() => Promise.resolve());
  const notificationSwitch = {
    read: jest.fn(),
    set: jest.fn((enabled: boolean) =>
      Promise.resolve({
        available: true,
        enabled,
        changedAt: null,
        changedBy: null,
      }),
    ),
  };

  const service = new AdminService(
    adminRepository,
    platformAdminsRepository,
    { recordAlwaysOn },
    {} as unknown as FeedbackService,
    projectFootprint as never,
    pipelineFootprint,
    subscriptions,
    activityLog,
    notificationSwitch,
  );

  return {
    service,
    setAppRole,
    setAppRoleSource,
    setSpecialAccess,
    projectFootprint,
    pipelineFootprint,
    activityLog,
    recordAlwaysOn,
    notificationSwitch,
  };
}

describe('AdminService notification switch', () => {
  it('turns notifications off under the name of the admin, and records it', async () => {
    const { service, notificationSwitch, recordAlwaysOn } = build({});

    await expect(
      service.setNotificationSwitch(SUPER, false),
    ).resolves.toMatchObject({ enabled: false });
    expect(notificationSwitch.set).toHaveBeenCalledWith(false, {
      id: SUPER,
      login: 'target',
    });
    expect(recordAlwaysOn).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: SUPER,
        eventCode: 'admin.notifications.switched',
        metadata: { enabled: false },
      }),
    );
  });

  it('records nothing when the server refuses the change', async () => {
    const { service, notificationSwitch, recordAlwaysOn } = build({});
    notificationSwitch.set.mockRejectedValueOnce(new Error('off on server'));

    await expect(service.setNotificationSwitch(SUPER, true)).rejects.toThrow();
    expect(recordAlwaysOn).not.toHaveBeenCalled();
  });
});

describe('AdminService user footprint', () => {
  it('counts projects and failed runs through the owning contexts', async () => {
    const { service, projectFootprint, pipelineFootprint } = build({});

    const page = await service.listUsers(SUPER, {});

    expect(page.items).toEqual([
      expect.objectContaining({ id: TARGET, projectCount: 3, errorCount: 0 }),
    ]);
    expect(projectFootprint.countOwnedProjects).toHaveBeenCalledWith([TARGET]);
    expect(pipelineFootprint.countFailedRuns).toHaveBeenCalledWith([TARGET]);
  });

  it('builds the user detail from each context and maps the subscription', async () => {
    const { service, pipelineFootprint, activityLog } = build({});

    const detail = await service.getUserDetail(SUPER, TARGET);

    expect(detail.subscription).toEqual({
      plan: 'Pro',
      planCode: 'pro_monthly',
      status: 'active',
      currentPeriodEnd: null,
    });
    expect(detail.projectCount).toBe(3);
    expect(pipelineFootprint.listFailedRuns).toHaveBeenCalledWith(TARGET, 25);
    expect(activityLog.listActorEvents).toHaveBeenCalledWith(TARGET, 25);
  });

  it('reads the access log as admin.* audit events', async () => {
    const { service, activityLog } = build({});

    await service.getAccessLog(SUPER);

    expect(activityLog.listEventsByCodePrefix).toHaveBeenCalledWith(
      'admin.',
      100,
    );
  });
});

describe('AdminService role changes', () => {
  describe('setSpecialAccess', () => {
    it('lets any admin grant qa_release', async () => {
      const { service, setSpecialAccess } = build({
        platformRoles: {},
      });
      await expect(
        service.setSpecialAccess('plain-admin', TARGET, ['qa_release']),
      ).resolves.toEqual({ specialAccess: ['qa_release'] });
      expect(setSpecialAccess).toHaveBeenCalledWith(TARGET, ['qa_release']);
    });

    it('reserves granting or removing deployment_override for the super-admin', async () => {
      const plain = build({ platformRoles: {} });
      await expect(
        plain.service.setSpecialAccess('plain-admin', TARGET, [
          'deployment_override',
        ]),
      ).rejects.toBeInstanceOf(ForbiddenException);
      const removing = build({
        platformRoles: {},
        targetSpecialAccess: ['deployment_override'],
      });
      await expect(
        removing.service.setSpecialAccess('plain-admin', TARGET, []),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(removing.setSpecialAccess).not.toHaveBeenCalled();

      const sup = build({ platformRoles: { [SUPER]: 'super_admin' } });
      await sup.service.setSpecialAccess(SUPER, TARGET, [
        'deployment_override',
        'qa_release',
      ]);
      expect(sup.setSpecialAccess).toHaveBeenCalledWith(TARGET, [
        'qa_release',
        'deployment_override',
      ]);
    });
  });

  describe('setAppRole', () => {
    it('lets a super-admin move another super-admin off Admin', async () => {
      const { service, setAppRole } = build({
        platformRoles: { [SUPER]: 'super_admin', [TARGET]: 'super_admin' },
        targetAppRole: 'admin',
      });

      await service.setAppRole(SUPER, TARGET, 'lead');
      expect(setAppRole).toHaveBeenCalledWith(TARGET, 'lead');
    });

    it('still reserves Admin-tier changes for the super-admin', async () => {
      const { service, setAppRole } = build({
        platformRoles: {},
        targetAppRole: 'admin',
      });

      await expect(
        service.setAppRole('plain-admin', TARGET, 'member'),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(setAppRole).not.toHaveBeenCalled();
    });

    it('still blocks an admin stripping their own Admin role', async () => {
      const { service, setAppRole } = build({
        platformRoles: { [SUPER]: 'super_admin' },
        targetAppRole: 'admin',
      });

      await expect(
        service.setAppRole(SUPER, SUPER, 'member'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(setAppRole).not.toHaveBeenCalled();
    });

    it('lets a regular admin shuffle the lower tiers', async () => {
      const { service, setAppRole } = build({
        platformRoles: {},
        targetAppRole: 'member',
      });

      await service.setAppRole('plain-admin', TARGET, 'lead');
      expect(setAppRole).toHaveBeenCalledWith(TARGET, 'lead');
    });
  });

  describe('resetAppRoleToGithub', () => {
    it('lets a super-admin be unpinned so GitHub teams drive their role', async () => {
      const { service, setAppRoleSource } = build({
        platformRoles: { [SUPER]: 'super_admin', [TARGET]: 'super_admin' },
        targetAppRole: 'lead',
      });

      await service.resetAppRoleToGithub(SUPER, TARGET);
      expect(setAppRoleSource).toHaveBeenCalledWith(TARGET, 'github_team');
    });

    it('still reserves unpinning an Admin for the super-admin', async () => {
      const { service, setAppRoleSource } = build({
        platformRoles: {},
        targetAppRole: 'admin',
      });

      await expect(
        service.resetAppRoleToGithub('plain-admin', TARGET),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(setAppRoleSource).not.toHaveBeenCalled();
    });
  });
});
