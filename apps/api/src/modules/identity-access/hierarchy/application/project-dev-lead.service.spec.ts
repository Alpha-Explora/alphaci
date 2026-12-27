import { ForbiddenException } from '@nestjs/common';

import { ProjectDevLeadService } from './project-dev-lead.service';

const TX = {};
const DEV = { userId: 'dev-1', login: 'dana', memberKind: 'developer' };

function setup({
  status = 'active',
  change = { previous: null, current: DEV },
}: {
  status?: string;
  change?: { previous: string | null; current: typeof DEV | null };
} = {}) {
  const members = {
    setDevLeadWithClient: jest.fn().mockResolvedValue(change),
    listActive: jest.fn().mockResolvedValue([DEV]),
  };
  const projects = {
    findById: jest
      .fn()
      .mockResolvedValue({ id: 'dp-1', name: 'Payments', status }),
  };
  const access = {
    assertDeliveryProjectManager: jest
      .fn()
      .mockResolvedValue({ groupId: 'group-1' }),
  };
  const database = {
    withTransaction: jest.fn(async (fn: (client: unknown) => unknown) =>
      fn(TX),
    ),
  };
  const audit = { recordBestEffort: jest.fn() };
  const notifications = { record: jest.fn() };
  const service = new ProjectDevLeadService(
    members as never,
    projects as never,
    access as never,
    database as never,
    audit as never,
    notifications,
  );
  return { service, members, access, audit, notifications };
}

describe('ProjectDevLeadService', () => {
  it('names a dev lead, records it and tells the person', async () => {
    const { service, members, audit, notifications } = setup();
    await expect(
      service.setDevLead('dp-1', 'lead-1', 'dev-1'),
    ).resolves.toEqual({ items: [DEV] });
    expect(members.setDevLeadWithClient).toHaveBeenCalledWith(
      TX,
      'dp-1',
      'dev-1',
    );
    expect(audit.recordBestEffort).toHaveBeenCalledWith(
      expect.objectContaining({
        eventCode: 'hierarchy.delivery_project.dev_lead_changed',
        message: '@dana is the dev lead of "Payments"',
      }),
    );
    expect(notifications.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'dev-1',
        title: 'You are the dev lead of Payments',
      }),
    );
  });

  it('takes the role back without notifying anyone', async () => {
    const { service, audit, notifications } = setup({
      change: { previous: 'dev-1', current: null },
    });
    await service.setDevLead('dp-1', 'lead-1', null);
    expect(audit.recordBestEffort).toHaveBeenCalledTimes(1);
    expect(notifications.record).not.toHaveBeenCalled();
  });

  it('stays quiet when nothing changed', async () => {
    const { service, audit, notifications } = setup({
      change: { previous: 'dev-1', current: DEV },
    });
    await service.setDevLead('dp-1', 'lead-1', 'dev-1');
    expect(audit.recordBestEffort).not.toHaveBeenCalled();
    expect(notifications.record).not.toHaveBeenCalled();
  });

  it('refuses someone who is not a Developer in the Project', async () => {
    const { service, audit } = setup({
      change: { previous: null, current: null },
    });
    await expect(
      service.setDevLead('dp-1', 'lead-1', 'qa-1'),
    ).rejects.toMatchObject({
      response: { code: 'DEV_LEAD_NOT_A_PROJECT_DEVELOPER' },
    });
    expect(audit.recordBestEffort).not.toHaveBeenCalled();
  });

  it('refuses an archived Project and anyone who does not manage it', async () => {
    const archived = setup({ status: 'archived' });
    await expect(
      archived.service.setDevLead('dp-1', 'lead-1', 'dev-1'),
    ).rejects.toMatchObject({ response: { code: 'PROJECT_ARCHIVED' } });

    const stranger = setup();
    stranger.access.assertDeliveryProjectManager.mockRejectedValue(
      new ForbiddenException(),
    );
    await expect(
      stranger.service.setDevLead('dp-1', 'dev-1', 'dev-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(stranger.members.setDevLeadWithClient).not.toHaveBeenCalled();
  });
});
