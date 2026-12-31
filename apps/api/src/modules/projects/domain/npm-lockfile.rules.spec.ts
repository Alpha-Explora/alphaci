import {
  lockfileProblem,
  named,
  parseNpmLockfile,
  publicPackages,
} from './npm-lockfile.rules';

const REGISTRY = 'https://registry.npmjs.org/x.tgz';

function check(
  packages: Record<string, unknown>,
  manifest: unknown = packages[''],
) {
  const lockfile = parseNpmLockfile(JSON.stringify({ packages }));
  return lockfile
    ? lockfileProblem('package-lock.json', lockfile, JSON.stringify(manifest))
    : 'not read';
}

describe('lockfileProblem', () => {
  it('accepts packages found in the folder itself or in one above it', () => {
    expect(
      check({
        '': { dependencies: { a: '1' }, devDependencies: { b: '1' } },
        'node_modules/a': { dependencies: { b: '1', '@s/c': '1' } },
        'node_modules/a/node_modules/@s/c': { dependencies: { b: '1' } },
        'node_modules/b': {},
      }),
    ).toBeNull();
  });

  it('names packages for other systems that a lockfile from Windows leaves out', () => {
    const problem = check({
      '': { dependencies: { ngrok: '1' } },
      'node_modules/ngrok': {
        optionalDependencies: { 'ngrok-linux': '1', 'ngrok-win': '1' },
      },
      'node_modules/ngrok-win': {},
    });
    expect(problem).toContain('ngrok-linux');
    expect(problem).not.toContain('ngrok-win');
  });

  it('ignores a linked folder outside the app, as npm does', () => {
    expect(
      check({
        '': { dependencies: { shared: 'file:..' } },
        '..': { dependencies: { missing: '1' } },
        'node_modules/shared': { resolved: '..', link: true },
      }),
    ).toBeNull();
  });

  it('notices a package.json that changed after the lockfile', () => {
    expect(
      check(
        { '': { dependencies: { a: '1' } }, 'node_modules/a': {} },
        { dependencies: { a: '2' } },
      ),
    ).toContain('does not match package.json');
  });

  it.each(['', '{', '{"lockfileVersion":1}'])('does not judge %j', (raw) => {
    expect(parseNpmLockfile(raw)).toBeNull();
  });
});

describe('publicPackages', () => {
  it('sends only packages of the public registry', () => {
    const lockfile = parseNpmLockfile(
      JSON.stringify({
        packages: {
          '': { version: '1.0.0' },
          'node_modules/tar': { version: '7.0.0', resolved: REGISTRY },
          'node_modules/a/node_modules/tar': {
            version: '6.0.0',
            resolved: REGISTRY,
          },
          'node_modules/alias': {
            name: '@s/real',
            version: '1.0.0',
            resolved: REGISTRY,
          },
          'node_modules/@company/secret': {
            version: '1.0.0',
            resolved: 'https://npm.company.test/secret.tgz',
          },
        },
      }),
    );
    expect(publicPackages(lockfile!)).toEqual({
      tar: ['7.0.0', '6.0.0'],
      '@s/real': ['1.0.0'],
    });
  });
});

it('shortens a long list of names', () => {
  expect(named(['a', 'b'])).toBe('a, b');
  expect(named(['a', 'b', 'c', 'd', 'e'])).toBe('a, b, c and 2 more');
});
