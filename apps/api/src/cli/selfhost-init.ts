import { randomBytes } from 'node:crypto';
import {
  mkdirSync,
  openSync,
  closeSync,
  readFileSync,
  writeSync,
  existsSync,
} from 'node:fs';
import { join } from 'node:path';

import type { TlsMode } from './args';
import { generateP256PrivateKeyPem } from './release-key';

export const DB_USER = 'alphaci';
export const DB_NAME = 'alphaci';
export const DB_HOST = 'db';

export const SECRET_FILES = {
  sessionSecret: 'session_secret',
  dbPassword: 'db_password',
  databaseUrl: 'database_url',
  releaseSigningKey: 'release_signing_key',
  envProvisioningKey: 'env_provisioning_encryption_key',
  githubAppPrivateKey: 'github_app_private_key',
  githubOauthClientSecret: 'github_oauth_client_secret',
  githubAppWebhookSecret: 'github_app_webhook_secret',
  onpremRegistryToken: 'onprem_registry_token',
  sonarToken: 'sonar_token',
} as const;

export const GENERATED_SECRETS = [
  SECRET_FILES.sessionSecret,
  SECRET_FILES.dbPassword,
  SECRET_FILES.databaseUrl,
  SECRET_FILES.releaseSigningKey,
  SECRET_FILES.envProvisioningKey,
] as const;

export const CUSTOMER_SECRETS = [
  SECRET_FILES.githubAppPrivateKey,
  SECRET_FILES.githubOauthClientSecret,
  SECRET_FILES.githubAppWebhookSecret,
] as const;

const HOSTNAME_PATTERN =
  /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/;

export function hostnameProblem(raw: string): string | undefined {
  const hostname = raw.trim().toLowerCase();
  if (hostname === '') return 'The hostname is empty.';
  if (/[:/?#@\s]/.test(hostname)) {
    return `"${raw}" is not a bare hostname. Give the name only, without https:// or a port or path.`;
  }
  if (!HOSTNAME_PATTERN.test(hostname)) {
    return `"${raw}" is not a valid DNS name.`;
  }
  return undefined;
}

export function tlsDirective(mode: TlsMode): string {
  switch (mode) {
    case 'auto':
      return '';
    case 'internal':
      return 'internal';
    case 'custom':
      return '/certs/fullchain.pem /certs/privkey.pem';
  }
}

export function deriveUrls(hostname: string): {
  platformPublicUrl: string;
  frontendUrl: string;
  allowedOrigins: string;
  githubCallbackUrl: string;
} {
  const origin = `https://${hostname}`;
  return {
    platformPublicUrl: origin,
    frontendUrl: origin,
    allowedOrigins: origin,
    githubCallbackUrl: `${origin}/api/v1/auth/github/callback`,
  };
}

export function containerSecretPath(name: string): string {
  return `/run/secrets/${name}`;
}

export function databaseUrlFor(password: string): string {
  return `postgres://${DB_USER}:${password}@${DB_HOST}:5432/${DB_NAME}?sslmode=disable`;
}

export function renderAlphaciEnv(hostname: string, tls: TlsMode): string {
  const urls = deriveUrls(hostname);
  const lines = [
    '# AlphaCI self-hosted settings, written by alphaci-ctl init.',
    '# Non-secret values only. Secrets live in secrets/ and are referenced by *_FILE.',
    '# Full commentary: deploy/selfhost/alphaci.env.example.',
    '',
    '# --- Public address (one hostname; every URL below derives from it) ---',
    `ALPHACI_HOSTNAME=${hostname}`,
    `ALPHACI_TLS_DIRECTIVE=${tlsDirective(tls)}`,
    `PLATFORM_PUBLIC_URL=${urls.platformPublicUrl}`,
    `FRONTEND_URL=${urls.frontendUrl}`,
    `ALLOWED_ORIGINS=${urls.allowedOrigins}`,
    `GITHUB_CALLBACK_URL=${urls.githubCallbackUrl}`,
    '',
    '# --- Runtime ---',
    'NODE_ENV=production',
    'PORT=4000',
    'ALPHACI_EDITION=enterprise',
    'ALPHACI_BUILD_PROFILE=enterprise',
    'ALPHACI_DEPLOYMENT_MODE=selfhosted',
    'SUBSCRIPTION_GATE_ENABLED=false',
    'ENABLE_SWAGGER=false',
    'TRUST_PROXY_HOPS=1',
    'SESSION_SECURE=true',
    'SESSION_COOKIE_SAMESITE=lax',
    'SESSION_STORE_DRIVER=postgres',
    'STORAGE_DRIVER=postgres',
    'OUTBOX_RELAY_INTERVAL_MS=15000',
    '',
    '# --- Release signing (the backend signs with a customer-held key) ---',
    'ALPHACI_RELEASE_SIGNER=file',
    `ALPHACI_RELEASE_SIGNING_KEY_FILE=${containerSecretPath(SECRET_FILES.releaseSigningKey)}`,
    '',
    '# --- GitHub App and OAuth App (fill in before compose up) ---',
    'GITHUB_CLIENT_ID=',
    'GITHUB_APP_ID=',
    'GITHUB_APP_SLUG=',
    'GITHUB_ENFORCED_ORG=',
    'MEMBER_DIRECTORY_SOURCE=github_org',
    'HIERARCHY_GITHUB_SYNC_MODE=stub',
    '',
    '# --- Features the enterprise edition includes (false turns one off) ---',
    'WORKSPACES_ENABLED=true',
    'NOTIFICATIONS_ENABLED=true',
    '',
    '# --- Secrets, read from files ---',
    `DATABASE_URL_FILE=${containerSecretPath(SECRET_FILES.databaseUrl)}`,
    `SESSION_SECRET_FILE=${containerSecretPath(SECRET_FILES.sessionSecret)}`,
    `ENV_PROVISIONING_ENCRYPTION_KEY_FILE=${containerSecretPath(SECRET_FILES.envProvisioningKey)}`,
    `GITHUB_CLIENT_SECRET_FILE=${containerSecretPath(SECRET_FILES.githubOauthClientSecret)}`,
    `GITHUB_APP_PRIVATE_KEY_FILE=${containerSecretPath(SECRET_FILES.githubAppPrivateKey)}`,
    `GITHUB_APP_WEBHOOK_SECRET_FILE=${containerSecretPath(SECRET_FILES.githubAppWebhookSecret)}`,
    `ONPREM_REGISTRY_TOKEN_FILE=${containerSecretPath(SECRET_FILES.onpremRegistryToken)}`,
    '',
  ];
  return lines.join('\n');
}

export interface InitOptions {
  readonly dir: string;
  readonly hostname: string;
  readonly tls: TlsMode;
  readonly randomHex?: (bytes: number) => string;
  readonly newReleaseKeyPem?: () => string;
}

export interface InitReport {
  readonly created: string[];
  readonly kept: string[];
  readonly missingCustomerSecrets: string[];
}

export class InitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InitError';
  }
}

