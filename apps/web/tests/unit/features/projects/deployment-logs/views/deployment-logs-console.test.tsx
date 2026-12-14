import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { DeploymentLogsConsole } from '../../../../../../src/features/projects/deployment-logs';
import { timeZoneAbbreviation } from '../../../../../../src/features/projects/deployment-logs/model/log-format';
import { getDeploymentTargetLogs } from '../../../../../../src/features/projects/deployment-logs/data/deployment-logs-api';
import { FakeEventSource, line, page } from '../log-fixtures';

jest.mock(
  '../../../../../../src/features/projects/deployment-logs/data/deployment-logs-api',
  () => {
    const actual = jest.requireActual<
      typeof import('../../../../../../src/features/projects/deployment-logs/data/deployment-logs-api')
    >(
      '../../../../../../src/features/projects/deployment-logs/data/deployment-logs-api',
    );
    return {
      ...actual,
      getDeploymentTargetLogs: jest.fn(actual.getDeploymentTargetLogs),
    };
  },
);

const readLogs = jest.mocked(getDeploymentTargetLogs);

describe('DeploymentLogsConsole', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    FakeEventSource.install();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function render(
    deployWindow: { startTime: string; endTime: string | null } | null,
  ) {
    act(() => {
      root.render(
        <DeploymentLogsConsole
          deployWindow={deployWindow}
          projectId="proj-1"
          providerLabel="Render"
          targetId="target-api"
          targetName="alphaci-api"
        />,
      );
    });
  }

  function select(label: string) {
    return container.querySelector<HTMLSelectElement>(
      `select[aria-label="${label}"]`,
    );
  }

  function change(element: HTMLSelectElement | null, value: string) {
    if (!element) throw new Error('no such control');
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLSelectElement.prototype,
        'value',
      )?.set;
      setter?.call(element, value);
      element.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  it("renders the lines, scoped to this deploy, with only the provider's filters", () => {
    render({ startTime: '2026-09-24T09:59:00.000Z', endTime: null });

    const stream = FakeEventSource.latest();
    expect(stream.params.get('startTime')).toBe('2026-09-24T09:59:00.000Z');
    expect(select('Time range')?.value).toBe('deploy');

    act(() =>
      stream.emit({
        kind: 'snapshot',
        ...page([line('a', 1), line('b', 2, { level: 'error' })], {
          filters: ['type', 'level'],
        }),
      }),
    );

    expect(container.querySelectorAll('.deploy-logs__line')).toHaveLength(2);
    expect(select('Log type')).not.toBeNull();
    expect(container.textContent).toContain('Errors only (1)');
    expect(container.querySelector('input[type="search"]')).toBeNull();
    expect(container.textContent).toMatch(/Times in \S+/);
  });

  it("has no paid add-on pointers, and names the viewer's own timezone", () => {
    const window = { startTime: '2026-01-15T09:59:00.000Z', endTime: null };
    render(window);
    const text = container.textContent ?? '';
    expect(text).not.toMatch(/log stream integration/i);
    expect(text).not.toMatch(/CLI|MCP/);
    expect(text).toContain(
      `Times in ${timeZoneAbbreviation(new Date(window.startTime))}`,
    );
  });

  it('starts on the last hour with no deploy, and reopens on a type or range change', () => {
    render(null);
    expect(select('Time range')?.value).toBe('1h');
    expect(
      Array.from(select('Time range')?.options ?? []).some(
        (o) => o.value === 'deploy',
      ),
    ).toBe(false);
    const first = FakeEventSource.latest();
    act(() =>
      first.emit({ kind: 'snapshot', ...page([], { filters: ['type'] }) }),
    );

    change(select('Log type'), 'build');
    const typed = FakeEventSource.latest();
    expect(first.readyState).toBe(FakeEventSource.CLOSED);
    expect(typed.params.get('type')).toBe('build');

    change(select('Time range'), '15m');
    const ranged = FakeEventSource.latest();
    expect(ranged).not.toBe(typed);
    expect(ranged.params.get('type')).toBe('build');
  });

  describe('provider rate limiting', () => {
    const LIVE = { startTime: '2026-09-24T09:59:00.000Z', endTime: null };

    afterEach(() => {
      jest.useRealTimers();
    });

    function notice(): HTMLElement | null {
      return (
        [
          ...container.querySelectorAll<HTMLElement>('.deploy-logs__notice'),
        ].find((el) => el.textContent?.includes('limiting log reads')) ?? null
      );
    }

    function retryButton(): HTMLButtonElement | undefined {
      return [...container.querySelectorAll('button')].find(
        (b) => b.textContent === 'Retry',
      );
    }

    it('keeps the lines, counts down quietly, and clears on the next append', () => {
      jest.useFakeTimers();
      render(LIVE);
      const stream = FakeEventSource.latest();
      act(() =>
        stream.emit({
          kind: 'snapshot',
          ...page([line('a', 1), line('b', 2)]),
        }),
      );
      act(() =>
        stream.emit({
          kind: 'status',
          source: 'live',
          rateLimited: true,
          retryAfterMs: 30_000,
        }),
      );

      expect(notice()?.textContent).toBe(
        'Render is limiting log reads · retrying in 30s',
      );
      expect(notice()?.classList.contains('deploy-logs__notice--danger')).toBe(
        false,
      );
      expect(container.textContent).not.toContain('unavailable');
      expect(container.querySelectorAll('.deploy-logs__line')).toHaveLength(2);

      act(() => {
        jest.advanceTimersByTime(12_000);
      });
      expect(notice()?.textContent).toContain('retrying in 18s');

      act(() =>
        stream.emit({ kind: 'append', source: 'live', logs: [line('c', 3)] }),
      );
      expect(notice()).toBeNull();
      expect(container.querySelectorAll('.deploy-logs__line')).toHaveLength(3);
    });

    it('offers a Retry once the cooldown ends on a fixed range, and reloads it', async () => {
      jest.useFakeTimers();
      try {
        readLogs.mockResolvedValue({
          ...page([]),
          source: 'unavailable',
          reason: 'Render rate limit exceeded; retry in 2s',
          rateLimited: true,
          retryAfterMs: 2_000,
        });
        render({
          startTime: '2026-09-24T09:59:00.000Z',
          endTime: '2026-09-24T10:05:00.000Z',
        });
        await act(async () => {
          await Promise.resolve();
        });
        const text = () => notice()?.textContent?.trim() ?? '';
        expect(text()).toBe('Render is limiting log reads · try again in 2s');
        expect(retryButton()).toBeUndefined();

        act(() => {
          jest.advanceTimersByTime(2_000);
        });
        expect(text()).toContain('you can try again now');
        const calls = readLogs.mock.calls.length;
        await act(async () => {
          retryButton()?.click();
          await Promise.resolve();
        });
        expect(readLogs.mock.calls.length).toBe(calls + 1);
      } finally {
        readLogs.mockReset();
        readLogs.mockImplementation(
          jest.requireActual<
            typeof import('../../../../../../src/features/projects/deployment-logs/data/deployment-logs-api')
          >(
            '../../../../../../src/features/projects/deployment-logs/data/deployment-logs-api',
          ).getDeploymentTargetLogs,
        );
        jest.useRealTimers();
      }
    });

    it('still shows other provider failures as unavailable', () => {
      render(LIVE);
      act(() =>
        FakeEventSource.latest().emit({
          source: 'unavailable',
          reason: 'Render returned 503',
          logs: [],
        }),
      );
      expect(container.textContent).toContain('Render logs are unavailable.');
      expect(container.textContent).toContain('Render returned 503');
    });
  });
});
