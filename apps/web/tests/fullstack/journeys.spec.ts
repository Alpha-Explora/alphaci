import { expect, test as base, type Page } from '@playwright/test';

import { expectVisibleText } from '../e2e/support';
import { setQuickLoginRole } from './stack';

const QUICK_LOGIN_ACCOUNT = {
  login: 'alphaci-local-dev',
  name: 'AlphaCI Local Development User',
  email: 'alphaci-local-dev@example.invalid',
} as const;

interface ExpectedResponse {
  readonly status: number;
  readonly method: string;
  readonly path: string;
}

function isLoopback(url: URL): boolean {
  return ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
}

const test = base.extend<{
  expectedResponses: readonly ExpectedResponse[];
  browserProblems: void;
}>({
  expectedResponses: [[], { option: true }],
  browserProblems: [
    async ({ context, page, baseURL, expectedResponses }, use) => {
      const origin = baseURL!;
      const problems: string[] = [];
      await context.route(
        (url) => !isLoopback(url),
        (route) => {
          problems.push(
            `left the runner: ${route.request().method()} ${route.request().url()}`,
          );
          return route.abort('blockedbyclient');
        },
      );
      const isExpected = (status: number, url: string, method?: string) =>
        expectedResponses.some(
          (response) =>
            response.status === status &&
            url === `${origin}${response.path}` &&
            (method === undefined || response.method === method),
        );
      page.on('pageerror', (error) =>
        problems.push(`page error: ${error.message}`),
      );
      page.on('console', (message) => {
        if (message.type() !== 'error') return;
        const resourceStatus =
          /^Failed to load resource: .* status of (\d+)/.exec(message.text());
        if (
          resourceStatus &&
          isExpected(Number(resourceStatus[1]), message.location().url)
        )
          return;
        problems.push(`console error: ${message.text()}`);
      });
      page.on('requestfailed', (request) => {
        const failure = request.failure()?.errorText ?? 'unknown';
        if (request.url().startsWith(origin) && failure !== 'net::ERR_ABORTED')
          problems.push(
            `request failed: ${request.method()} ${request.url()} (${failure})`,
          );
      });
      page.on('response', (response) => {
        const method = response.request().method();
        if (!response.url().startsWith(origin) || response.status() < 400)
          return;
        if (isExpected(response.status(), response.url(), method)) return;
        problems.push(`HTTP ${response.status()}: ${method} ${response.url()}`);
      });

      await use();

      await page
        .waitForLoadState('networkidle', { timeout: 5_000 })
        .catch(() => undefined);
      expect(problems, 'browser problems').toEqual([]);
    },
    { auto: true },
  ],
});

test.describe('workspace projects', () => {
  test.use({
    expectedResponses: [
      { status: 401, method: 'GET', path: '/api/v1/auth/me' },
    ],
  });

  test('creates a Project, and its first Feature before a repository is added', async ({
    page,
  }) => {
    await quickLogin(page);
    setQuickLoginRole('lead');
    try {
      const response = await page.request.post('/api/v1/groups', {
        data: { name: 'Full-stack Project team' },
      });
      expect(response.status()).toBe(201);
      const team = (await response.json()) as { id: string };
      const projectsPath = `/groups/${team.id}/systems`;

      await page.goto(projectsPath);
      await expectVisibleText(page, 'No projects yet');
      await page
        .getByRole('link', { name: 'Create project', exact: true })
        .first()
        .click();
      const dialog = page.getByRole('dialog', { name: 'New Project' });
      await dialog
        .getByRole('textbox', { name: 'Name', exact: true })
        .fill('Checkout');
      await dialog
        .getByRole('button', { name: 'Create Project', exact: true })
        .click();
      await expect(dialog).toBeHidden();

      await page.goto(projectsPath);
      const project = page.getByRole('link', { name: /Checkout/ });
      await expect(project).toContainText('0 repositories');
      await project.click();
      await expect(
        page.getByRole('heading', { name: 'Checkout', exact: true }),
      ).toBeVisible();
      const storiesHeading = page.getByRole('heading', {
        name: 'Features and stories',
      });
      await expect(storiesHeading).toBeVisible();
      await page.getByRole('button', { name: 'New Feature' }).click();
      const feature = page.getByRole('dialog', { name: 'New Feature' });
      await feature.getByLabel('Name', { exact: true }).fill('Saved cards');
      await feature
        .getByRole('textbox', { name: 'User story 1' })
        .fill('Save a card');
      await feature.getByLabel('Priority of user story 1').selectOption('high');
      await feature
        .getByRole('button', { name: 'More for user story 1' })
        .click();
      await feature
        .getByLabel('Assigned to')
        .selectOption({ label: QUICK_LOGIN_ACCOUNT.name });
      await feature.getByLabel('Due date').fill('2030-01-08');
      await feature.getByRole('button', { name: 'Create feature' }).click();
      await expect(feature).toBeHidden();

      await page.reload();
      const card = page
        .getByRole('region', { name: 'To do', exact: true })
        .getByRole('listitem')
        .filter({ hasText: 'Save a card' });
      await expect(card).toContainText('High');
      await card.click();
      const story = page.getByRole('dialog', { name: 'Save a card' });
      await expect(story).toContainText(QUICK_LOGIN_ACCOUNT.name);
      await expect(story).toContainText('Jan 8, 2030');
      await page.waitForLoadState('networkidle');

      setQuickLoginRole('member');
      await page.reload();
      await expect(
        page.getByRole('heading', { name: 'Checkout', exact: true }),
      ).toBeVisible();
      await expect(storiesHeading).toHaveCount(0);
    } finally {
      setQuickLoginRole('member');
    }
  });
});

