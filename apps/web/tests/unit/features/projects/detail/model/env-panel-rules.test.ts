import { targetOptionLabel } from '@/features/projects/detail/model/env-panel-rules';

const renderTarget = {
  providerProjectName: 'orders-api',
  provider: 'render' as const,
  slot: 'backend' as const,
  branchName: 'uat',
};

describe('targetOptionLabel', () => {
  it('names the Render runtime stored in provider metadata', () => {
    expect(
      targetOptionLabel({
        ...renderTarget,
        providerMetadata: { renderRuntime: 'docker' },
      }),
    ).toBe('orders-api - Render backend - uat - Dockerfile');
  });

  it('leaves the runtime out when the metadata has none', () => {
    expect(targetOptionLabel({ ...renderTarget, providerMetadata: {} })).toBe(
      'orders-api - Render backend - uat',
    );
  });
});
