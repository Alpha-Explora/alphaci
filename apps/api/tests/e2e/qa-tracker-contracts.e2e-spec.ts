import type { ProjectBoard } from '@alphaci/api-contracts';
import type { z } from 'zod';

import { pngBytes } from '#modules/projects/__fixtures__/qa-attachment-images';

import { startApplication, type E2eApplication } from './support/application';
import {
  QA_TRACKER_CONTRACTS,
  ROUTE_CONTRACTS,
  type ContractRoute,
} from './support/contracts/routes';

const exercised = new Set<ContractRoute>();

function expectStatus(status: number) {
  return (response: { status: number; body: unknown }): void => {
    if (response.status !== status) {
      throw new Error(
        `expected ${String(status)}, got ${String(response.status)}: ${JSON.stringify(response.body)}`,
      );
    }
  };
}

function conforms<Route extends ContractRoute>(
  route: Route,
  body: unknown,
): z.output<(typeof ROUTE_CONTRACTS)[Route]> {
  exercised.add(route);
  const result = ROUTE_CONTRACTS[route].safeParse(body);
  if (!result.success) {
    throw new Error(
      `${route}\n${JSON.stringify(result.error.issues, null, 2)}\nin ${JSON.stringify(body)}`,
    );
  }
  return result.data as z.output<(typeof ROUTE_CONTRACTS)[Route]>;
}

