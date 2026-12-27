import {
  pipelineSummary,
  repositoryAddressHint,
  reviewStackLines,
  runtimeLabel,
} from '../../../../../../src/features/workflows/studio/model/setup-review-rules';

const CATALOG = {
  allRepoShapes: [{ id: 'multi', label: 'Backend + frontend (two repos)' }],
  selectedRepoShapeId: 'multi',
  isMicroservicesShape: false,
  isMultiRepoShape: true,
  selectedProjectType: { label: 'Next.js App' },
  backendProjectTypes: [{ id: 'nestjs', label: 'NestJS' }],
  frontendProjectTypes: [{ id: 'nextjs', label: 'Next.js' }],
};
const FORM = {
  backendProjectTypeId: 'nestjs',
  frontendProjectTypeId: 'nextjs',
};

describe('the wizard summaries', () => {
  it('says where the repository will be created', () => {
    const base = {
      owner: 'acme',
      repoName: 'My Shop',
      isMultiRepoShape: false,
    };
    expect(repositoryAddressHint(base)).toBe('Creates acme/my-shop on GitHub.');
    expect(repositoryAddressHint({ ...base, repoName: '' })).toBe(
      'Created in the acme organization on GitHub.',
    );
    expect(
      repositoryAddressHint({
        ...base,
        repoName: 'shop',
        isMultiRepoShape: true,
      }),
    ).toMatch(/^Creates acme\/shop\S* and acme\/shop\S* on GitHub\.$/);
  });

  it('sums up the pipeline in one line', () => {
    expect(
      pipelineSummary({
        recipe: 'Standard',
        runtime: 'Node 24',
        coverage: '80',
      }),
    ).toBe('Standard · Node 24 · 80% coverage');
    expect(
      pipelineSummary({ recipe: undefined, runtime: 'Node 24', coverage: '0' }),
    ).toBe('Node 24 · no coverage minimum');
  });

  it('names the runtime of a stack that is not Node', () => {
    expect(runtimeLabel({ runtime: 'node' }, '22')).toBe('Node 22');
    expect(runtimeLabel({ runtime: 'python', label: 'Django' }, '22')).toBe(
      'Django',
    );
  });

  it('lists both stacks for a backend and frontend pair', () => {
    expect(reviewStackLines(CATALOG, FORM)).toEqual([
      'Backend + frontend (two repos)',
      'Backend · NestJS',
      'Frontend · Next.js',
    ]);
    expect(
      reviewStackLines({ ...CATALOG, isMultiRepoShape: false }, FORM),
    ).toEqual(['Next.js App']);
  });
});
