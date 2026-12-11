import { ConfigService } from '@nestjs/config';
import { ModulesContainer, NestFactory } from '@nestjs/core';
import 'reflect-metadata';

/** Library classes, whose @Optional() use is not ours to change. */
const LIBRARY_CLASSES = new Set<unknown>([ConfigService]);

/*
 * @Optional() is for a token that no module provides in some deployment, such
 * as an options object a test may pass. It was also used to let unit tests
 * build a class with fewer collaborators, which hid two kinds of bug: a
 * dependency that was never bound in production went unnoticed (the default
 * hosting targets were never applied), and guards for the absent case were
 * the only code the tests exercised.
 *
 * Booted like production, a provided token must reach a required parameter.
 * The edition probe that removed those uses found no token that is provided
 * in one edition and absent in another; if one appears, list it here with
 * the editions that lack it.
 */

Object.assign(process.env, {
  NODE_ENV: 'test',
  SESSION_SECRET: 'test-only-session-secret-that-is-at-least-32-bytes',
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_ANON_KEY: 'test-anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
  ALLOWED_ORIGINS: 'http://localhost:3000',
  FRONTEND_URL: 'http://localhost:3000',
  GITHUB_CLIENT_ID: 'test-client-id',
  GITHUB_CLIENT_SECRET: 'test-client-secret',
  ENV_PROVISIONING_ENABLED: 'false',
  ENV_PROVISIONING_ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { AppModule } =
  require('../../src/app.module.js') as typeof import('../../src/app.module.js');

function tokenName(token: unknown): string {
  if (typeof token === 'function') return token.name;
  if (typeof token === 'symbol') return token.description ?? String(token);
  return String(token);
}

describe('@Optional() dependencies', () => {
  it('are never provided: a provided dependency is a required parameter', async () => {
    const app = await NestFactory.createApplicationContext(AppModule, {
      logger: false,
      abortOnError: false,
    });
    const bound: string[] = [];
    let optionalCount = 0;
    for (const module of app.get(ModulesContainer).values()) {
      for (const wrapper of [
        ...module.providers.values(),
        ...module.controllers.values(),
      ]) {
        const type = wrapper.metatype;
        if (typeof type !== 'function' || LIBRARY_CLASSES.has(type)) continue;
        const optional =
          (Reflect.getMetadata('optional:paramtypes', type) as
            number[] | undefined) ?? [];
        if (optional.length === 0) continue;
        const design =
          (Reflect.getMetadata('design:paramtypes', type) as
            unknown[] | undefined) ?? [];
        const explicit =
          (Reflect.getMetadata('self:paramtypes', type) as
            Array<{ index: number; param: unknown }> | undefined) ?? [];
        const resolved = wrapper.getCtorMetadata() ?? [];
        for (const index of optional) {
          optionalCount += 1;
          if (resolved[index] === undefined) continue;
          const token =
            explicit.find((entry) => entry.index === index)?.param ??
            design[index];
          bound.push(
            `${type.name} parameter ${String(index)} (${tokenName(token)}): ` +
              'remove @Optional() and make it required',
          );
        }
      }
    }
    await app.close();

    // Guards against the walk silently finding nothing.
    expect(optionalCount).toBeGreaterThan(0);
    expect([...new Set(bound)].sort()).toEqual([]);
  }, 60_000);
});
