import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadYaml } from '../../../src/modules/projects/application/workflows/yaml';
import { FILE_ENV_ALLOW_LIST } from '../../../src/kernel/config/file-env';

interface ComposeService {
  environment?: Record<string, string>;
  secrets?: string[];
}

const compose = loadYaml(
  readFileSync(
    resolve(__dirname, '../../../../../deploy/selfhost/compose.yaml'),
    'utf8',
  ),
) as { services: { migrate: ComposeService } };
const migrate = compose.services.migrate;

describe('self-hosted compose: migrate', () => {
  const databaseUrls = ['DATABASE_URL', 'SUPABASE_DB_URL'];

  it.each(FILE_ENV_ALLOW_LIST.filter((key) => !databaseUrls.includes(key)))(
    'blanks %s_FILE, which it has no secret mounted for',
    (key) => {
      expect(migrate.environment?.[`${key}_FILE`]).toBe('');
    },
  );

  it('mounts only the database URL', () => {
    expect(migrate.secrets).toEqual(['database_url']);
  });
});
