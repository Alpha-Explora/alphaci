import { lookup as resolveHost } from 'node:dns';
import { request } from 'node:https';
import type { LookupFunction } from 'node:net';

import { Injectable } from '@nestjs/common';

import { isPublicAddress } from '../domain/instance-address.rules';
import {
  readHealth,
  type HealthReading,
} from '../domain/instance-health.rules';

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 64 * 1024;

export class PrivateInstanceAddressError extends Error {}

export const publicLookup: LookupFunction = (hostname, options, callback) => {
  resolveHost(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) {
      callback(error, '', 0);
      return;
    }
    const [first] = addresses;
    if (!first || addresses.some(({ address }) => !isPublicAddress(address))) {
      callback(
        new PrivateInstanceAddressError(`${hostname} is not a public address.`),
        '',
        0,
      );
      return;
    }
    if (options.all) callback(null, addresses);
    else callback(null, first.address, first.family);
  });
};

@Injectable()
export class InstanceHealthClient {
  async read(origin: string): Promise<HealthReading> {
    try {
      return readHealth(JSON.parse(await this.fetchBody(origin)));
    } catch (error) {
      if (error instanceof PrivateInstanceAddressError) throw error;
      return { state: 'not_answering' };
    }
  }

  private fetchBody(origin: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const call = request(
        new URL('/api/v1/health', origin),
        {
          agent: false,
          headers: { Accept: 'application/json', 'User-Agent': 'AlphaCI' },
          lookup: publicLookup,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
        (response) => {
          const chunks: Buffer[] = [];
          let size = 0;
          response.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (size > MAX_BYTES) {
              call.destroy(new Error('The health answer is too large.'));
              return;
            }
            chunks.push(chunk);
          });
          response.on('end', () =>
            resolve(Buffer.concat(chunks).toString('utf8')),
          );
          response.on('error', reject);
        },
      );
      call.on('error', reject);
      call.end();
    });
  }
}
