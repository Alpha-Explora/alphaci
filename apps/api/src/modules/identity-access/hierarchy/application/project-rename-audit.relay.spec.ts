import type { DatabaseService } from '#kernel/db/database.service';
import type { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import type {
  DeliveryProjectRename,
  DeliveryProjectsRepository,
} from '../infrastructure/delivery-projects.repository';
import { ProjectRenameAuditRelay } from './project-rename-audit.relay';

const RENAME: DeliveryProjectRename = {
  deliveryProjectId: 'dp-2',
  groupId: 'team-1',
  previousName: 'payments ',
  name: 'payments (2)',
  reason: 'duplicate_project_name',
};

function build(options: {
  renames?: DeliveryProjectRename[];
  databaseEnabled?: boolean;
}) {
  const claimUnauditedRenames = jest.fn(() =>
    Promise.resolve(options.renames ?? [RENAME]),
  );
  const recordProjectEvent = jest.fn(() => Promise.resolve());
  const relay = new ProjectRenameAuditRelay(
    {
      isEnabled: () => options.databaseEnabled ?? true,
    } as unknown as DatabaseService,
    { claimUnauditedRenames } as unknown as DeliveryProjectsRepository,
    { recordProjectEvent } as unknown as AuditEventPublisher,
  );
  return { relay, claimUnauditedRenames, recordProjectEvent };
}

describe('ProjectRenameAuditRelay', () => {
  it('records each migration rename on the team, naming the old and new name', async () => {
    const { relay, recordProjectEvent } = build({});

    await expect(relay.relay()).resolves.toBe(1);

    expect(recordProjectEvent).toHaveBeenCalledWith({
      workspaceId: 'team-1',
      actorUserId: null,
      eventCode: 'hierarchy.delivery_project.updated',
      message:
        'Project "payments" renamed to "payments (2)": another Project in this team has the same name',
      metadata: {
        groupId: 'team-1',
        deliveryProjectId: 'dp-2',
        previousName: 'payments',
        name: 'payments (2)',
        reason: 'duplicate_project_name',
      },
    });
  });

  it('records nothing once every rename has been published', async () => {
    const { relay, recordProjectEvent } = build({ renames: [] });

    await expect(relay.relay()).resolves.toBe(0);
    expect(recordProjectEvent).not.toHaveBeenCalled();
  });

  it('does not touch the database when it is not configured', () => {
    const { relay, claimUnauditedRenames } = build({ databaseEnabled: false });

    relay.onApplicationBootstrap();

    expect(claimUnauditedRenames).not.toHaveBeenCalled();
  });
});
