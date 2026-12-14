import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

export function loadEnvFiles(
  files: readonly string[] = ['.env.local', '.env'],
  env: NodeJS.ProcessEnv = process.env,
): void {
  if (env['ALPHACI_IGNORE_ENV_FILE'] === 'true') return;
  for (const file of files) {
    if (!existsSync(file)) continue;
    const values = parseEnv(readFileSync(file, 'utf8'));
    for (const [key, value] of Object.entries(values))
      if (env[key] === undefined) env[key] = value;
  }
}
