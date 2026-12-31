import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';

import type { NpmAdvisoriesPort } from '../application/mobile-builds/npm-advisories.port';

const ADVISORIES_URL =
  'https://registry.npmjs.org/-/npm/v1/security/advisories/bulk';
const TIMEOUT_MS = 8_000;
const BLOCKING: readonly string[] = ['high', 'critical'];

const AdvisoriesSchema = z.record(
  z.string(),
  z.array(z.object({ severity: z.string() })),
);

@Injectable()
export class NpmAdvisoriesClient implements NpmAdvisoriesPort {
  private readonly logger = new Logger(NpmAdvisoriesClient.name);

  async blockingPackages(
    packages: Readonly<Record<string, string[]>>,
  ): Promise<string[] | null> {
    try {
      const response = await fetch(ADVISORIES_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(packages),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`status ${String(response.status)}`);
      return Object.entries(AdvisoriesSchema.parse(await response.json()))
        .filter(([, advisories]) =>
          advisories.some(({ severity }) => BLOCKING.includes(severity)),
        )
        .map(([name]) => name)
        .sort();
    } catch (error) {
      this.logger.warn(
        `npm advisories could not be read: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }
}
