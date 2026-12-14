import { repoShapeOf } from './repo-shape';

describe('repoShapeOf', () => {
  it('passes the catalog shapes through unchanged', () => {
    expect(repoShapeOf('standalone')).toBe('standalone');
    expect(repoShapeOf('mono')).toBe('mono');
    expect(repoShapeOf('multi')).toBe('multi');
    expect(repoShapeOf('microservices')).toBe('microservices');
  });

  it('does not accept the retired monorepo and multi-repo names', () => {
    expect(repoShapeOf('monorepo')).toBe('standalone');
    expect(repoShapeOf('multi-repo')).toBe('standalone');
  });

  it('treats a missing shape as standalone', () => {
    expect(repoShapeOf(undefined)).toBe('standalone');
    expect(repoShapeOf(null)).toBe('standalone');
  });
});
