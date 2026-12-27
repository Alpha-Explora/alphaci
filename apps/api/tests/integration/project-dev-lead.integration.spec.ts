import { randomUUID } from 'node:crypto';
import { Client } from 'pg';

import type { DatabaseService } from '../../src/kernel/db/database.service';
import { DeliveryProjectMembersRepository } from '../../src/modules/identity-access/hierarchy/infrastructure/delivery-project-members.repository';
import { ProjectDevLeadsRepository } from '../../src/modules/identity-access/hierarchy/project-link/infrastructure/project-dev-leads.repository';

const dbUrl = process.env['DATABASE_URL'];
const describeDatabase = dbUrl ? describe : describe.skip;

describeDatabase('dev lead of a Project (postgres)', () => {
  const client = new Client({ connectionString: dbUrl });
  const database = {
    query: (sql: string, params?: unknown[]) => client.query(sql, params),
  } as unknown as DatabaseService;
  const members = new DeliveryProjectMembersRepository(database);
  const devLeads = new ProjectDevLeadsRepository(database);

  const group = randomUUID();
  const project = randomUUID();
  const repositoryProject = randomUUID();
  const dana = randomUUID();
  const sam = randomUUID();
  const quinn = randomUUID();

  beforeAll(async () => {
    await client.connect();
  });
  afterAll(async () => {
    await client.end();
  });
  beforeEach(async () => {
    await client.query('BEGIN');
    await client.query('SET LOCAL session_replication_role = replica');
    for (const [id, login, role] of [
      [dana, 'dana', 'member'],
      [sam, 'sam', 'member'],
      [quinn, 'quinn', 'qa'],
    ]) {
      await client.query(
        `INSERT INTO identity.app_users (id, github_user_id, login, app_role)
         VALUES ($1, floor(random() * 1000000000)::bigint, $2, $3)`,
        [id, login, role],
      );
    }
    await client.query(
      `INSERT INTO hierarchy.delivery_projects (id, system_id, group_id, name)
       VALUES ($1, $2, $3, 'Payments')`,
      [project, randomUUID(), group],
    );
    await client.query(
      `INSERT INTO hierarchy.repositories
         (id, delivery_project_id, group_id, name, repo_full_name, provisioned_project_id)
       VALUES ($1, $2, $3, 'api', 'Acme/api', $4)`,
      [randomUUID(), project, group, repositoryProject],
    );
    for (const [userId, memberKind] of [
      [dana, 'developer'],
      [sam, 'developer'],
      [quinn, 'qa'],
    ] as const) {
      await members.upsertActiveWithClient(client, {
        deliveryProjectId: project,
        userId,
        memberKind,
        addedBy: dana,
      });
    }
  });
  afterEach(async () => {
    await client.query('ROLLBACK');
  });

  it('moves the role from one Developer to another, never to two', async () => {
    await expect(
      members.setDevLeadWithClient(client, project, dana),
    ).resolves.toMatchObject({ previous: null, current: { userId: dana } });
    await expect(
      members.setDevLeadWithClient(client, project, sam),
    ).resolves.toMatchObject({ previous: dana, current: { userId: sam } });

    const listed = await members.listActive(project);
    expect(listed[0]).toMatchObject({ userId: sam, isDevLead: true });
    expect(listed.filter((member) => member.isDevLead)).toHaveLength(1);
    await expect(
      client.query(
        `UPDATE hierarchy.delivery_project_members SET is_dev_lead = TRUE
         WHERE delivery_project_id = $1 AND user_id = $2`,
        [project, dana],
      ),
    ).rejects.toThrow('uq_delivery_project_members_dev_lead');
  });

  it('is found from the repository and from the person', async () => {
    await expect(
      devLeads.findForRepository(repositoryProject),
    ).resolves.toBeNull();
    await members.setDevLeadWithClient(client, project, dana);
    await expect(
      devLeads.findForRepository(repositoryProject),
    ).resolves.toMatchObject({
      userId: dana,
      login: 'dana',
      projectName: 'Payments',
      groupId: group,
    });
    const led = [
      expect.objectContaining({
        projectId: repositoryProject,
        repoFullName: 'Acme/api',
      }),
    ];
    await expect(devLeads.listRepositoriesLedBy(dana, null)).resolves.toEqual(
      led,
    );
    await expect(devLeads.listRepositoriesLedBy(dana, group)).resolves.toEqual(
      led,
    );
    await expect(
      devLeads.listRepositoriesLedBy(dana, 'another-team'),
    ).resolves.toEqual([]);
    await expect(devLeads.listRepositoriesLedBy(sam, null)).resolves.toEqual(
      [],
    );
  });

  it('refuses QA and people outside the Project', async () => {
    for (const userId of [quinn, randomUUID()]) {
      const { current } = await members.setDevLeadWithClient(
        client,
        project,
        userId,
      );
      expect(current).toBeNull();
    }
  });

  it('is given up on leaving, and does not come back on rejoining', async () => {
    await members.setDevLeadWithClient(client, project, dana);
    await members.markRemovedWithClient(client, project, dana);
    await expect(
      devLeads.findForRepository(repositoryProject),
    ).resolves.toBeNull();
    const { member } = await members.upsertActiveWithClient(client, {
      deliveryProjectId: project,
      userId: dana,
      memberKind: 'developer',
      addedBy: sam,
    });
    expect(member.isDevLead).toBe(false);
  });

  it('is given up when the person becomes QA in the Project', async () => {
    await members.setDevLeadWithClient(client, project, dana);
    const { member } = await members.upsertActiveWithClient(client, {
      deliveryProjectId: project,
      userId: dana,
      memberKind: 'qa',
      addedBy: sam,
    });
    expect(member).toMatchObject({ memberKind: 'qa', isDevLead: false });
  });
});
