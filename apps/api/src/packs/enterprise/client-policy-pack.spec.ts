import type { AppConfig } from '#kernel/config/app.config.js';
import { createEnterpriseClientPolicyPack } from './client-policy-pack.js';

const stPeter = {
  clientId: 'st-peter',
  displayName: 'St. Peter',
  edition: 'enterprise',
  disabledCapabilities: [],
} as const;

const alphaexploraInternal = {
  clientId: 'alphaexplora-internal',
  displayName: 'Alpha Explora (internal)',
  edition: 'enterprise',
  disabledCapabilities: [],
} as const;

const northwind = {
  clientId: 'northwind',
  displayName: 'Northwind Industries',
  edition: 'enterprise',
  disabledCapabilities: ['runtime.preview-deployments'],
} as const;

type ClientSelection = Pick<
  AppConfig['composition']['client'],
  'id' | 'configPath'
>;

const compositionFor = (
  client: ClientSelection,
  edition: AppConfig['composition']['edition'] = 'enterprise',
): AppConfig['composition'] => ({
  edition,
  profile: 'enterprise',
  client: {
    ...client,
    enabled: client.id !== null || client.configPath !== null,
  },
  options: {},
});

describe('EnterpriseClientPolicyPack', () => {
  it('resolves the declared St. Peter preset as a deny-only policy', () => {
    const pack = createEnterpriseClientPolicyPack();
    const source = pack.createSource(
      compositionFor({ id: 'st-peter', configPath: null }),
    );
    const policy = source.deployment();

    expect(policy).toEqual(stPeter);
    expect(policy).not.toHaveProperty('enabledCapabilities');
    expect(policy?.disabledCapabilities).toEqual([]);
  });

  it('resolves the declared Alpha Explora internal preset as a deny-only policy', () => {
    const pack = createEnterpriseClientPolicyPack();
    const source = pack.createSource(
      compositionFor({ id: 'alphaexplora-internal', configPath: null }),
    );

    expect(source.deployment()).toEqual(alphaexploraInternal);
    expect(source.deployment()).not.toHaveProperty('enabledCapabilities');
  });

  it('keeps each declared client to its own policy', () => {
    const pack = createEnterpriseClientPolicyPack();
    const policyFor = (id: string) =>
      pack.createSource(compositionFor({ id, configPath: null })).deployment();

    expect(policyFor('st-peter')).toEqual(stPeter);
    expect(policyFor('alphaexplora-internal')).toEqual(alphaexploraInternal);
  });

  it('names every declared client when ALPHACI_CLIENT is unknown', () => {
    const pack = createEnterpriseClientPolicyPack();

    expect(() =>
      pack.createSource(
        compositionFor({ id: 'alphaexplora', configPath: null }),
      ),
    ).toThrow(
      /Unknown ALPHACI_CLIENT 'alphaexplora'\. Declared clients: st-peter, alphaexplora-internal\./,
    );
  });

  it('preserves declared policy lookup and mounted-config precedence', () => {
    const pack = createEnterpriseClientPolicyPack({
      policies: { northwind },
      readFile: () =>
        JSON.stringify({
          clientId: 'contoso',
          edition: 'enterprise',
          disabledCapabilities: ['runtime.air-gap-packaging'],
        }),
    });

    const source = pack.createSource(
      compositionFor({
        id: null,
        configPath: '/etc/alphaci/client.json',
      }),
    );

    expect(source.deployment()).toEqual({
      clientId: 'contoso',
      displayName: 'contoso',
      edition: 'enterprise',
      disabledCapabilities: ['runtime.air-gap-packaging'],
    });
  });

  it('rejects a mounted policy whose edition does not match the deployment', () => {
    const pack = createEnterpriseClientPolicyPack({
      readFile: () =>
        JSON.stringify({
          clientId: 'contoso',
          edition: 'enterprise',
          disabledCapabilities: [],
        }),
    });

    expect(() =>
      pack.createSource(
        compositionFor(
          { id: null, configPath: '/etc/alphaci/client.json' },
          'edu',
        ),
      ),
    ).toThrow(/declares edition 'enterprise' but this deployment runs 'edu'/);
  });
});