async function quickLogin(page: Page): Promise<void> {
  await page.goto('/login');
  const status = await page.evaluate(async () => {
    const response = await fetch('/api/v1/auth/dev/quick-login', {
      method: 'POST',
      credentials: 'include',
    });
    return response.status;
  });
  expect(status, 'POST /api/v1/auth/dev/quick-login').toBe(201);
}

test.describe('sign-in', () => {
  test.use({
    expectedResponses: [
      { status: 401, method: 'GET', path: '/api/v1/auth/me' },
    ],
  });

  test('dev quick login signs in and lands on Home', async ({
    page,
    baseURL,
  }) => {
    const session = page.waitForResponse(
      (response) => response.url() === `${baseURL}/api/v1/auth/me`,
    );
    await page.goto('/login');
    expect((await session).status(), 'GET /api/v1/auth/me before sign-in').toBe(
      401,
    );
    await expectVisibleText(page, 'Continue with GitHub');
    await expect(
      page.getByRole('button', { name: /quick login/i }),
    ).toHaveCount(0);

    await quickLogin(page);

    await page.goto('/login');
    await page.waitForURL('**/home', { timeout: 15_000 });
    await expectVisibleText(
      page,
      `Welcome to AlphaCI, ${QUICK_LOGIN_ACCOUNT.name}`,
    );
  });

  test('settings show the signed-in account', async ({ page }) => {
    await quickLogin(page);
    await page.goto('/settings');
    await expectVisibleText(page, `@${QUICK_LOGIN_ACCOUNT.login}`);
    await expectVisibleText(page, QUICK_LOGIN_ACCOUNT.email);

    const heading = (name: string) =>
      page.getByRole('heading', { name, exact: true });
    const saveName = async (name: string) => {
      await page.getByRole('button', { name: 'Edit name' }).click();
      await page.getByLabel('Name', { exact: true }).fill(name);
      await page.getByRole('button', { name: 'Save', exact: true }).click();
    };
    await saveName('Lloyd Lim');
    await expect(heading('Lloyd Lim')).toBeVisible();
    const again = await page.request.post('/api/v1/auth/dev/quick-login');
    expect(again.status()).toBe(201);
    await page.goto('/settings');
    await expect(heading('Lloyd Lim')).toBeVisible();
    await saveName('');
    await expect(heading(QUICK_LOGIN_ACCOUNT.name)).toBeVisible();
  });

  test('a signed-out admin visit preserves its destination at sign-in', async ({
    page,
  }) => {
    await page.goto('/admin/feedback');
    await expect
      .poll(() => {
        const url = new URL(page.url());
        return [url.pathname, url.searchParams.get('next')];
      })
      .toEqual(['/login', '/admin/feedback']);
    await expectVisibleText(page, 'Continue with GitHub');
  });
});
