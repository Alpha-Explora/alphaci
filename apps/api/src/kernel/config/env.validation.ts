import { parseCompositionConfig } from '#kernel/composition/composition-config.js';
import {
  parseDeploymentMode,
  resolveStorageDriver,
} from '#kernel/config/deployment-mode.js';

export interface EnvironmentVariables {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  ENABLE_SWAGGER: string;
  SESSION_SECRET: string;
  DEV_QUICK_LOGIN?: string;
  ALPHACI_DEPLOYMENT_MODE?: string;
  STORAGE_DRIVER?: string;
  DATABASE_URL?: string;
  SUPABASE_DB_URL?: string;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_DB_CA_CERT?: string;
  ALLOWED_ORIGINS: string;
  ALPHACI_CLIENT?: string;
  ALPHACI_CLIENT_CONFIG?: string;
  ENV_PROVISIONING_ENABLED?: string;
  ENV_PROVISIONING_ENCRYPTION_KEY?: string;
  ALPHACI_RENDER_API_KEY?: string;
  ALPHACI_RENDER_OWNER_ID?: string;
  ALPHACI_RENDER_DEFAULT_REGION?: string;
  ALPHACI_RENDER_DEFAULT_INSTANCE_TYPE?: string;
  ALPHACI_RENDER_ALLOWED_INSTANCE_TYPES?: string;
  ALPHACI_RENDER_ALLOW_PAID_MANAGED?: string;
  ALPHACI_RENDER_MANAGED_MAX_SERVICES_PER_USER?: string;
  ALPHACI_RENDER_BOOTSTRAP_IMAGE?: string;
  ALPHACI_RENDER_REGISTRY_CREDENTIAL_ID?: string;
  ALPHACI_RENDER_REGISTRY_USERNAME?: string;
  ALPHACI_RENDER_REGISTRY_TOKEN?: string;
  ALPHACI_VERCEL_TOKEN?: string;
  ALPHACI_VERCEL_TEAM_ID?: string;
  ALPHACI_VERCEL_TEAM_SLUG?: string;
  ALPHACI_SONAR_TOKEN?: string;
  ALPHACI_SONAR_ORGANIZATION?: string;
  FLOWCI_RENDER_API_KEY?: string;
  FLOWCI_RENDER_OWNER_ID?: string;
  FLOWCI_RENDER_DEFAULT_REGION?: string;
  FLOWCI_RENDER_DEFAULT_INSTANCE_TYPE?: string;
  FLOWCI_RENDER_ALLOWED_INSTANCE_TYPES?: string;
  FLOWCI_RENDER_ALLOW_PAID_MANAGED?: string;
  FLOWCI_RENDER_MANAGED_MAX_SERVICES_PER_USER?: string;
  FLOWCI_RENDER_BOOTSTRAP_IMAGE?: string;
  FLOWCI_RENDER_REGISTRY_CREDENTIAL_ID?: string;
  FLOWCI_RENDER_REGISTRY_USERNAME?: string;
  FLOWCI_RENDER_REGISTRY_TOKEN?: string;
  FLOWCI_VERCEL_TOKEN?: string;
  FLOWCI_VERCEL_TEAM_ID?: string;
  FLOWCI_VERCEL_TEAM_SLUG?: string;
  FLOWCI_SONAR_TOKEN?: string;
  FLOWCI_SONAR_ORGANIZATION?: string;
  ALPHACI_EDITION?: string;
  ALPHACI_BUILD_PROFILE?: string;
  HIERARCHY_GITHUB_SYNC_MODE: GithubSyncMode;
}

export const GITHUB_SYNC_MODES = ['live', 'stub'] as const;
export type GithubSyncMode = (typeof GITHUB_SYNC_MODES)[number];

export function parseGithubSyncMode(raw: unknown): GithubSyncMode {
  const value = typeof raw === 'string' ? raw.trim() : '';
  const mode = GITHUB_SYNC_MODES.find((allowed) => allowed === value);
  if (!mode) {
    throw new Error(
      `[env] HIERARCHY_GITHUB_SYNC_MODE must be set to live or stub (got "${value}"). ` +
        'live writes repository access to GitHub teams; stub grants nothing on GitHub and the product shows access as not granted.',
    );
  }
  return mode;
}

