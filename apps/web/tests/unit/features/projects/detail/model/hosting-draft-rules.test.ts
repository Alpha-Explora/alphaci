import type { ProvisionedProject } from '../../../../../../src/features/projects';
import {
  buildSettingsSummary,
  hostingForProject,
  hostingTargetPayload,
  newHostingDraft,
} from '../../../../../../src/features/projects/detail/model/env-panel-rules';

function project(overrides: Partial<ProvisionedProject>): ProvisionedProject {
  return {
    serviceName: 'orders',
    repoFullName: 'acme/orders',
    ...overrides,
  } as ProvisionedProject;
}

describe('which host a repository gets', () => {
  it('follows the stack and ignores what the name suggests', () => {
    expect(
      hostingForProject(
        project({ templateId: 'be-nestjs', serviceName: 'next-orders' }),
      ).provider,
    ).toBe('render');
    expect(
      hostingForProject(project({ templateId: 'fe-nextjs' })).provider,
    ).toBe('vercel');
    expect(
      hostingForProject(project({ projectTypeId: 'angular-app' })).provider,
    ).toBe('vercel');
  });

  it('falls back to the name when no stack is recorded', () => {
    expect(
      hostingForProject(project({ serviceName: 'shop-frontend' })).provider,
    ).toBe('vercel');
    expect(hostingForProject(project({})).provider).toBe('render');
  });
});

describe('the hosting form', () => {
  const base = {
    draft: newHostingDraft('orders'),
    ownershipMode: 'flowci_managed' as const,
    providerConnectionId: '',
    slot: 'backend' as const,
  };

  it('sends the Render fields only to Render', () => {
    const render = hostingTargetPayload({ ...base, provider: 'render' });
    expect(render).toEqual({
      action: 'create',
      slot: 'backend',
      ownershipMode: 'flowci_managed',
      provider: 'render',
      branchName: 'uat',
      projectName: 'orders-uat',
      rootDirectory: '.',
      buildCommand: 'npm ci && npm run build',
      startCommand: 'npm run start:prod',
      renderRuntime: 'docker',
      renderServiceType: 'web_service',
      renderInstanceType: 'free',
    });
    expect(
      hostingTargetPayload({ ...base, provider: 'vercel' }),
    ).not.toHaveProperty('renderRuntime');
  });

  it('sums up the closed build settings', () => {
    expect(buildSettingsSummary(base.draft, 'render')).toBe(
      'uat branch · Dockerfile',
    );
    expect(
      buildSettingsSummary({ ...base.draft, rootDirectory: 'web' }, 'vercel'),
    ).toBe('uat branch · web');
  });
});
