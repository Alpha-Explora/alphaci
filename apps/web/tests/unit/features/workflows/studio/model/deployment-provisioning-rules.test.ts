import {
  defaultProvisioningTarget,
  reseedTargets,
  targetNameLabel,
  variableLaneLabel,
  variableLanes,
  variableReviewLines,
  variableRows,
  withVariableRows,
} from '../../../../../../src/features/workflows/studio/model/deployment-provisioning-rules';

describe('defaultProvisioningTarget', () => {
  it("starts a backend on managed Render with today's defaults", () => {
    expect(
      defaultProvisioningTarget('backend', 'ledger', 'standalone'),
    ).toEqual({
      slot: 'backend',
      provider: 'render',
      ownershipMode: 'flowci_managed',
      projectName: 'ledger',
      branchName: 'uat',
      rootDirectory: '.',
      buildCommand: 'npm ci && npm run build',
      startCommand: 'npm run start:prod',
      renderDeployMethod: 'native_git',
      renderServiceType: 'web_service',
      renderRuntime: 'docker',
      renderInstanceType: 'free',
      env: [{ lane: 'preview', vars: [] }],
    });
  });

  it('starts a frontend on Vercel, under frontend/ only for microservices', () => {
    expect(defaultProvisioningTarget('frontend', 'web', 'multi')).toMatchObject(
      {
        provider: 'vercel',
        rootDirectory: '.',
        buildCommand: 'npm run build',
        startCommand: undefined,
      },
    );
    expect(
      defaultProvisioningTarget('frontend', 'web', 'microservices')
        .rootDirectory,
    ).toBe('frontend');
  });
});

describe('reseedTargets', () => {
  const seeded = [defaultProvisioningTarget('backend', 'orders', 'standalone')];

  it('renames a target nobody renamed, keeping what was typed into it', () => {
    const typed = [
      {
        ...seeded[0]!,
        renderRegion: 'frankfurt',
        env: [
          {
            lane: 'preview' as const,
            vars: [{ key: 'DATABASE_URL', value: 'x' }],
          },
        ],
      },
    ];
    const next = reseedTargets(
      typed,
      [{ slot: 'backend', projectName: 'orders' }],
      [{ slot: 'backend', projectName: 'orders-api' }],
      'standalone',
    );
    expect(next[0]).toEqual({ ...typed[0], projectName: 'orders-api' });
  });

  it('keeps a name the person changed', () => {
    const renamed = [{ ...seeded[0]!, projectName: 'my-service' }];
    expect(
      reseedTargets(
        renamed,
        [{ slot: 'backend', projectName: 'orders' }],
        [{ slot: 'backend', projectName: 'orders-api' }],
      )[0]?.projectName,
    ).toBe('my-service');
  });

  it('starts over when the slots change (another stack or shape)', () => {
    expect(
      reseedTargets(
        seeded,
        [{ slot: 'backend', projectName: 'orders' }],
        [{ slot: 'frontend', projectName: 'orders' }],
        'standalone',
      ),
    ).toEqual([defaultProvisioningTarget('frontend', 'orders', 'standalone')]);
  });
});

describe('variables for uat and Production', () => {
  const vercel = defaultProvisioningTarget('frontend', 'shop');
  const row = { key: 'API_URL', values: { preview: 'u', production: 'p' } };

  it('keeps one key with a value for each environment', () => {
    const saved = withVariableRows(vercel, [row]);
    expect(saved.env).toEqual([
      { lane: 'preview', vars: [{ key: 'API_URL', value: 'u' }] },
      { lane: 'production', vars: [{ key: 'API_URL', value: 'p' }] },
    ]);
    expect(variableRows(saved)).toEqual([row]);
  });

  it('starts with one empty row', () => {
    expect(variableRows(vercel)).toEqual([
      { key: '', values: { preview: '', production: '' } },
    ]);
  });

  it('offers only its own branch on a personal Render service', () => {
    const render = {
      ...defaultProvisioningTarget('backend', 'api'),
      ownershipMode: 'byo' as const,
    };
    expect(variableLanes(render)).toEqual(['preview']);
    expect(variableLanes({ ...render, branchName: 'main' })).toEqual([
      'production',
    ]);
  });

  it('counts them for Review and names an environment without any', () => {
    const uatOnly = {
      ...vercel,
      env: [{ lane: 'preview' as const, vars: [{ key: 'A', value: '1' }] }],
    };
    expect(variableReviewLines([uatOnly])).toEqual(['uat 1 · Production none']);
    expect(variableReviewLines([uatOnly, uatOnly])[0]).toBe(
      'Vercel frontend · uat 1 · Production none',
    );
  });
});

describe('card labels', () => {
  it("names the variables lane and the provider's own word for the name", () => {
    const render = defaultProvisioningTarget('backend', 'x');
    const vercel = defaultProvisioningTarget('frontend', 'x');
    expect(variableLaneLabel('preview', render)).toBe('uat');
    expect(variableLaneLabel('production', render)).toBe('Production');
    expect(targetNameLabel(render)).toBe('Render service name');
    expect(targetNameLabel(vercel)).toBe('Vercel project name');
  });
});
