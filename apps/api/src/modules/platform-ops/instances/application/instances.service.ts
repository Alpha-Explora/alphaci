import type {
  Instance,
  InstanceOutage,
  InstancesResponse,
  SaveInstanceRequest,
} from '@alphaci/api-contracts';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { badRequest, conflict, notFound } from '#kernel/http/coded-errors';
import {
  AUDIT_SECURITY_PORT,
  type AuditSecurityPort,
} from '#kernel/ports/audit.port';
import type { InstancesPort } from '#kernel/ports/instances.port';
import { instanceOrigin } from '../domain/instance-address.rules';
import {
  applyCheck,
  upPercent,
  type HealthReading,
} from '../domain/instance-health.rules';
import {
  InstanceHealthClient,
  PrivateInstanceAddressError,
} from '../infrastructure/instance-health.client';
import {
  InstancesRepository,
  type InstanceAnswer,
  type StoredInstance,
} from '../infrastructure/instances.repository';

function toResponse(
  instance: StoredInstance,
  outages: InstanceOutage[],
  now: Date,
): Instance {
  return {
    id: instance.id,
    name: instance.name,
    url: instance.url,
    state: instance.state,
    checkedAt: instance.checkedAt?.toISOString() ?? null,
    answeredAt: instance.answeredAt?.toISOString() ?? null,
    runningSince: instance.runningSince?.toISOString() ?? null,
    version: instance.version,
    upPercent: upPercent(outages, instance.addedAt, now),
    outages,
    addedAt: instance.addedAt.toISOString(),
  };
}

function toAnswer(reading: HealthReading, now: Date): InstanceAnswer | null {
  if (reading.state === 'not_answering') return null;
  return {
    answeredAt: now,
    runningSince:
      reading.uptimeSeconds === null
        ? null
        : new Date(now.getTime() - reading.uptimeSeconds * 1000),
    version: reading.version,
  };
}

@Injectable()
export class InstancesService implements InstancesPort {
  private readonly logger = new Logger(InstancesService.name);

  constructor(
    private readonly repository: InstancesRepository,
    private readonly health: InstanceHealthClient,
    @Inject(AUDIT_SECURITY_PORT)
    private readonly auditEvents: AuditSecurityPort,
  ) {}

  async list(): Promise<InstancesResponse> {
    const instances = await this.repository.list();
    const outages = await this.repository.listOutages(
      instances.map(({ id }) => id),
    );
    const now = new Date();
    return {
      items: instances.map((instance) =>
        toResponse(instance, outages.get(instance.id) ?? [], now),
      ),
    };
  }

  async add(actorId: string, input: SaveInstanceRequest): Promise<Instance> {
    const { name, url } = this.clean(input);
    const reading = await this.readNew(url);
    const added = await this.repository.add(name, url, actorId);
    if (!added) throw this.duplicate(url);
    await this.save(added, reading);
    await this.audit(actorId, 'added', added);
    return this.read(added.id);
  }

  async update(
    actorId: string,
    id: string,
    input: SaveInstanceRequest,
  ): Promise<Instance> {
    const before = await this.findOrThrow(id);
    const { name, url } = this.clean(input);
    const reading = url === before.url ? null : await this.readNew(url);
    const saved = await this.repository.update(id, name, url);
    if (saved === 'duplicate') throw this.duplicate(url);
    if (!saved) throw this.unknown();
    if (reading) await this.save(saved, reading);
    await this.audit(actorId, 'changed', saved);
    return this.read(id);
  }

  async check(id: string): Promise<Instance> {
    const instance = await this.findOrThrow(id);
    await this.checkOne(instance);
    return this.read(id);
  }

  async remove(actorId: string, id: string): Promise<void> {
    const instance = await this.findOrThrow(id);
    if (!(await this.repository.remove(id))) throw this.unknown();
    await this.audit(actorId, 'removed', instance);
  }

  async checkDue(): Promise<void> {
    const due = await this.repository.claimDue();
    if (due.length === 0) return;
    const results = await Promise.allSettled(
      due.map((instance) => this.checkOne(instance)),
    );
    results.forEach((result, index) => {
      if (result.status === 'rejected')
        this.logger.warn(
          `Could not save the check of ${due[index]?.url ?? 'an instance'}: ${String(result.reason)}`,
        );
    });
    await this.repository.forgetOldOutages();
  }

  private async checkOne(instance: StoredInstance): Promise<void> {
    await this.save(
      instance,
      await this.health.read(instance.url).catch((error: unknown) => {
        if (error instanceof PrivateInstanceAddressError)
          return { state: 'not_answering' } as const;
        throw error;
      }),
    );
  }

  private async save(
    instance: StoredInstance,
    reading: HealthReading,
  ): Promise<void> {
    const now = new Date();
    await this.repository.saveCheck(
      instance.id,
      applyCheck(instance, reading.state, now),
      toAnswer(reading, now),
      now,
    );
  }

  private async readNew(url: string): Promise<HealthReading> {
    try {
      return await this.health.read(url);
    } catch (error) {
      if (error instanceof PrivateInstanceAddressError) throw this.badAddress();
      throw error;
    }
  }

  private async read(id: string): Promise<Instance> {
    const instance = await this.findOrThrow(id);
    const outages = await this.repository.listOutages([id]);
    return toResponse(instance, outages.get(id) ?? [], new Date());
  }

  private clean(input: SaveInstanceRequest): SaveInstanceRequest {
    const url = instanceOrigin(input.url);
    if (!url) throw this.badAddress();
    return { name: input.name.trim(), url };
  }

  private async findOrThrow(id: string): Promise<StoredInstance> {
    const instance = await this.repository.find(id);
    if (!instance) throw this.unknown();
    return instance;
  }

  private badAddress() {
    return badRequest(
      'INSTANCE_ADDRESS_INVALID',
      'Enter the public https address of the instance, such as https://alphaci.example.com.',
    );
  }

  private duplicate(url: string) {
    return conflict('INSTANCE_ALREADY_ADDED', `${url} is already on the list.`);
  }

  private unknown() {
    return notFound('INSTANCE_NOT_FOUND', 'This instance is not on the list.');
  }

  private async audit(
    actorUserId: string,
    change: 'added' | 'changed' | 'removed',
    { name, url }: StoredInstance,
  ): Promise<void> {
    try {
      await this.auditEvents.recordAlwaysOn({
        actorUserId,
        eventCode: `admin.instance.${change}`,
        message: `Super admin ${change} the instance ${name}`,
        metadata: { name, url },
      });
    } catch (error) {
      this.logger.warn(
        `Audit event for the instance ${name} was not recorded: ${String(error)}`,
      );
    }
  }
}
