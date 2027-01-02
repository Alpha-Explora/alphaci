import type { AuditSecurityPort } from '#kernel/ports/audit.port';
import {
  PrivateInstanceAddressError,
  type InstanceHealthClient,
} from '../infrastructure/instance-health.client';
import type {
  InstancesRepository,
  StoredInstance,
} from '../infrastructure/instances.repository';
import { InstancesService } from './instances.service';

const STORED: StoredInstance = {
  id: 'one',
  name: 'Internal',
  url: 'https://alphaci.example.com',
  state: 'working',
  failures: 0,
  failingSince: null,
  checkedAt: null,
  answeredAt: null,
  runningSince: null,
  version: null,
  addedAt: new Date('2027-01-05T00:00:00.000Z'),
};
const WORKING = {
  state: 'working',
  version: 'abc',
  uptimeSeconds: 60,
} as const;
const INPUT = { name: ' Internal ', url: 'alphaci.example.com/home' };

function build() {
  const repository = {
    list: jest.fn().mockResolvedValue([STORED]),
    find: jest.fn().mockResolvedValue(STORED),
    listOutages: jest.fn().mockResolvedValue(new Map([['one', []]])),
    add: jest.fn().mockResolvedValue(STORED),
    update: jest.fn().mockResolvedValue(STORED),
    remove: jest.fn().mockResolvedValue(true),
    claimDue: jest.fn().mockResolvedValue([]),
    saveCheck: jest.fn().mockResolvedValue(undefined),
    forgetOldOutages: jest.fn().mockResolvedValue(undefined),
  };
  const read = jest.fn().mockResolvedValue(WORKING);
  const recordAlwaysOn = jest.fn().mockResolvedValue(undefined);
  const audit: Pick<AuditSecurityPort, 'recordAlwaysOn'> = { recordAlwaysOn };
  const service = new InstancesService(
    repository as unknown as InstancesRepository,
    { read } as unknown as InstanceHealthClient,
    audit as AuditSecurityPort,
  );
  return { service, repository, read, recordAlwaysOn };
}

describe('InstancesService', () => {
  it('adds an instance with its first check, and records who did it', async () => {
    const { service, repository, recordAlwaysOn } = build();

    await service.add('admin', INPUT);

    expect(repository.add).toHaveBeenCalledWith(
      'Internal',
      'https://alphaci.example.com',
      'admin',
    );
    expect(repository.saveCheck).toHaveBeenCalledWith(
      'one',
      expect.objectContaining({ state: 'working' }),
      expect.objectContaining({ version: 'abc' }),
      expect.any(Date),
    );
    expect(recordAlwaysOn).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 'admin',
        eventCode: 'admin.instance.added',
      }),
    );
  });

  it('refuses an address that is not public, by its text or its name', async () => {
    const { service, repository, read } = build();
    const invalid = { response: { code: 'INSTANCE_ADDRESS_INVALID' } };

    await expect(
      service.add('admin', { ...INPUT, url: 'https://10.0.0.1' }),
    ).rejects.toMatchObject(invalid);
    expect(read).not.toHaveBeenCalled();

    read.mockRejectedValue(new PrivateInstanceAddressError('private'));
    await expect(service.add('admin', INPUT)).rejects.toMatchObject(invalid);
    expect(repository.add).not.toHaveBeenCalled();
  });

  it('refuses the same address twice', async () => {
    const { service, repository } = build();
    const twice = { response: { code: 'INSTANCE_ALREADY_ADDED' } };

    repository.add.mockResolvedValue(null);
    await expect(service.add('admin', INPUT)).rejects.toMatchObject(twice);
    repository.update.mockResolvedValue('duplicate');
    await expect(
      service.update('admin', 'one', { ...INPUT, url: 'other.example.com' }),
    ).rejects.toMatchObject(twice);
  });

  it('renames without a check, and checks a new address', async () => {
    const { service, read } = build();

    await service.update('admin', 'one', INPUT);
    expect(read).not.toHaveBeenCalled();

    await service.update('admin', 'one', { ...INPUT, url: 'new.example.com' });
    expect(read).toHaveBeenCalledWith('https://new.example.com');
  });

  it('checks every due instance even when one cannot be saved', async () => {
    const { service, repository } = build();
    repository.claimDue.mockResolvedValue([STORED, { ...STORED, id: 'two' }]);
    repository.saveCheck.mockRejectedValueOnce(new Error('database'));

    await service.checkDue();

    expect(repository.saveCheck).toHaveBeenCalledTimes(2);
  });

  it('counts a name that became private as not answering', async () => {
    const { service, repository, read } = build();
    repository.claimDue.mockResolvedValue([{ ...STORED, failures: 2 }]);
    read.mockRejectedValue(new PrivateInstanceAddressError('private'));

    await service.checkDue();

    expect(repository.saveCheck).toHaveBeenCalledWith(
      'one',
      expect.objectContaining({ state: 'not_answering' }),
      null,
      expect.any(Date),
    );
  });

  it('answers 404 for an instance that is gone', async () => {
    const { service, repository } = build();
    repository.find.mockResolvedValue(null);

    await expect(service.check('gone')).rejects.toMatchObject({
      response: { code: 'INSTANCE_NOT_FOUND' },
    });
    await expect(service.remove('admin', 'gone')).rejects.toMatchObject({
      response: { code: 'INSTANCE_NOT_FOUND' },
    });
    expect(repository.remove).not.toHaveBeenCalled();
  });
});