type RawEnv = Record<string, unknown>;
function getTrimmedString(env: RawEnv, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = env[key];
    if (typeof value === 'string' && value.trim() !== '') {
      return value.trim();
    }
  }

  return undefined;
}

function requireSessionSecret(env: RawEnv): string {
  const raw = env['SESSION_SECRET'];
  if (typeof raw !== 'string' || raw.trim().length < 32) {
    throw new Error(
      '[env] SESSION_SECRET must be set and at least 32 characters long. ' +
        "Generate one with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"",
    );
  }
  return raw.trim();
}

function requireString(env: RawEnv, key: string): string {
  const value = env[key];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(
      `[env] Missing required environment variable: ${key}. ` +
        `Set it in .env or your deployment secrets before starting the service.`,
    );
  }
  return value.trim();
}

function requireStringFromAny(env: RawEnv, keys: string[]): string {
  const value = getTrimmedString(env, keys);
  if (!value) {
    throw new Error(
      `[env] Missing required environment variable: ${keys[0]}` +
        (keys.length > 1 ? ` (or alias ${keys.slice(1).join(', ')})` : '') +
        `. Set it in .env or your deployment secrets before starting the service.`,
    );
  }
  return value;
}

function requireEnum<T extends string>(
  env: RawEnv,
  key: string,
  allowed: readonly T[],
): T {
  const raw = requireString(env, key);
  if (!allowed.includes(raw as T)) {
    throw new Error(
      `[env] Invalid value for ${key}: '${raw}'. ` +
        `Allowed values: ${allowed.join(', ')}.`,
    );
  }
  return raw as T;
}

function requirePort(env: RawEnv, key: string, defaultValue = 4000): number {
  const raw = env[key];
  if (raw === undefined || raw === '') return defaultValue;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    const display =
      typeof raw === 'string' ||
      typeof raw === 'number' ||
      typeof raw === 'boolean'
        ? String(raw)
        : JSON.stringify(raw);
    throw new Error(
      `[env] ${key} must be an integer between 1 and 65535. Got: '${display}'.`,
    );
  }
  return parsed;
}

function validateEnvProvisioningConfig(env: RawEnv): void {
  if (env['ENV_PROVISIONING_ENABLED'] !== 'true') {
    return;
  }

  const rawKey = requireString(env, 'ENV_PROVISIONING_ENCRYPTION_KEY');
  const key = Buffer.from(rawKey, 'base64');
  if (key.length !== 32) {
    throw new Error(
      '[env] ENV_PROVISIONING_ENCRYPTION_KEY must be a base64-encoded 32-byte key.',
    );
  }
}

function validateDevQuickLoginFlag(env: RawEnv): void {
  const raw = env['DEV_QUICK_LOGIN'];
  if (raw === undefined || raw === 'true' || raw === 'false') {
    return;
  }

  throw new Error('[env] DEV_QUICK_LOGIN must be either "true" or "false".');
}

function validateProductionGithubAppConfig(env: RawEnv): void {
  if (env['NODE_ENV'] !== 'production') return;

  const appId = requireStringFromAny(env, ['GITHUB_APP_ID', 'GITHUB_APP']);
  const appSlug = requireString(env, 'GITHUB_APP_SLUG');
  const privateKey = requireStringFromAny(env, [
    'GITHUB_APP_PRIVATE_KEY',
    'GITHUB_PRIVATE_KEY',
  ]).replaceAll('\\n', '\n');

  if (!/^\d+$/.test(appId)) {
    throw new Error('[env] GITHUB_APP_ID must contain digits only.');
  }
  if (
    appSlug === 'my-github-app' ||
    !/^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/.test(appSlug)
  ) {
    throw new Error(
      '[env] GITHUB_APP_SLUG must be the real GitHub App slug, not the placeholder my-github-app.',
    );
  }
  if (
    !privateKey.includes('-----BEGIN') ||
    !privateKey.includes('PRIVATE KEY-----')
  ) {
    throw new Error(
      '[env] GITHUB_APP_PRIVATE_KEY must contain a PEM-encoded private key.',
    );
  }
}