describe('QA release-tracker response contracts', () => {
  let e2e: E2eApplication;
  let agent: Awaited<ReturnType<E2eApplication['signIn']>>['agent'];
  let userId: string;
  let projectId: string;

  beforeAll(async () => {
    e2e = await startApplication();
    ({ agent, userId } = await e2e.signIn('admin'));

    const group = await agent
      .post('/api/v1/groups')
      .send({ name: 'QA tracker team' })
      .expect(expectStatus(201));
    const [system] = await e2e.query<{ id: string }>(
      `INSERT INTO hierarchy.systems (group_id, name, owner_id)
       VALUES ($1, 'QA tracker system', $2) RETURNING id`,
      [(group.body as { id: string }).id, userId],
    );
    if (!system) throw new Error('system was not created');
    const project = await agent
      .post(`/api/v1/systems/${system.id}/delivery-projects`)
      .send({ name: 'Checkout' })
      .expect(expectStatus(201));
    projectId = (project.body as { id: string }).id;

    await agent
      .post(`/api/v1/delivery-projects/${projectId}/requirements`)
      .send({
        kind: 'functional',
        name: 'Payments',
        items: [
          {
            title: 'Pay by card',
            acceptanceCriteria:
              'Given a cart\nWhen I pay by card\nThen the order is saved',
          },
        ],
      })
      .expect(expectStatus(201));
  });

  afterAll(async () => {
    await e2e.close();
  });

  it('enforces the requirement description limit on create and update', async () => {
    const description = 'x'.repeat(4000);
    const path = `/api/v1/delivery-projects/${projectId}/requirements`;
    await agent
      .post(path)
      .send({
        kind: 'functional',
        name: 'Too long',
        description: description + 'x',
      })
      .expect(400);
    const created = await agent
      .post(path)
      .send({
        kind: 'functional',
        name: 'At the limit',
        description,
      })
      .expect(201);
    expect(created.body).toMatchObject({ description });
    const { id, version } = created.body as { id: string; version: number };
    await agent
      .patch(`/api/v1/requirements/${id}`)
      .send({
        expectedVersion: version,
        description: description + 'x',
      })
      .expect(400);
  });

  it('keeps a source item that an open Project run still needs', async () => {
    const [source] = await e2e.query<{ requirementId: string; itemId: string }>(
      `SELECT requirement.id AS "requirementId", item.id AS "itemId"
         FROM projects.qa_checklists AS requirement
         JOIN projects.qa_checklist_items AS item ON item.checklist_id = requirement.id
        WHERE requirement.delivery_project_id = $1 AND item.title = 'Pay by card'`,
      [projectId],
    );
    if (!source) throw new Error('Expected the fixture story');
    const [snapshot] = await e2e.query<{ run_id: string }>(
      `WITH run AS (
         INSERT INTO projects.qa_verification_runs
           (scope, delivery_project_id, heads_fingerprint, checklist_id,
            checklist_version, checklist_name, branch, commit_source, created_by,
            created_by_login, iteration_id)
         SELECT 'project', delivery_project_id, $2, id, version, name, 'uat',
                'branch_head', $3, 'qa', iteration_id
           FROM projects.qa_checklists WHERE id = $1
         RETURNING id
       )
       INSERT INTO projects.qa_run_items
         (run_id, source_item_id, position, title, target_persona, verification_type)
       SELECT id, $4, 0, 'Pay by card', 'all', 'manual' FROM run
       RETURNING run_id`,
      [source.requirementId, 'a'.repeat(64), userId, source.itemId],
    );
    if (!snapshot) throw new Error('Expected the fixture run');
    try {
      const response = await agent
        .delete(
          `/api/v1/requirements/${source.requirementId}/items/${source.itemId}`,
        )
        .expect(409);
      expect(response.body).toMatchObject({
        code: 'REQUIREMENT_ITEM_IN_OPEN_RUN',
      });
    } finally {
      await e2e.query(
        'DELETE FROM projects.qa_verification_runs WHERE id = $1',
        [snapshot.run_id],
      );
    }
  });

  it('team to-dos: add, list and tick', async () => {
    const base = `/api/v1/delivery-projects/${projectId}/todos`;
    const created = conforms(
      'POST /api/v1/delivery-projects/{deliveryProjectId}/todos',
      (
        await agent
          .post(base)
          .send({
            title: 'Rotate the staging secret',
            priority: 'high',
            dueDate: '2026-12-01',
          })
          .expect(expectStatus(201))
      ).body,
    );
    expect(created.status).toBe('open');

    const list = conforms(
      'GET /api/v1/delivery-projects/{deliveryProjectId}/todos',
      (await agent.get(base).expect(expectStatus(200))).body,
    );
    expect(list.todos.map((todo) => todo.id)).toContain(created.id);

    const ticked = conforms(
      'PATCH /api/v1/delivery-projects/{deliveryProjectId}/todos/{todoId}',
      (
        await agent
          .patch(`${base}/${created.id}`)
          .send({ expectedRowVersion: created.rowVersion, status: 'done' })
          .expect(expectStatus(200))
      ).body,
    );
    expect(ticked.status).toBe('done');
  });

  it('board: moves a story by its Progress, assigns it, and keeps custom columns', async () => {
    const base = '/api/v1/delivery-projects/' + projectId + '/board';
    const read = async () =>
      conforms(
        'GET /api/v1/delivery-projects/{deliveryProjectId}/board',
        (await agent.get(base).expect(expectStatus(200))).body,
      );
    const cardOf = (board: Awaited<ReturnType<typeof read>>) => {
      const card = board.cards.find(({ title }) => title === 'Pay by card');
      if (!card) throw new Error('Expected the fixture story on the board');
      return card;
    };

    const initial = await read();
    expect(initial.columns.map(({ name }) => name)).toEqual([
      'To do',
      'In progress',
      'In QA',
      'Done',
    ]);
    const story = cardOf(initial);
    expect(story.columnId).toBe('todo');

    const storyPath = `/api/v1/requirements/${story.requirementId}/items/${story.id}`;
    await agent
      .patch(storyPath)
      .send({
        columnId: 'in_progress',
        expectedRowVersion: story.rowVersion,
        assigneeId: userId,
      })
      .expect(expectStatus(200));
    expect(cardOf(await read())).toMatchObject({
      columnId: 'in_progress',
      assignee: { id: userId },
    });
    await agent
      .patch(storyPath)
      .send({ columnId: 'in_qa', expectedRowVersion: story.rowVersion })
      .expect(expectStatus(409));
    await agent
      .patch(storyPath)
      .send({ columnId: 'done' })
      .expect(expectStatus(403));

    await agent
      .patch(storyPath)
      .send({
        columnId: 'todo',
        assigneeId: '00000000-0000-4000-8000-000000000000',
      })
      .expect(expectStatus(400));
    expect(cardOf(await read())).toMatchObject({
      columnId: 'in_progress',
      assignee: { id: userId },
    });

    const [todo, building, inQa, done] = initial.columns;
    const onBoard = cardOf(await read());
    await agent
      .patch(storyPath)
      .send({ title: 'Pay by card' })
      .expect(expectStatus(400));
    await agent
      .patch(storyPath)
      .send({
        expectedRowVersion: onBoard.rowVersion,
        acceptanceCriteria: 'A receipt is shown',
        dueDate: '2027-01-08',
        priority: 'high',
        columnId: 'todo',
        assigneeId: null,
      })
      .expect(expectStatus(200));
    expect(cardOf(await read())).toMatchObject({
      acceptanceCriteria: 'A receipt is shown',
      dueDate: '2027-01-08',
      priority: 'high',
      columnId: 'todo',
      assignee: null,
      rowVersion: onBoard.rowVersion + 1,
    });
    await agent
      .patch(storyPath)
      .send({
        expectedRowVersion: onBoard.rowVersion + 1,
        acceptanceCriteria: story.acceptanceCriteria,
        dueDate: null,
        priority: null,
        columnId: 'in_progress',
        assigneeId: userId,
      })
      .expect(expectStatus(200));

    const saved = conforms(
      'PUT /api/v1/delivery-projects/{deliveryProjectId}/board/columns',
      (
        await agent
          .put(base + '/columns')
          .send({
            columns: [
              todo,
              { stage: 'in_progress', name: 'Code review', color: 'violet' },
              { ...building, name: 'Building' },
              inQa,
              done,
            ],
          })
          .expect(expectStatus(200))
      ).body,
    );
    expect(saved.columns.map(({ name }) => name)).toEqual([
      'To do',
      'Code review',
      'Building',
      'In QA',
      'Done',
    ]);
    const nameOf = (board: typeof saved) =>
      board.columns.find(({ id }) => id === cardOf(board).columnId)?.name;
    expect(nameOf(saved)).toBe('Building');

    const kept = saved.columns.filter(({ name }) => name !== 'Building');
    await agent
      .put(base + '/columns')
      .send({ columns: kept })
      .expect(expectStatus(200));
    const last = await read();
    expect(nameOf(last)).toBe('Code review');
    expect(cardOf(last).assignee?.id).toBe(userId);
    await agent
      .put(base + '/columns')
      .send({ columns: saved.columns })
      .expect(expectStatus(409));

    const current = cardOf(last);
    const first = last.columns[0];
    await agent
      .patch(storyPath)
      .send({
        columnId: first?.id,
        expectedRowVersion: current.rowVersion,
        assigneeId: null,
      })
      .expect(expectStatus(200));
  });

  it('rejects duplicate stories and simultaneous identical open to-dos', async () => {
    const requirements = `/api/v1/delivery-projects/${projectId}/requirements`;
    const rejected = await agent
      .post(requirements)
      .send({
        kind: 'functional',
        name: 'Duplicate on create',
        items: [{ title: 'Confirm order' }, { title: ' confirm ORDER ' }],
      })
      .expect(409);
    expect(rejected.body).toMatchObject({ code: 'QA_STORY_DUPLICATE' });

    const feature = (
      await agent
        .post(requirements)
        .send({
          kind: 'functional',
          name: 'Concurrent stories',
        })
        .expect(201)
    ).body as { id: string };
    const story = () =>
      agent
        .post(`/api/v1/requirements/${feature.id}/items`)
        .send({ title: 'Confirm order' });
    const responses = await Promise.all([story(), story()]);
    expect(
      responses
        .map((response) => response.status)
        .sort((left, right) => left - right),
    ).toEqual([201, 409]);
    expect(
      responses.find((response) => response.status === 409)?.body,
    ).toMatchObject({ code: 'QA_STORY_DUPLICATE' });
    await e2e.query('DELETE FROM projects.qa_checklists WHERE id = $1', [
      feature.id,
    ]);

    const todo = () =>
      agent
        .post(`/api/v1/delivery-projects/${projectId}/todos`)
        .send({ title: 'Check the delivery' });
    const todos = await Promise.all([todo(), todo()]);
    expect(
      todos
        .map((response) => response.status)
        .sort((left, right) => left - right),
    ).toEqual([201, 409]);
    expect(
      todos.find((response) => response.status === 409)?.body,
    ).toMatchObject({ code: 'PROJECT_TODO_DUPLICATE' });
  });

  it('requires active Project membership for QA and to-dos and a different verifier', async () => {
    const requirements = `/api/v1/delivery-projects/${projectId}/requirements`;
    const todos = `/api/v1/delivery-projects/${projectId}/todos`;
    const [source] = await e2e.query<{
      requirement_id: string;
      item_id: string;
      row_version: number;
    }>(
      `SELECT requirement.id AS requirement_id, item.id AS item_id, item.row_version
       FROM projects.qa_checklists requirement
       JOIN projects.qa_checklist_items item ON item.checklist_id = requirement.id
       WHERE requirement.delivery_project_id = $1 AND item.title = 'Pay by card'`,
      [projectId],
    );
    if (!source) throw new Error('Expected fixture story');
    await e2e.query(
      "UPDATE identity.app_users SET app_role='member', special_access=ARRAY['qa_release'] WHERE id=$1",
      [userId],
    );
    try {
      expect(
        (await agent.get(`/api/v1/delivery-projects/${projectId}`).expect(200))
          .body,
      ).toMatchObject({ canAccessQa: false });
      await agent.get(requirements).expect(404);
      await agent
        .get(`/api/v1/requirements/${source.requirement_id}`)
        .expect(404);
      await agent.get(todos).expect(404);
      await agent.post(todos).send({ title: 'Out of scope' }).expect(404);

      await e2e.query(
        "INSERT INTO hierarchy.delivery_project_members (delivery_project_id, user_id, member_kind, status) VALUES ($1,$2,'developer','active')",
        [projectId, userId],
      );
      await agent.get(requirements).expect(200);
      expect(
        (await agent.get(`/api/v1/delivery-projects/${projectId}`).expect(200))
          .body,
      ).toMatchObject({ canAccessQa: true });
      await agent.get(todos).expect(200);
      await agent
        .patch(
          `/api/v1/requirements/${source.requirement_id}/items/${source.item_id}`,
        )
        .send({ progress: 'done', expectedRowVersion: source.row_version })
        .expect(200);

      const [snapshot] = await e2e.query<{
        run_id: string;
        id: string;
        row_version: number;
      }>(
        `WITH run AS (
           INSERT INTO projects.qa_verification_runs
             (scope, delivery_project_id, heads_fingerprint, checklist_id,
              checklist_version, checklist_name, branch, commit_source, created_by,
              created_by_login, iteration_id)
           SELECT 'project', delivery_project_id, $2, id, version, name, 'uat',
                  'branch_head', $3, 'qa', iteration_id
           FROM projects.qa_checklists WHERE id = $1
           RETURNING id
         )
         INSERT INTO projects.qa_run_items
           (run_id, source_item_id, position, title, target_persona, verification_type)
         SELECT id, $4, 0, 'Pay by card', 'all', 'manual' FROM run
         RETURNING run_id, id, row_version`,
        [source.requirement_id, 'b'.repeat(64), userId, source.item_id],
      );
      if (!snapshot) throw new Error('Expected fixture run');
      const result = await agent
        .patch(
          `/api/v1/delivery-projects/${projectId}/qa-runs/${snapshot.run_id}/items/${snapshot.id}`,
        )
        .send({ status: 'passed', expectedRowVersion: snapshot.row_version })
        .expect(403);
      expect(result.body).toMatchObject({ code: 'QA_SELF_VERIFICATION' });
      expect(
        await e2e.query(
          'SELECT status FROM projects.qa_run_items WHERE id=$1',
          [snapshot.id],
        ),
      ).toEqual([{ status: 'pending' }]);
      const [otherDeveloper] = await e2e.query<{ id: string }>(
        "INSERT INTO identity.app_users (login, github_user_id) VALUES ('other-verification-dev', 'other-verification-dev') RETURNING id",
      );
      if (!otherDeveloper) throw new Error('Expected another developer');
      await e2e.query(
        'UPDATE projects.qa_checklist_items SET progress_by=$1 WHERE id=$2',
        [otherDeveloper.id, source.item_id],
      );
      await agent
        .patch(
          `/api/v1/delivery-projects/${projectId}/qa-runs/${snapshot.run_id}/items/${snapshot.id}`,
        )
        .send({ status: 'passed', expectedRowVersion: snapshot.row_version })
        .expect(200);
      expect(
        await e2e.query(
          'SELECT status FROM projects.qa_run_items WHERE id=$1',
          [snapshot.id],
        ),
      ).toEqual([{ status: 'passed' }]);
      await e2e.query(
        "UPDATE hierarchy.delivery_project_members SET status='removed' WHERE delivery_project_id=$1 AND user_id=$2",
        [projectId, userId],
      );
      await agent.get(todos).expect(404);
      await e2e.query(
        "UPDATE identity.app_users SET app_role='qa' WHERE id=$1",
        [userId],
      );
      await agent.get(requirements).expect(404);
      await e2e.query(
        "UPDATE identity.app_users SET app_role='lead' WHERE id=$1",
        [userId],
      );
      await agent.get(requirements).expect(200);
      await agent.get(todos).expect(200);
    } finally {
      await e2e.query(
        "UPDATE identity.app_users SET app_role='admin', special_access='{}' WHERE id=$1",
        [userId],
      );
    }
  });

  it('QA history and semantic coverage', async () => {
    conforms(
      'GET /api/v1/delivery-projects/{deliveryProjectId}/qa-history',
      (
        await agent
          .get(`/api/v1/delivery-projects/${projectId}/qa-history`)
          .expect(expectStatus(200))
      ).body,
    );

    const coverage = conforms(
      'GET /api/v1/delivery-projects/{deliveryProjectId}/semantic-coverage',
      (
        await agent
          .get(`/api/v1/delivery-projects/${projectId}/semantic-coverage`)
          .expect(expectStatus(200))
      ).body,
    );
    expect(coverage.summary.stories).toBe(1);
    expect(coverage.features[0]?.stories[0]?.status).toBe('untested');
  });

  it('the import preview reads a CSV file without storing it', async () => {
    const preview = conforms(
      'POST /api/v1/delivery-projects/{deliveryProjectId}/qa-import-preview',
      (
        await agent
          .post(`/api/v1/delivery-projects/${projectId}/qa-import-preview`)
          .attach(
            'file',
            Buffer.from(
              'Feature,Story,Criteria\nPayments,Pay by card,Then the order is saved\n',
            ),
            'stories.csv',
          )
          .expect(expectStatus(201))
      ).body,
    );
    expect(preview.sheets[0]?.headers).toEqual([
      'Feature',
      'Story',
      'Criteria',
    ]);
  });

  it('imports stories into new and existing Features and skips repeats', async () => {
    const path = `/api/v1/delivery-projects/${projectId}/requirements/import`;
    const send = async (rows: object[]) =>
      conforms(
        'POST /api/v1/delivery-projects/{deliveryProjectId}/requirements/import',
        (await agent.post(path).send({ rows }).expect(expectStatus(201))).body,
      );
    const stories = () =>
      e2e.query(
        `SELECT feature.name, item.title, item."position", item.priority,
                item.due_date::text AS due, item.acceptance_criteria AS criteria
           FROM projects.qa_checklist_items AS item
           JOIN projects.qa_checklists AS feature ON feature.id = item.checklist_id
          WHERE feature.delivery_project_id = $1
          ORDER BY feature.created_at, item."position"`,
        [projectId],
      );
    const rows = [
      { feature: ' payments ', title: 'PAY BY CARD', priority: 'low' },
      {
        feature: 'Payments',
        title: 'Pay by bank transfer',
        priority: 'urgent',
        dueDate: '2027-01-31',
      },
      {
        feature: 'Refunds',
        title: 'Ask for a refund',
        acceptanceCriteria: 'The money is returned',
      },
    ];
    expect(await send(rows)).toEqual({ added: 2, skipped: 1, newFeatures: 1 });
    const imported = await stories();
    expect(imported).toEqual([
      expect.objectContaining({
        name: 'Payments',
        title: 'Pay by card',
        priority: null,
      }),
      {
        name: 'Payments',
        title: 'Pay by bank transfer',
        position: 1,
        priority: 'urgent',
        due: '2027-01-31',
        criteria: null,
      },
      {
        name: 'Refunds',
        title: 'Ask for a refund',
        position: 0,
        priority: null,
        due: null,
        criteria: 'The money is returned',
      },
    ]);
    expect(await send(rows)).toEqual({ added: 0, skipped: 3, newFeatures: 0 });

    const tooMany = await agent
      .post(path)
      .send({
        rows: [
          { feature: 'Reports', title: 'Read a report' },
          ...Array.from({ length: 199 }, (_, index) => ({
            feature: 'Payments',
            title: `Story ${String(index)}`,
          })),
        ],
      })
      .expect(409);
    expect(tooMany.body).toMatchObject({ code: 'STORY_IMPORT_LIMIT' });
    expect(await stories()).toEqual(imported);
  });

  it('keeps an image with its story until the image or the story is deleted', async () => {
    const [story] = await e2e.query<{ id: string; checklist_id: string }>(
      `SELECT item.id, item.checklist_id
         FROM projects.qa_checklist_items AS item
         JOIN projects.qa_checklists AS feature ON feature.id = item.checklist_id
        WHERE feature.delivery_project_id = $1 AND item.title = 'Ask for a refund'`,
      [projectId],
    );
    if (!story) throw new Error('the imported story is missing');
    const item = `/api/v1/requirements/${story.checklist_id}/items/${story.id}`;
    const picture = pngBytes(40, 30);
    const upload = async () =>
      conforms(
        'POST /api/v1/requirements/{id}/items/{itemId}/images',
        (
          await agent
            .post(`${item}/images`)
            .attach('file', picture, 'mockup.png')
            .expect(expectStatus(201))
        ).body,
      );
    const list = async () =>
      conforms(
        'GET /api/v1/requirements/{id}/items/{itemId}/images',
        (await agent.get(`${item}/images`).expect(expectStatus(200))).body,
      ).items;
    const stored = () =>
      e2e.query('SELECT storage_path FROM projects.qa_attachment_objects');

    const first = await upload();
    const second = await upload();
    expect(first).toMatchObject({ width: 40, height: 30 });
    expect((await list()).map(({ id }) => id)).toEqual([first.id, second.id]);
    const { pathname, search } = new URL(first.url);
    const file = await agent
      .get(`${pathname}${search}`)
      .expect(expectStatus(200));
    expect(file.body).toEqual(picture);

    const board = await agent.get(
      `/api/v1/delivery-projects/${projectId}/board`,
    );
    expect((board.body as ProjectBoard).cards).toContainEqual(
      expect.objectContaining({ id: story.id, imageCount: 2 }),
    );

    await agent
      .post(`${item}/images`)
      .attach('file', Buffer.from('not a picture'), 'mockup.png')
      .expect(expectStatus(415));
    await agent.delete(`${item}/images/${first.id}`).expect(expectStatus(204));
    expect(await stored()).toHaveLength(1);

    const say = async (text: string) => {
      const post = agent.post(`${item}/comments`).field('body', text);
      return conforms(
        'POST /api/v1/requirements/{id}/items/{itemId}/comments',
        (
          await post
            .attach('images', picture, 'a.png')
            .attach('images', picture, 'b.png')
            .expect(expectStatus(201))
        ).body,
      );
    };
    const asked = await say('Which amount is returned?');
    expect(asked.images).toHaveLength(2);
    await say('The full amount.');
    const thread = conforms(
      'GET /api/v1/requirements/{id}/items/{itemId}/comments',
      (await agent.get(`${item}/comments`).expect(expectStatus(200))).body,
    );
    expect(
      thread.items.map(({ body, canDelete }) => [body, canDelete]),
    ).toEqual([
      ['Which amount is returned?', true],
      ['The full amount.', true],
    ]);
    await agent
      .post(`${item}/comments`)
      .send({ body: '  ' })
      .expect(expectStatus(400));
    expect((await list()).map(({ id }) => id)).toEqual([second.id]);
    await agent
      .delete(`${item}/comments/${asked.id}`)
      .expect(expectStatus(204));
    expect(await stored()).toHaveLength(3);

    await agent.delete(item).expect(expectStatus(409));
    expect(await stored()).toHaveLength(3);
    await e2e.query(
      `UPDATE projects.qa_verification_runs SET status = 'signed_off'
        WHERE delivery_project_id = $1`,
      [projectId],
    );
    await agent.delete(item).expect(expectStatus(204));
    expect(await stored()).toHaveLength(0);
  });

  it('special access: an admin grants QA release', async () => {
    const [target] = await e2e.query<{ id: string }>(
      "INSERT INTO identity.app_users (login, github_user_id) VALUES ('qa-release-dev', 'qa-release-dev') RETURNING id",
    );
    if (!target) throw new Error('user was not created');
    const granted = conforms(
      'PATCH /api/v1/admin/users/{id}/special-access',
      (
        await agent
          .patch(`/api/v1/admin/users/${target.id}/special-access`)
          .send({ access: ['qa_release'] })
          .expect(expectStatus(200))
      ).body,
    );
    expect(granted.specialAccess).toEqual(['qa_release']);
  });

  it('exercises every route it declares a contract for', () => {
    expect([...exercised].sort()).toEqual(
      Object.keys(QA_TRACKER_CONTRACTS).sort(),
    );
  });
});
