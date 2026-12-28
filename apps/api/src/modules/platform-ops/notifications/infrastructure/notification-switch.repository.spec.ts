import { NotificationSwitchRepository } from './notification-switch.repository';

describe('NotificationSwitchRepository', () => {
  const query = jest.fn();
  const repository = new NotificationSwitchRepository({ query } as never);

  beforeEach(() => query.mockReset());

  it('reads as on until an admin has changed it', async () => {
    query.mockResolvedValue({ rows: [] });
    await expect(repository.read()).resolves.toEqual({
      enabled: true,
      changedAt: null,
      changedBy: null,
    });
  });

  it('saves who changed it, and when', async () => {
    query.mockResolvedValue({
      rows: [
        {
          enabled: false,
          updated_at: new Date('2026-12-28T00:00:00.000Z'),
          updated_by_login: 'lloyd',
        },
      ],
    });
    await expect(
      repository.save(false, { id: 'admin-1', login: 'lloyd' }),
    ).resolves.toEqual({
      enabled: false,
      changedAt: '2026-12-28T00:00:00.000Z',
      changedBy: 'lloyd',
    });
    expect(query).toHaveBeenCalledWith(expect.any(String), [
      false,
      'admin-1',
      'lloyd',
    ]);
  });
});
