import { createHash } from 'node:crypto';

import type { GitHubRepositoryState } from '#kernel/ports/github.port';
import { startApplication, type E2eApplication } from './support/application';
import { required } from './support/database';

const TOKEN = 'aci_e2e_rename_token';

describe('Renaming and archiving a repository, here and on GitHub', () => {
  const onGithub: GitHubRepositoryState = {
    id: 4242,
    fullName: 'e2e-org/orders',
    archived: false,
  };
  let e2e: E2eApplication;
  let agent: Awaited<ReturnType<E2eApplication['signIn']>>['agent'];
  let userId: string;
  let groupId: string;
  let deliveryProjectId: string;
  let projectId: string;
  let repositoryId: string;

  const actAs = (role: string) =>
    e2e.query('UPDATE identity.app_users SET app_role=$1 WHERE id=$2', [
      role,
      userId,
    ]);
  const validate = (repo: string) =>
    agent
      .post('/api/v1/ci/validate')
      .set('Authorization', `Bearer ${TOKEN}`)
      .send({ repo, stage: 'access' });
  const folder = async () => {
    const response = await agent
      .get(`/api/v1/groups/${groupId}/project-folders`)
      .expect(200);
    return response.body as {
      folders: Array<{
        repositories: Array<{ repoFullName: string; name: string }>;
        archivedRepositories: Array<{ repoFullName: string }>;
      }>;
      archivedProjects: Array<{ deliveryProjectId: string; name: string }>;
    };
  };

  beforeAll(async () => {
    e2e = await startApplication({
      githubAnswers: {
        getOrganizationProvisioningContextByLogin: () =>
          Promise.resolve({ ownerLogin: 'e2e-org', accessToken: 'e2e-token' }),
        listInstallationRepositories: () =>
          Promise.resolve({
            truncated: false,
            repositories: [{ ...onGithub }],
          }),
        getRepositoryState: () => Promise.resolve({ ...onGithub }),
        updateRepository: (_token, _name, change) => {
          const { name, archived } = change as {
            name?: string;
            archived?: boolean;
          };
          if (name) onGithub.fullName = `e2e-org/${name}`;
          if (archived !== undefined) onGithub.archived = archived;
          return Promise.resolve({ ...onGithub });
        },
      },
    });
    ({ agent, userId } = await e2e.signIn('admin'));
    const group = await agent
      .post('/api/v1/groups')
      .send({ name: 'Rename team' })
      .expect(201);
    groupId = (group.body as { id: string }).id;
    const project = await agent
      .post(`/api/v1/groups/${groupId}/projects`)
      .send({ name: 'Orders' })
      .expect(201);
    deliveryProjectId = (project.body as { id: string }).id;
    projectId = required(
      (
        await e2e.query<{ id: string }>(
          `INSERT INTO projects.provisioned_projects
             (user_id, repo_full_name, template_id, service_name, workflow_path, status, workspace_id)
           VALUES ($1, 'e2e-org/orders', 'node-api', 'orders', '.github/workflows/ci.yml', 'provisioned', $2)
           RETURNING id`,
          [userId, groupId],
        )
      )[0],
    ).id;
    repositoryId = required(
      (
        await e2e.query<{ id: string }>(
          `INSERT INTO hierarchy.repositories
             (delivery_project_id, group_id, name, repo_full_name, created_by, status, provisioned_project_id)
           VALUES ($1, $2, 'orders', 'e2e-org/orders', $3, 'active', $4) RETURNING id`,
          [deliveryProjectId, groupId, userId, projectId],
        )
      )[0],
    ).id;
    await e2e.query(
      `INSERT INTO ci.project_ci_tokens (project_id, token_hash, token_prefix, status)
       VALUES ($1, $2, 'aci_e2e', 'active')`,
      [projectId, createHash('sha256').update(TOKEN).digest('hex')],
    );
  });

  afterAll(async () => {
    await e2e.close();
  });

  it('lets the pipeline through after a rename on GitHub, and shows the new name', async () => {
    onGithub.fullName = 'e2e-org/orders-api';
    expect((await validate('e2e-org/orders-api')).body).toMatchObject({
      authorized: true,
      projectId,
    });
    expect((await validate('e2e-org/somebody-else')).status).toBe(403);

    const { folders } = await folder();
    expect(folders[0]?.repositories).toEqual([
      expect.objectContaining({
        repoFullName: 'e2e-org/orders-api',
        name: 'orders-api',
      }),
    ]);
    const overview = await agent
      .get(`/api/v1/projects/${projectId}/overview`)
      .expect(200);
    expect(overview.body).toMatchObject({
      project: { repoFullName: 'e2e-org/orders-api' },
    });
  });

  it('renames from AlphaCI, for a Product owner and an admin only', async () => {
    const path = `/api/v1/repositories/${repositoryId}`;
    await agent.patch(path).send({ name: 'not a name' }).expect(400);
    await e2e.query(
      "UPDATE orgs.workspace_members SET role='member' WHERE user_id=$1",
      [userId],
    );
    for (const role of ['member', 'qa']) {
      await actAs(role);
      await agent.patch(path).send({ name: 'nope' }).expect(403);
      await agent.post(`${path}/archive`).expect(403);
    }
    await actAs('admin');
    const renamed = await agent
      .patch(path)
      .send({ name: 'orders-service' })
      .expect(200);
    expect(renamed.body).toMatchObject({
      name: 'orders-service',
      repoFullName: 'e2e-org/orders-service',
      githubRepoId: '4242',
    });
    expect(onGithub.fullName).toBe('e2e-org/orders-service');
  });

  it('archives and restores a repository on both sides', async () => {
    const path = `/api/v1/repositories/${repositoryId}`;
    await agent.post(`${path}/archive`).expect(201);
    expect(onGithub.archived).toBe(true);
    const archived = (await folder()).folders[0];
    expect(archived?.repositories).toEqual([]);
    expect(archived?.archivedRepositories).toHaveLength(1);
    await agent.post(`${path}/restore`).expect(201);
    expect(onGithub.archived).toBe(false);
    expect((await folder()).folders[0]?.repositories).toHaveLength(1);
  });

  it('archives a Project, and its repositories only when asked', async () => {
    const path = `/api/v1/delivery-projects/${deliveryProjectId}`;
    await agent.patch(path).send({ name: 'Orders 2' }).expect(200);
    await agent.post(`${path}/archive`).expect(201);
    expect(onGithub.archived).toBe(false);
    expect((await folder()).archivedProjects).toEqual([
      { deliveryProjectId, name: 'Orders 2' },
    ]);
    await agent.post(`${path}/reopen`).expect(201);
    await agent
      .post(`${path}/archive`)
      .send({ archiveRepositories: true })
      .expect(201);
    expect(onGithub.archived).toBe(true);
  });
});
