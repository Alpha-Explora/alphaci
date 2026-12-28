import { NotificationsService } from './notifications.service';

const OFF = { enabled: false, items: [], unreadCount: 0 };
const LIST = { enabled: true, items: [], unreadCount: 2 };
const switched = (on: boolean) =>
  ({ isOn: jest.fn().mockResolvedValue(on) }) as never;

describe('changeSince', () => {
  const repository = { changeMarker: jest.fn(), listForUser: jest.fn() };
  beforeEach(() => {
    repository.changeMarker.mockReset().mockResolvedValue('3|1|today');
    repository.listForUser.mockReset().mockResolvedValue(LIST);
  });

  it('loads the list only when something changed', async () => {
    const service = new NotificationsService(
      repository as never,
      switched(true),
    );

    await expect(service.changeSince('member', null)).resolves.toEqual({
      marker: '3|1|today',
      notifications: LIST,
    });
    await expect(
      service.changeSince('member', '3|1|today'),
    ).resolves.toBeNull();
    expect(repository.listForUser).toHaveBeenCalledTimes(1);
  });

  it('says notifications are off once, without reading any, while an admin has them off', async () => {
    const service = new NotificationsService(
      repository as never,
      switched(false),
    );

    const change = await service.changeSince('member', '3|1|today');
    expect(change?.notifications).toEqual(OFF);
    await expect(
      service.changeSince('member', change!.marker),
    ).resolves.toBeNull();
    await expect(service.listForUser('member')).resolves.toEqual(OFF);
    expect(repository.changeMarker).not.toHaveBeenCalled();
    expect(repository.listForUser).not.toHaveBeenCalled();
  });

  it('says notifications are off for a person who opted out', async () => {
    repository.changeMarker.mockResolvedValue(null);
    const service = new NotificationsService(
      repository as never,
      switched(true),
    );

    await expect(service.changeSince('member', null)).resolves.toMatchObject({
      notifications: OFF,
    });
    expect(repository.listForUser).not.toHaveBeenCalled();
  });
});

it('suppresses live and HTTP notification snapshots for recipients who opted out', async () => {
  const repository = {
    isInAppEnabled: jest.fn().mockResolvedValue(false),
    listForUser: jest.fn(),
  };
  await expect(
    new NotificationsService(repository as never, switched(true)).listForUser(
      'member',
    ),
  ).resolves.toEqual(OFF);
  expect(repository.isInAppEnabled).toHaveBeenCalledWith('member');
  expect(repository.listForUser).not.toHaveBeenCalled();
});