function requireSupabaseForStorage(env: RawEnv): void {
  const missing = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'].filter(
    (key) => getTrimmedString(env, [key]) === undefined,
  );
  if (missing.length > 0) {
    throw new Error(
      `[env] STORAGE_DRIVER=supabase requires ${missing.join(' and ')}. ` +
        'Set them, or use STORAGE_DRIVER=postgres.',
    );
  }
}

function validateSelfhostedConfig(env: RawEnv): void {
  if (env['SESSION_STORE_DRIVER'] !== 'postgres') {
    throw new Error(
      '[env] ALPHACI_DEPLOYMENT_MODE=selfhosted requires SESSION_STORE_DRIVER=postgres.',
    );
  }
  if (
    getTrimmedString(env, ['DATABASE_URL', 'SUPABASE_DB_URL']) === undefined
  ) {
    throw new Error(
      '[env] ALPHACI_DEPLOYMENT_MODE=selfhosted requires DATABASE_URL (the Postgres connection string).',
    );
  }
  if (
    getTrimmedString(env, [
      'PLATFORM_PUBLIC_URL',
      'API_PUBLIC_URL',
      'GITHUB_CALLBACK_URL',
    ]) === undefined
  ) {
    throw new Error(
      '[env] ALPHACI_DEPLOYMENT_MODE=selfhosted requires PLATFORM_PUBLIC_URL, the public HTTPS address of this API.',
    );
  }
}

export function validateEnv(env: RawEnv): EnvironmentVariables {
  const NODE_ENV = requireEnum(env, 'NODE_ENV', [
    'development',
    'test',
    'production',
  ] as const);

  const PORT = requirePort(env, 'PORT');

  const SESSION_SECRET = requireSessionSecret(env);
  validateDevQuickLoginFlag(env);

  parseCompositionConfig(env as NodeJS.ProcessEnv);
  const HIERARCHY_GITHUB_SYNC_MODE = parseGithubSyncMode(
    env['HIERARCHY_GITHUB_SYNC_MODE'],
  );

  const deploymentMode = parseDeploymentMode(env);
  const storageDriver = resolveStorageDriver(env, deploymentMode);
  if (storageDriver === 'supabase') {
    requireSupabaseForStorage(env);
  }
  if (deploymentMode === 'selfhosted') {
    validateSelfhostedConfig(env);
  }

  const SUPABASE_URL = getTrimmedString(env, ['SUPABASE_URL']);
  const SUPABASE_ANON_KEY = getTrimmedString(env, ['SUPABASE_ANON_KEY']);
  const SUPABASE_SERVICE_ROLE_KEY = getTrimmedString(env, [
    'SUPABASE_SERVICE_ROLE_KEY',
  ]);

  const ALLOWED_ORIGINS = requireString(env, 'ALLOWED_ORIGINS');

  requireString(env, 'FRONTEND_URL');

  requireString(env, 'GITHUB_CLIENT_ID');
  requireString(env, 'GITHUB_CLIENT_SECRET');
  validateProductionGithubAppConfig(env);

  const ENABLE_SWAGGER =
    (env['ENABLE_SWAGGER'] as string | undefined) ?? 'false';
  validateEnvProvisioningConfig(env);

  return {
    ...(env as unknown as EnvironmentVariables),
    NODE_ENV,
    PORT,
    ENABLE_SWAGGER,
    SESSION_SECRET,
    ...(SUPABASE_URL ? { SUPABASE_URL } : {}),
    ...(SUPABASE_ANON_KEY ? { SUPABASE_ANON_KEY } : {}),
    ...(SUPABASE_SERVICE_ROLE_KEY ? { SUPABASE_SERVICE_ROLE_KEY } : {}),
    ALLOWED_ORIGINS,
    HIERARCHY_GITHUB_SYNC_MODE,
  };
}
