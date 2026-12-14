import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { useExportViewModel } from '../../../../../src/features/checklists/studio/view-models/use-qa-export-view-model';
import {
  ExportMenu,
  ExportStatus,
} from '../../../../../src/features/checklists/studio/views/export-menu';
import { downloadBlob } from '../../../../../src/shared/browser/download-blob';
import { frozenReport } from '../qa-report-fixtures';

jest.mock('../../../../../src/shared/browser/download-blob', () => ({
  downloadBlob: jest.fn(),
}));

const repo = {
  report: jest.fn<Promise<unknown>, [string, string]>(),
  reportMarkdown: jest.fn<Promise<string>, [string, string]>(),
  reportExcel: jest.fn<Promise<Blob>, [string, string]>(),
};
const download = downloadBlob as jest.MockedFunction<typeof downloadBlob>;

let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  jest.clearAllMocks();
});

async function render(node: React.ReactNode): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(node);
  });
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
  return container;
}

function click(element: Element | null | undefined) {
  if (!element) throw new Error('element not found');
  act(() => (element as HTMLElement).click());
}

async function settle() {
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

function ExportHarness() {
  const vm = useExportViewModel({
    pdfHref: '/projects/project-1/qa/report/run-1?print=1',
    fetchMarkdown: () => repo.reportMarkdown('project-1', 'run-1'),
    fetchJson: async () => ({
      filename: 'run.json',
      report: await repo.report('project-1', 'run-1'),
    }),
    fetchExcel: async () => {
      await repo.report('project-1', 'run-1');
      return {
        filename: 'QA-Report-orders-api-feat-checkout-a1b2c3d.xlsx',
        workbook: await repo.reportExcel('project-1', 'run-1'),
      };
    },
  });
  return (
    <>
      <ExportMenu vm={vm} />
      <ExportStatus vm={vm} />
    </>
  );
}

function NoExcelHarness() {
  const vm = useExportViewModel({
    pdfHref: '/report?print=1',
    fetchMarkdown: () => repo.reportMarkdown('project-1', 'run-1'),
    fetchJson: async () => ({
      filename: 'run.json',
      report: await repo.report('project-1', 'run-1'),
    }),
  });
  return (
    <>
      <ExportMenu vm={vm} />
      <ExportStatus vm={vm} />
    </>
  );
}

function trigger(container: HTMLElement): HTMLButtonElement {
  return container.querySelector(
    'button[aria-haspopup="menu"]',
  ) as HTMLButtonElement;
}

function menuItem(
  container: HTMLElement,
  name: string,
): HTMLElement | undefined {
  return [...container.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
    (node) => node.textContent?.includes(name),
  );
}

describe('ExportMenu', () => {
  const writeText = jest.fn();

  beforeEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    writeText.mockReset().mockResolvedValue(undefined);
  });

  it('is a menu button that opens, focuses the first item, and closes on Escape', async () => {
    const container = await render(<ExportHarness />);
    const button = trigger(container);
    expect(button.textContent).toContain('Export report');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('[role="menu"]')).toBeNull();

    click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    const menu = container.querySelector('[role="menu"]') as HTMLElement;
    expect(button.getAttribute('aria-controls')).toBe(menu.id);
    const items = [...menu.querySelectorAll('[role="menuitem"]')].map(
      (node) => node.textContent,
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toContain('Download PDF');
    expect(items[1]).toContain('Download Excel');
    expect(document.activeElement).toBe(menuItem(container, 'Download PDF'));

    act(() => {
      menu.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
      );
    });
    expect(document.activeElement).toBe(menuItem(container, 'Download Excel'));
    act(() => {
      menu.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }),
      );
      menu.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }),
      );
    });
    expect(document.activeElement).toBe(menuItem(container, 'Download Excel'));

    act(() => {
      menu.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    });
    expect(container.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('closes on a press outside', async () => {
    const container = await render(<ExportHarness />);
    click(trigger(container));
    act(() => {
      document.body.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true }),
      );
    });
    expect(container.querySelector('[role="menu"]')).toBeNull();
  });

  it('Download PDF opens the print page with ?print=1 in a new tab', async () => {
    const container = await render(<ExportHarness />);
    click(trigger(container));
    const link = menuItem(container, 'Download PDF') as HTMLAnchorElement;
    expect(link.tagName).toBe('A');
    expect(link.getAttribute('href')).toBe(
      '/projects/project-1/qa/report/run-1?print=1',
    );
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    expect(repo.report).not.toHaveBeenCalled();
  });

  it("Download Excel saves the server's workbook under the report's name", async () => {
    const workbook = new Blob(['xlsx']);
    repo.report.mockResolvedValue(frozenReport());
    repo.reportExcel.mockResolvedValue(workbook);
    const container = await render(<ExportHarness />);
    click(trigger(container));
    click(menuItem(container, 'Download Excel'));
    await settle();
    expect(repo.reportExcel).toHaveBeenCalledWith('project-1', 'run-1');
    expect(download).toHaveBeenCalledWith(
      'QA-Report-orders-api-feat-checkout-a1b2c3d.xlsx',
      workbook,
    );
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('says so when the Excel report cannot be downloaded', async () => {
    repo.report.mockResolvedValue(frozenReport());
    repo.reportExcel.mockRejectedValue(new Error('network'));
    const container = await render(<ExportHarness />);
    click(trigger(container));
    click(menuItem(container, 'Download Excel'));
    await settle();
    expect(download).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'The Excel report could not be downloaded',
    );
  });

  it('offers Copy PR Markdown and Download JSON only where there is no Excel export', async () => {
    const container = await render(<NoExcelHarness />);
    click(trigger(container));
    const items = [...container.querySelectorAll('[role="menuitem"]')].map(
      (node) => node.textContent,
    );
    expect(items).toHaveLength(3);
    expect(items[1]).toContain('Copy PR Markdown');
    expect(items[2]).toContain('Download JSON');
    expect(menuItem(container, 'Download Excel')).toBeUndefined();
  });

  it('Copy PR Markdown fetches the Markdown, copies it and shows Copied', async () => {
    repo.reportMarkdown.mockResolvedValue('# QA Report — orders-api');
    const container = await render(<NoExcelHarness />);
    click(trigger(container));
    click(menuItem(container, 'Copy PR Markdown'));
    await settle();
    expect(repo.reportMarkdown).toHaveBeenCalledWith('project-1', 'run-1');
    expect(repo.report).not.toHaveBeenCalled();
    expect(writeText).toHaveBeenCalledWith('# QA Report — orders-api');
    expect(trigger(container).textContent).toContain('Copied');
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      'PR Markdown copied to the clipboard.',
    );
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('shows a clear message when the clipboard refuses', async () => {
    repo.reportMarkdown.mockResolvedValue('# QA Report');
    writeText.mockRejectedValue(new Error('NotAllowedError'));
    const container = await render(<NoExcelHarness />);
    click(trigger(container));
    click(menuItem(container, 'Copy PR Markdown'));
    await settle();
    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain(
      'blocked clipboard access, so nothing was copied',
    );
    expect(trigger(container).textContent).toContain('Export report');
    click(
      [...container.querySelectorAll('button')].find(
        (node) => node.textContent === 'Dismiss',
      ),
    );
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('Download JSON saves the report via downloadBlob', async () => {
    repo.report.mockResolvedValue(frozenReport());
    const container = await render(<NoExcelHarness />);
    click(trigger(container));
    click(menuItem(container, 'Download JSON'));
    await settle();
    expect(repo.report).toHaveBeenCalledWith('project-1', 'run-1');
    expect(repo.reportMarkdown).not.toHaveBeenCalled();
    expect(download).toHaveBeenCalledWith('run.json', expect.any(Blob));
  });
});
