import { readFileSync } from 'node:fs';

export const FILE_ENV_ALLOW_LIST: readonly string[] = [
  'DATABASE_URL',
  'SUPABASE_DB_URL',
  'SESSION_SECRET',
  'GITHUB_CLIENT_SECRET',
  'GITHUB_APP_PRIVATE_KEY',
  'GITHUB_APP_WEBHOOK_SECRET',
  'ENV_PROVISIONING_ENCRYPTION_KEY',
  'ALPHACI_SONAR_TOKEN',
];

export type ReadSecretFile = (path: string) => string;

export function applyFileEnv(
  env: NodeJS.ProcessEnv,
  allowList: readonly string[] = FILE_ENV_ALLOW_LIST,
  readSecretFile: ReadSecretFile = defaultReadSecretFile,
): void {
  for (const key of allowList) {
    const fileKey = `${key}_FILE`;
    const path = env[fileKey]?.trim();
    if (!path) continue;

    if (hasValue(env[key])) {
      throw new Error(
        `[config] ${key} and ${fileKey} are both set. Set only one of them.`,
      );
    }

    let value: string;
    try {
      value = readSecretFile(path).trim();
    } catch {
      throw new Error(
        `[config] ${fileKey} points to a file that cannot be read (${path}).`,
      );
    }
    if (value === '') {
      throw new Error(`[config] ${fileKey} points to an empty file (${path}).`);
    }
    env[key] = value;
  }
}

function hasValue(raw: string | undefined): boolean {
  return raw !== undefined && raw.trim() !== '';
}

function defaultReadSecretFile(path: string): string {
  return readFileSync(path, 'utf8');
}
