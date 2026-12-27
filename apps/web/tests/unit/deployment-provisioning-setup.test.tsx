import { act } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

import { DeploymentProvisioningSetup } from '../../src/features/workflows/studio/views/deployment-provisioning-setup';
import { useProviderConnections } from '../../src/features/workflows/studio/view-models/use-provider-connections';
import type { DeploymentProvisioningRequest } from '../../src/shared/api/contracts';

jest.mock(
  '../../src/features/workflows/studio/view-models/use-provider-connections',
  () => ({
    useProviderConnections: jest.fn(),
  }),
);

const mockedUseProviderConnections =
  useProviderConnections as jest.MockedFunction<typeof useProviderConnections>;

function render(ui: ReactNode) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  act(() => {
    root.render(ui);
  });

  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

function changeValue(
  element: HTMLInputElement | HTMLSelectElement,
  value: string,
) {
  act(() => {
    const descriptor = Object.getOwnPropertyDescriptor(
      element instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype,
      'value',
    );
    descriptor?.set?.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('DeploymentProvisioningSetup', () => {
  beforeEach(() => {
    mockedUseProviderConnections.mockReturnValue({
      connections: [],
      loadConnections: jest.fn(),
      loading: false,
      revokeConnection: jest.fn(),
      saveConnection: jest.fn(),
      saving: false,
    });
  });

  it('shows a Render backend card with only the fields that take effect', () => {
    const onChange = jest.fn();
    const value: DeploymentProvisioningRequest = {
      enabled: true,
      targets: [
        {
          slot: 'backend',
          provider: 'render',
          ownershipMode: 'flowci_managed',
          projectName: 'orders-api-test',
          branchName: 'test',
          rootDirectory: '.',
          buildCommand: 'npm ci && npm run build',
          startCommand: 'npm run start:prod',
          env: [
            {
              lane: 'preview' as const,
              vars: [{ key: 'DATABASE_URL', value: '' }],
            },
          ],
        },
      ],
    };

    const rendered = render(
      <DeploymentProvisioningSetup
        repoShape="single-app"
        selectedProjectKind="backend"
        value={value}
        onChange={onChange}
      />,
    );

    expect(
      rendered.container.querySelector(
        "input[aria-label='Provision deployment target']",
      ),
    ).toBeNull();
    expect(rendered.container.textContent).toContain('Render backend');
    expect(rendered.container.textContent).toContain(
      "Your organization's account · free web service",
    );
    expect(
      rendered.container.querySelector<HTMLInputElement>(
        "input[aria-label='Provider project name']",
      ),
    ).toHaveValue('orders-api-test');
    expect(rendered.container.textContent).toContain('Render service name');
    expect(
      rendered.container.querySelector<HTMLInputElement>(
        "input[aria-label='Render region']",
      ),
    ).toHaveValue('singapore');
    expect(rendered.container.textContent).toContain('free web service');
    for (const hidden of [
      'Render runtime',
      'Render deployment method',
      'Provider build command',
      'Provider start command',
      'Provider root directory',
      'Provider',
    ]) {
      expect(
        rendered.container.querySelector(`[aria-label='${hidden}']`),
      ).toBeNull();
    }
    expect(rendered.container.textContent).not.toContain(
      'npm ci && npm run build',
    );
    expect(
      rendered.container.querySelector<HTMLInputElement>(
        "input[aria-label='uat value 1']",
      ),
    ).toHaveAttribute('type', 'password');
    expect(rendered.container.textContent).toContain(
      'AlphaCI never stores the values.',
    );

    rendered.unmount();
  });

  it("updates the region and where the target's variables go", () => {
    const onChange = jest.fn();
    const value: DeploymentProvisioningRequest = {
      enabled: true,
      targets: [
        {
          slot: 'backend',
          provider: 'render',
          ownershipMode: 'flowci_managed',
          projectName: 'orders-api',
          branchName: 'uat',
          env: [{ lane: 'preview' as const, vars: [] }],
        },
      ],
    };

    const rendered = render(
      <DeploymentProvisioningSetup
        repoShape="single-app"
        selectedProjectKind="backend"
        value={value}
        onChange={onChange}
      />,
    );

    changeValue(
      rendered.container.querySelector<HTMLInputElement>(
        "input[aria-label='Render region']",
      )!,
      'frankfurt',
    );
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        targets: [expect.objectContaining({ renderRegion: 'frankfurt' })],
      }),
    );

    changeValue(
      rendered.container.querySelector<HTMLInputElement>(
        "input[aria-label='Production value 1']",
      )!,
      'secret',
    );
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        targets: [
          expect.objectContaining({
            env: [
              { lane: 'preview', vars: [{ key: '', value: '' }] },
              { lane: 'production', vars: [{ key: '', value: 'secret' }] },
            ],
          }),
        ],
      }),
    );

    rendered.unmount();
  });

  it('keeps backend and frontend targets editable in multi-repo setup', () => {
    const onChange = jest.fn();
    const value: DeploymentProvisioningRequest = {
      enabled: true,
      targets: [
        {
          slot: 'backend',
          provider: 'render',
          ownershipMode: 'flowci_managed',
          projectName: 'demo-backend-test',
          branchName: 'test',
          rootDirectory: '.',
          buildCommand: 'npm ci && npm run build',
          startCommand: 'npm run start:prod',
          env: [{ lane: 'preview' as const, vars: [] }],
        },
        {
          slot: 'frontend',
          provider: 'vercel',
          ownershipMode: 'flowci_managed',
          projectName: 'demo-frontend-test',
          branchName: 'test',
          rootDirectory: '.',
          buildCommand: 'npm run build',
          env: [
            {
              lane: 'preview' as const,
              vars: [{ key: 'NEXT_PUBLIC_API_URL', value: '' }],
            },
          ],
        },
      ],
    };

    const rendered = render(
      <DeploymentProvisioningSetup
        repoShape="multi"
        value={value}
        onChange={onChange}
      />,
    );

    expect(rendered.container.textContent).toContain('Render backend');
    expect(rendered.container.textContent).toContain('Vercel frontend');
    expect(rendered.container.textContent).toContain('Sent to Vercel once.');

    const frontendProjectName =
      rendered.container.querySelector<HTMLInputElement>(
        "input[aria-label='Provider project name 2']",
      );
    expect(frontendProjectName).not.toBeNull();
    changeValue(frontendProjectName!, 'custom-frontend-test');

    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        targets: [
          expect.objectContaining({ projectName: 'demo-backend-test' }),
          expect.objectContaining({ projectName: 'custom-frontend-test' }),
        ],
      }),
    );

    rendered.unmount();
  });

  it('selects saved provider connections for BYO Vercel setup', () => {
    const onChange = jest.fn();
    mockedUseProviderConnections.mockReturnValue({
      connections: [
        {
          id: 'connection-1',
          provider: 'vercel',
          label: 'Personal Vercel',
          tokenLastFour: 'abcd',
          status: 'active',
          metadata: {},
          createdAt: '2026-06-10T00:00:00.000Z',
          updatedAt: '2026-06-10T00:00:00.000Z',
          lastUsedAt: null,
        },
      ],
      loadConnections: jest.fn(),
      loading: false,
      revokeConnection: jest.fn(),
      saveConnection: jest.fn(),
      saving: false,
    });
    const value: DeploymentProvisioningRequest = {
      enabled: true,
      targets: [
        {
          slot: 'frontend',
          provider: 'vercel',
          ownershipMode: 'byo',
          projectName: 'orders-ui-test',
          branchName: 'test',
          rootDirectory: '.',
          buildCommand: 'npm run build',
          env: [{ lane: 'preview' as const, vars: [] }],
        },
      ],
    };

    const rendered = render(
      <DeploymentProvisioningSetup
        repoShape="single-app"
        selectedProjectKind="frontend"
        value={value}
        onChange={onChange}
      />,
    );

    expect(
      rendered.container.querySelector<HTMLSelectElement>(
        "select[aria-label='Provider connection']",
      ),
    ).toHaveValue('connection-1');
    expect(rendered.container.textContent).toContain('Personal Vercel - abcd');
    expect(
      rendered.container.querySelector(
        "input[placeholder='Vercel connection UUID']",
      ),
    ).toBeNull();
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        targets: [
          expect.objectContaining({
            providerConnectionId: 'connection-1',
          }),
        ],
      }),
    );

    rendered.unmount();
  });

  it('falls back to a Render backend target when none are provided', () => {
    const onChange = jest.fn();
    const rendered = render(
      <DeploymentProvisioningSetup
        repoShape="single-app"
        selectedProjectKind="backend"
        value={{ enabled: true, targets: [] }}
        onChange={onChange}
      />,
    );

    expect(rendered.container.textContent).toContain('Render backend');
    expect(
      rendered.container.querySelector<HTMLInputElement>(
        "input[aria-label='Render region']",
      ),
    ).toHaveValue('singapore');

    rendered.unmount();
  });

  it('falls back to a Vercel frontend target for frontend projects', () => {
    const onChange = jest.fn();
    const rendered = render(
      <DeploymentProvisioningSetup
        repoShape="single-app"
        selectedProjectKind="frontend"
        value={{ enabled: true, targets: [] }}
        onChange={onChange}
      />,
    );

    expect(rendered.container.textContent).toContain('Vercel frontend');
    expect(rendered.container.textContent).toContain('Vercel project name');
    expect(
      rendered.container.querySelector<HTMLInputElement>(
        "input[aria-label='Render region']",
      ),
    ).toBeNull();

    rendered.unmount();
  });
});
