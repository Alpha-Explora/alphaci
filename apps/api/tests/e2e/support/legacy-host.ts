import { createHash, randomBytes } from 'node:crypto';

import type { E2eApplication } from './application';

export async function seedLegacyHost(
  e2e: Pick<E2eApplication, 'query'>,
  input: { projectId: string; environmentId: string; createdBy: string },
): Promise<string> {
  const token = 'aoh_' + randomBytes(32).toString('base64url');
  await e2e.query(
    `UPDATE env_provisioning.onprem_hosts SET revoked_at = NOW()
      WHERE environment_id = $1 AND revoked_at IS NULL`,
    [input.environmentId],
  );
  await e2e.query(
    `INSERT INTO env_provisioning.onprem_hosts
       (project_id, environment_id, name, token_prefix, token_sha256, created_by)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      input.projectId,
      input.environmentId,
      'lab-' + input.environmentId.slice(0, 8),
      token.slice(0, 12),
      createHash('sha256').update(token, 'utf8').digest('hex'),
      input.createdBy,
    ],
  );
  return token;
}
