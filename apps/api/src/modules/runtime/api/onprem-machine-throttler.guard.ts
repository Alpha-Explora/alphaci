import { Injectable, SetMetadata, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  ThrottlerGuard,
  type ThrottlerModuleOptions,
  type ThrottlerOptions,
  type ThrottlerRequest,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import {
  hashMachineSecret,
  MACHINE_TOKEN_PREFIX,
  OnpremHostsService,
} from '../application/onprem/onprem-hosts.service';

export const ONPREM_MACHINE_RATE_LIMIT = { limit: 120, ttl: 60_000 };
export const ONPREM_AGENT_IP_RATE_LIMIT = { limit: 300, ttl: 60_000 };
export const FAILED_LOOKUP_BUDGET = 30;
const VERIFIED_TTL_MS = 60_000;
const CACHE_MAX_ENTRIES = 10_000;

const MACHINE_CREDENTIAL_ROUTE = 'onprem:machine-credential-route';
const reflector = new Reflector();

export const ONPREM_AGENT_IP_THROTTLER = 'onprem-agent-ip';
export const ONPREM_MACHINE_THROTTLER = 'onprem-machine';

export function isOnpremMachineRoute(context: ExecutionContext): boolean {
  return (
    reflector.getAllAndOverride<boolean>(MACHINE_CREDENTIAL_ROUTE, [
      context.getHandler(),
      context.getClass(),
    ]) ?? false
  );
}

export const ONPREM_AGENT_THROTTLERS: ThrottlerOptions[] = [
  {
    name: ONPREM_AGENT_IP_THROTTLER,
    ...ONPREM_AGENT_IP_RATE_LIMIT,
    getTracker: (req) => (req as Request).ip ?? '',
    skipIf: (context) => !isOnpremMachineRoute(context),
  },
  {
    name: ONPREM_MACHINE_THROTTLER,
    ...ONPREM_MACHINE_RATE_LIMIT,
    skipIf: (context) => !isOnpremMachineRoute(context),
  },
];

export const OnpremMachineRateLimit = () =>
  SetMetadata(MACHINE_CREDENTIAL_ROUTE, true);

@Injectable()
export class OnpremMachineThrottlerGuard extends ThrottlerGuard {
  private readonly verified = new Map<
    string,
    { machineId: string; expiresAt: number }
  >();
  private readonly failedLookups = new Map<
    string,
    { count: number; resetsAt: number }
  >();

  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storage: ThrottlerStorage,
    reflector: Reflector,
    private readonly hosts: OnpremHostsService,
  ) {
    super(options, storage, reflector);
  }

  protected override async handleRequest(
    requestProps: ThrottlerRequest,
  ): Promise<boolean> {
    if (
      requestProps.throttler.name === ONPREM_AGENT_IP_THROTTLER &&
      isOnpremMachineRoute(requestProps.context)
    ) {
      const req = requestProps.context.switchToHttp().getRequest<Request>();
      const credential = bearerCredential(req.headers.authorization);
      if (credential && this.liveMachineId(credential)) return true;
    }
    return super.handleRequest(requestProps);
  }

  protected override async getTracker(
    req: Request,
    context?: ExecutionContext,
  ): Promise<string> {
    const ip = req.ip ?? '';
    if (!context || !isOnpremMachineRoute(context)) return ip;
    const machineId = await this.machineFor(
      ip,
      bearerCredential(req.headers.authorization),
    );
    return machineId ? `machine:${machineId}` : ip;
  }

  private liveMachineId(credential: string): string | null {
    const entry = this.verified.get(hashMachineSecret(credential));
    return entry && entry.expiresAt > performance.now()
      ? entry.machineId
      : null;
  }

  private async machineFor(
    ip: string,
    credential: string | null,
  ): Promise<string | null> {
    if (!credential?.startsWith(MACHINE_TOKEN_PREFIX)) return null;
    const key = hashMachineSecret(credential);
    const now = performance.now();
    const verified = this.verified.get(key);
    if (verified && verified.expiresAt > now) return verified.machineId;
    const failures = this.failedLookups.get(ip);
    if (
      failures &&
      failures.resetsAt > now &&
      failures.count >= FAILED_LOOKUP_BUDGET
    )
      return verified?.machineId ?? null;
    const machineId = await this.hosts.machineIdForCredential(credential);
    if (machineId) {
      boundedSet(this.verified, key, {
        machineId,
        expiresAt: now + VERIFIED_TTL_MS,
      });
    } else {
      this.verified.delete(key);
      if (!failures || failures.resetsAt <= now) {
        boundedSet(this.failedLookups, ip, {
          count: 1,
          resetsAt: now + 60_000,
        });
      } else {
        failures.count += 1;
      }
    }
    return machineId;
  }
}

function bearerCredential(authorization: string | undefined): string | null {
  return /^bearer (\S+)$/i.exec(authorization ?? '')?.[1] ?? null;
}

function boundedSet<K, V>(map: Map<K, V>, key: K, value: V): void {
  if (!map.has(key) && map.size >= CACHE_MAX_ENTRIES) {
    const oldest = map.keys().next();
    if (!oldest.done) map.delete(oldest.value);
  }
  map.set(key, value);
}
