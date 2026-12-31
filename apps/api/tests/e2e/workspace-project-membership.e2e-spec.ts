import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import type { DatabaseService } from '../../src/kernel/db/database.service';
import type { AccessDirectoryPort } from '../../src/kernel/ports/access-directory.port';
import { WorkspaceAccessService } from '../../src/modules/identity-access/workspaces/application/workspace-access.service';
import { AccessDirectoryRepository } from '../../src/modules/identity-access/access-directory/access-directory.repository';
import { WorkspacesRepository } from '../../src/modules/identity-access/workspaces/infrastructure/workspaces.repository';
import { ProjectsRepository } from '../../src/modules/projects/infrastructure/projects.repository';

describe('Workspace membership through a project', () => {
  const pool = new Pool({
    connectionString: process.env['E2E_APP_DATABASE_URL'],
  });
  const database = {
    query: pool.query.bind(pool),
  } as unknown as DatabaseService;
  const repository = new WorkspacesRepository(database);
  const access = new WorkspaceAccessService(
    repository,
    new ProjectsRepository(database, {} as AccessDirectoryPort),
    new AccessDirectoryRepository(database),
  );
  const ownerId = randomUUID(),
    memberId = randomUUID();
  let workspaceId: string, projectId: string;

  beforeAll(async () => {
    for (const id of [ownerId, memberId]) {
      await pool.query(
        'INSERT INTO identity.app_users(id,login,github_user_id) VALUES($1::uuid,$1::text,$1::text)',
        [id],
      );
    }
    workspaceId = (
      await pool.query<{ id: string }>(
        "INSERT INTO orgs.workspaces (owner_user_id, name, kind) VALUES ($1, 'E2E membership', 'team') RETURNING id",
        [ownerId],
      )
    ).rows[0]!.id;
    await pool.query(
      "INSERT INTO orgs.workspace_members (workspace_id, user_id, role) VALUES ($1, $2, 'admin'), ($1, $3, 'member')",
      [workspaceId, ownerId, memberId],
    );
    projectId = (
      await pool.query<{ id: string }>(
        `INSERT INTO projects.provisioned_projects(user_id,workspace_id,repo_full_name,template_id,service_name,workflow_path,status)
         VALUES($1,$2,$3,'fe-nextjs','web','.github/workflows/ci.yml','provisioned') RETURNING id`,
        [memberId, workspaceId, 'e2e/' + randomUUID()],
      )
    ).rows[0]!.id;
  });

  afterAll(async () => {
    await pool.query('DELETE FROM projects.provisioned_projects WHERE id=$1', [
      projectId,
    ]);
    await pool.query(
      'DELETE FROM orgs.workspace_members WHERE workspace_id=$1',
      [workspaceId],
    );
    await pool.query('DELETE FROM orgs.workspaces WHERE id=$1', [workspaceId]);
    await pool.query('DELETE FROM identity.app_users WHERE id = ANY($1)', [
      [ownerId, memberId],
    ]);
    await pool.end();
  });

  it('finds an active member through their project', async () => {
    await expect(
      access.assertProjectRole(projectId, memberId, ['viewer']),
    ).resolves.toMatchObject({ workspaceId, userId: memberId });
  });

  it('no longer finds them once they are removed from the workspace', async () => {
    await pool.query(
      "UPDATE orgs.workspace_members SET member_status = 'removed' WHERE workspace_id = $1 AND user_id = $2",
      [workspaceId, memberId],
    );
    await expect(
      access.assertProjectRole(projectId, memberId, ['viewer']),
    ).resolves.toBeNull();
    await expect(
      repository.findMembership(workspaceId, memberId),
    ).resolves.toBeNull();
  });

  it('lets them back in as a platform admin', async () => {
    await pool.query(
      "UPDATE identity.app_users SET app_role = 'admin' WHERE id = $1",
      [memberId],
    );
    await expect(
      access.assertWorkspaceRole(workspaceId, memberId, ['admin']),
    ).resolves.toMatchObject({ workspaceId, role: 'admin' });
    await expect(
      access.assertWorkspaceRole(randomUUID(), memberId, ['admin']),
    ).rejects.toThrow('Workspace not found');
  });
});