export function runInit(options: InitOptions): InitReport {
  const problem = hostnameProblem(options.hostname);
  if (problem !== undefined) throw new InitError(problem);
  const hostname = options.hostname.trim().toLowerCase();

  const randomHex =
    options.randomHex ??
    ((bytes: number) => randomBytes(bytes).toString('hex'));
  const newReleaseKeyPem =
    options.newReleaseKeyPem ?? generateP256PrivateKeyPem;

  const secretsDir = join(options.dir, 'secrets');
  mkdirSync(secretsDir, { recursive: true, mode: 0o700 });

  const created: string[] = [];
  const kept: string[] = [];
  const record = (relative: string, wasCreated: boolean): void => {
    (wasCreated ? created : kept).push(relative);
  };

  record(
    'alphaci.env',
    writeNew(
      join(options.dir, 'alphaci.env'),
      renderAlphaciEnv(hostname, options.tls),
    ),
  );

  const sessionPath = join(secretsDir, SECRET_FILES.sessionSecret);
  record(
    `secrets/${SECRET_FILES.sessionSecret}`,
    writeNew(sessionPath, `${randomHex(32)}\n`),
  );

  const dbPasswordPath = join(secretsDir, SECRET_FILES.dbPassword);
  const dbPasswordCreated = writeNew(dbPasswordPath, `${randomHex(24)}\n`);
  record(`secrets/${SECRET_FILES.dbPassword}`, dbPasswordCreated);
  const dbPassword = readTrimmed(dbPasswordPath);

  record(
    `secrets/${SECRET_FILES.databaseUrl}`,
    writeNew(
      join(secretsDir, SECRET_FILES.databaseUrl),
      `${databaseUrlFor(dbPassword)}\n`,
    ),
  );

  record(
    `secrets/${SECRET_FILES.releaseSigningKey}`,
    writeNew(
      join(secretsDir, SECRET_FILES.releaseSigningKey),
      newReleaseKeyPem,
    ),
  );

  record(
    `secrets/${SECRET_FILES.envProvisioningKey}`,
    writeNew(
      join(secretsDir, SECRET_FILES.envProvisioningKey),
      () => `${Buffer.from(randomHex(32), 'hex').toString('base64')}\n`,
    ),
  );

  record(
    `secrets/${SECRET_FILES.onpremRegistryToken}`,
    writeNew(join(secretsDir, SECRET_FILES.onpremRegistryToken), ''),
  );
  record(
    `secrets/${SECRET_FILES.sonarToken}`,
    writeNew(join(secretsDir, SECRET_FILES.sonarToken), ''),
  );

  const missingCustomerSecrets = CUSTOMER_SECRETS.filter(
    (name) => !existsSync(join(secretsDir, name)),
  );

  return { created, kept, missingCustomerSecrets };
}

function writeNew(path: string, content: string | (() => string)): boolean {
  let fd: number;
  try {
    fd = openSync(path, 'wx', 0o600);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw error;
  }
  try {
    writeSync(fd, typeof content === 'string' ? content : content());
  } finally {
    closeSync(fd);
  }
  return true;
}

function readTrimmed(path: string): string {
  return readFileSync(path, 'utf8').trim();
}
